const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { cwd } = require('process');

const TEMP_FILE = path.join(cwd(), 'firestore.indexes.json');

const copyFirestoreIndexes = (sourceProjectId, targetProjectId) => {
  try {
    console.log(`🔄 Exporting Firestore indexes from ${sourceProjectId}...`);
    execSync(`firebase firestore:indexes --project=${sourceProjectId} > ${TEMP_FILE}`, {
      stdio: 'inherit',
    });

    console.log(`📄 Reading index config from ${TEMP_FILE}...`);
    const fileContent = fs.readFileSync(TEMP_FILE, 'utf8');

    // Firebase CLI includes CLI prompts and descriptions, so we must extract the JSON part
    const match = fileContent.match(/({[\s\S]*})/);
    if (!match) throw new Error('Failed to parse exported indexes.');

    const indexesJson = match[1];
    fs.writeFileSync(TEMP_FILE, indexesJson); // overwrite with clean JSON

    console.log(`📥 Importing indexes into ${targetProjectId}...`);
    execSync(`firebase deploy --only firestore:indexes --project=${targetProjectId}`, {
      stdio: 'inherit',
    });

    console.log('✅ Indexes copied successfully!');
  } catch (err) {
    console.error('❌ Error copying indexes:', err);
  } finally {
    if (fs.existsSync(TEMP_FILE)) {
      fs.unlinkSync(TEMP_FILE);
    }
  }
};

// Usage
copyFirestoreIndexes('paybulous', 'paybulous');