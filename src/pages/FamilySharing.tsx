import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Users,
  UserPlus,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  Trash2,
  Copy,
  Check,
  KeyRound,
  Share2,
  X,
  HeartPulse,
  AlertOctagon,
  Upload,
  FileCheck2,
  MessageCircle,
  Video
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDatabase } from '../context/DatabaseContext';
import { FamilyChatModal } from '../components/common/FamilyChatModal';
import { UserAvatar } from '../components/common/UserAvatar';
import { getThreadMessages, normalizeEmail } from '../utils/familyMessages';
import type {
  FamilyMemberConnection,
  FamilyPermissionRequest,
  FamilyRelationship,
  FamilySummaryData,
  GrantedFamilyShare
} from '../types';
import {
  buildPermissionRequestUrl,
  buildPrivacySafeFamilySummary,
  decodeFamilyShareCode,
  encodeFamilyShareCode,
  pushLocalPermissionRequest,
  revokeLocalConsentConfirmation
} from '../utils/familySharing';
import { evaluateBudgetStatus } from '../utils/budget';
import {
  fetchSharedFamilySummariesFromDrive,
  publishFamilyPermissionRequestsToDrive,
  publishFamilySummaryToDrive,
  revokeFamilySharePermissionOnDrive
} from '../services/googleDrive';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

