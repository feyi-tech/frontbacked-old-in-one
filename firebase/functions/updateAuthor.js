const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');


const sa = {
}

async function update(
    sourceServiceAccount
) {
    const sourceApp = initializeApp({ credential: cert(sourceServiceAccount) }, 'source');

    const sourceDb = getFirestore(sourceApp);

    const sourcePath = "other_tools"
  const sourceCollectionRef = sourceDb.collection(sourcePath);
  const snapshot = await sourceCollectionRef.get();

  if (snapshot.empty) {
    console.log(`No documents found in "${sourcePath}"`);
    return;
  }

  const batchWriter = sourceDb.batch();
  for (const doc of snapshot.docs) {
    let data = doc.data();

    const prevAuthor = data.authorId;

    data.authorId = "aoA3dBRQfvVbGztZorPw8t1zr2q2"
    batchWriter.set(doc.ref, data);
    console.log(`BatchWriter => Updated AuthorId from: ${prevAuthor} to ${data.authorId}`);
  }
  await batchWriter.commit();
  console.log("Comitted BatchWrite")
}
  
update(
    sa
).then(r => {
    console.log("updated!", r)
})
.catch(e => {
    console.error("update.error:", e?.message)
})
  
