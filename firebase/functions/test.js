
const { mergeDocs } = require("./merge");
const serviceAccount = require("./serviceAccountKey.json");

/*
mergeDocs(serviceAccount, "other_tools/0QZLQQKVTRV3Q6SFAIEA", "collection_rule/shipments")
.then(r => {
    console.log("rez:", r)
})
.catch(e => {
    console.error(e)
})*/