export const FamilySharing: React.FC = () => {
  const { user, accessToken, loginWithGoogle, authorizeFamilyDriveRead, refreshAccessToken, hasFamilyDriveReadScope } = useAuth();
  const {
    db,
    familyConfig,
    updateFamilyConfig,
    budgetConfig,
    isOnline,
    incomingRequests,
    approvePermissionRequest,
    denyPermissionRequest,
    checkIncomingPermissionRequests,
    familyMessages,
    familyAvatars,
    unreadFamilyMessagesByEmail,
    totalUnreadFamilyMessages,
    refreshFamilyMessages
  } = useDatabase();

  const [chatPeer, setChatPeer] = useState<{
    email: string;
    name: string;
    picture?: string;
    relationship?: FamilyRelationship;
    initialShowVideoMenu?: boolean;
  } | null>(null);

  const [reqIncludeBudgetMap, setReqIncludeBudgetMap] = useState<Record<string, boolean>>({});
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]) || [];

  const [activeTab, setActiveTab] = useState<'view' | 'share'>('view');
  const [statusBanner, setStatusBanner] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  // Add Family / Friend Drawer
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRel, setNewMemberRel] = useState<FamilyRelationship>('Family');

  // Share Permission Agreement Drawer
  const [isShareDrawerOpen, setIsShareDrawerOpen] = useState(false);
  const [shareViewerEmail, setShareViewerEmail] = useState('');
  const [shareViewerName, setShareViewerName] = useState('');
  const [shareRel, setShareRel] = useState<FamilyRelationship>('Family');
  const [shareIncludeBudget, setShareIncludeBudget] = useState(true);
  const [shareConsentChecked, setShareConsentChecked] = useState(false);

  // Import Share Code Drawer
  const [isImportDrawerOpen, setIsImportDrawerOpen] = useState(false);
  const [importCodeText, setImportCodeText] = useState('');
  const [importRel, setImportRel] = useState<FamilyRelationship>('Family');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Per-member period toggle ('month' | 'year' | YYYY-MM)
  const [memberPeriodMap, setMemberPeriodMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [discoveredShared, setDiscoveredShared] = useState<FamilySummaryData[]>([]);

  const myPreviewSummary = useMemo(() => {
    return buildPrivacySafeFamilySummary(
      user.email,
      user.name,
      expenses,
      budgetConfig,
      familyConfig.grantedShares,
      user.picture
    );
  }, [user.email, user.name, user.picture, expenses, budgetConfig, familyConfig.grantedShares]);

  const unreadSenders = useMemo(() => {
    const entries = Object.entries(unreadFamilyMessagesByEmail).filter(([, count]) => count > 0);
    return entries.map(([email, count]) => {
      const conn = familyConfig.connections.find(c => normalizeEmail(c.email) === email);
      const share = familyConfig.grantedShares.find(s => normalizeEmail(s.viewerEmail) === email);
      const thread = getThreadMessages(familyMessages, user.email, email);
      const latest = thread[thread.length - 1];
      return {
        email,
        count,
        name: conn?.name || share?.viewerName || latest?.senderName || email.split('@')[0],
        picture: familyAvatars[email] || conn?.picture || conn?.summary?.ownerPicture || share?.viewerPicture || latest?.senderPicture,
        relationship: conn?.relationship || share?.relationship,
        latestText: latest?.text || ''
      };
    });
  }, [unreadFamilyMessagesByEmail, familyConfig.connections, familyConfig.grantedShares, familyMessages, familyAvatars, user.email]);

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      alert('Copy failed. Please copy manually.');
    }
  };

  const publishPendingRequestsWithRetry = async (connectionsToPublish: FamilyMemberConnection[]): Promise<string | undefined> => {
    if (user.isGuest || !isOnline) return familyConfig.requestFileId;

    let tokenToUse = accessToken;
    if (!tokenToUse) {
      tokenToUse = await refreshAccessToken(true);
    }
    if (!tokenToUse) return familyConfig.requestFileId;

    try {
      return await publishFamilyPermissionRequestsToDrive(
        user.email,
        user.name,
        tokenToUse,
        connectionsToPublish,
        user.picture
      );
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('401') || msg.includes('UNAUTHENTICATED')) {
        const freshToken = await refreshAccessToken(true);
        if (freshToken) {
          return await publishFamilyPermissionRequestsToDrive(
            user.email,
            user.name,
            freshToken,
            connectionsToPublish,
            user.picture
          );
        }
      }
      throw err;
    }
  };

  // Add a family/friend account to monitor once they grant consent
  const handleAddConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newMemberEmail.trim().toLowerCase();
    const name = newMemberName.trim() || email.split('@')[0];

    if (!email || !email.includes('@')) {
      alert('Please enter a valid Gmail address.');
      return;
    }
    if (!user.isGuest && email === user.email.toLowerCase()) {
      alert('You cannot add your own email as a family connection.');
      return;
    }
    if (familyConfig.connections.some(c => c.email.toLowerCase() === email)) {
      alert('This family/friend email is already added.');
      return;
    }

    const nowIso = new Date().toISOString();
    const newConn: FamilyMemberConnection = {
      id: `${Date.now()}`,
      email,
      name,
      relationship: newMemberRel,
      status: 'pending',
      addedAt: nowIso
    };

    const nextConnections = [newConn, ...familyConfig.connections];
    let nextReqFileId = familyConfig.requestFileId;
    let drivePublishFailedMsg = '';

    // Push permission request locally (same-device) and to Google Drive (cross-device)
    const reqObj: FamilyPermissionRequest = {
      id: newConn.id,
      requesterEmail: user.email,
      requesterName: user.name,
      requesterPicture: user.picture,
      targetEmail: email,
      relationship: newMemberRel,
      requestedAt: nowIso
    };
    pushLocalPermissionRequest(reqObj);

    if (!user.isGuest && isOnline) {
      try {
        nextReqFileId = await publishPendingRequestsWithRetry(nextConnections);
      } catch (err: any) {
        console.warn('Could not publish permission request to Drive:', err);
        drivePublishFailedMsg = err?.message || 'Drive request publish failed.';
      }
    }

    updateFamilyConfig({
      ...familyConfig,
      requestFileId: nextReqFileId,
      connections: nextConnections
    });

    setNewMemberName('');
    setNewMemberEmail('');
    setNewMemberRel('Family');
    setIsAddDrawerOpen(false);
    setStatusBanner(
      drivePublishFailedMsg
        ? {
            text: `Added ${name}, but Google Drive publish failed (${drivePublishFailedMsg}). Tap "Reconnect" sync at top or send the Request Link.`,
            type: 'error'
          }
        : {
            text: `Permission request sent to ${name} (${email}). They will get an approval notification & popup automatically.`,
            type: 'success'
          }
    );
  };

  const handleRequestPermissionAgain = async (conn: FamilyMemberConnection) => {
    const nowIso = new Date().toISOString();
    const freshId = `${Date.now()}`;

    const nextConnections: FamilyMemberConnection[] = familyConfig.connections.map(c =>
      c.id === conn.id
        ? {
            ...c,
            id: freshId,
            status: 'pending',
            addedAt: nowIso,
            driveFileId: undefined,
            lastFetchedAt: undefined,
            summary: undefined
          }
        : c
    );

    const reqObj: FamilyPermissionRequest = {
      id: freshId,
      requesterEmail: user.email,
      requesterName: user.name,
      targetEmail: conn.email,
      relationship: conn.relationship,
      requestedAt: nowIso
    };
    pushLocalPermissionRequest(reqObj);

    let nextReqFileId = familyConfig.requestFileId;
    let driveError = '';

    if (!user.isGuest && isOnline) {
      setIsRefreshing(true);
      try {
        nextReqFileId = await publishPendingRequestsWithRetry(nextConnections);
      } catch (err: any) {
        driveError = err?.message || 'Could not publish request to Drive.';
      } finally {
        setIsRefreshing(false);
      }
    }

    updateFamilyConfig({
      ...familyConfig,
      requestFileId: nextReqFileId,
      connections: nextConnections
    });

    setStatusBanner(
      driveError
        ? {
            text: `Request saved locally, but Drive publish failed (${driveError}). Please reconnect Google or share the link.`,
            type: 'error'
          }
        : {
            text: `Sent a new permission request to ${conn.name} (${conn.email}). They will receive an approval notification & popup.`,
            type: 'success'
          }
    );
  };

  const handleSendRequestLink = async (conn: FamilyMemberConnection) => {
    const reqUrl = buildPermissionRequestUrl({
      id: conn.id,
      requesterEmail: user.isGuest ? 'family@gmail.com' : user.email,
      requesterName: user.name || 'Family Member',
      targetEmail: conn.email,
      relationship: conn.relationship,
      requestedAt: conn.addedAt
    });

    const shareMsg = `${user.name || 'Your family member'} wants to view your Scorpio Expense Summary (${conn.relationship}). Tap to Agree or Deny:\n${reqUrl}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Scorpio Expense Permission Request',
          text: `${user.name || 'Your family member'} wants to view your Scorpio Expense Summary. Tap to Agree or Deny:`,
          url: reqUrl
        });
        return;
      } catch {}
    }

    await handleCopyText(shareMsg, `req-${conn.id}`);
  };

  const handleRemoveConnection = (id: string) => {
    if (!confirm('Remove this family/friend summary from your view?')) return;
    updateFamilyConfig({
      ...familyConfig,
      connections: familyConfig.connections.filter(c => c.id !== id)
    });
  };

  // Reuse existing token first; only prompt incremental OAuth consent if 401/403 or missing token
  const runWithDriveReadToken = async <T,>(fn: (token: string) => Promise<T>): Promise<{ token: string; result: T }> => {
    if (accessToken) {
      try {
        const result = await fn(accessToken);
        return { token: accessToken, result };
      } catch (err: any) {
        const msg = err?.message || '';
        if (!msg.startsWith('DRIVE_AUTH_')) {
          throw err;
        }
      }
    }
    const freshToken = await authorizeFamilyDriveRead();
    const result = await fn(freshToken);
    return { token: freshToken, result };
  };

  const handleCheckRequestsClick = async () => {
    if (user.isGuest) {
      await loginWithGoogle();
      return;
    }
    if (!isOnline) {
      setStatusBanner({ text: 'Connect to internet to check incoming Google Drive permission requests.', type: 'error' });
      return;
    }
    setIsRefreshing(true);
    setStatusBanner(null);
    try {
      const { token: readToken, result: found } = await runWithDriveReadToken(token =>
        checkIncomingPermissionRequests(token, true)
      );
      await refreshFamilyMessages(readToken);
      if (found.length > 0) {
        setStatusBanner({
          text: `Found ${found.length} pending permission ${found.length === 1 ? 'request' : 'requests'} below.`,
          type: 'info'
        });
      } else {
        setStatusBanner({
          text: 'No pending permission requests found right now.',
          type: 'info'
        });
      }
    } catch (err: any) {
      setStatusBanner({
        text: err?.message || 'Could not check Google Drive requests.',
        type: 'error'
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleApproveInlineRequest = async (req: FamilyPermissionRequest) => {
    if (user.isGuest) {
      await loginWithGoogle();
      return;
    }
    setProcessingReqId(req.id);
    try {
      const includeBudget = reqIncludeBudgetMap[req.id] ?? true;
      await approvePermissionRequest(req, includeBudget);
      setStatusBanner({
        text: `Approved permission for ${req.requesterName} (${req.requesterEmail}).`,
        type: 'success'
      });
    } catch (err: any) {
      setStatusBanner({
        text: err?.message || 'Failed to approve permission.',
        type: 'error'
      });
    } finally {
      setProcessingReqId(null);
    }
  };

  // Auto-check Drive shared summaries when opening Family & Friends so revocations apply immediately
  useEffect(() => {
    if (
      user.isGuest ||
      !accessToken ||
      !isOnline ||
      !hasFamilyDriveReadScope ||
      familyConfig.connections.length === 0
    ) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const result = await fetchSharedFamilySummariesFromDrive(
          accessToken,
          user.email,
          familyConfig.connections
        );
        if (cancelled) return;
        if (result.revokedCount > 0 || result.matchedCount > 0) {
          updateFamilyConfig({
            ...familyConfig,
            connections: result.connections
          });
        }
        setDiscoveredShared(result.unmatchedSharedFiles);
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
    // Run on page mount / auth change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.email, user.isGuest, hasFamilyDriveReadScope]);

  // Fetch agreed summaries from Google Drive (requests incremental drive.readonly consent)
  const handleSyncFromDrive = async () => {
    if (user.isGuest) {
      await loginWithGoogle();
      return;
    }
    if (!isOnline) {
      setStatusBanner({ text: 'You are offline. Connect to internet to refresh shared Drive summaries.', type: 'error' });
      return;
    }

    setIsRefreshing(true);
    setStatusBanner(null);
    try {
      const { token: readToken, result } = await runWithDriveReadToken(token =>
        fetchSharedFamilySummariesFromDrive(token, user.email, familyConfig.connections)
      );
      await checkIncomingPermissionRequests(readToken);
      await refreshFamilyMessages(readToken);

      updateFamilyConfig({
        ...familyConfig,
        connections: result.connections
      });
      setDiscoveredShared(result.unmatchedSharedFiles);

      if (result.revokedCount > 0 && result.matchedCount === 0) {
        setStatusBanner({
          text: `Permission was revoked for ${result.revokedCount} ${result.revokedCount === 1 ? 'account' : 'accounts'}. Their expense summary is no longer visible.`,
          type: 'info'
        });
      } else if (result.matchedCount > 0) {
        const revokedNote =
          result.revokedCount > 0
            ? ` (${result.revokedCount} revoked ${result.revokedCount === 1 ? 'summary' : 'summaries'} cleared.)`
            : '';
        setStatusBanner({
          text: `Synced ${result.matchedCount} agreed family/friend expense ${result.matchedCount === 1 ? 'summary' : 'summaries'} from Google Drive.${revokedNote}`,
          type: 'success'
        });
      } else if (result.unmatchedSharedFiles.length > 0) {
        setStatusBanner({
          text: `Found ${result.unmatchedSharedFiles.length} shared summary waiting to be added below.`,
          type: 'info'
        });
      } else {
        setStatusBanner({
          text: 'No agreed summaries found in Drive yet. Ask your family member to tap "Agree & Allow" for your Gmail (or use Share Code).',
          type: 'info'
        });
      }
    } catch (err: any) {
      console.error('Family Drive fetch error:', err);
      setStatusBanner({
        text: `${err.message || 'Drive permission check failed.'} Ensure "drive.readonly" scope is allowed in Google Cloud Console, or use "Import Share Code" below.`,
        type: 'error'
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleAcceptDiscovered = (summary: FamilySummaryData) => {
    const newConn: FamilyMemberConnection = {
      id: `${Date.now()}`,
      email: summary.ownerEmail.toLowerCase(),
      name: summary.ownerName || summary.ownerEmail.split('@')[0],
      relationship: 'Family',
      status: 'active',
      source: 'drive',
      addedAt: new Date().toISOString(),
      lastFetchedAt: new Date().toISOString(),
      summary
    };

    updateFamilyConfig({
      ...familyConfig,
      connections: [newConn, ...familyConfig.connections]
    });
    setDiscoveredShared(prev => prev.filter(s => s.ownerEmail !== summary.ownerEmail));
    setStatusBanner({ text: `Added ${newConn.name}'s agreed expense summary.`, type: 'success' });
  };

  // Import via Share Code / JSON (works offline or without extra OAuth scope)
  const applyImportedSummary = (summary: FamilySummaryData, rel: FamilyRelationship) => {
    const ownerEmail = summary.ownerEmail.toLowerCase().trim();
    const existing = familyConfig.connections.find(c => c.email.toLowerCase() === ownerEmail);
    const nowIso = new Date().toISOString();

    let updatedConnections: FamilyMemberConnection[];
    if (existing) {
      updatedConnections = familyConfig.connections.map(c =>
        c.email.toLowerCase() === ownerEmail
          ? { ...c, status: 'active', source: 'code', lastFetchedAt: nowIso, summary }
          : c
      );
    } else {
      updatedConnections = [
        {
          id: `${Date.now()}`,
          email: ownerEmail,
          name: summary.ownerName || ownerEmail.split('@')[0],
          relationship: rel,
          status: 'active',
          source: 'code',
          addedAt: nowIso,
          lastFetchedAt: nowIso,
          summary
        },
        ...familyConfig.connections
      ];
    }

    updateFamilyConfig({
      ...familyConfig,
      connections: updatedConnections
    });
    setStatusBanner({
      text: `Loaded agreed expense summary for ${summary.ownerName} (${ownerEmail}).`,
      type: 'success'
    });
  };

  const handleImportCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const decoded = decodeFamilyShareCode(importCodeText);
    if (!decoded) {
      alert('Invalid or unconsented share code. Please paste the full SCORPIO-FAM1 code.');
      return;
    }
    applyImportedSummary(decoded, importRel);
    setImportCodeText('');
    setIsImportDrawerOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const decoded = decodeFamilyShareCode(text);
      if (!decoded) {
        alert('Invalid family summary file.');
        return;
      }
      applyImportedSummary(decoded, importRel);
      setIsImportDrawerOpen(false);
    } catch {
      alert('Failed to read file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Grant sharing permission to a family member / friend
  const handleGrantSharePermission = async (e: React.FormEvent) => {
    e.preventDefault();
    const viewerEmail = shareViewerEmail.trim().toLowerCase();
    if (!viewerEmail || !viewerEmail.includes('@')) {
      alert('Please enter a valid Gmail address.');
      return;
    }
    if (!shareConsentChecked) {
      alert('Please check the Permission Agreement confirmation first.');
      return;
    }
    if (!user.isGuest && viewerEmail === user.email.toLowerCase()) {
      alert('You do not need to share with your own email.');
      return;
    }

    const newShare: GrantedFamilyShare = {
      id: `${Date.now()}`,
      viewerEmail,
      viewerName: shareViewerName.trim() || undefined,
      relationship: shareRel,
      agreed: true,
      agreedAt: new Date().toISOString(),
      includeBudgetStatus: shareIncludeBudget
    };

    const filteredShares = familyConfig.grantedShares.filter(
      s => s.viewerEmail.toLowerCase() !== viewerEmail
    );
    const nextShares = [newShare, ...filteredShares];

    if (!user.isGuest && accessToken && isOnline) {
      setIsPublishing(true);
      try {
        const res = await publishFamilySummaryToDrive(
          user.email,
          user.name,
          accessToken,
          expenses,
          budgetConfig,
          nextShares,
          user.picture
        );
        updateFamilyConfig({
          ...familyConfig,
          summaryFileId: res.fileId,
          grantedShares: res.updatedShares
        });
        setStatusBanner({
          text: `Agreed & published your expense summary to Google Drive for ${viewerEmail}.`,
          type: 'success'
        });
      } catch (err: any) {
        console.error('Drive publish error:', err);
        updateFamilyConfig({
          ...familyConfig,
          grantedShares: nextShares
        });
        setStatusBanner({
          text: `Permission saved locally, but Drive publish failed (${err.message}). You can copy and send your Share Code below.`,
          type: 'info'
        });
      } finally {
        setIsPublishing(false);
      }
    } else {
      updateFamilyConfig({
        ...familyConfig,
        grantedShares: nextShares
      });
      setStatusBanner({
        text: `Permission saved for ${viewerEmail}. Sign in to publish live to Google Drive, or copy & send your Share Code below.`,
        type: 'info'
      });
    }

    setShareViewerEmail('');
    setShareViewerName('');
    setShareConsentChecked(false);
    setIsShareDrawerOpen(false);
  };

  const handleRevokeShare = async (share: GrantedFamilyShare) => {
    if (!confirm(`Revoke expense summary access for ${share.viewerEmail}?`)) return;

    if (!user.isGuest && accessToken && isOnline) {
      await revokeFamilySharePermissionOnDrive(
        accessToken,
        familyConfig.summaryFileId,
        share.permissionId,
        share.viewerEmail
      );
    }

    // Also clear any same-device cached summary immediately
    revokeLocalConsentConfirmation(share.viewerEmail, user.email);

    const nextShares = familyConfig.grantedShares.filter(s => s.id !== share.id);
    if (!user.isGuest && accessToken && isOnline) {
      try {
        const res = await publishFamilySummaryToDrive(
          user.email,
          user.name,
          accessToken,
          expenses,
          budgetConfig,
          nextShares,
          user.picture
        );
        updateFamilyConfig({
          ...familyConfig,
          summaryFileId: res.fileId,
          grantedShares: res.updatedShares
        });
      } catch {
        updateFamilyConfig({ ...familyConfig, grantedShares: nextShares });
      }
    } else {
      updateFamilyConfig({ ...familyConfig, grantedShares: nextShares });
    }

    setStatusBanner({ text: `Revoked access for ${share.viewerEmail}.`, type: 'info' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-500" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100">
              Family & Friends
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View agreed family or friend expense summaries with explicit consent
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'view' ? (
            <button
              type="button"
              onClick={() => setIsAddDrawerOpen(true)}
              className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition"
            >
              <UserPlus className="w-4 h-4" />
              Add Family / Friend
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsShareDrawerOpen(true)}
              className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition"
            >
              <Share2 className="w-4 h-4" />
              Grant Permission
            </button>
          )}
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('view')}
          className={`min-h-[44px] rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
            activeTab === 'view'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>View Family ({familyConfig.connections.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('share')}
          className={`min-h-[44px] rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
            activeTab === 'share'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Share My Summary ({familyConfig.grantedShares.length})</span>
        </button>
      </div>

      {/* Status Alert */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold border flex items-start justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : statusBanner.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="shrink-0 opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* INCOMING UNREAD MESSAGES BANNER */}
      {totalUnreadFamilyMessages > 0 && unreadSenders.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Unread Family & Friends {totalUnreadFamilyMessages === 1 ? 'Message' : `Messages (${totalUnreadFamilyMessages})`}
              </h3>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white tabular-nums">
              {totalUnreadFamilyMessages} New
            </span>
          </div>

          <div className="space-y-2">
            {unreadSenders.map(sender => (
              <div
                key={sender.email}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <UserAvatar
                    src={sender.picture}
                    name={sender.name}
                    sizeClass="w-9 h-9"
                    textSizeClass="text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                        {sender.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold tabular-nums">
                        {sender.count}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                      {sender.latestText}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setChatPeer({
                      email: sender.email,
                      name: sender.name,
                      picture: sender.picture,
                      relationship: sender.relationship
                    })
                  }
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Reply
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* INCOMING PERMISSION REQUESTS FORM (Always visible when requests exist) */}
      {incomingRequests.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Incoming Permission {incomingRequests.length === 1 ? 'Request' : `Requests (${incomingRequests.length})`}
              </h3>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 tabular-nums">
              {incomingRequests.length} Pending
            </span>
          </div>

          <div className="space-y-3">
            {incomingRequests.map(req => {
              const includeBudget = reqIncludeBudgetMap[req.id] ?? true;
              const isBusy = processingReqId === req.id;

              return (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        src={req.requesterPicture || familyAvatars[normalizeEmail(req.requesterEmail)]}
                        name={req.requesterName || req.requesterEmail}
                        sizeClass="w-10 h-10"
                        textSizeClass="text-sm"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                            {req.requesterName}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                            {req.relationship}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{req.requesterEmail}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Requested on {formatDate(req.requestedAt)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Requests read-only access to your monthly/yearly expense totals and category breakdown (no receipts or private notes).
                  </p>

                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[44px]">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Include Under/Over Budget status
                    </span>
                    <input
                      type="checkbox"
                      checked={includeBudget}
                      onChange={e =>
                        setReqIncludeBudgetMap(prev => ({ ...prev, [req.id]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => denyPermissionRequest(req)}
                      disabled={isBusy}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 hover:text-rose-600 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <XCircle className="w-4 h-4 text-rose-500" />
                      Deny
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApproveInlineRequest(req)}
                      disabled={isBusy}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isBusy ? 'Approving...' : 'Approve & Allow'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: VIEW FAMILY & FRIENDS SUMMARIES */}
      {activeTab === 'view' && (
        <div className="space-y-4">
          {/* Action Bar */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sync agreed Drive summaries or import a family Share Code directly.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSyncFromDrive}
                disabled={isRefreshing}
                className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                {isRefreshing ? 'Syncing...' : 'Sync from Drive'}
              </button>

              <button
                type="button"
                onClick={() => setIsImportDrawerOpen(true)}
                className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <KeyRound className="w-4 h-4 text-emerald-500" />
                Import Share Code
              </button>
            </div>
          </div>

          {/* Newly Discovered Drive Shares waiting to be accepted */}
          {discoveredShared.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Incoming Shared Summaries Detected on Your Google Drive
              </p>
              {discoveredShared.map(sum => (
                <div
                  key={sum.ownerEmail}
                  className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{sum.ownerName}</p>
                    <p className="text-[11px] text-slate-500">{sum.ownerEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAcceptDiscovered(sum)}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Accept & View
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {familyConfig.connections.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <svg width="56" height="56" viewBox="0 0 64 64" fill="none" className="mx-auto" aria-hidden="true">
                <circle cx="24" cy="24" r="10" className="stroke-emerald-500" strokeWidth="3" />
                <circle cx="42" cy="26" r="8" className="stroke-emerald-500/50" strokeWidth="3" />
                <path d="M10 50c0-7.732 6.268-14 14-14s14 6.268 14 14" className="stroke-emerald-500" strokeWidth="3" strokeLinecap="round" />
                <path d="M38 38c6.627 0 12 5.373 12 12" className="stroke-emerald-500/50" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                No Family or Friends Added Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Add a family member or friend&apos;s Gmail. Once they install the app and accept the sharing agreement for your Gmail, their expense summary will appear here.
              </p>
              <button
                type="button"
                onClick={() => setIsAddDrawerOpen(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
              >
                <UserPlus className="w-4 h-4" />
                Add Family / Friend
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {familyConfig.connections.map(conn => {
                const summary = conn.summary;
                const activeView = memberPeriodMap[conn.id] || 'month';
                const monthKeys = summary ? Object.keys(summary.monthlyTotals || {}).sort().reverse() : [];

                let displayAmount = 0;
                let displayLabel = '';
                let displayHealth: number | null = null;
                let displayCount: number | null = null;
                let categoryBreakdown: Record<string, number> = {};

                if (summary) {
                  if (activeView === 'year') {
                    displayAmount = summary.currentYearTotal;
                    displayLabel = `Year ${summary.currentYearKey}`;
                    displayHealth = summary.currentYearHealth;
                    displayCount = summary.currentYearCount;
                    categoryBreakdown = summary.categoryTotalsCurrentYear || {};
                  } else if (activeView === 'month' || activeView === summary.currentMonthKey) {
                    displayAmount = summary.currentMonthTotal;
                    displayLabel = `Month (${summary.currentMonthKey})`;
                    displayHealth = summary.currentMonthHealth;
                    displayCount = summary.currentMonthCount;
                    categoryBreakdown = summary.categoryTotalsCurrentMonth || {};
                  } else {
                    displayAmount = summary.monthlyTotals?.[activeView] || 0;
                    displayLabel = `Month (${activeView})`;
                  }
                }

                const sortedCategories = Object.entries(categoryBreakdown).sort((a, b) => b[1] - a[1]);
                const threadMsgs = getThreadMessages(familyMessages, user.email, conn.email);
                const latestMsg = threadMsgs[threadMsgs.length - 1];
                const unreadCount = unreadFamilyMessagesByEmail[normalizeEmail(conn.email)] || 0;
                const connPicture =
                  familyAvatars[normalizeEmail(conn.email)] ||
                  conn.picture ||
                  conn.summary?.ownerPicture;
                const budgetLimit =
                  summary?.includeBudgetStatus
                    ? activeView === 'year'
                      ? summary.currentYearBudgetLimit
                      : activeView === 'month' || activeView === summary?.currentMonthKey
                      ? summary.currentMonthBudgetLimit
                      : undefined
                    : undefined;
                const budgetEval = budgetLimit ? evaluateBudgetStatus(displayAmount, budgetLimit) : null;

                return (
                  <div
                    key={conn.id}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          src={connPicture}
                          name={conn.name}
                          sizeClass="w-10 h-10"
                          textSizeClass="text-sm"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {conn.name}
                            </h3>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {conn.relationship}
                            </span>
                            {conn.status === 'active' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                Agreed & Active
                              </span>
                            ) : conn.status === 'revoked' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                <XCircle className="w-3 h-3 text-rose-500" />
                                Permission Revoked
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <Clock className="w-3 h-3 text-amber-500" />
                                Pending Permission
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{conn.email}</p>
                          {latestMsg && (
                            <button
                              type="button"
                              onClick={() =>
                                setChatPeer({
                                  email: conn.email,
                                  name: conn.name,
                                  relationship: conn.relationship
                                })
                              }
                              className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline text-left max-w-full"
                            >
                              <MessageCircle className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[220px] sm:max-w-xs">
                                {normalizeEmail(latestMsg.senderEmail) === normalizeEmail(user.email)
                                  ? `You: ${latestMsg.text}`
                                  : `${conn.name}: ${latestMsg.text}`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setChatPeer({
                              email: conn.email,
                              name: conn.name,
                              picture: connPicture,
                              relationship: conn.relationship,
                              initialShowVideoMenu: true
                            })
                          }
                          className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition"
                          title={`Video Call ${conn.name}`}
                          aria-label={`Video Call ${conn.name}`}
                        >
                          <Video className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setChatPeer({
                              email: conn.email,
                              name: conn.name,
                              picture: connPicture,
                              relationship: conn.relationship
                            })
                          }
                          className={`relative min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
                            unreadCount > 0
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/70'
                          }`}
                          title={`Message ${conn.name}`}
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span className="hidden sm:inline">Message</span>
                          {unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-white text-emerald-700 text-[10px] font-black tabular-nums leading-none">
                              {unreadCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveConnection(conn.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          title="Remove connection"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Pending, Revoked, or Active Summary */}
                    {conn.status === 'revoked' ? (
                      <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-900 dark:text-rose-200 space-y-2.5">
                        <div className="space-y-1">
                          <p className="font-semibold">Access revoked by {conn.name}</p>
                          <p className="text-[11px] opacity-90">
                            {conn.name} revoked sharing permission, so their expense data has been hidden and cleared.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleRequestPermissionAgain(conn)}
                            disabled={isRefreshing}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                          >
                            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                            Request Permission Again
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSendRequestLink(conn)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 transition"
                          >
                            {copiedId === `req-${conn.id}` ? (
                              <>
                                <Check className="w-4 h-4" />
                                Link Copied!
                              </>
                            ) : (
                              <>
                                <Share2 className="w-4 h-4" />
                                Send Popup Link
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : conn.status !== 'active' || !summary ? (
                      <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
                        <div className="space-y-1">
                          <p className="font-semibold">Waiting for {conn.name}&apos;s consent</p>
                          <p className="text-[11px] opacity-90">
                            When <strong>{conn.email}</strong> opens the app (or taps your Request Link), they will see a popup with <strong>Agree & Allow</strong> / <strong>Deny</strong> buttons.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleSendRequestLink(conn)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                          >
                            {copiedId === `req-${conn.id}` ? (
                              <>
                                <Check className="w-4 h-4" />
                                Request Link Copied!
                              </>
                            ) : (
                              <>
                                <Share2 className="w-4 h-4" />
                                Send Request Popup Link
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Period Selector for this Member */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setMemberPeriodMap(prev => ({ ...prev, [conn.id]: 'month' }))}
                              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition ${
                                activeView === 'month'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              Current Month
                            </button>
                            <button
                              type="button"
                              onClick={() => setMemberPeriodMap(prev => ({ ...prev, [conn.id]: 'year' }))}
                              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition ${
                                activeView === 'year'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              Current Year
                            </button>
                          </div>

                          {monthKeys.length > 0 && (
                            <select
                              value={activeView !== 'month' && activeView !== 'year' ? activeView : ''}
                              onChange={e =>
                                setMemberPeriodMap(prev => ({
                                  ...prev,
                                  [conn.id]: e.target.value || 'month'
                                }))
                              }
                              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                            >
                              <option value="">Any Month...</option>
                              {monthKeys.map(mk => (
                                <option key={mk} value={mk}>
                                  {mk} ({formatCurrency(summary.monthlyTotals[mk])})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>

                        {/* Metric Summary Tiles */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {displayLabel}
                            </p>
                            <p className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                              {formatCurrency(displayAmount)}
                            </p>
                            {displayCount !== null && (
                              <p className="text-[10px] text-slate-400 tabular-nums">
                                {displayCount} {displayCount === 1 ? 'expense' : 'expenses'}
                              </p>
                            )}
                          </div>

                          {displayHealth !== null && (
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <HeartPulse className="w-3 h-3 text-rose-500" />
                                Health
                              </p>
                              <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                                {formatCurrency(displayHealth)}
                              </p>
                            </div>
                          )}

                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              All Recorded
                            </p>
                            <p className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                              {formatCurrency(summary.allTimeTotal)}
                            </p>
                          </div>
                        </div>

                        {/* Optional Shared Budget Status */}
                        {budgetEval && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                                Budget: {formatCurrency(budgetEval.limit)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                                  budgetEval.isOverBudget
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : budgetEval.status === 'warning'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {budgetEval.isOverBudget ? (
                                  <>
                                    <AlertOctagon className="w-3.5 h-3.5" />
                                    Over by {formatCurrency(budgetEval.overBy)}
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {formatCurrency(budgetEval.remaining)} left ({budgetEval.percentUsed}%)
                                  </>
                                )}
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  budgetEval.isOverBudget
                                    ? 'bg-rose-500'
                                    : budgetEval.status === 'warning'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${budgetEval.barPercent}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Category Breakdown */}
                        {sortedCategories.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Category Breakdown
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {sortedCategories.map(([cat, amt]) => {
                                const pct = displayAmount > 0 ? Math.round((amt / displayAmount) * 100) : 0;
                                return (
                                  <div
                                    key={cat}
                                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs tabular-nums"
                                  >
                                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                                      {cat}
                                    </span>
                                    <span className="font-bold text-slate-900 dark:text-slate-100 shrink-0">
                                      {formatCurrency(amt)}{' '}
                                      <span className="text-[10px] text-slate-400 font-normal">({pct}%)</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 tabular-nums">
                          <span>Consent granted: {formatDate(summary.agreedAt)}</span>
                          <span>Updated: {formatDateTime(summary.generatedAt)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SHARE MY SUMMARY (GRANT CONSENT) */}
      {activeTab === 'share' && (
        <div className="space-y-4">
          {/* Privacy Agreement Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Consent-Based Summary Sharing
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Only approved family/friends can view your <strong>aggregated expense totals</strong> (monthly, yearly, category breakdown, health total, and optional budget status). Receipt photos, personal notes, loans, and FD certificates are <strong>never shared</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsShareDrawerOpen(true)}
                disabled={isPublishing}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Share2 className="w-4 h-4" />
                {isPublishing ? 'Publishing...' : 'Add Person & Agree to Share'}
              </button>

              <button
                type="button"
                onClick={handleCheckRequestsClick}
                disabled={isRefreshing}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`w-4 h-4 text-emerald-500 ${isRefreshing ? 'animate-spin' : ''}`} />
                {isRefreshing ? 'Checking...' : 'Check Incoming Requests'}
              </button>

              {familyConfig.grantedShares.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleCopyText(encodeFamilyShareCode(myPreviewSummary), 'my-code')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  {copiedId === 'my-code' ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" />
                      Share Code Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-emerald-500" />
                      Copy Share Code
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* List of Granted Permissions */}
          {familyConfig.grantedShares.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <FileCheck2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Not Sharing With Anyone Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tap &quot;Grant Permission&quot; to authorize a specific family member or friend&apos;s Gmail to view your expense summary. You can revoke access anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {familyConfig.grantedShares.map(share => {
                const shareUnread = unreadFamilyMessagesByEmail[normalizeEmail(share.viewerEmail)] || 0;
                const shareThread = getThreadMessages(familyMessages, user.email, share.viewerEmail);
                const shareLatest = shareThread[shareThread.length - 1];
                const shareDisplayName = share.viewerName || share.viewerEmail.split('@')[0];
                const sharePicture =
                  familyAvatars[normalizeEmail(share.viewerEmail)] || share.viewerPicture;

                return (
                <div
                  key={share.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <UserAvatar
                      src={sharePicture}
                      name={shareDisplayName}
                      sizeClass="w-10 h-10"
                      textSizeClass="text-sm"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {share.viewerName || share.viewerEmail}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {share.relationship}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          Agreed
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{share.viewerEmail}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        Agreed on {formatDate(share.agreedAt)} •{' '}
                        {share.includeBudgetStatus ? 'Includes budget status' : 'Totals only'}
                      </p>
                      {shareLatest && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate max-w-md flex items-center gap-1 pt-0.5">
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {normalizeEmail(shareLatest.senderEmail) === normalizeEmail(user.email)
                              ? `You: ${shareLatest.text}`
                              : `${shareDisplayName}: ${shareLatest.text}`}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setChatPeer({
                          email: share.viewerEmail,
                          name: shareDisplayName,
                          picture: sharePicture,
                          relationship: share.relationship,
                          initialShowVideoMenu: true
                        })
                      }
                      className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1 transition"
                      title={`Video Call ${shareDisplayName}`}
                      aria-label={`Video Call ${shareDisplayName}`}
                    >
                      <Video className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setChatPeer({
                          email: share.viewerEmail,
                          name: shareDisplayName,
                          picture: sharePicture,
                          relationship: share.relationship
                        })
                      }
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                        shareUnread > 0
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      Message
                      {shareUnread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-white text-emerald-700 text-[10px] font-black tabular-nums leading-none">
                          {shareUnread}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRevokeShare(share)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-bold transition"
                    >
                      Revoke Permission
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SLIDE-UP DRAWER 1: ADD FAMILY / FRIEND */}
      {isAddDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsAddDrawerOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Add Family or Friend Account
              </h3>
              <button
                type="button"
                onClick={() => setIsAddDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddConnection} className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mom, Dad, Rahul"
                  value={newMemberName}
                  onChange={e => setNewMemberName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Their Gmail Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="family@gmail.com"
                  value={newMemberEmail}
                  onChange={e => setNewMemberEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Relationship
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Family', 'Friend'] as FamilyRelationship[]).map(rel => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setNewMemberRel(rel)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
                        newMemberRel === rel
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Add Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-UP DRAWER 2: GRANT SHARING PERMISSION */}
      {isShareDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsShareDrawerOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Permission Agreement & Share
              </h3>
              <button
                type="button"
                onClick={() => setIsShareDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGrantSharePermission} className="p-5 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Family / Friend Gmail *
                </label>
                <input
                  type="email"
                  required
                  placeholder="viewer@gmail.com"
                  value={shareViewerEmail}
                  onChange={e => setShareViewerEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Label / Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Arya"
                    value={shareViewerName}
                    onChange={e => setShareViewerName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Relationship
                  </label>
                  <select
                    value={shareRel}
                    onChange={e => setShareRel(e.target.value as FamilyRelationship)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
                  >
                    <option value="Family">Family</option>
                    <option value="Friend">Friend</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[44px]">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Include Under/Over Budget status
                </span>
                <input
                  type="checkbox"
                  checked={shareIncludeBudget}
                  onChange={e => setShareIncludeBudget(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              {/* Explicit Permission Agreement Checkbox */}
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareConsentChecked}
                  onChange={e => setShareConsentChecked(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                />
                <span className="text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed">
                  <strong>Permission Agreement:</strong> I agree to let{' '}
                  <strong>{shareViewerEmail.trim() || 'this account'}</strong> view my read-only expense summary (monthly/yearly totals, category totals, health total{shareIncludeBudget ? ', and budget status' : ''}). Receipt photos, notes, loans, and deposits are excluded. I can revoke access anytime.
                </span>
              </label>

              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsShareDrawerOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!shareConsentChecked || isPublishing}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Agree & Share
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-UP DRAWER 3: IMPORT SHARE CODE */}
      {isImportDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsImportDrawerOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Import Consented Share Code
              </h3>
              <button
                type="button"
                onClick={() => setIsImportDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportCodeSubmit} className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Relationship
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Family', 'Friend'] as FamilyRelationship[]).map(rel => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setImportRel(rel)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
                        importRel === rel
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Paste Share Code (SCORPIO-FAM1:...)
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="SCORPIO-FAM1:..."
                  value={importCodeText}
                  onChange={e => setImportCodeText(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.txt"
                onChange={handleImportFile}
                className="hidden"
              />

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  Load JSON File
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Import Summary
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {chatPeer && (
        <FamilyChatModal
          peerEmail={chatPeer.email}
          peerName={chatPeer.name}
          peerPicture={chatPeer.picture}
          relationship={chatPeer.relationship}
          initialShowVideoMenu={chatPeer.initialShowVideoMenu}
          onClose={() => setChatPeer(null)}
        />
      )}
    </div>
  );
};
