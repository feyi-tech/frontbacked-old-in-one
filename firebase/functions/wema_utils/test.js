
const { checkAlatDeposits } = require(".")
const getAlatHistory = require("./get_history")
const loginToAlat = require("./login")
const refreshAlatToken = require("./refresh_token")
const { writeFileSync } = require("fs")

const refresh = ({ token, customerId, username }) => {
    setTimeout(async () => {
        refreshResult = await refreshAlatToken({ token, customerId, username })
        console.log("refreshResult: ", refreshResult)
        refresh({ token, customerId, username })
    }, 5000)
}

const checkDescendingtranIds = (transactions) => {
  for (let i = 0; i < transactions.length - 1; i++) {
    const currentId = Number(transactions[i].tranId.slice(1));
    const nextId = Number(transactions[i + 1].tranId.slice(1));

    if (currentId <= nextId) {
        console.log("false at: ", i, i+1, currentId, nextId)
      return false;
    }
  }
  return true;
};

const getTx = async ({ token }) => {
    txResult = await getAlatHistory({
        token: token,
        accountNumber: "0124286591",
        from: '2025-06-15',
        to: '2025-06-16',
        page: 1,
        pageSize: 100,
        transactionOperation: 3,
        currencyCode: 'NGN'
    })
    console.log("txResult: ", txResult, (txResult.data || []).length)
    if(txResult && txResult.data) {
        writeFileSync("./tx.json", JSON.stringify(txResult.data, null, "\t"))
        console.log("isDescending: ", checkDescendingtranIds(txResult.data))
    }
}

const run = async () => {
    try {
        loginToAlat({username: "", password: ""})
        result = await loginToAlat({username: "", password: ""})
        console.log("loginToAlat.rez.token: ", result.token)
        console.log("loginToAlat.rez.customerId: ", result.customerId)
        console.log("loginToAlat.rez.username: ", result.userName)

        getTx({token: result.token})


    } catch (e) {
        console.log("loginToAlat.error: ", e.message)
    }
}

const serviceAccount = require("../serviceAccountKey.json");
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const admin = require('firebase-admin');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

checkAlatDeposits(admin)
//run()