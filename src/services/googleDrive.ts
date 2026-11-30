import { exportUserPayload, importUserPayload } from '../db';
import type { ExportDataPayload, ImportStats } from '../types';

const DRIVE_FOLDER_NAME = 'ScorpioExpenseTracker_Data';
const DATA_FILE_NAME = 'finance_data.json';

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
}

/**
 * Searches for a folder by name in user's Drive. If not found, creates it.
 */
async function getOrCreateFolder(accessToken: string, folderName: string): Promise<string> {
  const query = encodeURIComponent(`name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!searchRes.ok) {
    throw new Error(`Google Drive API error (${searchRes.status}): ${await searchRes.text()}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create folder
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder'
    })
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create Drive folder: ${await createRes.text()}`);
  }

  const createdFolder = await createRes.json();
  return createdFolder.id;
}

/**
 * Finds a file inside a parent folder
 */
async function findFileInFolder(accessToken: string, folderId: string, fileName: string): Promise<DriveFile | null> {
  const query = encodeURIComponent(`'${folderId}' in parents and name = '${fileName}' and trashed = false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType)`;

  const res = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) return null;
  const data = await res.json();
  return (data.files && data.files.length > 0) ? data.files[0] : null;
}

/**
 * Downloads JSON content from a Google Drive file
 */
async function downloadFileContent(accessToken: string, fileId: string): Promise<ExportDataPayload | null> {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Error downloading Drive file content:', err);
    return null;
  }
}

/**
 * Uploads (create or update) a file in Google Drive
 */
async function uploadFileContent(
  accessToken: string,
  folderId: string,
  fileName: string,
  content: string,
  existingFileId?: string
): Promise<string> {
  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    ...(existingFileId ? {} : { parents: [folderId] })
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    content +
    closeDelimiter;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const method = existingFileId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!res.ok) {
    throw new Error(`Drive upload failed: ${await res.text()}`);
  }

  const result = await res.json();
  return result.id;
}

/**
 * Performs full two-way synchronization between local Dexie DB and user's Google Drive
 */
export async function syncWithGoogleDrive(userEmail: string, accessToken: string): Promise<{
  syncedAt: string;
  folderId: string;
  fileId: string;
  importedStats: ImportStats;
}> {
  if (!userEmail || userEmail === 'guest') {
    throw new Error('Please sign in with your Gmail ID to sync with Google Drive.');
  }

  if (!accessToken) {
    throw new Error('Google Drive access token is missing. Please sign in again.');
  }

  // 1. Get or create root folder
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);

  // 2. Check for existing finance_data.json
  const existingFile = await findFileInFolder(accessToken, folderId, DATA_FILE_NAME);

  let importedStats: ImportStats = {
    newExpenses: 0,
    newBills: 0,
    newLoans: 0,
    newDeposits: 0,
    totalNew: 0,
    recentExpenses: []
  };

  // 3. If file exists in Drive, download and merge cloud data into local DB first
  if (existingFile) {
    const cloudPayload = await downloadFileContent(accessToken, existingFile.id);
    if (cloudPayload) {
      importedStats = await importUserPayload(userEmail, cloudPayload);
    }
  }

  // 4. Export fresh local state
  const localPayload = await exportUserPayload(userEmail);
  const jsonContent = JSON.stringify(localPayload, null, 2);

  // 5. Upload merged state back to Drive
  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    DATA_FILE_NAME,
    jsonContent,
    existingFile?.id
  );

  const syncedAt = new Date().toISOString();
  localStorage.setItem(`scorpio_last_synced_${userEmail}`, syncedAt);

  return {
    syncedAt,
    folderId,
    fileId,
    importedStats
  };
}
