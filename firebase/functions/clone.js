const { cloneFirestoreCollection, cloneR2Directory } = require("./migrator.js");

const sa = {
}

const da = {
}

// Optionally transform documents before saving them
function transformUser(doc, docId) {
    if([
        "0QZLQQKVTRV3Q6SFAIEA", 
        "5vCsgJJVsFYhV4dZYQdI",
        "ED4rMQuWagpUHndSk1HW",
        "U8SL1BvlIb1nxj4JNCNX",
        "XFXW1s8LlhiJnZKPbdWX",
        "tDYsSHDnF58hFCf3nUTk",
        "PE2U7P6L77EALVDK69OE"
    ].includes(docId)) return null
    // Example: remove private field and add a migrated flag
    const { templates_url, siteLogoUrl, ...rest } = doc;
    const update = {
      ...rest
    };
    if(templates_url) {
        update.templates_url = templates_url.replace("https://r2.softbaker.com", "")
        if(!["0QZLQQKVTRV3Q6SFAIEA"].includes(docId)) {
            update.isHidden = true
        }
    }
    if(siteLogoUrl) {
        update.siteLogoUrl = siteLogoUrl.replace("https://r2.softbaker.com", "")
    }
    update.authorId = "f6dcBr3nBJQNLeRwN1ZeHYTZqGC2"
    update.youtube = null
    update.mobileVideoUrl = null
    update.desktopVideoUrl = null

    return update
}

cloneFirestoreCollection(
    sa, da,
    'other_tools',
    'other_tools',
    transformUser,
    true
)
.then(r => {
    console.log("Done", r)
})
.catch(e => {
    console.log("Error:", e?.message)
})


const filter = (key) => {
    if(key.includes("templates-awsuv5ba")) return null
    return key
}
/*
cloneR2Directory(
    "softbaker",
    "templates",
    "templates/templates-",
    "hackbaker",
    filter
)
.then(r => {
    console.log("Done", r)
})
.catch(e => {
    console.log("Error:", e?.message)
})*/
  
/*

https://us-central1-paybulous.cloudfunctions.net/api/clone_r2?s=softbaker&d=hackbaker&f=templates&p=templates/templates-awsuv5ba-hwd7x6ou

https://us-central1-paybulous.cloudfunctions.net/api/clone_r2?s=softbaker&d=hackbaker&p=templates/tool-&f=templates

*/