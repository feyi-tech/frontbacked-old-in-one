'use strict';

const {
  ClassicBridgeError, bodyDigest, intentReference, sameIntent, validateIntent,
  requestWallet, resolveIntent, toMinorUnits, requireOperationId,
  assertWalletWritesAllowed, isFreeBankCreation, isCutoverEnabled,
} = require('./classic-platform-bridge');

function assertOwnedRecord(snapshot, uid) {
  if (!snapshot.exists) throw new ClassicBridgeError('classic_record_missing', 404);
  if (snapshot.data().authorId !== uid) throw new ClassicBridgeError('classic_record_forbidden', 403);
}

function sameVersion(first, second) {
  if (!first.updateTime || !second.updateTime) return false;
  return first.updateTime.isEqual(second.updateTime);
}

function clientReplayMatches(intent, identity, context) {
  return intent.firebaseUid === identity.sub && intent.platformUserId === identity.platform_user_id &&
    intent.cohort === identity.cohort && intent.recordPath === context.recordPath &&
    intent.payloadSha256 === context.payloadSha256 && intent.reason === context.reason;
}

async function runExistingRecordOperation(options) {
  assertWalletWritesAllowed();
  const { db, identity, operationId, recordRef, initialSnapshot, fields, amount, reason, payloadSha256, timestamp } = options;
  assertOwnedRecord(initialSnapshot, identity.sub);
  const amountMinor = toMinorUnits(amount);
  const context = { recordPath: recordRef.path, payloadSha256, reason };
  const operationRef = intentReference(db, operationId);
  const prior = await operationRef.get();
  if (prior.exists) {
    const existing = prior.data();
    if (!clientReplayMatches(existing, identity, context)) throw new ClassicBridgeError('classic_operation_conflict', 409);
    if (existing.state !== 'record_committed') throw new ClassicBridgeError('classic_operation_cancelled', 409);
    return { docId: recordRef.id, totalFieldsUpdated: existing.totalFieldsUpdated, operationId, replayed: true };
  }
  const intent = validateIntent({
    operationId, firebaseUid: identity.sub, platformUserId: identity.platform_user_id, cohort: identity.cohort,
    amountMinor, currency: 'NGN', reason, recordPath: recordRef.path, payloadSha256,
  });
  if (amountMinor > 0) {
    const receipt = await (options.wallet || requestWallet)({ ...intent, action: 'reserve' });
    if (!['reserved', 'committed'].includes(receipt.status) || receipt.amountMinor !== amountMinor) {
      throw new ClassicBridgeError('classic_wallet_receipt_invalid', 503);
    }
  }
  try {
    return await db.runTransaction(async (transaction) => {
      // All reads precede writes. The cancellation tombstone and committed record
      // share this exact key, fencing a deadline resolver against a late writer.
      const [currentOperation, currentRecord] = await Promise.all([
        transaction.get(operationRef), transaction.get(recordRef),
      ]);
      if (currentOperation.exists) {
        const existing = currentOperation.data();
        if (!sameIntent(existing, intent)) throw new ClassicBridgeError('classic_operation_conflict', 409);
        if (existing.state !== 'record_committed') throw new ClassicBridgeError('classic_operation_cancelled', 409);
        return { docId: recordRef.id, totalFieldsUpdated: existing.totalFieldsUpdated, operationId, replayed: true };
      }
      assertOwnedRecord(currentRecord, identity.sub);
      assertWalletWritesAllowed();
      if (!sameVersion(currentRecord, initialSnapshot)) throw new ClassicBridgeError('classic_record_changed', 409);
      const savedFields = { ...fields, authorId: currentRecord.data().authorId };
      if (options.dynamicToolId) {
        // Dynamic tool field IDs contain literal dots (for example Status.text).
        // update() interprets those dots as paths and leaves the published field
        // unchanged. FieldPath's single segment preserves each complete field ID
        // while update() still requires the existing record at commit time.
        transaction.update(recordRef, ...Object.entries(savedFields).flatMap(([key, value]) => [options.fieldPath(key), value]));
      } else {
        transaction.update(recordRef, savedFields);
      }
      transaction.create(operationRef, {
        ...intent, action: 'debit', state: 'record_committed', createdAt: timestamp, committedAt: timestamp,
        totalFieldsUpdated: Object.keys(fields).length,
      });
      return { docId: recordRef.id, totalFieldsUpdated: Object.keys(fields).length, operationId, replayed: false };
    });
  } catch (error) {
    if (amountMinor > 0) {
      // A network error can conceal a successful Firestore commit. Resolve with a
      // transaction before cancelling; never refund an ambiguous write.
      try {
        const resolution = await resolveIntent(db, intent, timestamp);
        await (options.wallet || requestWallet)({ ...intent, action: resolution.state === 'record_committed' ? 'commit' : 'cancel' });
        if (resolution.state === 'record_committed') {
          return { docId: recordRef.id, totalFieldsUpdated: Object.keys(fields).length, operationId, replayed: true };
        }
      } catch {
        // The reservation's one-shot deadline event resolves this exact durable
        // operation. An unavailable database never starts a polling loop here.
      }
    }
    throw error;
  }
}

