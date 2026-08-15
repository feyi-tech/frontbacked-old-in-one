const express = require('express');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const cors = require('cors');
require('dotenv').config();
//console.log(process.env)

const app = express();
app.use(cors());
app.use(express.json());

const bucketName = process.env.R2_BUCKET;

//const client = new S3Client(clientParams);
//const command = new GetObjectCommand(getObjectParams);
//const url = await getSignedUrl(client, command, { expiresIn: 3600 });

// Initialize S3 client for Cloudflare R2
const s3Client = new S3Client({
  region: 'auto', // R2 uses 'auto' as region
  endpoint: process.env.R2_S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_S3_SECRET_ACCESS_KEY,
  },
});

app.post('/get-presigned-url', async (req, res) => {
  const { id, fileName, fileType, dir } = req.body;

  // Validate the request origin
  const referer = req.headers.referer;
  if (!referer || !referer.startsWith('http://localhost:3000')) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const params = {
      Bucket: bucketName,
      Key: `${dir}${dir.endsWith("/")? "" : "/"}${fileName}`,
      ContentType: fileType,
      ACL: 'public-read', // Optional, adjust as needed for your use case
    };

    // Create the command to get the signed URL
    const command = new PutObjectCommand(params);
    
    // Generate the presigned URL
    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 }); // URL expires in 5 minutes

    res.json({ id, presignedUrl });
  } catch (error) {
    res.status(500).json({ error: 'Error generating presigned URL', details: error.message });
  }
});

app.post('/get-presigned-delete-url', async (req, res) => {
    const { fileName, dir } = req.body;
  
    const referer = req.headers.referer;
    if (!referer || !referer.startsWith('http://localhost:3000')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  
    try {
      const params = {
        Bucket: bucketName,
        Key: `${dir}${dir.endsWith("/") ? "" : "/"}${fileName}`,
      };
  
      const command = new DeleteObjectCommand(params);
      const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
  
      res.json({ presignedUrl });
    } catch (error) {
      res.status(500).json({ error: 'Error generating presigned URL', details: error.message });
    }
});

app.listen(3001, () => {
  console.log('Backend running on http://localhost:3001');
});