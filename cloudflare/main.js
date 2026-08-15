import axios from 'axios';

const uploadFilesToR2 = async (files, baseUrl) => {
  const uploadResults = files.map(async (fileObj) => {
    const { id, file, fileName, dir } = fileObj;

    try {
      // Request presigned URL from backend
      const response = await axios.post('https://server.softbaker.com/get-presigned-url', {
        id,
        fileName: fileName || file.name,
        fileType: file.type,
        dir,
      });

      const { presignedUrl } = response.data;

      console.log(`SigedUrl:${id} `, presignedUrl)
      // Upload file using presigned URL
      const uploadResponse = await axios.put(presignedUrl, file, {
        headers: {
          'Content-Type': file.type,
        },
      });

      if (uploadResponse.status === 200) {
        return { id, url: !baseUrl? presignedUrl.split('?')[0] : `${baseUrl}${baseUrl.endsWith("/")? "" : "/"}${dir}${dir.endsWith("/")? "" : "/"}${fileName}` }; // URL without query params
      } else {
        return { id, url: '', error: 'Upload failed' };
      }
    } catch (error) {
      return { id, url: '', error: error.message };
    }
  });

  return Promise.all(uploadResults);
};

function generateRandomId(length) {
  const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const charactersLength = characters.length;
  let randomId = '';

  for (let i = 0; i < length; i++) {
    randomId += characters.charAt(Math.floor(Math.random() * charactersLength));
  }

  return randomId;
}

function getNameExt(fileName) {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? parts.pop() : ''
  return { name: parts.join("."), ext };
}


document.addEventListener('DOMContentLoaded', () => {
  const fileInput = document.getElementById('fileInput');
  const uploadButton = document.getElementById('uploadButton');
  const resultsContainer = document.getElementById('results');

  uploadButton.addEventListener('click', async () => {
    const files = Array.from(fileInput.files).map((file, index) => ({
      id: `${index}-${file.name}`,
      file,
      fileName: `${generateRandomId(0)}-${getNameExt(file.name).name.toLowerCase()}.${getNameExt(file.name).ext}`,
      dir: "path/to/test"
    }));

    const uploadResults = await uploadFilesToR2(files, "http://r2.softbaker.com/");

    resultsContainer.innerHTML = ''; // Clear previous results

    uploadResults.forEach((result) => {
      const resultElement = document.createElement('div');
      if (result.error) {
        resultElement.textContent = `Error uploading ${result.id}: ${result.error}`;
      } else {
        resultElement.innerHTML = `Uploaded ${result.id} successfully. URL: <a href="${result.url}" target="_blank">${result.url}</a>`;
      }
      resultsContainer.appendChild(resultElement);
    });
  });
});