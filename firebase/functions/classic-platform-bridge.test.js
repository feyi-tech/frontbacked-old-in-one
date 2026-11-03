'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bridge = require('./classic-platform-bridge');
const { updateExistingRecord, renewExistingRecord } = require('./classic-record-operations');

const now = 1793628000;
const secret = Buffer.alloc(32, 11);
const env = {
  CLASSIC_PLATFORM_CUTOVER: 'true', CLASSIC_WALLET_MIGRATION_PAUSED: 'false', CLASSIC_MIGRATION_COHORT: 'launch-20261102',
  CLASSIC_BRIDGE_UPSTREAM: 'https://us-central1-paybulous.cloudfunctions.net/api',
  CLASSIC_BRIDGE_SECRET_B64URL: secret.toString('base64url'),
  CLASSIC_WALLET_SECRET_B64URL: Buffer.alloc(32, 22).toString('base64url'),
  CLASSIC_PLATFORM_WALLET_URL: 'https://api.frontbacked.com/classic-internal/wallet',
};
const initialFlags={cutover:process.env.CLASSIC_PLATFORM_CUTOVER,paused:process.env.CLASSIC_WALLET_MIGRATION_PAUSED};
process.env.CLASSIC_PLATFORM_CUTOVER='true';process.env.CLASSIC_WALLET_MIGRATION_PAUSED='false';
test.after(()=>{for(const [key,value]of[['CLASSIC_PLATFORM_CUTOVER',initialFlags.cutover],['CLASSIC_WALLET_MIGRATION_PAUSED',initialFlags.paused]])if(value===undefined)delete process.env[key];else process.env[key]=value;});
const config = bridge.readConfig(env);
const identity = { sub: 'legacyUid123', platform_user_id: '76d77598-24ea-4b31-9c2b-b473d2676c74', cohort: env.CLASSIC_MIGRATION_COHORT, operation_id: 'action-123' };
const rawBody = Buffer.from('{"collection":"banks","docId":"oldRecord","doc":{"title":"Updated"}}');
function claims(changes = {}) {
  return { ...identity, iss: bridge.INGRESS_ISSUER, aud: bridge.INGRESS_AUDIENCE,
    upstream: env.CLASSIC_BRIDGE_UPSTREAM, classic_eligible: true, iat: now, exp: now + 60,
    auth_time: now - 3600, jti: 'request-123', method: 'POST', path: '/update_doc',
    body_sha256: bridge.bodyDigest(rawBody), ...changes };
}
const request = { method: 'POST', path: '/update_doc', rawBody };
function signed(changes = {}) { return bridge.signAssertion(claims(changes), secret); }

test('signed exact request maps legacy UID and preserves original authentication age', () => {
  const req = { method: 'POST', originalUrl: '/update_doc', rawBody, headers: { [bridge.ASSERTION_HEADER]: signed() } };
  bridge.authenticateBridge(req, { config, nowSeconds: now });
  assert.equal(req.uid, identity.sub);
  assert.equal(req.loginAgeInSeconds, 3600);
  assert.equal(req.classicIdentity.platform_user_id, identity.platform_user_id);
});

test('rejects unsigned UID headers and untrusted signing secret', () => {
  assert.throws(() => bridge.authenticateBridge({ ...request, headers: { 'x-user-id': identity.sub } }, { config, nowSeconds: now }));
  assert.throws(() => bridge.verifyAssertion(bridge.signAssertion(claims(), Buffer.alloc(32, 33)), request, config, now));
});

test('binds issuer, audience, upstream, method, full path including query, and raw body', () => {
  for (const change of [{ iss: 'other' }, { aud: 'other' }, { upstream: 'https://attacker.example/api' }, { method: 'GET' }, { path: '/update_doc?extra=1' }, { body_sha256: bridge.bodyDigest(Buffer.from('different')) }]) {
    assert.throws(() => bridge.verifyAssertion(signed(change), request, config, now));
  }
});

test('bounds token lifetime and rejects incorrect cohort, eligibility, or future authentication', () => {
  for (const change of [{ iat: now - 200, exp: now - 140 }, { exp: now + 61 }, { iat: now + 10, exp: now + 60 }, { cohort: 'new-registration' }, { classic_eligible: false }, { auth_time: now + 60 }]) {
    assert.throws(() => bridge.verifyAssertion(signed(change), request, config, now));
  }
});

test('configuration fails closed and raw request bytes cannot be reconstructed from parsed JSON', () => {
  assert.throws(() => bridge.readConfig({ ...env, CLASSIC_BRIDGE_SECRET_B64URL: 'short' }));
  assert.throws(() => bridge.readConfig({ ...env, CLASSIC_BRIDGE_UPSTREAM: 'https://attacker.example/api' }));
  assert.throws(() => bridge.rawRequestBody({ method: 'POST', body: {} }));
});

