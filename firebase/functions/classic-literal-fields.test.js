'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const { updateExistingRecord } = require('./classic-record-operations');

// This test uses the real SDK serializer without connecting to Firestore. The
// reviewed deployment package installs firebase-admin beside this file. During
// repository development, reuse the legacy checkout's installed dependencies.
function firestoreSdk() {
  try {
    return require('firebase-admin/firestore');
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    const dependencyPackage = process.env.CLASSIC_FUNCTIONS_DEPENDENCY_PACKAGE ||
      path.resolve(__dirname, '../../../../../frontbacked-old-in-one/firebase/functions/package.json');
    return createRequire(dependencyPackage)('firebase-admin/firestore');
  }
}

const { Firestore, FieldPath, Timestamp } = firestoreSdk();
const previousFlags = {
  cutover: process.env.CLASSIC_PLATFORM_CUTOVER,
  paused: process.env.CLASSIC_WALLET_MIGRATION_PAUSED,
};
process.env.CLASSIC_PLATFORM_CUTOVER = 'true';
process.env.CLASSIC_WALLET_MIGRATION_PAUSED = 'false';
test.after(() => {
  for (const [name, value] of [
    ['CLASSIC_PLATFORM_CUTOVER', previousFlags.cutover],
    ['CLASSIC_WALLET_MIGRATION_PAUSED', previousFlags.paused],
  ]) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

function fixture({ collection, dynamicToolId, fields }) {
  const sdk = new Firestore({ projectId: 'classic-literal-fields-offline' });
  const identity = {
    sub: 'fixture-legacy-user',
    platform_user_id: '76d77598-24ea-4b31-9c2b-b473d2676c74',
    cohort: 'fixture-cohort',
    operation_id: 'fixture-save',
  };
  const recordPath = `${collection || 'other_tools_data'}/fixture-record`;
  const record = { authorId: identity.sub, is_freemium: true, ...(dynamicToolId ? { toolId: dynamicToolId } : {}) };
  const rulePath = collection ? `collection_rule/${collection}` : `other_tools/${dynamicToolId}`;
  const rows = new Map([[recordPath, record], [rulePath, { update_price: 0 }]]);
  const references = new Map();
  let writes = [];
  const snapshot = (ref) => ({
    exists: rows.has(ref.path),
    data: () => rows.get(ref.path),
    updateTime: Timestamp.fromMillis(1),
  });
  const db = {
    doc(name) {
      if (!references.has(name)) {
        const ref = sdk.doc(name);
        // Point reads are supplied locally; no SDK network method is invoked.
        Object.defineProperty(ref, 'get', { value: async () => snapshot(ref) });
        references.set(name, ref);
      }
      return references.get(name);
    },
    collection(name) { return { doc: (id) => db.doc(`${name}/${id}`) }; },
    async runTransaction(callback) {
      const batch = sdk.batch();
      const result = await callback({
        get: async (ref) => snapshot(ref),
        update: (...args) => batch.update(...args),
        create: (...args) => batch.create(...args),
      });
      // Inspect the SDK's actual wire writes, deliberately never commit them.
      writes = batch._ops.map((entry) => entry.op());
      return result;
    },
  };
  return {
    options: {
      db, identity, collection, dynamicToolId, docId: 'fixture-record',
      doc: { ...fields, is_freemium: true },
      rawBody: Buffer.from(JSON.stringify(fields)), timestamp: Timestamp.fromMillis(2),
      compileRule: () => ({ update_price: 0, x: fields }),
      fieldPath: (name) => new FieldPath(name),
      wallet: async () => { throw new Error('A free fixture must not call the wallet'); },
    },
    recordWrite: () => writes.find((write) => write.update.name.endsWith(`/${recordPath}`)),
    writes: () => writes,
  };
}

test('shipping saves serialize the literal directive keys consumed by the public tracking site', async () => {
  const fields = {
    'Shipping_Status@small.select': 'error_message',
    'error_message.textarea': 'Delivery on hold!',
    is_freemium: true,
  };
  const f = fixture({ dynamicToolId: 'fixture-shipping', fields });
  await updateExistingRecord(f.options);
  const write = f.recordWrite();
  assert.deepEqual(Object.keys(write.update.fields).sort(), [...Object.keys(fields), 'authorId'].sort());
  assert.equal(write.update.fields['Shipping_Status@small.select'].stringValue, 'error_message');
  assert.equal(write.update.fields['error_message.textarea'].stringValue, 'Delivery on hold!');
  assert.ok(write.updateMask.fieldPaths.includes('`Shipping_Status@small.select`'));
  assert.ok(write.updateMask.fieldPaths.includes('`error_message.textarea`'));
  assert.deepEqual(write.currentDocument, { exists: true });
  assert.equal(f.writes().length, 2, 'The record and committed operation remain atomic');
});

test('flight saves preserve literal checkbox and date fields rather than creating nested maps', async () => {
  const fields = {
    'enable_check_in.checkbox': true,
    'Boarding_Time.date': Timestamp.fromMillis(5000),
    'Departure_Date.date': Timestamp.fromMillis(6000),
    is_freemium: true,
  };
  const f = fixture({ dynamicToolId: 'fixture-flight', fields });
  await updateExistingRecord(f.options);
  const write = f.recordWrite();
  assert.deepEqual(Object.keys(write.update.fields).sort(), [...Object.keys(fields), 'authorId'].sort());
  assert.equal(write.update.fields['enable_check_in.checkbox'].booleanValue, true);
  assert.equal(write.update.fields['Boarding_Time.date'].timestampValue.seconds, '5');
  assert.ok(write.updateMask.fieldPaths.includes('`Departure_Date.date`'));
  assert.deepEqual(write.currentDocument, { exists: true });
});

test('static bank saves retain ordinary fields and the existing-record precondition', async () => {
  const fields = { fullname: 'Updated fixture', disableAccount: false, is_freemium: true };
  const f = fixture({ collection: 'banks', fields });
  delete f.options.fieldPath;
  await updateExistingRecord(f.options);
  const write = f.recordWrite();
  assert.equal(write.update.fields.fullname.stringValue, 'Updated fixture');
  assert.equal(write.update.fields.disableAccount.booleanValue, false);
  assert.equal(write.update.fields.authorId.stringValue, f.options.identity.sub);
  assert.deepEqual(write.currentDocument, { exists: true });
  assert.equal(f.writes().length, 2);
});