async function updateExistingRecord(options) {
  const { db, identity, collection, dynamicToolId, docId, doc, compileRule, timestamp, rawBody } = options;
  if ((collection && !/^[A-Za-z0-9_-]{1,128}$/.test(collection)) ||
      (dynamicToolId && !/^[A-Za-z0-9_-]{1,128}$/.test(dynamicToolId)) ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(docId || '')) throw new ClassicBridgeError('classic_record_invalid', 400);
  if ((!collection && !dynamicToolId) || (collection && dynamicToolId) || !doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new ClassicBridgeError('classic_record_invalid', 400);
  }
  if (dynamicToolId && typeof options.fieldPath !== 'function') throw new ClassicBridgeError('classic_record_configuration', 503);
  const operationId = `classic:update:${requireOperationId(identity)}`;
  const recordRef = db.doc(`${collection || 'other_tools_data'}/${docId}`);
  const initialSnapshot = await recordRef.get();
  assertOwnedRecord(initialSnapshot, identity.sub);
  const ruleRef = db.doc(collection ? `collection_rule/${collection}` : `other_tools/${dynamicToolId}`);
  const ruleSnapshot = await ruleRef.get();
  if (!ruleSnapshot.exists) throw new ClassicBridgeError('classic_record_invalid', 400);
  if (dynamicToolId && initialSnapshot.data().toolId !== dynamicToolId) throw new ClassicBridgeError('classic_record_forbidden', 403);
  const rule = compileRule(ruleSnapshot.data(), doc, true, identity.sub, dynamicToolId);
  let amount = rule.update_price || 0;
  if (!doc.is_freemium && initialSnapshot.data().is_freemium) amount = rule.create_price || 0;
  if (doc.is_freemium) amount = rule.update_price || 0;
  const fields = { ...rule.x };
  if (amount > 0 && rule.subscription_expiry_date_update) {
    fields.subscription_expiry_date = rule.subscription_expiry_date_update;
    fields.subscription_type = rule.subscription_type;
    fields.subscription_renewed_on = timestamp;
  } else if (!doc.is_freemium && initialSnapshot.data().is_freemium && rule.subscription_expiry_date_create) {
    fields.subscription_expiry_date = rule.subscription_expiry_date_create;
    fields.subscription_type = rule.subscription_type;
    fields.subscription_renewed_on = timestamp;
  }
  return runExistingRecordOperation({ ...options, operationId, recordRef, initialSnapshot, fields, amount,
    reason: 'classic_record_update', payloadSha256: bodyDigest(rawBody) });
}