test('cutover blocks new records, clone, and all legacy wallet entrypoints; disabled gate preserves routing', () => {
  for (const path of ['/create_doc', '/clone_r2', '/create_chat', '/update_balance', '/transfer_credit', '/log_fincra_deposit', '/get_alat_details', '/fincra-checkout-link']) {
    let status; let nextCalled = false;
    bridge.cutoverRouteGuard({ path }, { status(value) { status = value; return this; }, json() {} }, () => { nextCalled = true; }, env);
    assert.ok([403, 409].includes(status)); assert.equal(nextCalled, false);
  }
  let nextCalled = false;
  bridge.cutoverRouteGuard({ path: '/create_doc' }, {}, () => { nextCalled = true; }, {CLASSIC_PLATFORM_CUTOVER:'false',CLASSIC_WALLET_MIGRATION_PAUSED:'false'});
  assert.equal(nextCalled, true);
});

test('missing or malformed financial flags pause writes before side effects while public reads continue',async()=>{
  let sideEffects=0;
  for(const flags of[{}, {CLASSIC_PLATFORM_CUTOVER:'false'}, {CLASSIC_WALLET_MIGRATION_PAUSED:'false'}, {CLASSIC_PLATFORM_CUTOVER:'TRUE',CLASSIC_WALLET_MIGRATION_PAUSED:'false'}, {CLASSIC_PLATFORM_CUTOVER:'false',CLASSIC_WALLET_MIGRATION_PAUSED:''}, {CLASSIC_PLATFORM_CUTOVER:false,CLASSIC_WALLET_MIGRATION_PAUSED:'false'}]){
    assert.equal(bridge.financialFlagsConfigured(flags),false);assert.equal(bridge.isWalletMigrationPaused(flags),true);
    assert.throws(()=>bridge.assertWalletWritesAllowed(flags),error=>error.code==='classic_financial_configuration'&&error.status===503);
    for(const path of['/update_balance','/transfer_credit','/create_wallets','/update_doc','/create_doc','/log_fincra_deposit','/get_alat_details','/fincra-checkout-link','/send_message','/debit']){
      let status;bridge.cutoverRouteGuard({path},{status(value){status=value;return this;},json(){}},()=>{sideEffects++;},flags);assert.equal(status,503);
    }
    let readable=false;bridge.cutoverRouteGuard({path:'/doc'},{},()=>{readable=true;},flags);assert.equal(readable,true);
    await assert.rejects(bridge.requestWallet({operationId:'invalid-config',action:'commit'},{env:flags,fetch:async()=>{sideEffects++;}}),error=>error.status===503);
  }
  assert.equal(sideEffects,0);
});

test('explicit compatibility flags allow the legacy path without requiring a new wallet call',()=>{
  const flags={CLASSIC_PLATFORM_CUTOVER:'false',CLASSIC_WALLET_MIGRATION_PAUSED:'false'};
  assert.equal(bridge.financialFlagsConfigured(flags),true);assert.equal(bridge.isWalletMigrationPaused(flags),false);assert.doesNotThrow(()=>bridge.assertWalletWritesAllowed(flags));
  let nextCalled=false;bridge.cutoverRouteGuard({path:'/update_balance'},{},()=>{nextCalled=true;},flags);assert.equal(nextCalled,true);
});

test('financial freeze is independent from cutover and keeps read routes available while returning retryable 503 for writes', () => {
  const paused={CLASSIC_WALLET_MIGRATION_PAUSED:'true',CLASSIC_PLATFORM_CUTOVER:'false'};
  assert.equal(bridge.isCutoverEnabled(paused),false);assert.equal(bridge.isWalletMigrationPaused(paused),true);
  for(const path of ['/update_balance','/transfer_credit','/create_wallets','/update_doc','/create_doc','/log_fincra_deposit','/get_alat_details','/fincra-checkout-link','/send_message','/debit']){
    let status;let nextCalled=false;
    bridge.cutoverRouteGuard({path},{status(value){status=value;return this;},json(){}},()=>{nextCalled=true;},paused);
    assert.equal(status,503);assert.equal(nextCalled,false);
  }
  let nextCalled=false;bridge.cutoverRouteGuard({path:'/doc'},{},()=>{nextCalled=true;},paused);assert.equal(nextCalled,true);
  assert.throws(()=>bridge.assertWalletWritesAllowed(paused),error=>error.code==='wallet_migration_paused'&&error.status===503);
});

