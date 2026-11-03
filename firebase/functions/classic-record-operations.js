'use strict';

const {
  ClassicBridgeError, bodyDigest, intentReference, sameIntent, validateIntent,
  requestWallet, resolveIntent, toMinorUnits, requireOperationId,
  assertWalletWritesAllowed,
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
      // update(), rather than merge-set(), cannot create a missing document.
      transaction.update(recordRef, { ...fields, authorId: currentRecord.data().authorId });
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

module.exports = { assertOwnedRecord, runExistingRecordOperation, updateExistingRecord, renewExistingRecord };
