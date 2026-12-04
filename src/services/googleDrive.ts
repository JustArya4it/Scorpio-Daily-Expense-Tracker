import { exportUserPayload, importUserPayload } from '../db';
import { loadBudgetConfig } from '../utils/budget';
import {
  buildPrivacySafeFamilySummary,
  loadFamilyConfig,
  saveFamilyConfig
} from '../utils/familySharing';
import type {
  BudgetConfig,
  ExpenseRecord,
  ExportDataPayload,
  FamilyMemberConnection,
  FamilyMessage,
  FamilyPermissionRequest,
  FamilySummaryData,
  GrantedFamilyShare,
  ImportStats,
  RemoteGameSession,
  VideoCallSignal
} from '../types';

const DRIVE_FOLDER_NAME = 'ScorpioExpenseTracker_Data';
const DATA_FILE_NAME = 'finance_data.json';
const FAMILY_SUMMARY_FILE_NAME = 'scorpio_family_summary.json';
const FAMILY_REQUEST_FILE_NAME = 'scorpio_permission_requests.json';
const FAMILY_MESSAGES_FILE_NAME = 'scorpio_family_messages.json';
const FAMILY_CALL_SIGNAL_FILE_NAME = 'scorpio_video_call.json';
const FAMILY_GAMES_FILE_NAME = 'scorpio_game_sessions.json';

interface DriveOwner {
  emailAddress?: string;
  photoLink?: string;
  displayName?: string;
}

function normalizeDrivePhotoLink(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  return undefined;
}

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
export async function syncWithGoogleDrive(
  userEmail: string,
  accessToken: string,
  userName?: string
): Promise<{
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

  // 6. Auto-refresh shared family summary file if user has active agreed shares
  //    and publish pending permission requests so family members see the Agree/Deny popup
  try {
    const familyCfg = loadFamilyConfig(userEmail);
    const activeShares = familyCfg.grantedShares.filter(s => s.agreed);
    let updatedCfg = { ...familyCfg };
    let changed = false;

    if (activeShares.length > 0) {
      const budgetCfg = loadBudgetConfig(userEmail);
      const published = await publishFamilySummaryToDrive(
        userEmail,
        userName || userEmail,
        accessToken,
        localPayload.expenses,
        budgetCfg,
        familyCfg.grantedShares
      );
      updatedCfg = {
        ...updatedCfg,
        summaryFileId: published.fileId,
        grantedShares: published.updatedShares
      };
      changed = true;
    }

    const pendingConns = familyCfg.connections.filter(c => c.status === 'pending');
    if (pendingConns.length > 0) {
      const reqFileId = await publishFamilyPermissionRequestsToDrive(
        userEmail,
        userName || userEmail,
        accessToken,
        pendingConns
      );
      updatedCfg = { ...updatedCfg, requestFileId: reqFileId };
      changed = true;
    }

    if (changed) {
      saveFamilyConfig(userEmail, updatedCfg);
    }
  } catch (famErr) {
    console.warn('Non-blocking family summary refresh warning:', famErr);
  }

  return {
    syncedAt,
    folderId,
    fileId,
    importedStats
  };
}

/**
 * Publishes privacy-safe family expense summary to Google Drive and grants reader permissions
 * to each agreed family/friend email.
 */