test('financial freeze rejects reverse ledger calls and record renewals before any database/provider work', async()=>{
  let calls=0;await assert.rejects(bridge.requestWallet({operationId:'paused',action:'commit'},{env:{...env,CLASSIC_WALLET_MIGRATION_PAUSED:'true'},fetch:async()=>{calls++;throw Error('must not call');}}),error=>error.status===503);
  const prior=process.env.CLASSIC_WALLET_MIGRATION_PAUSED;process.env.CLASSIC_WALLET_MIGRATION_PAUSED='true';
  try{await assert.rejects(renewExistingRecord({db:new Proxy({},{get(){calls++;throw Error('must not access database');}})}),error=>error.status===503);}
  finally{if(prior===undefined)delete process.env.CLASSIC_WALLET_MIGRATION_PAUSED;else process.env.CLASSIC_WALLET_MIGRATION_PAUSED=prior;}
  assert.equal(calls,0);
});

test('provider webhook verification requires a configured secret and valid signature', () => {
  const req = { body: { data: { reference: 'ref-1' } }, headers: {} };
  req.headers.signature = crypto.createHmac('sha512', 'provider-only-secret').update(JSON.stringify(req.body)).digest('hex');
  assert.equal(bridge.verifyFincraSignature(req, ['provider-only-secret']), true);
  assert.equal(bridge.verifyFincraSignature(req, ['wrong']), false);
  assert.throws(() => bridge.verifyFincraSignature(req, ['', undefined]));
});

test('reverse wallet request uses a distinct signed body-bound assertion, fixed origin, and bounded timeout', async () => {
  const command = { operationId: 'op-1', action: 'balance', firebaseUid: identity.sub };
  await bridge.requestWallet(command, { env, nowSeconds: now, fetch: async (url, options) => {
    assert.equal(url, env.CLASSIC_PLATFORM_WALLET_URL); assert.equal(options.redirect, 'error');
    const token = options.headers['x-frontbacked-classic-wallet-assertion'];
    const [header, payload, signature] = token.split('.');
    assert.equal(crypto.createHmac('sha256', Buffer.from(env.CLASSIC_WALLET_SECRET_B64URL, 'base64url')).update(`${header}.${payload}`).digest('base64url'), signature);
    const decoded = JSON.parse(Buffer.from(payload, 'base64url'));
    assert.equal(decoded.aud, 'frontbacked-platform-wallet');
    assert.equal(decoded.body_sha256, bridge.bodyDigest(options.body));
    assert.deepEqual(JSON.parse(options.body), command);
    return { ok: true, json: async () => ({ operationId: command.operationId, balanceMinor: 100 }) };
  } });
  await assert.rejects(bridge.requestWallet(command, { env: { ...env, CLASSIC_PLATFORM_WALLET_URL: 'https://attacker.example/wallet' } }));
});

class Ref {
  constructor(db, path) { this.db = db; this.path = path; this.id = path.split('/').at(-1); }
  async get() { return this.db.snapshot(this.path); }
}
class DB {
  constructor(records) { this.records = new Map(Object.entries(records).map(([path, data]) => [path, { data, version: 1 }])); this.chain = Promise.resolve(); }
  doc(path) { return new Ref(this, path); }
  collection(path) { return { doc: (id) => this.doc(`${path}/${id}`) }; }
  snapshot(path) {
    const record = this.records.get(path); const version = record?.version;
    return { exists: !!record, data: () => ({ ...record.data }), updateTime: { isEqual: (other) => other.version === version, version } };
  }
  async runTransaction(callback) {
    const prior = this.chain; let release; this.chain = new Promise((resolve) => { release = resolve; }); await prior;
    try {
      const writes = [];
      const result = await callback({ get: async (ref) => this.snapshot(ref.path), create: (ref, data) => writes.push({ ref, data, create: true }), update: (ref, data) => writes.push({ ref, data }) });
      for (const { ref, create } of writes) { if (create && this.records.has(ref.path)) throw new Error('exists'); if (!create && !this.records.has(ref.path)) throw new Error('missing'); }
      for (const { ref, data, create } of writes) { const old = this.records.get(ref.path); this.records.set(ref.path, { data: create ? { ...data } : { ...old.data, ...data }, version: (old?.version || 0) + 1 }); }
      if (this.throwAfterCommit) { this.throwAfterCommit = false; throw new Error('network lost after commit'); }
      return result;
    } finally { release(); }
  }
}
function fixture(price = 10) {
  const db = new DB({ 'banks/oldRecord': { authorId: identity.sub, title: 'Before', is_freemium: false }, 'collection_rule/banks': { update_price: price } });
  const walletCalls = [];
  return { db, walletCalls, options: { db, identity, collection: 'banks', docId: 'oldRecord', doc: { title: 'Updated', is_freemium: false }, rawBody, timestamp: 'server-timestamp', compileRule: (rule, doc) => ({ update_price: rule.update_price, x: { title: doc.title } }), wallet: async (command) => { walletCalls.push(command); return { operationId: command.operationId, status: 'reserved', amountMinor: command.amountMinor }; } } };
}

