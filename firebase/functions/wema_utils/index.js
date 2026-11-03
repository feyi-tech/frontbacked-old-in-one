/*
const path = require('path');
const dotenv = require('dotenv').config({ path: path.resolve(__dirname, '../.env') })
console.log("dotenv", dotenv)
*/

const { defineString } = require('firebase-functions/params');
const loginToAlat = require('./login');
const getAlatHistory = require('./get_history');
const { FieldValue } = require('firebase-admin/firestore');
const classicBridge = require('../classic-platform-bridge');

/*
const defineString = (k) => {
    return {value: () => process.env[k]}
}*/

const ENV_ALAT_USERNAME = defineString('ENV_ALAT_USERNAME');//{value: () => process.env.ENV_ALAT_USERNAME}//
const ENV_ALAT_PASS = defineString('ENV_ALAT_PASS');//{value: () => process.env.ENV_ALAT_PASS}//
const ENV_ALAT_ACC_NUMBER = defineString('ENV_ALAT_ACC_NUMBER');//{value: () => process.env.ENV_ALAT_ACC_NUMBER}//

const formatDate = (date) => date.toISOString().split('T')[0]; // returns YYYY-MM-DD

function getUnprocessedTransactions(transactions, targetTranId) {
  const index = transactions.findIndex(tx => tx.tranId === targetTranId);
  if (index === -1) {
    // If tranId not found, return entire list (nothing processed yet)
    return transactions;
  }
  return transactions.slice(0, index); // slice is efficient and non-mutating
}

function isMultipleOfExluded(num) {
  return (num % 1000 === 0 || num % 500 === 0);
}

async function checkAlatDeposits(admin) {
    classicBridge.assertWalletWritesAllowed();
    if (classicBridge.isCutoverEnabled()) {
        throw new Error('Legacy bank reconciliation is disabled after the platform wallet cutover.');
    }
    const db = admin.firestore();
    const cacheDocRef = db.doc("cache/alat_info");
    try {
        const cacheDocSnap = await cacheDocRef.get();

        if (cacheDocSnap.exists && cacheDocSnap.data().processing) return;
        
        // Update latest processed tranId
        await cacheDocRef.set({
            processing: true,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        const lastTxId = cacheDocSnap.exists? cacheDocSnap.data().lastTxId : undefined

        const loginResult = await loginToAlat({username: ENV_ALAT_USERNAME.value(), password: ENV_ALAT_PASS.value()})

        const today = new Date();
        const yesterday = new Date();
        
        today.setDate(today.getDate() + 180);// Set to 180 days ahead
        yesterday.setDate(yesterday.getDate() - 5);// Set to 5 days back

        const from = formatDate(yesterday);
        const to = formatDate(today);

        const txHistory = await getAlatHistory({
          token: loginResult.token,
          accountNumber: ENV_ALAT_ACC_NUMBER.value(),
          from: from,
          to: to,
          page: 1,
          pageSize: 500,
          transactionOperation: 3,
          currencyCode: 'NGN'
        })

        console.log("from: ", from, " | to: ", to)
        
        var commits = 0;

        if(txHistory && txHistory.data) {
            //writeFileSync("./tx2.json", JSON.stringify(txHistory.data, null, "\t"))

            const latestTxId = txHistory.data[0].tranId

            console.log("LatestTxId:", latestTxId)
            
            if(lastTxId === latestTxId) {
                //This means no new transaction to process
                // Update latest processed tranId
                await cacheDocRef.set({
                    processing: false,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
                return
            }

            const unprocessed = getUnprocessedTransactions(txHistory.data, lastTxId || "")

            //console.log("unprocessed:", unprocessed, txHistory.data.length, unprocessed.length)

            // Run updates atomically
            const batch = db.batch();

            for (const tx of unprocessed) {
                const amount = Number(tx.amount);
                if (isNaN(amount) || amount < 1000 || isMultipleOfExluded(amount)) continue;

                const pendingMatch = await db
                    .collection("pending_alat")
                    .where("status", "==", 0)
                    .where("payment_amount", "==", amount)
                    .where("expiry", ">", new Date())
                    .limit(1)
                    .get();

                if (!pendingMatch.empty) {

                    const matchDoc = pendingMatch.docs[0];
                    const docId = matchDoc.id;
                    const matchDocData = matchDoc.data();
                    const uid = matchDocData.uid;

                    const walletDocRef = db.collection('wallets').doc(uid);
                    const statsDocRef = admin.firestore().doc(`admin/stats`);
                      
                    const balanceDocSnapshot = await walletDocRef.get();

                    // Update pending_alat status to 1
                    batch.update(db.collection("pending_alat").doc(docId), {
                        payment_info: { ...tx },
                        transactionDate: tx.transactionDate,
                        status: 1,
                        matchedAt: admin.firestore.FieldValue.serverTimestamp(),
                        matchedTranId: tx.tranId
                    });

                    // Create paystack_transactions doc
                    batch.set(db.collection("paystack_transactions").doc(docId), {
                        uid,
                        payment_reference: docId,
                        amount: tx.amount,
                        original_amount: matchDocData.original_amount,
                        currency: matchDocData.currency,
                        confirmation_state: 2,
                        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                        createdAt: admin.firestore.FieldValue.serverTimestamp(),
                        createdState: 2,
                        
                        tranId: tx.tranId,
                        transactionDate: tx.transactionDate,
                        channel: "alat",
                        source: "alat_script",
                        createdAt: admin.firestore.FieldValue.serverTimestamp()
                    });

                    const walletUpdateData = {
                        usd_balance: FieldValue.increment(tx.amount),
                        deposit_counts: FieldValue.increment(1),
                        last_updated: FieldValue.serverTimestamp()
                    }
                    
                    var statsData = {
                        users_usd_balance: FieldValue.increment(tx.amount),
                        users_deposit_counts: FieldValue.increment(1),
                        update_counts: FieldValue.increment(1),
                        last_updated: FieldValue.serverTimestamp()
                    }
                    
                    if(!balanceDocSnapshot.exists) {
                        statsData["total_paying_users"] = FieldValue.increment(1)
                        statsData["lastest_paying_user"] = uid
                    }
                    
                    batch.set(walletDocRef, walletUpdateData, { merge: true });
                    batch.set(statsDocRef, statsData, { merge: true });

                    commits++;

                    console.log(`Matched and processed transaction with amount ₦${amount} - tranId: ${tx.tranId}`);
                }
            }

            if(commits > 0) await batch.commit();

            console.log("Updated lastTxId in cache to:", latestTxId);

            // Update latest processed tranId
            await cacheDocRef.set({
                lastTxId: latestTxId,
                processing: false,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });

        } else {
            
            await cacheDocRef.set({
                processing: false,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }

        

        return commits
        
    } catch (error) {
        console.log("error", error?.mesage)
        // Update latest processed tranId
        await cacheDocRef.set({
            processing: false,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        throw error;
    }
}

module.exports = {
    checkAlatDeposits
}