export async function publishFamilySummaryToDrive(
  ownerEmail: string,
  ownerName: string,
  accessToken: string,
  expenses: ExpenseRecord[],
  budgetConfig: BudgetConfig | null,
  grantedShares: GrantedFamilyShare[],
  ownerPicture?: string
): Promise<{
  fileId: string;
  summary: FamilySummaryData;
  updatedShares: GrantedFamilyShare[];
}> {
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
  const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_SUMMARY_FILE_NAME);

  const summary = buildPrivacySafeFamilySummary(
    ownerEmail,
    ownerName,
    expenses,
    budgetConfig,
    grantedShares,
    ownerPicture
  );

  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    FAMILY_SUMMARY_FILE_NAME,
    JSON.stringify(summary, null, 2),
    existingFile?.id
  );

  // Grant reader Drive permission for any newly added agreed shares
  const updatedShares: GrantedFamilyShare[] = [];
  for (const share of grantedShares) {
    if (!share.agreed || share.permissionId) {
      updatedShares.push(share);
      continue;
    }

    try {
      let permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'user',
            emailAddress: share.viewerEmail
          })
        }
      );

      if (!permRes.ok && permRes.status === 400) {
        permRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}/permissions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              role: 'reader',
              type: 'user',
              emailAddress: share.viewerEmail
            })
          }
        );
      }

      if (permRes.ok) {
        const permJson = await permRes.json();
        updatedShares.push({ ...share, permissionId: permJson.id });
      } else {
        console.warn('Could not attach Drive permission for', share.viewerEmail, await permRes.text());
        updatedShares.push(share);
      }
    } catch (err) {
      console.warn('Permission grant error for', share.viewerEmail, err);
      updatedShares.push(share);
    }
  }

  return { fileId, summary, updatedShares };
}

/**
 * Revokes an individual viewer's Google Drive permission (looks up by permissionId or email)
 */
export async function revokeFamilySharePermissionOnDrive(
  accessToken: string,
  fileId?: string,
  permissionId?: string,
  viewerEmail?: string
): Promise<void> {
  try {
    let targetFileId = fileId;
    if (!targetFileId) {
      const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
      const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_SUMMARY_FILE_NAME);
      targetFileId = existingFile?.id;
    }
    if (!targetFileId) return;

    let targetPermId = permissionId;
    if (!targetPermId && viewerEmail) {
      const permsRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${targetFileId}/permissions?fields=permissions(id,emailAddress)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (permsRes.ok) {
        const permsData = await permsRes.json();
        const norm = viewerEmail.toLowerCase().trim();
        const found = (permsData.permissions || []).find(
          (p: any) => (p.emailAddress || '').toLowerCase().trim() === norm
        );
        targetPermId = found?.id;
      }
    }

    if (targetPermId) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${targetFileId}/permissions/${targetPermId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` }
      });
    }
  } catch (err) {
    console.warn('Drive permission revoke warning:', err);
  }
}

/**
 * Fetches shared family summary files from Google Drive (requires drive.readonly scope)
 */
export async function fetchSharedFamilySummariesFromDrive(
  accessToken: string,
  viewerEmail: string,
  existingConnections: FamilyMemberConnection[]
): Promise<{
  connections: FamilyMemberConnection[];
  matchedCount: number;
  revokedCount: number;
  unmatchedSharedFiles: FamilySummaryData[];
}> {
  const query = encodeURIComponent(`sharedWithMe = true and name = '${FAMILY_SUMMARY_FILE_NAME}' and trashed = false`);
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,owners(emailAddress,photoLink,displayName))&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let listRes: Response;
  try {
    listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (listRes.status === 401 || listRes.status === 403) {
    throw new Error(`DRIVE_AUTH_${listRes.status}: Re-authorization needed to read shared Drive files.`);
  }

  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Google Drive read failed (${listRes.status}): ${errText}`);
  }

  const listData = await listRes.json();
  const files: { id: string; name: string; modifiedTime?: string; owners?: DriveOwner[] }[] = listData.files || [];

  const normalizedViewer = viewerEmail.toLowerCase().trim();
  const summaryByOwner = new Map<string, { fileId: string; summary: FamilySummaryData; ownerPicture?: string }>();

  for (const file of files) {
    try {
      const fileRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!fileRes.ok) continue;
      const summary = (await fileRes.json()) as FamilySummaryData;
      if (!summary || summary.agreed !== true || !summary.ownerEmail) continue;

      const authorizedList = (summary.authorizedEmails || []).map(e => e.toLowerCase().trim());
      if (authorizedList.length > 0 && !authorizedList.includes(normalizedViewer)) {
        continue;
      }

      const driveOwnerPhoto = normalizeDrivePhotoLink(file.owners?.[0]?.photoLink);
      const resolvedPicture = normalizeDrivePhotoLink(summary.ownerPicture) || driveOwnerPhoto;
      const hydratedSummary: FamilySummaryData = resolvedPicture
        ? { ...summary, ownerPicture: resolvedPicture }
        : summary;

      summaryByOwner.set(summary.ownerEmail.toLowerCase().trim(), {
        fileId: file.id,
        summary: hydratedSummary,
        ownerPicture: resolvedPicture
      });
    } catch (err) {
      console.warn('Failed reading shared summary file:', file.id, err);
    }
  }

  const nowIso = new Date().toISOString();
  let matchedCount = 0;
  let revokedCount = 0;
  const matchedOwners = new Set<string>();

  const updatedConnections = existingConnections.map(conn => {
    const key = conn.email.toLowerCase().trim();
    const match = summaryByOwner.get(key);
    if (match) {
      matchedCount++;
      matchedOwners.add(key);
      return {
        ...conn,
        picture: match.ownerPicture || conn.picture,
        status: 'active' as const,
        source: 'drive' as const,
        driveFileId: match.fileId,
        lastFetchedAt: nowIso,
        summary: match.summary
      };
    }

    // If previously active (and not solely an offline Share Code snapshot),
    // missing or unconsented file on Drive means permission was revoked -> hide data immediately.
    if (conn.status === 'active' && conn.source !== 'code') {
      revokedCount++;
      return {
        ...conn,
        status: 'revoked' as const,
        driveFileId: undefined,
        lastFetchedAt: undefined,
        summary: undefined
      };
    }

    return conn;
  });

  const unmatchedSharedFiles: FamilySummaryData[] = [];
  for (const [ownerKey, val] of summaryByOwner.entries()) {
    if (!matchedOwners.has(ownerKey)) {
      unmatchedSharedFiles.push(val.summary);
    }
  }

  return {
    connections: updatedConnections,
    matchedCount,
    revokedCount,
    unmatchedSharedFiles
  };
}

