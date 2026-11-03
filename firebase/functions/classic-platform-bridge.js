'use strict';

const crypto = require('node:crypto');

const INGRESS_ISSUER = 'frontbacked-platform';
const INGRESS_AUDIENCE = 'frontbacked-classic-functions';
const ASSERTION_HEADER = 'x-frontbacked-classic-assertion';
const MAX_ASSERTION_SECONDS = 60;
const CLOCK_SKEW_SECONDS = 5;

class ClassicBridgeError extends Error {
  constructor(code, status = 401) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function isCutoverEnabled(env = process.env) {
  return env.CLASSIC_PLATFORM_CUTOVER === 'true';
}

function financialFlagsConfigured(env = process.env) {
  return ['true', 'false'].includes(env.CLASSIC_PLATFORM_CUTOVER) &&
    ['true', 'false'].includes(env.CLASSIC_WALLET_MIGRATION_PAUSED);
}
function isWalletMigrationPaused(env = process.env) {
  // An omitted flag must never reactivate the old Firestore money writers.
  // Public reads can continue; only actions with financial effects are paused.
  return !financialFlagsConfigured(env) || env.CLASSIC_WALLET_MIGRATION_PAUSED === 'true';
}
function assertWalletWritesAllowed(env = process.env) {
  if (!financialFlagsConfigured(env)) throw new ClassicBridgeError('classic_financial_configuration', 503);
  if (isWalletMigrationPaused(env)) throw new ClassicBridgeError('wallet_migration_paused', 503);
}

function readSecret(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(value)) {
    throw new ClassicBridgeError('classic_bridge_configuration', 503);
  }
  const secret = Buffer.from(value, 'base64url');
  if (secret.length < 32 || secret.toString('base64url') !== value) {
    throw new ClassicBridgeError('classic_bridge_configuration', 503);
  }
  return secret;
}

function readConfig(env = process.env) {
  const cohort = env.CLASSIC_MIGRATION_COHORT;
  const upstream = env.CLASSIC_BRIDGE_UPSTREAM;
  if (typeof cohort !== 'string' || !/^[a-zA-Z0-9_.:-]{1,128}$/.test(cohort)) {
    throw new ClassicBridgeError('classic_bridge_configuration', 503);
  }
  if (typeof upstream !== 'string' || !/^https:\/\/[a-z0-9.-]+\.cloudfunctions\.net\/api$/.test(upstream)) {
    throw new ClassicBridgeError('classic_bridge_configuration', 503);
  }
  return { cohort, upstream, secret: readSecret(env.CLASSIC_BRIDGE_SECRET_B64URL) };
}

function bodyDigest(rawBody) {
  if (!Buffer.isBuffer(rawBody)) throw new ClassicBridgeError('classic_bridge_body');
  return crypto.createHash('sha256').update(rawBody).digest('hex');
}

function constantEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyFincraSignature(req, secrets) {
  const signature = req.headers?.signature;
  if (typeof signature !== 'string' || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const configured = secrets.filter((secret) => typeof secret === 'string' && secret.length > 0);
  if (configured.length === 0) throw new ClassicBridgeError('classic_provider_configuration', 503);
  const bodies = [Buffer.from(JSON.stringify(req.body))];
  if (Buffer.isBuffer(req.rawBody)) bodies.push(req.rawBody);
  return configured.some((secret) => bodies.some((body) => constantEqual(signature.toLowerCase(), crypto.createHmac('sha512', secret).update(body).digest('hex'))));
}

function encodePart(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signAssertion(claims, secret) {
  const header = encodePart({ alg: 'HS256', typ: 'JWT' });
  const payload = encodePart(claims);
  const unsigned = `${header}.${payload}`;
  return `${unsigned}.${crypto.createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

function decodePart(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new ClassicBridgeError('classic_bridge_token');
  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('encoding');
    return JSON.parse(decoded.toString('utf8'));
  } catch {
    throw new ClassicBridgeError('classic_bridge_token');
  }
}

function verifyAssertion(token, request, config, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 8192) throw new ClassicBridgeError('classic_bridge_token');
  const parts = token.split('.');
  if (parts.length !== 3) throw new ClassicBridgeError('classic_bridge_token');
  const [headerPart, payloadPart, signature] = parts;
  const header = decodePart(headerPart);
  if (!header || header.alg !== 'HS256' || header.typ !== 'JWT' || header.crit !== undefined) {
    throw new ClassicBridgeError('classic_bridge_token');
  }
  const expected = crypto.createHmac('sha256', config.secret).update(`${headerPart}.${payloadPart}`).digest('base64url');
  if (!constantEqual(signature, expected)) throw new ClassicBridgeError('classic_bridge_token');
  const claims = decodePart(payloadPart);
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw new ClassicBridgeError('classic_bridge_token');
  if (claims.iss !== INGRESS_ISSUER || claims.aud !== INGRESS_AUDIENCE || claims.upstream !== config.upstream) {
    throw new ClassicBridgeError('classic_bridge_audience');
  }
  if (!Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) || claims.exp <= claims.iat ||
      claims.exp - claims.iat > MAX_ASSERTION_SECONDS || claims.iat > nowSeconds + CLOCK_SKEW_SECONDS ||
      claims.exp <= nowSeconds - CLOCK_SKEW_SECONDS || claims.iat < nowSeconds - MAX_ASSERTION_SECONDS - CLOCK_SKEW_SECONDS) {
    throw new ClassicBridgeError('classic_bridge_expired');
  }
  if (claims.classic_eligible !== true || claims.cohort !== config.cohort) throw new ClassicBridgeError('classic_bridge_ineligible', 403);
  if (typeof claims.sub !== 'string' || claims.sub.length < 1 || claims.sub.length > 128 || /[\x00-\x20\x7f/]/.test(claims.sub) ||
      typeof claims.platform_user_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.platform_user_id)) {
    throw new ClassicBridgeError('classic_bridge_identity');
  }
  if (!Number.isSafeInteger(claims.auth_time) || claims.auth_time < 0 || claims.auth_time > claims.iat + CLOCK_SKEW_SECONDS ||
      typeof claims.jti !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(claims.jti)) {
    throw new ClassicBridgeError('classic_bridge_identity');
  }
  if (claims.method !== request.method || claims.path !== request.path ||
      typeof claims.body_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(claims.body_sha256) ||
      !constantEqual(claims.body_sha256, bodyDigest(request.rawBody))) {
    throw new ClassicBridgeError('classic_bridge_request');
  }
  return Object.freeze({ ...claims });
}

function rawRequestBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (Buffer.isBuffer(req.classicRawBody)) return req.classicRawBody;
  if (req.method === 'GET' || req.method === 'HEAD') return Buffer.alloc(0);
  throw new ClassicBridgeError('classic_bridge_body');
}

function authenticateBridge(req, options = {}) {
  const env = options.env || process.env;
  const config = options.config || readConfig(env);
  const claims = verifyAssertion(req.headers?.[ASSERTION_HEADER], {
    method: req.method,
    path: req.originalUrl || req.url,
    rawBody: rawRequestBody(req),
  }, config, options.nowSeconds);
  req.uid = claims.sub;
  req.classicIdentity = claims;
  req.loginAgeInSeconds = Math.max(0, (options.nowSeconds || Math.floor(Date.now() / 1000)) - claims.auth_time);
  return claims;
}

function rejectClassicCreation(res) {
  return res.status(403).json({ error: 'This action is not available in Classic.', code: 'classic_creation_disabled' });
}

function isFreeBankCreation(body) {
  return body && body.collection === 'banks' && body.dynamicToolId == null &&
    typeof body.docId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(body.docId) &&
    body.doc && typeof body.doc === 'object' && !Array.isArray(body.doc) && body.doc.is_freemium === true;
}

function requireOperationId(identity) {
  if (typeof identity?.operation_id !== 'string' || !/^[A-Za-z0-9_.:-]{1,160}$/.test(identity.operation_id)) {
    throw new ClassicBridgeError('classic_operation_required', 400);
  }
  return identity.operation_id;
}

function toMinorUnits(amount) {
  // Legacy usd_balance and price fields contain NGN, despite their old name.
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 90071992547409) {
    throw new ClassicBridgeError('classic_amount_invalid', 400);
  }
  const minor = Math.round(amount * 100);
  if (!Number.isSafeInteger(minor) || Math.abs(amount * 100 - minor) > 0.0001) {
    throw new ClassicBridgeError('classic_amount_invalid', 400);
  }
  return minor;
}

function intentKey(operationId) {
  if (typeof operationId !== 'string' || operationId.length < 1 || operationId.length > 256) {
    throw new ClassicBridgeError('classic_operation_invalid', 400);
  }
  return crypto.createHash('sha256').update(operationId).digest('hex');
}

function intentReference(db, operationId) {
  return db.collection('classic_platform_operations').doc(intentKey(operationId));
}

const INTENT_IDENTITY_FIELDS = ['operationId', 'firebaseUid', 'platformUserId', 'cohort', 'amountMinor', 'currency', 'reason', 'recordPath', 'payloadSha256'];
function sameIntent(left, right) {
  return INTENT_IDENTITY_FIELDS.every((field) => left[field] === right[field]);
}

function validateIntent(intent) {
  intentKey(intent?.operationId);
  if (typeof intent.firebaseUid !== 'string' || !intent.firebaseUid || intent.firebaseUid.length > 128 || /[\x00-\x20\x7f/]/.test(intent.firebaseUid) ||
      typeof intent.platformUserId !== 'string' || !/^[0-9a-f-]{36}$/i.test(intent.platformUserId) ||
      typeof intent.cohort !== 'string' || !intent.cohort || intent.cohort.length > 128 ||
      !Number.isSafeInteger(intent.amountMinor) || intent.amountMinor < 0 || intent.currency !== 'NGN' ||
      !['classic_record_update', 'classic_subscription_renewal'].includes(intent.reason) ||
      typeof intent.recordPath !== 'string' || !/^[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}$/.test(intent.recordPath) ||
      typeof intent.payloadSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(intent.payloadSha256)) {
    throw new ClassicBridgeError('classic_intent_invalid', 400);
  }
  return Object.fromEntries(INTENT_IDENTITY_FIELDS.map((field) => [field, intent[field]]));
}

async function requestWallet(command, options = {}) {
  const env = options.env || process.env;
  assertWalletWritesAllowed(env);
  const destination = env.CLASSIC_PLATFORM_WALLET_URL;
  if (destination !== 'https://api.frontbacked.com/classic-internal/wallet') {
    throw new ClassicBridgeError('classic_bridge_configuration', 503);
  }
  const secret = readSecret(env.CLASSIC_WALLET_SECRET_B64URL);
  const body = Buffer.from(JSON.stringify(command));
  const now = options.nowSeconds || Math.floor(Date.now() / 1000);
  const assertion = signAssertion({
    iss: 'frontbacked-classic-functions', aud: 'frontbacked-platform-wallet',
    iat: now, exp: now + MAX_ASSERTION_SECONDS, jti: crypto.randomUUID(),
    method: 'POST', path: '/classic-internal/wallet', body_sha256: bodyDigest(body),
  }, secret);
  let response;
  try {
    response = await (options.fetch || fetch)(destination, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-frontbacked-classic-wallet-assertion': assertion },
      body, signal: AbortSignal.timeout(8000), redirect: 'error',
    });
  } catch {
    throw new ClassicBridgeError('classic_wallet_unavailable', 503);
  }
  let result;
  try { result = await response.json(); } catch { throw new ClassicBridgeError('classic_wallet_unavailable', 503); }
  if (!response.ok) {
    const code = response.status === 402 ? 'insufficient_balance' : 'classic_wallet_unavailable';
    throw new ClassicBridgeError(code, response.status === 402 ? 402 : 503);
  }
  if (!result || typeof result !== 'object' || result.operationId !== command.operationId) {
    throw new ClassicBridgeError('classic_wallet_receipt_invalid', 503);
  }
  return result;
}

async function resolveIntent(db, rawIntent, timestamp) {
  const identity = validateIntent(rawIntent);
  return db.runTransaction(async (transaction) => {
    const reference = intentReference(db, identity.operationId);
    const existing = await transaction.get(reference);
    if (existing.exists) {
      const data = existing.data();
      if (!sameIntent(data, identity)) throw new ClassicBridgeError('classic_operation_conflict', 409);
      if (!['record_committed', 'cancelled'].includes(data.state)) throw new ClassicBridgeError('classic_intent_state', 409);
      return { ...identity, state: data.state };
    }
    transaction.create(reference, { ...identity, action: 'debit', state: 'cancelled', createdAt: timestamp, resolvedAt: timestamp });
    return { ...identity, state: 'cancelled' };
  });
}

// The Worker implements these actions against the platform ledger. A stale Classic
// client must never reach the old Firestore money writers after cutover.
const RETIRED_FINANCIAL_ROUTES = new Set([
  '/update_balance', '/update_payment_address', '/transfer_credit', '/create_wallets',
  '/log_fincra_deposit', '/get_alat_details', '/fincra-checkout-link',
]);

function cutoverRouteGuard(req, res, next, env = process.env) {
  if (isWalletMigrationPaused(env) && (RETIRED_FINANCIAL_ROUTES.has(req.path) || ['/create_doc','/update_doc','/reset_chat','/create_chat','/send_message','/debit'].includes(req.path))) {
    return res.status(503).json({ error: 'Wallet updates are temporarily paused. Please try again shortly.', code: 'wallet_migration_paused' });
  }
  if (!isCutoverEnabled(env)) return next();
  if ((req.path === '/create_doc' && !isFreeBankCreation(req.body)) || req.path === '/clone_r2' || req.path === '/create_chat') return rejectClassicCreation(res);
  if (RETIRED_FINANCIAL_ROUTES.has(req.path)) {
    return res.status(409).json({ error: 'Manage your wallet from your main dashboard.', code: 'classic_wallet_moved' });
  }
  return next();
}

module.exports = {
  ASSERTION_HEADER, INGRESS_ISSUER, INGRESS_AUDIENCE, ClassicBridgeError,
  isCutoverEnabled, readConfig, readSecret, bodyDigest, signAssertion, verifyAssertion,
  financialFlagsConfigured, isWalletMigrationPaused, assertWalletWritesAllowed,
  authenticateBridge, rawRequestBody, cutoverRouteGuard, rejectClassicCreation, isFreeBankCreation,
  requireOperationId, toMinorUnits, intentKey, intentReference, sameIntent, validateIntent, requestWallet, resolveIntent,
  verifyFincraSignature,
};
