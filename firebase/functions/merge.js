const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

/**
 * Merges fields from docB into docA, only copying fields that don't exist in docA.
 * @param {object} serviceAccount - Firebase service account object
 * @param {string} docAPath - Firestore document path to merge into (e.g., "users/123")
 * @param {string} docBPath - Firestore document path to merge from (e.g., "templates/abc")
 */
async function mergeDocs(serviceAccount, docAPath, docBPath) {
  // Use a consistent app name to prevent re-initialization
  const appName = 'merge-docs-app';
  const alreadyInitialized = getApps().some(app => app.name === appName);
  const app = alreadyInitialized
    ? getApps().find(app => app.name === appName)
    : initializeApp({ credential: cert(serviceAccount) }, appName);

  const db = getFirestore(app);

  const docARef = db.doc(docAPath);
  const docBRef = db.doc(docBPath);

  const [docASnap, docBSnap] = await Promise.all([docARef.get(), docBRef.get()]);

  if (!docBSnap.exists) {
    throw new Error(`Source docB does not exist at path: ${docBPath}`);
  }

  const dataA = docASnap.exists ? docASnap.data() : {};
  const dataB = docBSnap.data();

  const mergedData = {};

  for (const key in dataB) {
    if (!(key in dataA)) {
      mergedData[key] = dataB[key];
    }
  }

  if (Object.keys(mergedData).length > 0) {
    await docARef.update(mergedData);
    console.log(`Merged fields from ${docBPath} into ${docAPath}`);
  } else {
    console.log(`No new fields to merge from ${docBPath} into ${docAPath}`);
  }
}

module.exports = {
  mergeDocs
};