/**
 * Publishes pending family permission requests to the requester's Google Drive and grants
 * reader access to each target family member's Gmail so their app can show an Agree/Deny popup.
 */
export async function publishFamilyPermissionRequestsToDrive(
  requesterEmail: string,
  requesterName: string,
  accessToken: string,
  pendingConnections: FamilyMemberConnection[],
  requesterPicture?: string
): Promise<string> {
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
  const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_REQUEST_FILE_NAME);
  const cleanPhoto = normalizeDrivePhotoLink(requesterPicture);

  const payload = {
    version: '1.0',
    requesterEmail: requesterEmail.toLowerCase().trim(),
    requesterName: requesterName || requesterEmail,
    ...(cleanPhoto ? { requesterPicture: cleanPhoto } : {}),
    updatedAt: new Date().toISOString(),
    requests: pendingConnections
      .filter(c => c.status === 'pending')
      .map(c => ({
        id: c.id,
        requesterEmail: requesterEmail.toLowerCase().trim(),
        requesterName: requesterName || requesterEmail,
        ...(cleanPhoto ? { requesterPicture: cleanPhoto } : {}),
        targetEmail: c.email.toLowerCase().trim(),
        relationship: c.relationship,
        requestedAt: c.addedAt
      }))
  };

  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    FAMILY_REQUEST_FILE_NAME,
    JSON.stringify(payload, null, 2),
    existingFile?.id
  );

  // Fetch existing permissions once so we don't duplicate grants
  const existingPermEmails = new Set<string>();
  try {
    const permsRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?fields=permissions(id,emailAddress)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (permsRes.ok) {
      const permsData = await permsRes.json();
      for (const p of permsData.permissions || []) {
        if (p.emailAddress) existingPermEmails.add(p.emailAddress.toLowerCase().trim());
      }
    }
  } catch {}

  for (const conn of pendingConnections) {
    if (conn.status !== 'pending') continue;
    const targetEmail = conn.email.toLowerCase().trim();
    if (existingPermEmails.has(targetEmail)) continue;

    try {
      let permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'user',
            emailAddress: targetEmail
          })
        }
      );

      if (!permRes.ok && permRes.status === 400) {
        permRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}/permissions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              role: 'reader',
              type: 'user',
              emailAddress: targetEmail
            })
          }
        );
      }

      if (!permRes.ok) {
        console.warn('Could not share request file with', targetEmail, await permRes.text());
      }
    } catch (err) {
      console.warn('Permission request share error for', targetEmail, err);
    }
  }

  return fileId;
}

