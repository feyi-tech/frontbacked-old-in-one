import axios from 'axios';
import { User } from 'firebase/auth';
import { FIREBASE_FUNCTION_API_BASE_URL, R2_DOMAIN } from '../constants';
import { nullOrEmpty } from './f';

// Define interfaces for file object and upload result
export interface FileObject {
  id: string;
  file: File;
  dir?: string;
  fileName?: string;
  onFileName?: (nameOnly: string, ext: string) => string
}

export interface UploadResult {
  id: string;
  url: string;
  error?: string;
}

// Helper function to extract name and extension from file name
export function getNameExt(fileName: string): { name: string, ext: string } {
    const parts = fileName.split('.');
    const ext = parts.length > 1 ? parts.pop() || '' : '';
    return { name: parts.join('.'), ext };
}

/**
 * Sleeps for a specified number of milliseconds.
 * @param ms - The number of milliseconds to sleep.
 * @returns A promise that resolves after the specified time.
 */
export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Function to upload files to R2
export const uploadFilesToR2 = async (user: User | string, files: FileObject[], baseUrl: string, sleepMilli = 0): Promise<UploadResult[]> => {
  const uploadResults: UploadResult[] = [];

  for (const fileObj of files) {
    const { id, file, fileName, dir, onFileName } = fileObj;
    if(!file) {
      uploadResults.push({ id, url: '', });
      continue
    }
    const { name, ext } = getNameExt(file.name);
    const nameOfFile = onFileName ? onFileName(name, ext) : fileName || file.name;

    try {
      // Request presigned URL from backend
      let response
      if(typeof user === "string") {
        response = await axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/get-presigned-url-for-link-auth`, {
          access_id: user,
          id,
          fileName: nameOfFile,
          fileType: file.type,
          dir,
        });

      } else {
        const authToken = await user.getIdToken();
        response = await axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/get-presigned-url`, {
          id,
          fileName: nameOfFile,
          fileType: file.type,
          dir,
        }, {
          headers: {
            Authorization: authToken
          },
        });
      }

      const { presignedUrl } = response.data;

      console.log("imagesUploadResults.presignedUrl", presignedUrl)

      // Upload file to presigned URL
      const uploadResponse = await axios.put(presignedUrl, file, {
        headers: {
          'Content-Type': file.type,
        },
      });

      if (uploadResponse.status === 200) {
        const formattedUrl = !baseUrl
          ? presignedUrl.split('?')[0]
          : `${baseUrl}${baseUrl.endsWith("/") ? "" : "/"}${dir || ""}${(dir || "").endsWith("/") ? "" : "/"}${nameOfFile}`;

        uploadResults.push({ id, url: formattedUrl });
      } else {
        uploadResults.push({ id, url: '', error: 'Upload failed' });
      }
    } catch (error: any) {
      //console.log("parsedSvg: error", id, error)
      uploadResults.push({ id, url: '', error: error.message });
    }

    // Sleep before the next request
    await sleep(sleepMilli);
  }

  return uploadResults;
};

export const uploadWithRetry = async (
  user: User | string, 
  files: FileObject[], 
  uploadedResults: UploadResult[], retryOnce: boolean,
  onStatus?: (message: string, id?: string, isUploadError?: boolean) => void
): Promise<UploadResult[]> => {
  const results = await uploadFilesToR2(user, files, `https://${R2_DOMAIN}/`)
  const uploadedR = [...uploadedResults]
  const uploadedIdList: string[] = []
  const failedResults: UploadResult[] = []
  const failedList: FileObject[] = []
  results.forEach((upload) => {
      if(!nullOrEmpty(upload.error)) {
          if(onStatus) onStatus(`Failed to upload file with error, ${upload.error || ""}. Would be retried later.`, upload.id, true)
          failedResults.push(upload)

      } else {
          uploadedR.push(upload)
          uploadedIdList.push(upload.id)
      }
  })

  files.forEach((file) => {
      if(!uploadedIdList.includes(file.id)) {
          failedList.push(file)
      }
  })

  if(failedList.length > 0) {
      if(retryOnce) {
          if(onStatus) onStatus(`Failed files upload retry stopped for ${failedList.length} files.`)
          return [...uploadedR, ...failedResults];
      }

      if(onStatus) onStatus(`Sleeping for 5 seconds to retry ${failedList.length} failed file uploads. Make sure you're connected to the internet....`)
      await sleep(5000)
      if(onStatus) onStatus(`Resuming program to retry the ${failedList.length} failed file uploads. Make sure you're connected to the internet...`)
      return uploadWithRetry(user, failedList, uploadedR, failedList.length == files.length, onStatus)

  } else {
      return uploadedR
  }
}