test('free existing-record update performs no wallet call and cannot create a record', async () => {
  const { db, walletCalls, options } = fixture(0);
  await updateExistingRecord(options);
  assert.equal(walletCalls.length, 0); assert.equal(db.records.get('banks/oldRecord').data.title, 'Updated');
  await assert.rejects(updateExistingRecord({ ...options, docId: 'missing' }), (error) => error.code === 'classic_record_missing');
});

test('paid update reserves once and atomically stores record plus committed accounting intent without writing wallet mirror', async () => {
  const { db, walletCalls, options } = fixture();
  await updateExistingRecord(options);
  assert.equal(walletCalls.length, 1); assert.equal(walletCalls[0].action, 'reserve'); assert.equal(walletCalls[0].amountMinor, 1000);
  const intent = db.records.get(bridge.intentReference(db, 'classic:update:action-123').path).data;
  assert.equal(intent.state, 'record_committed'); assert.equal(intent.firebaseUid, identity.sub);
  assert.equal([...db.records.keys()].some((path) => path.startsWith('wallets/')), false);
  const replay = await updateExistingRecord(options); assert.equal(replay.replayed, true); assert.equal(walletCalls.length, 1);
});

test('cross-user record updates fail before reservation', async () => {
  const { db, walletCalls, options } = fixture(); db.records.get('banks/oldRecord').data.authorId = 'otherUser';
  await assert.rejects(updateExistingRecord(options), (error) => error.code === 'classic_record_forbidden'); assert.equal(walletCalls.length, 0);
});

test('deadline cancellation tombstone prevents a late writer from receiving free record changes', async () => {
  const { db, options } = fixture(); const calls = [];
  options.wallet = async (command) => {
    calls.push(command);
    if (command.action === 'reserve') await bridge.resolveIntent(db, command, 'timestamp');
    return { operationId: command.operationId, amountMinor: command.amountMinor, status: 'reserved' };
  };
  await assert.rejects(updateExistingRecord(options), (error) => error.code === 'classic_operation_cancelled');
  assert.equal(db.records.get('banks/oldRecord').data.title, 'Before');
  assert.equal(calls.at(-1).action, 'cancel');
});

test('ambiguous successful Firestore commit resolves to commit, never cancellation or refund', async () => {
  const { db, walletCalls, options } = fixture(); db.throwAfterCommit = true;
  const result = await updateExistingRecord(options);
  assert.equal(result.replayed, true); assert.equal(db.records.get('banks/oldRecord').data.title, 'Updated');
  assert.deepEqual(walletCalls.map((entry) => entry.action), ['reserve', 'commit']);
  const intent = walletCalls[0]; const resolution = await bridge.resolveIntent(db, intent, 'timestamp');
  assert.equal(resolution.state, 'record_committed');
});

test('new operation after concurrent record change cancels its reservation and preserves the other update', async () => {
  const { db, options } = fixture(); const actions = [];
  options.wallet = async (command) => {
    actions.push(command.action);
    if (command.action === 'reserve') db.records.set('banks/oldRecord', { data: { authorId: identity.sub, title: 'Other update' }, version: 2 });
    return { operationId: command.operationId, amountMinor: command.amountMinor, status: 'reserved' };
  };
  await assert.rejects(updateExistingRecord(options), (error) => error.code === 'classic_record_changed');
  assert.deepEqual(actions, ['reserve', 'cancel']); assert.equal(db.records.get('banks/oldRecord').data.title, 'Other update');
});

test('public-site renewal uses immutable owner mapping, NGN minor units, and stable prior-expiry reference', async () => {
  const { db, options, walletCalls } = fixture(); const expires = { seconds: 1, nanoseconds: 0, toMillis: () => 1000 };
  Object.assign(db.records.get('banks/oldRecord').data, { subscription_expiry_date: expires, autoRenewSubscription: true, subscription_type: 'monthly' });
  db.records.set(`classic_migration_users/${identity.sub}`, { data: { project_id:'paybulous',firebase_uid: identity.sub, platform_user_id: identity.platform_user_id, cohort_id: identity.cohort, session_version:0, enabled:true }, version: 1 });
  const nextExpiry = { seconds: 9999999999, nanoseconds: 0, toMillis: () => 9999999999000 };
  await renewExistingRecord({ ...options, cohort: identity.cohort, getNextRenewalDate: () => ({ expiryTimestamp: nextExpiry, subscriptionType: 'monthly', createPrice: 25 }) });
  assert.equal(walletCalls[0].amountMinor, 2500); assert.match(walletCalls[0].operationId, /^classic:renew:[a-f0-9]{64}$/);
  const second = await renewExistingRecord({ ...options, cohort: identity.cohort, getNextRenewalDate: () => { throw new Error('should not charge unexpired record'); } });
  assert.equal(second.alreadyActive, true); assert.equal(walletCalls.length, 1);
});