/**
 * Fetches incoming family permission requests shared with the signed-in user on Google Drive.
 */
export async function fetchIncomingPermissionRequestsFromDrive(
  accessToken: string,
  myEmail: string,
  options?: { throwOnAuthError?: boolean }
): Promise<FamilyPermissionRequest[]> {
  const query = encodeURIComponent(`sharedWithMe = true and name = '${FAMILY_REQUEST_FILE_NAME}' and trashed = false`);
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,owners(emailAddress,photoLink,displayName))&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let listRes: Response;
  try {
    listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (listRes.status === 401 || listRes.status === 403) {
    if (options?.throwOnAuthError) {
      throw new Error(`DRIVE_AUTH_${listRes.status}: Re-authorization needed to read incoming Drive requests.`);
    }
    return [];
  }
  if (!listRes.ok) {
    if (options?.throwOnAuthError) {
      throw new Error(`Google Drive request check failed (${listRes.status}).`);
    }
    return [];
  }

  const listData = await listRes.json();
  const files: { id: string; owners?: DriveOwner[] }[] = listData.files || [];
  const normalizedMe = myEmail.toLowerCase().trim();
  const incoming: FamilyPermissionRequest[] = [];

  for (const file of files) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const driveOwnerPhoto = normalizeDrivePhotoLink(file.owners?.[0]?.photoLink);
      const topPhoto = normalizeDrivePhotoLink(data?.requesterPicture) || driveOwnerPhoto;
      const reqs: FamilyPermissionRequest[] = data?.requests || [];
      for (const req of reqs) {
        if (req.targetEmail?.toLowerCase().trim() === normalizedMe) {
          incoming.push({
            ...req,
            requesterPicture: normalizeDrivePhotoLink(req.requesterPicture) || topPhoto,
            source: 'drive',
            driveFileId: file.id
          });
        }
      }
    } catch {}
  }

  return incoming;
}

/**
 * Publishes all outgoing messages sent by the current user to their Google Drive
 * and grants read-only access to each recipient's Gmail so their app receives them.
 */
export async function publishFamilyMessagesToDrive(
  senderEmail: string,
  senderName: string,
  accessToken: string,
  sentMessages: FamilyMessage[],
  senderPicture?: string
): Promise<string> {
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
  const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_MESSAGES_FILE_NAME);

  const normalizedSender = senderEmail.toLowerCase().trim();
  const cleanPhoto = normalizeDrivePhotoLink(senderPicture);
  const outbound = sentMessages
    .filter(m => m.senderEmail?.toLowerCase().trim() === normalizedSender)
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
    // Keep per-message payloads light by storing avatar once at top-level senderPicture
    .map(({ senderPicture: _sp, ...rest }) => rest);
  const compactOutbound = outbound.length > 250 ? outbound.slice(outbound.length - 250) : outbound;

  const payload = {
    version: '1.0',
    senderEmail: normalizedSender,
    senderName: senderName || normalizedSender,
    ...(cleanPhoto ? { senderPicture: cleanPhoto } : {}),
    updatedAt: new Date().toISOString(),
    messages: compactOutbound
  };

  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    FAMILY_MESSAGES_FILE_NAME,
    JSON.stringify(payload, null, 2),
    existingFile?.id
  );

  const existingPermEmails = new Set<string>();
  try {
    const permsRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?fields=permissions(id,emailAddress)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (permsRes.ok) {
      const permsData = await permsRes.json();
      for (const p of permsData.permissions || []) {
        if (p.emailAddress) existingPermEmails.add(p.emailAddress.toLowerCase().trim());
      }
    }
  } catch {}

  const uniqueRecipients = Array.from(
    new Set(
      compactOutbound
        .map(m => m.recipientEmail?.toLowerCase().trim())
        .filter((e): e is string => Boolean(e && e.includes('@') && e !== normalizedSender))
    )
  );

  for (const recipientEmail of uniqueRecipients) {
    if (existingPermEmails.has(recipientEmail)) continue;
    try {
      let permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'user',
            emailAddress: recipientEmail
          })
        }
      );

      if (!permRes.ok && permRes.status === 400) {
        permRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}/permissions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              role: 'reader',
              type: 'user',
              emailAddress: recipientEmail
            })
          }
        );
      }

      if (!permRes.ok) {
        console.warn('Could not share family message file with', recipientEmail, await permRes.text());
      }
    } catch (err) {
      console.warn('Family message Drive share error for', recipientEmail, err);
    }
  }

  return fileId;
}