function canonicalCreationValue(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalCreationValue).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalCreationValue(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

function creationPayloadDigest(collection, docId, doc) {
  const data = { ...doc };
  // These are assigned by the server and cannot change the saved bank. The
  // signed ingress assertion still authenticates every original request byte.
  delete data.createdAt;
  delete data.updatedAt;
  return bodyDigest(Buffer.from(canonicalCreationValue({ collection, docId, doc: data })));
}

// Free Classic creation has no wallet or financial intent. Its own receipt and
// record are committed together so a retry cannot overwrite or duplicate a bank.
async function createFreeBankRecord(options) {
  const { db, identity, collection, dynamicToolId, docId, doc, compileRule, timestamp } = options;
  if (!isCutoverEnabled() || !identity || identity.classic_eligible !== true ||
      identity.cohort !== process.env.CLASSIC_MIGRATION_COHORT ||
      !isFreeBankCreation({ collection, dynamicToolId, docId, doc })) {
    throw new ClassicBridgeError('classic_creation_disabled', 403);
  }
  const operationId = `classic:bank-create:${identity.platform_user_id}:${requireOperationId(identity)}`;
  const recordRef = db.doc(`banks/${docId}`);
  const operationRef = db.doc(`classic_platform_creations/${bodyDigest(Buffer.from(operationId))}`);
  const mappingRef = db.doc(`classic_migration_users/${identity.sub}`);
  const ruleRef = db.doc('collection_rule/banks');
  const groupRef = db.doc(`access_groups/${docId}`);
  const receipt = {
    operationId, firebaseUid: identity.sub, platformUserId: identity.platform_user_id,
    cohort: identity.cohort, recordPath: recordRef.path, payloadSha256: creationPayloadDigest(collection, docId, doc),
    reason: 'classic_free_bank_create', amountMinor: 0,
  };
  return db.runTransaction(async (transaction) => {
    const [mapping, prior, record, ruleSnapshot, group] = await Promise.all([
      transaction.get(mappingRef), transaction.get(operationRef), transaction.get(recordRef),
      transaction.get(ruleRef), transaction.get(groupRef),
    ]);
    const member = mapping.exists && mapping.data();
    if (!member || member.enabled !== true || member.firebase_uid !== identity.sub ||
        member.platform_user_id !== identity.platform_user_id || member.cohort_id !== identity.cohort ||
        member.project_id !== 'paybulous' || !Number.isSafeInteger(member.session_version) || member.session_version < 0) {
      throw new ClassicBridgeError('classic_record_forbidden', 403);
    }
    if (prior.exists) {
      const previous = prior.data();
      if (!Object.keys(receipt).every((key) => previous[key] === receipt[key]) || previous.state !== 'record_committed') {
        throw new ClassicBridgeError('classic_operation_conflict', 409);
      }
      assertOwnedRecord(record, identity.sub);
      return { docId, totalFieldsUpdated: previous.totalFieldsUpdated, operationId, replayed: true };
    }
    if (record.exists || group.exists) throw new ClassicBridgeError('classic_record_exists', 409);
    if (!ruleSnapshot.exists || ruleSnapshot.data().allow_freemium !== true) {
      throw new ClassicBridgeError('classic_creation_disabled', 403);
    }
    // The original rule compiler validates bank fields. Managed identity and
    // free-plan fields are always assigned here, never accepted from form data.
    const rule = compileRule(ruleSnapshot.data(), { ...doc, authorId: 'uid', is_freemium: true, autoRenewSubscription: false }, false, identity.sub);
    const fields = { ...rule.x, authorId: identity.sub, is_freemium: true, autoRenewSubscription: false, createdAt: timestamp, updatedAt: timestamp };
    // A new free record must never carry paid renewal state supplied by a client.
    for (const key of ['subscription_expiry_date', 'subscription_renewed_on', 'subscription_balance_failed_on', 'client_chat_id']) delete fields[key];
    if (rule.chat_supported === true) {
      const adminKey = db.collection('classic_keys').doc().id;
      const clientId = db.collection('classic_keys').doc().id;
      transaction.create(groupRef, {
        id: docId, authorId: identity.sub, members: [adminKey, clientId], admins: [adminKey],
        balance: 0, doc_path: recordRef.path, created_at: timestamp,
      });
      fields.client_chat_id = clientId;
    }
    transaction.create(recordRef, fields);
    const totalFieldsUpdated = Object.keys(fields).length;
    transaction.create(operationRef, { ...receipt, state: 'record_committed', createdAt: timestamp, totalFieldsUpdated });
    return { docId, totalFieldsUpdated, operationId, replayed: false };
  });
}

async function renewExistingRecord(options) {
  assertWalletWritesAllowed();
  const { db, collection, docId, getNextRenewalDate, timestamp, cohort } = options;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(collection || '') || !/^[A-Za-z0-9_-]{1,128}$/.test(docId || '')) {
    throw new ClassicBridgeError('classic_record_invalid', 400);
  }
  const recordRef = db.doc(`${collection}/${docId}`);
  const initialSnapshot = await recordRef.get();
  if (!initialSnapshot.exists) throw new ClassicBridgeError('classic_record_missing', 404);
  const current = initialSnapshot.data();
  if (current.isInActive === true || current.autoRenewSubscription !== true) throw new ClassicBridgeError('classic_subscription_inactive', 403);
  const mapping = await db.doc(`classic_migration_users/${current.authorId}`).get();
  if (!mapping.exists || mapping.data().enabled !== true || mapping.data().cohort_id !== cohort ||
      mapping.data().firebase_uid !== current.authorId || mapping.data().project_id !== 'paybulous' ||
      !Number.isSafeInteger(mapping.data().session_version) || mapping.data().session_version < 0) throw new ClassicBridgeError('classic_record_forbidden', 403);
  const identity = { sub: current.authorId, platform_user_id: mapping.data().platform_user_id, cohort };
  const expiry = current.subscription_expiry_date;
  if (!expiry || !Number.isInteger(expiry.seconds) || !Number.isInteger(expiry.nanoseconds)) {
    throw new ClassicBridgeError('classic_subscription_invalid', 400);
  }
  if (expiry.toMillis() > Date.now()) return { docId, totalFieldsUpdated: 0, alreadyActive: true };
  const ruleSnapshot = await db.doc(`collection_rule/${collection}`).get();
  if (!ruleSnapshot.exists) throw new ClassicBridgeError('classic_record_invalid', 400);
  const renewal = getNextRenewalDate(current.subscription_type, ruleSnapshot.data());
  const payloadSha256 = bodyDigest(Buffer.from(JSON.stringify({ recordPath: recordRef.path, expires: [expiry.seconds, expiry.nanoseconds], subscriptionType: current.subscription_type })));
  const operationId = `classic:renew:${bodyDigest(Buffer.from(`${current.authorId}:${recordRef.path}:${expiry.seconds}:${expiry.nanoseconds}`))}`;
  return runExistingRecordOperation({ ...options, identity, operationId, recordRef, initialSnapshot,
    amount: renewal.createPrice, fields: {
      subscription_expiry_date: renewal.expiryTimestamp, subscription_type: renewal.subscriptionType,
      subscription_renewed_on: timestamp, last_updated: timestamp,
    }, reason: 'classic_subscription_renewal', payloadSha256 });
}

module.exports = { assertOwnedRecord, runExistingRecordOperation, updateExistingRecord, createFreeBankRecord, renewExistingRecord };
