const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand } = require('@aws-sdk/client-s3');

//const path = require('path');
//const dotenv = require('dotenv').config({ path: path.resolve(__dirname, './.env') })
//console.log("dotenv", dotenv)

const { defineString } = require('firebase-functions/params');

/*
const defineString = (k) => {
    return {value: () => process.env[k]}
}*/
const ENV_R2_S3_ACCESS_KEY_ID = defineString('ENV_R2_S3_ACCESS_KEY_ID');//{value: () => process.env.ENV_R2_S3_ACCESS_KEY_ID}// 
const ENV_R2_S3_SECRET_ACCESS_KEY = defineString('ENV_R2_S3_SECRET_ACCESS_KEY');//{value: () => process.env.ENV_R2_S3_SECRET_ACCESS_KEY}// 
const ENV_R2_S3_ENDPOINT = defineString('ENV_R2_S3_ENDPOINT');//{value: () => process.env.ENV_R2_S3_ENDPOINT}// 
const ENV_R2_BUCKET = defineString('ENV_R2_BUCKET');//{value: () => process.env.ENV_R2_BUCKET}// 
const ENV_R2_CUSTOM_DOMAIN = defineString('ENV_R2_CUSTOM_DOMAIN');//{value: () => process.env.ENV_R2_CUSTOM_DOMAIN}//


async function fileAlreadyExist(url) {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.ok;
  } catch (error) {
    return false;
  }
}

async function cloneR2Directory(sourceBucket, sourceDir, sourcePrefix, destinationBucket, filter) {
    if (!sourceDir.endsWith("/")) sourceDir += "/"; // Ensure it ends with /
  
    // Cloudflare R2-compatible S3 client
    const r2 = new S3Client({
      region: 'auto', // R2 uses 'auto' as region
      endpoint: ENV_R2_S3_ENDPOINT.value(),
      credentials: {
          accessKeyId: ENV_R2_S3_ACCESS_KEY_ID.value(),
          secretAccessKey: ENV_R2_S3_SECRET_ACCESS_KEY.value(),
      },
    });
  
      const listParams = {
        Bucket: sourceBucket,
        Prefix: sourcePrefix,
      };
  
    let continuationToken;
    do {
      const listResponse = await r2.send(
        new ListObjectsV2Command({
          ...listParams,
          ContinuationToken: continuationToken,
        })
      );
  
      if (!listResponse.Contents) break;
  
      for (const obj of listResponse.Contents) {
        const sourceKey = obj.Key;
        if(filter(sourceKey) == null) continue

        const relativeKey = sourceKey.slice(sourceDir.length);
        const destinationKey = `${sourceDir}${relativeKey}`;

        if(await fileAlreadyExist(`https://r2.frontbacked.com/${destinationKey}`)) {
          console.log(`Skipping https://r2.frontbacked.com/${destinationKey} because it already exist`);
          continue;
        }
  
        console.log(`Cloning: ${sourceKey} → ${destinationKey}`);
  
        // Get the object from source bucket
        const getObj = await r2.send(
          new GetObjectCommand({
            Bucket: sourceBucket,
            Key: sourceKey,
          })
        );
  
        // Read stream into buffer
        const body = await streamToBuffer(getObj.Body);
  
        // Upload to destination bucket
        await r2.send(
          new PutObjectCommand({
            Bucket: destinationBucket,
            Key: destinationKey,
            Body: body,
            ContentType: getObj.ContentType,
          })
        );
      }
  
      continuationToken = listResponse.IsTruncated
        ? listResponse.NextContinuationToken
        : null;
    } while (continuationToken);
}
  
// Helper to convert stream to buffer
async function streamToBuffer(stream) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        stream.on("data", (chunk) => chunks.push(chunk));
        stream.on("error", reject);
        stream.on("end", () => resolve(Buffer.concat(chunks)));
    });
}

/**
 * Clones a Firestore collection from one Firebase project to another.
 * @param {string} sourcePath - Path to source collection (e.g., "users")
 * @param {string} destinationPath - Path to destination collection
 * @param {(data: object, docId: string) => object | null} [transform] - Optional callback to transform or filter documents
 * @param {boolean} [copySubcollections=true] - Whether to recursively copy subcollections
 */
async function cloneFirestoreCollection(
    sourceServiceAccount, destinationServiceAccount,
    sourcePath,
    destinationPath,
    transform = null,
    copySubcollections = true
) {
    const sourceApp = initializeApp({ credential: cert(sourceServiceAccount) }, 'source');

    const sourceDb = getFirestore(sourceApp);

    const destinationApp = initializeApp({ credential: cert(destinationServiceAccount) }, 'destination');

    const destinationDb = getFirestore(destinationApp);

  const sourceCollectionRef = sourceDb.collection(sourcePath);
  const snapshot = await sourceCollectionRef.get();

  if (snapshot.empty) {
    console.log(`No documents found in "${sourcePath}"`);
    return;
  }

  const batch = destinationDb.batch();
  var commits = 0

  for (const doc of snapshot.docs) {
    let data = doc.data();
    const docId = doc.id;

    if (transform) {
      data = transform(data, docId);
      if (data === null || data === undefined) {
        console.log(`Skipped: ${sourcePath}/${docId}`);
        continue;
      }
    }

    const destDocRef = destinationDb.collection(destinationPath).doc(docId);

    batch.set(destDocRef, data)
    commits++;
    //await destDocRef.set(data);
    console.log(`Batch-Copied: ${sourcePath}/${docId} → ${destinationPath}/${docId}`);

    /*
    if (copySubcollections) {
      const subcollections = await doc.ref.listCollections();
      for (const sub of subcollections) {
        const subId = sub.id;
        const subSourcePath = `${sourcePath}/${docId}/${subId}`;
        const subDestinationPath = `${destinationPath}/${docId}/${subId}`;

        await cloneFirestoreCollectionWithSubcollections(
          subSourcePath,
          subDestinationPath,
          transform,
          copySubcollections
        );
      }
    }*/
  }

  if(commits > 0) {
    console.log(`Commited ${commits} commits.`);
    await batch.commit();
  }
}


module.exports = {
    cloneFirestoreCollection, cloneR2Directory
}