/**
 * Fetches incoming family/friend messages addressed to myEmail from Drive shared files
 * as well as the signed-in user's own sent message backup in ScorpioExpenseTracker_Data.
 */
export async function fetchFamilyMessagesFromDrive(
  accessToken: string,
  myEmail: string,
  options?: { throwOnAuthError?: boolean }
): Promise<FamilyMessage[]> {
  const query = encodeURIComponent(`sharedWithMe = true and name = '${FAMILY_MESSAGES_FILE_NAME}' and trashed = false`);
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,owners(emailAddress,photoLink,displayName))&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let listRes: Response;
  try {
    listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (listRes.status === 401 || listRes.status === 403) {
    if (options?.throwOnAuthError) {
      throw new Error(`DRIVE_AUTH_${listRes.status}: Re-authorization needed to read family messages.`);
    }
    return [];
  }
  if (!listRes.ok) {
    if (options?.throwOnAuthError) {
      throw new Error(`Google Drive message check failed (${listRes.status}).`);
    }
    return [];
  }

  const listData = await listRes.json();
  const files: { id: string; owners?: DriveOwner[] }[] = listData.files || [];
  const normalizedMe = myEmail.toLowerCase().trim();
  const collected: FamilyMessage[] = [];

  for (const file of files) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const driveOwnerPhoto = normalizeDrivePhotoLink(file.owners?.[0]?.photoLink);
      const topPhoto = normalizeDrivePhotoLink(data?.senderPicture) || driveOwnerPhoto;
      const msgs: FamilyMessage[] = Array.isArray(data?.messages) ? data.messages : [];
      for (const m of msgs) {
        if (
          m &&
          m.id &&
          m.senderEmail &&
          typeof m.text === 'string' &&
          m.sentAt &&
          m.recipientEmail?.toLowerCase().trim() === normalizedMe
        ) {
          collected.push({
            ...m,
            senderPicture: normalizeDrivePhotoLink(m.senderPicture) || topPhoto,
            source: 'drive'
          });
        }
      }
    } catch {}
  }

  // Also restore own sent messages backup from user's Drive folder if available
  try {
    const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
    const ownFile = await findFileInFolder(accessToken, folderId, FAMILY_MESSAGES_FILE_NAME);
    if (ownFile?.id) {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${ownFile.id}?alt=media`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (res.ok) {
        const data = await res.json();
        const ownMsgs: FamilyMessage[] = Array.isArray(data?.messages) ? data.messages : [];
        for (const m of ownMsgs) {
          if (m && m.id && m.senderEmail && m.recipientEmail && typeof m.text === 'string' && m.sentAt) {
            collected.push({ ...m, source: 'drive' });
          }
        }
      }
    }
  } catch {}

  return collected;
}

/**
 * Publishes the latest WebRTC video call signal (offer / answer / decline / end)
 * to the user's Google Drive and grants read-only permission to the peer Gmail.
 */
export async function publishVideoCallSignalToDrive(
  myEmail: string,
  accessToken: string,
  signal: VideoCallSignal,
  peerEmail: string
): Promise<string> {
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
  const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_CALL_SIGNAL_FILE_NAME);

  const normalizedMe = myEmail.toLowerCase().trim();
  const normalizedPeer = peerEmail.toLowerCase().trim();

  const payload = {
    version: '1.0',
    ownerEmail: normalizedMe,
    updatedAt: signal.updatedAt || new Date().toISOString(),
    signal
  };

  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    FAMILY_CALL_SIGNAL_FILE_NAME,
    JSON.stringify(payload),
    existingFile?.id
  );

  if (normalizedPeer && normalizedPeer.includes('@') && normalizedPeer !== normalizedMe) {
    try {
      let alreadyShared = false;
      const permsRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?fields=permissions(id,emailAddress)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (permsRes.ok) {
        const permsData = await permsRes.json();
        alreadyShared = (permsData.permissions || []).some(
          (p: any) => (p.emailAddress || '').toLowerCase().trim() === normalizedPeer
        );
      }

      if (!alreadyShared) {
        let permRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              role: 'reader',
              type: 'user',
              emailAddress: normalizedPeer
            })
          }
        );

        if (!permRes.ok && permRes.status === 400) {
          await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              role: 'reader',
              type: 'user',
              emailAddress: normalizedPeer
            })
          });
        }
      }
    } catch (err) {
      console.warn('Video call Drive permission share warning:', err);
    }
  }

  return fileId;
}

/**
 * Reads recent WebRTC video call signals shared with myEmail on Google Drive.
 */
export async function fetchVideoCallSignalsFromDrive(
  accessToken: string,
  myEmail: string,
  maxAgeMs: number = 180000
): Promise<VideoCallSignal[]> {
  const query = encodeURIComponent(
    `sharedWithMe = true and name = '${FAMILY_CALL_SIGNAL_FILE_NAME}' and trashed = false`
  );
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,owners(emailAddress,photoLink,displayName))&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  let listRes: Response;
  try {
    listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!listRes.ok) return [];

  const listData = await listRes.json();
  const files: { id: string; modifiedTime?: string; owners?: DriveOwner[] }[] = listData.files || [];
  const normalizedMe = myEmail.toLowerCase().trim();
  const now = Date.now();
  const signals: VideoCallSignal[] = [];

  for (const file of files) {
    if (file.modifiedTime) {
      const mTime = Date.parse(file.modifiedTime);
      if (!isNaN(mTime) && now - mTime > maxAgeMs) continue;
    }

    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const sig = data?.signal as VideoCallSignal | undefined;
      if (!sig || !sig.callId || !sig.callerEmail || !sig.calleeEmail || !sig.updatedAt) continue;

      const updatedMs = Date.parse(sig.updatedAt);
      if (!isNaN(updatedMs) && now - updatedMs > maxAgeMs) continue;

      const isForMe =
        sig.calleeEmail.toLowerCase().trim() === normalizedMe ||
        sig.callerEmail.toLowerCase().trim() === normalizedMe;
      if (!isForMe) continue;

      const driveOwnerPhoto = normalizeDrivePhotoLink(file.owners?.[0]?.photoLink);
      signals.push({
        ...sig,
        callerPicture: normalizeDrivePhotoLink(sig.callerPicture) || driveOwnerPhoto
      });
    } catch {}
  }

  return signals;
}

/**
 * Publishes active/pending Retro Arcade multiplayer game sessions to Drive
 * and shares reader permission with participating Family/Friend opponent emails.
 */
export async function publishGameSessionsToDrive(
  myEmail: string,
  accessToken: string,
  sessions: RemoteGameSession[]
): Promise<string> {
  const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
  const existingFile = await findFileInFolder(accessToken, folderId, FAMILY_GAMES_FILE_NAME);
  const normalizedMe = myEmail.toLowerCase().trim();

  const compactSessions = sessions
    .filter(
      s =>
        s.hostEmail?.toLowerCase().trim() === normalizedMe ||
        s.guestEmail?.toLowerCase().trim() === normalizedMe
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40)
    .map(({ hostPicture: _hp, ...rest }) => rest);

  const payload = {
    version: '1.0',
    ownerEmail: normalizedMe,
    updatedAt: new Date().toISOString(),
    sessions: compactSessions
  };

  const fileId = await uploadFileContent(
    accessToken,
    folderId,
    FAMILY_GAMES_FILE_NAME,
    JSON.stringify(payload),
    existingFile?.id
  );

  const existingPermEmails = new Set<string>();
  try {
    const permsRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?fields=permissions(id,emailAddress)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (permsRes.ok) {
      const permsData = await permsRes.json();
      for (const p of permsData.permissions || []) {
        if (p.emailAddress) existingPermEmails.add(p.emailAddress.toLowerCase().trim());
      }
    }
  } catch {}

  const opponents = Array.from(
    new Set(
      compactSessions
        .flatMap(s => [s.hostEmail?.toLowerCase().trim(), s.guestEmail?.toLowerCase().trim()])
        .filter((e): e is string => Boolean(e && e.includes('@') && e !== normalizedMe))
    )
  );

  for (const oppEmail of opponents) {
    if (existingPermEmails.has(oppEmail)) continue;
    try {
      let permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'user',
            emailAddress: oppEmail
          })
        }
      );
      if (!permRes.ok && permRes.status === 400) {
        await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'user',
            emailAddress: oppEmail
          })
        });
      }
    } catch {}
  }

  return fileId;
}

/**
 * Fetches Retro Arcade multiplayer sessions involving myEmail from Drive shared files
 * as well as the user's own Drive folder backup.
 */
export async function fetchGameSessionsFromDrive(
  accessToken: string,
  myEmail: string
): Promise<RemoteGameSession[]> {
  const query = encodeURIComponent(
    `sharedWithMe = true and name = '${FAMILY_GAMES_FILE_NAME}' and trashed = false`
  );
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,owners(emailAddress,photoLink,displayName))&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  let listRes: Response;
  try {
    listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  const normalizedMe = myEmail.toLowerCase().trim();
  const collected: RemoteGameSession[] = [];

  if (listRes.ok) {
    const listData = await listRes.json();
    const files: { id: string; owners?: DriveOwner[] }[] = listData.files || [];
    for (const file of files) {
      try {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const ownerPhoto = normalizeDrivePhotoLink(file.owners?.[0]?.photoLink);
        const list: RemoteGameSession[] = Array.isArray(data?.sessions) ? data.sessions : [];
        for (const s of list) {
          if (
            s &&
            s.sessionId &&
            s.gameId &&
            (s.hostEmail?.toLowerCase().trim() === normalizedMe ||
              s.guestEmail?.toLowerCase().trim() === normalizedMe)
          ) {
            collected.push({
              ...s,
              hostPicture: normalizeDrivePhotoLink(s.hostPicture) || ownerPhoto,
              source: 'drive'
            });
          }
        }
      } catch {}
    }
  }

  try {
    const folderId = await getOrCreateFolder(accessToken, DRIVE_FOLDER_NAME);
    const ownFile = await findFileInFolder(accessToken, folderId, FAMILY_GAMES_FILE_NAME);
    if (ownFile?.id) {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${ownFile.id}?alt=media`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (res.ok) {
        const data = await res.json();
        const list: RemoteGameSession[] = Array.isArray(data?.sessions) ? data.sessions : [];
        for (const s of list) {
          if (s && s.sessionId && s.gameId) {
            collected.push({ ...s, source: 'drive' });
          }
        }
      }
    }
  } catch {}

  return collected;
}
