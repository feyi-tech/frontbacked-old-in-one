
const { default: axios } = require("axios")
const classicBridge = require('./classic-platform-bridge');
/*
"amount" : 1000,
"description": "",
"currency": "NGN",
"customer": {
    "name": "Elijah Adegoke",
    "email": "jinminetics@gmail.com"
},
"feeBearer": "business",
"defaultPaymentMethod": "bank_transfer",
"paymentMethods": [
    "bank_transfer",
    "card"
]*/
const generateFincraCheckoutLink = async (sk, pk, bizId, {
    amount, currency, description, customer,
    defaultPaymentMethod, paymentMethods, redirectUrl
}) => {
    classicBridge.assertWalletWritesAllowed();
    if (classicBridge.isCutoverEnabled()) throw new Error('Use the platform wallet for new checkout requests.');
    const body = {
        amount,
        currency,
        customer,
        feeBearer: "business",
        redirectUrl: redirectUrl || "https://goalcards.com"
    }

    if(defaultPaymentMethod) body.defaultPaymentMethod = defaultPaymentMethod;
    if(description) body.description = description;
    if(paymentMethods) body.paymentMethods = paymentMethods;
    

    return new Promise((resolve, reject) => {
        axios.post("https://api.fincra.com/checkout/payments", body, {
            headers: { 
                "Content-Type": "application/json",
                "api-key": sk,
                "x-pub-key": pk,
                "x-business-id": bizId
            }
        })
        .then(result => {
            if(result.data?.data?.link) {
                resolve(result.data.data)

            } else {
                const e = new Error("Failed to initialize payment link");
                e.errorData = result;
                throw e;
            }
        })
        .catch(error => {
            reject(error)
        })
    })
}

/*
(async () => {
    try {
        const result = await generateFincraCheckoutLink({
            "amount": 1000,
            "description": "",
            "currency": "NGN",
            "customer": {
                "name": "",
                "email": ""
            },
            "feeBearer": "business",
            "defaultPaymentMethod": "bank_transfer",
            "paymentMethods": [
                "bank_transfer",
                "card"
            ],
            redirectUrl: ""
        })
        console.log("result:", result)

    } catch(e) {
        console.log("error:", JSON.stringify(e?.errorData?.data || {}))
    }

    
})()*/
module.exports = {
    generateFincraCheckoutLink
}
