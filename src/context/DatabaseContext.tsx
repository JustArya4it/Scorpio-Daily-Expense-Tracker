import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getDatabaseForUser, ScorpioDatabase } from '../db';
import { useAuth } from './AuthContext';
import {
  fetchFamilyMessagesFromDrive,
  fetchIncomingPermissionRequestsFromDrive,
  fetchSharedFamilySummariesFromDrive,
  fetchVideoCallSignalsFromDrive,
  publishFamilyMessagesToDrive,
  publishFamilySummaryToDrive,
  publishVideoCallSignalToDrive,
  syncWithGoogleDrive
} from '../services/googleDrive';
import {
  clearLocalCallSignal,
  loadLocalCallSignals,
  pushLocalCallSignal
} from '../utils/webrtcCall';
import {
  installAudioUnlockListeners,
  playCallEndedSound,
  playMessageReceivedSound,
  playMessageSentSound,
  primeSoundAudio
} from '../utils/soundEffects';
import { loadBudgetConfig, saveBudgetConfig } from '../utils/budget';
import {
  buildPrivacySafeFamilySummary,
  decodePermissionRequestToken,
  loadFamilyConfig,
  loadLocalPermissionRequests,
  pushLocalConsentConfirmation,
  removeLocalPermissionRequest,
  saveFamilyConfig
} from '../utils/familySharing';
import {
  computeUnreadByEmail,
  isValidPhotoUrl,
  loadFamilyAvatars,
  loadFamilyMessages,
  loadLocalIncomingFamilyMessages,
  loadMessageReadMap,
  mergeFamilyMessages,
  normalizeEmail,
  pushLocalFamilyMessage,
  saveFamilyAvatars,
  saveFamilyMessages,
  saveMessageReadMap
} from '../utils/familyMessages';
import type {
  ActiveVideoCallState,
  BillType,
  BudgetConfig,
  ExpenseCategory,
  FamilyConfig,
  FamilyMessage,
  FamilyPermissionRequest,
  GrantedFamilyShare,
  HealthSubCategory,
  PaymentMode,
  ReceiptAttachment,
  SyncStatus,
  SyncNotification,
  VideoCallSignal
} from '../types';
import { addSharedContentListener, consumePendingShare } from '../services/upiService';
import { performOCR } from '../utils/ocr';
import { compressImage } from '../utils/imageCompression';
import { guessShareDestination, parseBankOrUpiText, parseUpiUri, type ShareDestination } from '../utils/upiParser';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
import {
  getLendReminderKey,
  scheduleLendReturnNotification,
  showLocalNotification
} from '../services/notifications';

export interface SharedExpenseDraft {
  amount?: number;
  date?: string;
  category?: ExpenseCategory;
  paymentMode?: PaymentMode;
  notes?: string;
  upiId?: string;
  payeeName?: string;
  payee?: string;
  receipt?: ReceiptAttachment;
  rawSharedText?: string;
  rawOcrText?: string;
  targetDestination?: ShareDestination;
  suggestedDestination?: ShareDestination;
  suggestedHealthSubCategory?: HealthSubCategory;
  suggestedBillType?: BillType;
  suggestionReason?: string;
}

interface DatabaseContextType {
  db: ScorpioDatabase;
  syncStatus: SyncStatus;
  syncNotification: SyncNotification | null;
  dismissSyncNotification: () => void;
  triggerSync: (options?: { silent?: boolean }) => Promise<void>;
  scheduleAutoSync: (delayMs?: number) => void;
  isOnline: boolean;
  budgetConfig: BudgetConfig | null;
  updateBudgetConfig: (next: BudgetConfig | null) => void;
  familyConfig: FamilyConfig;
  updateFamilyConfig: (next: FamilyConfig) => void;
  incomingRequests: FamilyPermissionRequest[];
  incomingPermissionRequest: FamilyPermissionRequest | null;
  hidePermissionPopupForSession: () => void;
  denyPermissionRequest: (req: FamilyPermissionRequest) => void;
  approvePermissionRequest: (req: FamilyPermissionRequest, includeBudget?: boolean) => Promise<void>;
  checkIncomingPermissionRequests: (overrideToken?: string, throwOnAuthError?: boolean) => Promise<FamilyPermissionRequest[]>;
  familyMessages: FamilyMessage[];
  familyAvatars: Record<string, string>;
  unreadFamilyMessagesByEmail: Record<string, number>;
  totalUnreadFamilyMessages: number;
  sendFamilyMessage: (
    recipientEmail: string,
    recipientName: string,
    text: string
  ) => Promise<{ ok: boolean; syncedToDrive: boolean; error?: string }>;
  refreshFamilyMessages: (overrideToken?: string, throwOnAuthError?: boolean) => Promise<FamilyMessage[]>;
  markFamilyThreadRead: (peerEmail: string) => void;
  activeVideoCall: ActiveVideoCallState | null;
  setActiveVideoCall: React.Dispatch<React.SetStateAction<ActiveVideoCallState | null>>;
  incomingVideoCall: VideoCallSignal | null;
  startVideoCall: (peerEmail: string, peerName: string, peerPicture?: string) => void;
  answerIncomingCall: () => void;
  declineIncomingCall: () => Promise<void>;
  publishCallSignal: (signal: VideoCallSignal, peerEmail: string) => Promise<void>;
  fetchPeerCallSignal: (callId: string) => Promise<VideoCallSignal | null>;
  endActiveVideoCall: (peerEmail?: string) => Promise<void>;
  pendingSharedChoice: SharedExpenseDraft | null;
  chooseSharedDestination: (dest: ShareDestination) => void;
  dismissSharedChoice: () => void;
  pendingSharedExpense: SharedExpenseDraft | null;
  processingSharedExpense: boolean;
  clearPendingSharedExpense: () => void;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, hasFamilyDriveReadScope, refreshAccessToken } = useAuth();
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const db = useMemo(() => {
    return getDatabaseForUser(user.email);
  }, [user.email]);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    const saved = localStorage.getItem(`scorpio_last_synced_${user.email}`);
    return {
      state: navigator.onLine ? (saved ? 'synced' : 'idle') : 'offline',
      lastSyncedAt: saved || null
    };
  });

  const [syncNotification, setSyncNotification] = useState<SyncNotification | null>(null);
  const dismissSyncNotification = useCallback(() => {
    setSyncNotification(null);
  }, []);

  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig | null>(() => loadBudgetConfig(user.email));
  const [familyConfig, setFamilyConfig] = useState<FamilyConfig>(() => loadFamilyConfig(user.email));
  const [incomingRequests, setIncomingRequests] = useState<FamilyPermissionRequest[]>([]);
  const [isPopupHidden, setIsPopupHidden] = useState(false);
  const notifiedRequestIdsRef = useRef<Set<string>>(new Set());
  const [familyMessages, setFamilyMessages] = useState<FamilyMessage[]>(() => loadFamilyMessages(user.email));
  const [familyAvatars, setFamilyAvatars] = useState<Record<string, string>>(() => loadFamilyAvatars(user.email));
  const [messageReadMap, setMessageReadMap] = useState<Record<string, string>>(() => loadMessageReadMap(user.email));
  const notifiedMessageIdsRef = useRef<Set<string>>(new Set());
  const [activeVideoCall, setActiveVideoCall] = useState<ActiveVideoCallState | null>(null);
  const [incomingVideoCall, setIncomingVideoCall] = useState<VideoCallSignal | null>(null);
  const handledCallIdsRef = useRef<Set<string>>(new Set());
  const [pendingSharedChoice, setPendingSharedChoice] = useState<SharedExpenseDraft | null>(null);
  const [pendingSharedExpense, setPendingSharedExpense] = useState<SharedExpenseDraft | null>(null);
  const [processingSharedExpense, setProcessingSharedExpense] = useState(false);

  const chooseSharedDestination = useCallback((dest: ShareDestination) => {
    if (!pendingSharedChoice) return;
    setPendingSharedExpense({
      ...pendingSharedChoice,
      targetDestination: dest
    });
    setPendingSharedChoice(null);
  }, [pendingSharedChoice]);

  const dismissSharedChoice = useCallback(() => {
    setPendingSharedChoice(null);
  }, []);

  const clearPendingSharedExpense = useCallback(() => {
    setPendingSharedExpense(null);
  }, []);

  // Listen for Android Share Sheet receipts/text (e.g. Share from ICICI iMobile)
  const checkAndroidSharedContent = useCallback(async () => {
    const share = await consumePendingShare();
    if (!share) return;

    setProcessingSharedExpense(true);
    try {
      if (share.type === 'image' && share.dataUrl) {
        let ocrText = '';
        try {
          const ocr = await Promise.race([
            performOCR(share.dataUrl),
            new Promise<{ rawText: string }>((resolve) =>
              window.setTimeout(() => resolve({ rawText: '' }), 8000)
            )
          ]);
          ocrText = ocr.rawText || '';
        } catch (err) {
          console.warn('Shared receipt OCR warning:', err);
        }

        let attachment: ReceiptAttachment | undefined;
        try {
          const resp = await fetch(share.dataUrl);
          const blob = await resp.blob();
          const file = new File([blob], `shared_upi_${Date.now()}.jpg`, { type: 'image/jpeg' });
          const compressed = await compressImage(file);
          attachment = {
            id: `${Date.now()}_shared`,
            name: file.name,
            dataUrl: compressed.dataUrl,
            ocrText,
            sizeBytes: compressed.sizeBytes,
            uploadedAt: new Date().toISOString()
          };
        } catch {
          attachment = {
            id: `${Date.now()}_shared`,
            name: `shared_upi_${Date.now()}.jpg`,
            dataUrl: share.dataUrl,
            ocrText,
            sizeBytes: share.dataUrl.length,
            uploadedAt: new Date().toISOString()
          };
        }

        const combined = `${ocrText}\n${share.text || ''}`.trim();
        const parsed = parseBankOrUpiText(combined);
        const guess = guessShareDestination(combined);
        setPendingSharedChoice({
          amount: parsed.amount,
          date: parsed.date,
          category: parsed.suggestedCategory,
          paymentMode: parsed.paymentMode || 'UPI',
          notes: parsed.notes,
          payee: parsed.payee,
          receipt: attachment,
          rawOcrText: ocrText,
          suggestedDestination: guess.destination,
          suggestedHealthSubCategory: guess.healthSubCategory,
          suggestedBillType: guess.billType,
          suggestionReason: guess.reason
        });
      } else if (share.type === 'text' && share.text) {
        const uri = parseUpiUri(share.text);
        if (uri) {
          const guess = guessShareDestination(`${uri.payeeName || ''} ${uri.note || ''} ${uri.payeeAddress || ''}`);
          setPendingSharedChoice({
            amount: uri.amount,
            upiId: uri.payeeAddress,
            payeeName: uri.payeeName,
            payee: uri.payeeName || uri.payeeAddress,
            notes: uri.note,
            paymentMode: 'UPI',
            suggestedDestination: guess.destination,
            suggestedHealthSubCategory: guess.healthSubCategory,
            suggestedBillType: guess.billType,
            suggestionReason: guess.reason
          });
        } else {
          const parsed = parseBankOrUpiText(share.text);
          const guess = guessShareDestination(share.text);
          setPendingSharedChoice({
            amount: parsed.amount,
            date: parsed.date,
            category: parsed.suggestedCategory,
            paymentMode: parsed.paymentMode || 'UPI',
            notes: parsed.notes,
            payee: parsed.payee,
            rawSharedText: share.text,
            suggestedDestination: guess.destination,
            suggestedHealthSubCategory: guess.healthSubCategory,
            suggestedBillType: guess.billType,
            suggestionReason: guess.reason
          });
        }
      }
    } finally {
      setProcessingSharedExpense(false);
    }
  }, []);

  useEffect(() => {
    checkAndroidSharedContent();
    let cleanup: () => void = () => {};
    let active = true;
    addSharedContentListener(() => {
      checkAndroidSharedContent();
    }).then((fn) => {
      if (active) cleanup = fn;
      else fn();
    });
    return () => {
      active = false;
      cleanup();
    };
  }, [checkAndroidSharedContent]);

  const filterActionableRequests = useCallback(
    (candidates: FamilyPermissionRequest[], cfg: FamilyConfig): FamilyPermissionRequest[] => {
      const agreedEmails = new Set(
        cfg.grantedShares.filter(s => s.agreed).map(s => s.viewerEmail.toLowerCase().trim())
      );
      const dismissedIds = new Set((cfg.dismissedRequestIds || []).map(x => x.toLowerCase()));
      const seenRequesters = new Map<string, FamilyPermissionRequest>();

      for (const req of candidates) {
        const reqEmail = req.requesterEmail.toLowerCase().trim();
        if (!user.isGuest && reqEmail === user.email.toLowerCase().trim()) continue;
        if (agreedEmails.has(reqEmail)) continue;
        if (dismissedIds.has(req.id.toLowerCase())) continue;
        if (!seenRequesters.has(reqEmail)) {
          seenRequesters.set(reqEmail, req);
        }
      }
      return Array.from(seenRequesters.values());
    },
    [user.email, user.isGuest]
  );

  const checkIncomingPermissionRequests = useCallback(
    async (overrideToken?: string, throwOnAuthError: boolean = false): Promise<FamilyPermissionRequest[]> => {
      const cfg = loadFamilyConfig(user.email);
      const candidates: FamilyPermissionRequest[] = [];

      // 1. Check URL ?famReq= parameter (works via WhatsApp / Share link)
      try {
        const href = window.location.href;
        if (href.includes('famReq=')) {
          const decoded = decodePermissionRequestToken(href);
          if (decoded) {
            if (user.isGuest || decoded.targetEmail.toLowerCase() === user.email.toLowerCase()) {
              candidates.push({ ...decoded, source: 'link' });
            }
          }
        }
      } catch {}

      // 2. Check local inbox (for multi-account testing on same device)
      if (!user.isGuest) {
        candidates.push(...loadLocalPermissionRequests(user.email));
      }

      // 3. Check Google Drive shared requests
      const tokenToUse = overrideToken || accessToken;
      if (!user.isGuest && tokenToUse && navigator.onLine) {
        try {
          const driveReqs = await fetchIncomingPermissionRequestsFromDrive(tokenToUse, user.email, {
            throwOnAuthError
          });
          candidates.push(...driveReqs);
        } catch (err) {
          if (throwOnAuthError) throw err;
        }
      }

      const actionable = filterActionableRequests(candidates, cfg);
      const reqAvatars: Record<string, string> = {};
      for (const req of actionable) {
        const em = normalizeEmail(req.requesterEmail);
        if (em && isValidPhotoUrl(req.requesterPicture)) {
          reqAvatars[em] = req.requesterPicture.trim();
        }
      }
      if (Object.keys(reqAvatars).length > 0) {
        setFamilyAvatars(prev => {
          const next = { ...prev, ...reqAvatars };
          saveFamilyAvatars(user.email, next);
          return next;
        });
      }
      setIncomingRequests(actionable);
      if (actionable.length > 0) {
        setIsPopupHidden(false);

        // Notify immediately for newly arrived permission requests
        const freshReqs = actionable.filter(r => !notifiedRequestIdsRef.current.has(r.id));
        if (freshReqs.length > 0) {
          freshReqs.forEach(r => notifiedRequestIdsRef.current.add(r.id));
          const first = freshReqs[0];
          const bodyMsg = `${first.requesterName} (${first.requesterEmail}) wants to view your expense summary as ${first.relationship}.`;

          setSyncNotification({
            id: `perm-${first.id}`,
            title: 'Permission Request',
            message: bodyMsg,
            kind: 'permission_request',
            actionRoute: '/family',
            stats: {
              newExpenses: 0,
              newBills: 0,
              newLoans: 0,
              newDeposits: 0,
              totalNew: freshReqs.length
            },
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          });

          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification('Scorpio Finance — Permission Request', {
                body: bodyMsg,
                icon: '/favicon.ico'
              });
            } catch {}
          }
        }
      }
      return actionable;
    },
    [user.email, user.isGuest, accessToken, filterActionableRequests]
  );

  const hidePermissionPopupForSession = useCallback(() => {
    setIsPopupHidden(true);
  }, []);

  const clearUrlRequestToken = () => {
    try {
      if (window.location.href.includes('famReq=')) {
        window.history.replaceState(null, '', window.location.pathname + '#/family');
      }
    } catch {}
  };

  const denyPermissionRequest = useCallback(
    (req: FamilyPermissionRequest) => {
      const cfg = loadFamilyConfig(user.email);
      const dismissed = new Set(cfg.dismissedRequestIds || []);
      dismissed.add(req.id);
      const updated: FamilyConfig = {
        ...cfg,
        dismissedRequestIds: Array.from(dismissed),
        updatedAt: new Date().toISOString()
      };
      saveFamilyConfig(user.email, updated);
      setFamilyConfig(updated);
      removeLocalPermissionRequest(user.email, req.requesterEmail);
      setIncomingRequests(prev => prev.filter(r => r.requesterEmail.toLowerCase() !== req.requesterEmail.toLowerCase()));
      clearUrlRequestToken();
    },
    [user.email]
  );

  const approvePermissionRequest = useCallback(
    async (req: FamilyPermissionRequest, includeBudget: boolean = true) => {
      if (user.isGuest) return;
      const viewerEmail = req.requesterEmail.toLowerCase().trim();
      const cfg = loadFamilyConfig(user.email);
      const budgetCfg = loadBudgetConfig(user.email);
      const expenses = await db.expenses.toArray();

      const newShare: GrantedFamilyShare = {
        id: `${Date.now()}`,
        viewerEmail,
        viewerName: req.requesterName,
        viewerPicture: req.requesterPicture,
        relationship: req.relationship || 'Family',
        agreed: true,
        agreedAt: new Date().toISOString(),
        includeBudgetStatus: includeBudget
      };

      const nextShares = [
        newShare,
        ...cfg.grantedShares.filter(s => s.viewerEmail.toLowerCase() !== viewerEmail)
      ];

      let summaryFileId = cfg.summaryFileId;
      let finalShares = nextShares;

      if (accessToken && navigator.onLine) {
        const res = await publishFamilySummaryToDrive(
          user.email,
          user.name,
          accessToken,
          expenses,
          budgetCfg,
          nextShares,
          user.picture
        );
        summaryFileId = res.fileId;
        finalShares = res.updatedShares;
      }

      const summary = buildPrivacySafeFamilySummary(
        user.email,
        user.name,
        expenses,
        budgetCfg,
        finalShares,
        user.picture
      );
      pushLocalConsentConfirmation(viewerEmail, summary);
      removeLocalPermissionRequest(user.email, viewerEmail);

      const updated: FamilyConfig = {
        ...cfg,
        summaryFileId,
        grantedShares: finalShares,
        updatedAt: new Date().toISOString()
      };
      saveFamilyConfig(user.email, updated);
      setFamilyConfig(updated);
      setIncomingRequests(prev => prev.filter(r => r.requesterEmail.toLowerCase() !== viewerEmail));
      clearUrlRequestToken();
    },
    [user.email, user.name, user.picture, user.isGuest, accessToken, db]
  );

  const incomingPermissionRequest = !isPopupHidden && incomingRequests.length > 0 ? incomingRequests[0] : null;

  const unreadFamilyMessagesByEmail = useMemo(
    () => computeUnreadByEmail(familyMessages, user.email, messageReadMap),
    [familyMessages, user.email, messageReadMap]
  );

  const totalUnreadFamilyMessages = useMemo(
    () => Object.values(unreadFamilyMessagesByEmail).reduce((sum, n) => sum + n, 0),
    [unreadFamilyMessagesByEmail]
  );

  const markFamilyThreadRead = useCallback(
    (peerEmail: string) => {
      const peer = normalizeEmail(peerEmail);
      if (!peer) return;
      const nowIso = new Date().toISOString();
      setMessageReadMap(prev => {
        const next = { ...prev, [peer]: nowIso };
        saveMessageReadMap(user.email, next);
        return next;
      });
    },
    [user.email]
  );

  const refreshFamilyMessages = useCallback(
    async (overrideToken?: string, throwOnAuthError: boolean = false): Promise<FamilyMessage[]> => {
      const existing = loadFamilyMessages(user.email);
      const localIncoming = !user.isGuest ? loadLocalIncomingFamilyMessages(user.email) : [];
      let driveMsgs: FamilyMessage[] = [];
      const tokenToUse = overrideToken || accessToken;
      const normalizedMe = normalizeEmail(user.email);

      if (!user.isGuest && tokenToUse && navigator.onLine) {
        try {
          driveMsgs = await fetchFamilyMessagesFromDrive(tokenToUse, user.email, { throwOnAuthError });
        } catch (err) {
          if (throwOnAuthError) throw err;
        }
      }

      const { merged, newlyAddedIncoming } = mergeFamilyMessages(
        existing,
        [...localIncoming, ...driveMsgs],
        user.email
      );

      // Collect discovered profile pictures per member email
      const discoveredAvatars: Record<string, string> = {};
      if (normalizedMe && isValidPhotoUrl(user.picture)) {
        discoveredAvatars[normalizedMe] = user.picture.trim();
      }
      for (const m of merged) {
        const sEmail = normalizeEmail(m.senderEmail);
        if (sEmail && isValidPhotoUrl(m.senderPicture)) {
          discoveredAvatars[sEmail] = m.senderPicture.trim();
        }
      }
      if (Object.keys(discoveredAvatars).length > 0) {
        setFamilyAvatars(prev => {
          const next = { ...prev, ...discoveredAvatars };
          saveFamilyAvatars(user.email, next);
          return next;
        });
      }

      // Flush any locally queued outgoing messages once Drive is online
      let cleanedMessages = merged;
      if (!user.isGuest && tokenToUse && navigator.onLine) {
        const pendingOutbox = merged.filter(
          m => normalizeEmail(m.senderEmail) === normalizedMe && m.source !== 'drive'
        );
        if (pendingOutbox.length > 0) {
          try {
            await publishFamilyMessagesToDrive(user.email, user.name, tokenToUse, merged, user.picture);
            cleanedMessages = merged.map(m =>
              normalizeEmail(m.senderEmail) === normalizedMe ? { ...m, source: 'drive' as const } : m
            );
          } catch {}
        }
      }

      // Strip redundant data:image blobs inside stored messages now that familyAvatars caches them
      const compactForStorage = cleanedMessages.map(m =>
        m.senderPicture && m.senderPicture.startsWith('data:')
          ? { ...m, senderPicture: undefined }
          : m
      );

      if (compactForStorage.length !== existing.length || cleanedMessages !== merged || newlyAddedIncoming.length > 0) {
        saveFamilyMessages(user.email, compactForStorage);
      }
      setFamilyMessages(compactForStorage);

      if (newlyAddedIncoming.length > 0) {
        const currentReadMap = loadMessageReadMap(user.email);
        const unnotified = newlyAddedIncoming.filter(m => {
          if (notifiedMessageIdsRef.current.has(m.id)) return false;
          const lastReadIso = currentReadMap[normalizeEmail(m.senderEmail)] || '';
          return !lastReadIso || m.sentAt > lastReadIso;
        });

        if (unnotified.length > 0) {
          unnotified.forEach(m => notifiedMessageIdsRef.current.add(m.id));
          const latest = unnotified[unnotified.length - 1];
          const senderLabel = latest.senderName || latest.senderEmail;
          const notifTitle = `Message from ${senderLabel}`;
          const msgBody = unnotified.length > 1
            ? `${senderLabel}: "${latest.text}" (+${unnotified.length - 1} more)`
            : `${senderLabel}: "${latest.text}"`;

          setSyncNotification({
            id: `fam-msg-${latest.id}`,
            title: notifTitle,
            message: latest.text,
            kind: 'family_message',
            actionRoute: '/family',
            stats: {
              newExpenses: 0,
              newBills: 0,
              newLoans: 0,
              newDeposits: 0,
              totalNew: unnotified.length
            },
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          });

          showLocalNotification({
            id: `fam_msg_${latest.id}`,
            title: notifTitle,
            body: msgBody
          }).catch(() => {});
          playMessageReceivedSound();
        }
      }

      return compactForStorage;
    },
    [user.email, user.name, user.picture, user.isGuest, accessToken]
  );

  const sendFamilyMessage = useCallback(
    async (
      recipientEmail: string,
      recipientName: string,
      rawText: string
    ): Promise<{ ok: boolean; syncedToDrive: boolean; error?: string }> => {
      const text = rawText.trim();
      const targetEmail = normalizeEmail(recipientEmail);
      if (!text || !targetEmail || !targetEmail.includes('@')) {
        return { ok: false, syncedToDrive: false, error: 'Valid recipient Gmail and message text required.' };
      }

      const newMsg: FamilyMessage = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        senderEmail: normalizeEmail(user.email),
        senderName: user.name || user.email.split('@')[0],
        ...(isValidPhotoUrl(user.picture) && !user.picture.startsWith('data:')
          ? { senderPicture: user.picture }
          : {}),
        recipientEmail: targetEmail,
        recipientName: recipientName?.trim() || undefined,
        text,
        sentAt: new Date().toISOString(),
        source: 'local'
      };

      const existing = loadFamilyMessages(user.email);
      let nextMessages = [...existing, newMsg];
      saveFamilyMessages(user.email, nextMessages);
      pushLocalFamilyMessage({
        ...newMsg,
        ...(isValidPhotoUrl(user.picture) ? { senderPicture: user.picture } : {})
      });
      setFamilyMessages(nextMessages);
      markFamilyThreadRead(targetEmail);
      primeSoundAudio();
      playMessageSentSound();

      if (user.isGuest || !navigator.onLine) {
        return {
          ok: true,
          syncedToDrive: false,
          error: user.isGuest ? 'Guest mode: saved locally only.' : 'Offline: queued to send when online.'
        };
      }

      let tokenToUse = accessToken;
      if (!tokenToUse) {
        tokenToUse = await refreshAccessToken(false);
      }
      if (!tokenToUse) {
        return { ok: true, syncedToDrive: false, error: 'Google session expired; queued locally.' };
      }

      const publishWithToken = async (tok: string) => {
        await publishFamilyMessagesToDrive(user.email, user.name, tok, nextMessages, user.picture);
      };

      try {
        await publishWithToken(tokenToUse);
        nextMessages = nextMessages.map(m => (m.id === newMsg.id ? { ...m, source: 'drive' as const } : m));
        saveFamilyMessages(user.email, nextMessages);
        setFamilyMessages(nextMessages);
        return { ok: true, syncedToDrive: true };
      } catch (err: any) {
        const msg = err?.message || '';
        if (msg.includes('401') || msg.includes('UNAUTHENTICATED')) {
          const freshToken = await refreshAccessToken(false);
          if (freshToken) {
            try {
              await publishWithToken(freshToken);
              nextMessages = nextMessages.map(m => (m.id === newMsg.id ? { ...m, source: 'drive' as const } : m));
              saveFamilyMessages(user.email, nextMessages);
              setFamilyMessages(nextMessages);
              return { ok: true, syncedToDrive: true };
            } catch {}
          }
        }
        return { ok: true, syncedToDrive: false, error: err?.message || 'Drive upload delayed; saved locally.' };
      }
    },
    [user.email, user.name, user.picture, user.isGuest, accessToken, refreshAccessToken, markFamilyThreadRead]
  );

  const publishCallSignal = useCallback(
    async (signal: VideoCallSignal, peerEmail: string) => {
      const targetEmail = normalizeEmail(peerEmail);
      pushLocalCallSignal(targetEmail, signal);
      if (user.isGuest || !navigator.onLine) return;

      let tokenToUse = accessToken;
      if (!tokenToUse) {
        tokenToUse = await refreshAccessToken(false);
      }
      if (!tokenToUse) return;

      try {
        await publishVideoCallSignalToDrive(user.email, tokenToUse, signal, targetEmail);
      } catch (err: any) {
        const msg = err?.message || '';
        if (msg.includes('401') || msg.includes('UNAUTHENTICATED')) {
          const fresh = await refreshAccessToken(false);
          if (fresh) {
            await publishVideoCallSignalToDrive(user.email, fresh, signal, targetEmail).catch(() => {});
          }
        }
      }
    },
    [user.email, user.isGuest, accessToken, refreshAccessToken]
  );

  const fetchPeerCallSignal = useCallback(
    async (callId: string): Promise<VideoCallSignal | null> => {
      const candidates: VideoCallSignal[] = [];
      if (!user.isGuest) {
        candidates.push(...loadLocalCallSignals(user.email));
      }
      if (!user.isGuest && accessToken && navigator.onLine) {
        try {
          const driveSignals = await fetchVideoCallSignalsFromDrive(accessToken, user.email);
          candidates.push(...driveSignals);
        } catch {}
      }
      const matching = candidates
        .filter(s => s.callId === callId && s.status !== 'ringing')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return matching[0] || null;
    },
    [user.email, user.isGuest, accessToken]
  );

  const checkIncomingVideoCalls = useCallback(async () => {
    if (user.isGuest || activeVideoCall) return;
    const normalizedMe = normalizeEmail(user.email);
    const candidates: VideoCallSignal[] = [...loadLocalCallSignals(user.email)];
    if (accessToken && navigator.onLine) {
      try {
        const driveSignals = await fetchVideoCallSignalsFromDrive(accessToken, user.email, 120000);
        candidates.push(...driveSignals);
      } catch {}
    }

    const ringing = candidates
      .filter(
        s =>
          s.status === 'ringing' &&
          normalizeEmail(s.calleeEmail) === normalizedMe &&
          normalizeEmail(s.callerEmail) !== normalizedMe &&
          Boolean(s.offerSdp) &&
          !handledCallIdsRef.current.has(s.callId)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    if (ringing.length > 0) {
      const latest = ringing[0];
      if (isValidPhotoUrl(latest.callerPicture)) {
        const cEmail = normalizeEmail(latest.callerEmail);
        setFamilyAvatars(prev => {
          const next = { ...prev, [cEmail]: latest.callerPicture! };
          saveFamilyAvatars(user.email, next);
          return next;
        });
      }
      setIncomingVideoCall(latest);
      if (!incomingVideoCall || incomingVideoCall.callId !== latest.callId) {
        showLocalNotification({
          id: `call_${latest.callId}`,
          title: `Incoming Video Call`,
          body: `${latest.callerName || latest.callerEmail} is calling you on Scorpio Video.`
        }).catch(() => {});
      }
    } else if (incomingVideoCall) {
      // Clear ring screen if caller cancelled/ended the call
      const terminated = candidates.find(
        s => s.callId === incomingVideoCall.callId && (s.status === 'ended' || s.status === 'declined')
      );
      if (terminated) {
        handledCallIdsRef.current.add(incomingVideoCall.callId);
        setIncomingVideoCall(null);
      }
    }
  }, [user.email, user.isGuest, accessToken, activeVideoCall, incomingVideoCall]);

  const startVideoCall = useCallback(
    (peerEmail: string, peerName: string, peerPicture?: string) => {
      const targetEmail = normalizeEmail(peerEmail);
      if (!targetEmail || !targetEmail.includes('@')) return;
      primeSoundAudio();
      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      handledCallIdsRef.current.add(callId);
      setIncomingVideoCall(null);
      setActiveVideoCall({
        role: 'caller',
        callId,
        peerEmail: targetEmail,
        peerName: peerName || targetEmail.split('@')[0],
        peerPicture: peerPicture || familyAvatars[targetEmail],
        status: 'starting'
      });
    },
    [familyAvatars]
  );

  const answerIncomingCall = useCallback(() => {
    if (!incomingVideoCall) return;
    primeSoundAudio();
    const callerEmail = normalizeEmail(incomingVideoCall.callerEmail);
    handledCallIdsRef.current.add(incomingVideoCall.callId);
    clearLocalCallSignal(user.email, incomingVideoCall.callId);
    setActiveVideoCall({
      role: 'callee',
      callId: incomingVideoCall.callId,
      peerEmail: callerEmail,
      peerName: incomingVideoCall.callerName || callerEmail.split('@')[0],
      peerPicture: incomingVideoCall.callerPicture || familyAvatars[callerEmail],
      status: 'connecting',
      offerSdp: incomingVideoCall.offerSdp
    });
    setIncomingVideoCall(null);
  }, [incomingVideoCall, familyAvatars, user.email]);

  const declineIncomingCall = useCallback(async () => {
    if (!incomingVideoCall) return;
    primeSoundAudio();
    playCallEndedSound();
    const req = incomingVideoCall;
    handledCallIdsRef.current.add(req.callId);
    clearLocalCallSignal(user.email, req.callId);
    setIncomingVideoCall(null);
    await publishCallSignal(
      {
        ...req,
        status: 'declined',
        offerSdp: undefined,
        updatedAt: new Date().toISOString()
      },
      req.callerEmail
    );
  }, [incomingVideoCall, user.email, publishCallSignal]);

  const endActiveVideoCall = useCallback(
    async (peerEmailOverride?: string) => {
      const current = activeVideoCall;
      setActiveVideoCall(null);
      if (!current) return;
      primeSoundAudio();
      playCallEndedSound();
      const peer = normalizeEmail(peerEmailOverride || current.peerEmail);
      clearLocalCallSignal(user.email, current.callId);
      await publishCallSignal(
        {
          callId: current.callId,
          callerEmail: current.role === 'caller' ? normalizeEmail(user.email) : peer,
          callerName: user.name || user.email,
          calleeEmail: current.role === 'caller' ? peer : normalizeEmail(user.email),
          status: 'ended',
          updatedAt: new Date().toISOString()
        },
        peer
      );
    },
    [activeVideoCall, user.email, user.name, publishCallSignal]
  );

  useEffect(() => {
    const cleanupAudio = installAudioUnlockListeners();
    setBudgetConfig(loadBudgetConfig(user.email));
    setFamilyConfig(loadFamilyConfig(user.email));
    setFamilyMessages(loadFamilyMessages(user.email));
    setFamilyAvatars(loadFamilyAvatars(user.email));
    setMessageReadMap(loadMessageReadMap(user.email));
    checkIncomingPermissionRequests();
    refreshFamilyMessages();
    checkIncomingVideoCalls();

    const onHashChange = () => {
      checkIncomingPermissionRequests();
    };
    window.addEventListener('hashchange', onHashChange);

    // Periodically check Drive for incoming permission requests & family messages while app is active
    const pollInterval = window.setInterval(() => {
      if (!user.isGuest && accessToken && navigator.onLine && document.visibilityState === 'visible') {
        checkIncomingPermissionRequests();
        refreshFamilyMessages();
      }
    }, 25000);

    // Poll faster for incoming video call rings when app is visible
    const callPollInterval = window.setInterval(() => {
      if (!user.isGuest && navigator.onLine && document.visibilityState === 'visible') {
        checkIncomingVideoCalls();
      }
    }, 6000);

    return () => {
      cleanupAudio();
      window.removeEventListener('hashchange', onHashChange);
      window.clearInterval(pollInterval);
      window.clearInterval(callPollInterval);
    };
  }, [user.email, user.isGuest, accessToken, checkIncomingPermissionRequests, refreshFamilyMessages, checkIncomingVideoCalls]);

  // Auto-dismiss sync notification after 7 seconds
  useEffect(() => {
    if (syncNotification) {
      const timer = setTimeout(() => {
        setSyncNotification(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [syncNotification]);

  const isSyncingRef = useRef(false);
  const syncPendingRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  // Core sync executor
  const triggerSync = useCallback(async (options?: { silent?: boolean }) => {
    const isSilent = options?.silent ?? false;

    if (!navigator.onLine) {
      if (!isSilent) {
        alert('You are currently offline. Local changes are safely stored and will sync when you reconnect.');
      }
      return;
    }

    if (user.isGuest || !accessToken) {
      if (!isSilent) {
        alert('Please sign in with your Gmail ID to enable Google Drive sync.');
      }
      return;
    }

    if (isSyncingRef.current) {
      syncPendingRef.current = true;
      return;
    }

    isSyncingRef.current = true;
    setSyncStatus(prev => ({ ...prev, state: 'syncing', error: undefined }));

    const runSyncWithToken = async (tokenToUse: string) => {
      const res = await syncWithGoogleDrive(user.email, tokenToUse, user.name);
      setBudgetConfig(loadBudgetConfig(user.email));
      let refreshedFamily = loadFamilyConfig(user.email);

      // Silently re-verify agreed family summaries on Drive so revoked permissions disappear immediately
      if (hasFamilyDriveReadScope && refreshedFamily.connections.length > 0) {
        try {
          const famSync = await fetchSharedFamilySummariesFromDrive(
            tokenToUse,
            user.email,
            refreshedFamily.connections
          );
          if (famSync.matchedCount > 0 || famSync.revokedCount > 0) {
            refreshedFamily = {
              ...refreshedFamily,
              connections: famSync.connections,
              updatedAt: new Date().toISOString()
            };
            saveFamilyConfig(user.email, refreshedFamily);
          }
        } catch {}
      }

      setFamilyConfig(refreshedFamily);
      checkIncomingPermissionRequests(tokenToUse);
      refreshFamilyMessages(tokenToUse);
      setSyncStatus({
        state: 'synced',
        lastSyncedAt: res.syncedAt,
        error: undefined
      });

      // Notify if new items were synced from cloud
      if (res.importedStats && res.importedStats.totalNew > 0) {
        const parts: string[] = [];
        if (res.importedStats.newExpenses > 0) {
          parts.push(`${res.importedStats.newExpenses} new expense${res.importedStats.newExpenses > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newBills > 0) {
          parts.push(`${res.importedStats.newBills} new bill${res.importedStats.newBills > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newLoans > 0) {
          parts.push(`${res.importedStats.newLoans} new loan${res.importedStats.newLoans > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newDeposits > 0) {
          parts.push(`${res.importedStats.newDeposits} new deposit${res.importedStats.newDeposits > 1 ? 's' : ''}`);
        }

        const msg = `Synced ${parts.join(', ')} from Google Drive.`;
        setSyncNotification({
          id: Date.now().toString(),
          title: 'Cloud Data Synced',
          message: msg,
          stats: res.importedStats,
          recentExpenses: res.importedStats.recentExpenses || [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });

        // Trigger native notification if permission is granted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            const expenseSummary = (res.importedStats.recentExpenses || [])
              .slice(0, 3)
              .map(e => `• ${e.category}: ₹${e.amount}${e.notes ? ` (${e.notes})` : ''}`)
              .join('\n');
            const notifBody = expenseSummary ? `${msg}\n${expenseSummary}` : msg;

            new Notification('Scorpio Expense Tracker', {
              body: notifBody,
              icon: '/favicon.ico'
            });
          } catch {}
        }
      }
    };

    try {
      await runSyncWithToken(accessToken);
    } catch (err: any) {
      const msg = err?.message || 'Sync failed';
      const isAuthExpired =
        msg.includes('(401)') ||
        msg.includes('UNAUTHENTICATED') ||
        msg.includes('Invalid Credentials');

      if (isAuthExpired) {
        // Attempt token refresh (silent on background launch, interactive if user tapped Sync)
        const freshToken = await refreshAccessToken(!isSilent);
        if (freshToken) {
          try {
            await runSyncWithToken(freshToken);
            return;
          } catch (retryErr: any) {
            const retryMsg = retryErr?.message || 'Sync failed after re-authentication.';
            setSyncStatus(prev => ({ ...prev, state: 'error', error: retryMsg }));
            if (!isSilent) alert(`Sync failed: ${retryMsg}`);
            return;
          }
        }

        const friendlyMsg = 'Google session expired. Tap "Reconnect" to sign in and sync.';
        setSyncStatus(prev => ({
          ...prev,
          state: 'error',
          error: friendlyMsg
        }));
        if (!isSilent) {
          alert(friendlyMsg);
        }
        return;
      }

      console.error('Sync failed:', err);
      setSyncStatus(prev => ({
        ...prev,
        state: 'error',
        error: msg
      }));
      if (!isSilent) {
        alert(`Sync failed: ${msg}`);
      }
    } finally {
      isSyncingRef.current = false;
      if (syncPendingRef.current) {
        syncPendingRef.current = false;
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        debounceTimerRef.current = window.setTimeout(() => {
          triggerSync({ silent: true });
        }, 1000);
      }
    }
  }, [user.email, user.name, user.isGuest, accessToken, hasFamilyDriveReadScope, refreshAccessToken, checkIncomingPermissionRequests, refreshFamilyMessages]);

  // Debounced auto-sync scheduler for mutations
  const scheduleAutoSync = useCallback((delayMs: number = 2500) => {
    if (user.isGuest || !accessToken || !navigator.onLine) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      triggerSync({ silent: true });
    }, delayMs);
  }, [user.isGuest, accessToken, triggerSync]);

  const updateBudgetConfig = useCallback((next: BudgetConfig | null) => {
    saveBudgetConfig(user.email, next);
    setBudgetConfig(loadBudgetConfig(user.email));
    scheduleAutoSync(1500);
  }, [user.email, scheduleAutoSync]);

  const updateFamilyConfig = useCallback((next: FamilyConfig) => {
    const stamped: FamilyConfig = { ...next, updatedAt: new Date().toISOString() };
    saveFamilyConfig(user.email, stamped);
    setFamilyConfig(stamped);
    scheduleAutoSync(1500);
  }, [user.email, scheduleAutoSync]);

  // 1. Auto-sync on Login / Token available / Email change
  useEffect(() => {
    if (!user.isGuest && accessToken && isOnline) {
      triggerSync({ silent: true });
    }
  }, [user.email, accessToken, isOnline, triggerSync]);

  // 2. Auto-sync on Network Reconnect & App Resume (visibility change / window focus)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncStatus(prev => ({ ...prev, state: prev.lastSyncedAt ? 'synced' : 'idle' }));
      if (!user.isGuest && accessToken) {
        triggerSync({ silent: true });
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus(prev => ({ ...prev, state: 'offline' }));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !user.isGuest && accessToken && navigator.onLine) {
        triggerSync({ silent: true });
      }
    };

    const handleFocus = () => {
      if (!user.isGuest && accessToken && navigator.onLine) {
        triggerSync({ silent: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user.email, user.isGuest, accessToken, triggerSync]);

  // 3. Dexie Table Hooks: automatically detect additions/edits/deletions and trigger debounced sync
  useEffect(() => {
    if (user.isGuest || !accessToken) return;

    const tables = [db.expenses, db.bills, db.loans, db.deposits];

    const onMutation = () => {
      if (isSyncingRef.current) return;
      scheduleAutoSync(2500);
    };

    tables.forEach(table => {
      try {
        table.hook('creating', onMutation);
        table.hook('updating', onMutation);
        table.hook('deleting', onMutation);
      } catch (err) {
        console.warn('Could not attach table hook:', err);
      }
    });

    return () => {
      tables.forEach(table => {
        try {
          table.hook('creating').unsubscribe(onMutation);
          table.hook('updating').unsubscribe(onMutation);
          table.hook('deleting').unsubscribe(onMutation);
        } catch {
          // ignore cleanup errors
        }
      });
    };
  }, [db, user.isGuest, accessToken, scheduleAutoSync]);

  // 4. Lend Money return-date reminder check (on launch & resume)
  const checkLendReturnReminders = useCallback(async () => {
    try {
      const lendRecords = await db.expenses.where('category').equals('Lend Money').toArray();
      const today = getTodayDateString();
      const pending = lendRecords.filter(
        (exp) => exp.lendStatus !== 'Returned' && Boolean(exp.returnDate) && exp.notifyOnReturn !== false
      );

      if (pending.length === 0) return;

      for (const exp of pending) {
        if (exp.returnDate && exp.returnDate > today) {
          scheduleLendReturnNotification(exp).catch(() => {});
        }
      }

      const dueOrOverdue = pending.filter((exp) => exp.returnDate! <= today);
      if (dueOrOverdue.length === 0) return;

      const unnotified = dueOrOverdue.filter((exp) => {
        const sentKey = `scorpio_lend_due_${user.email}_${getLendReminderKey(exp)}_${today}`;
        return !localStorage.getItem(sentKey);
      });

      if (unnotified.length === 0) return;

      unnotified.forEach((exp) => {
        const sentKey = `scorpio_lend_due_${user.email}_${getLendReminderKey(exp)}_${today}`;
        try {
          localStorage.setItem(sentKey, '1');
        } catch {
          // Ignore quota errors
        }
      });

      const first = unnotified[0];
      const borrower = first.lentTo?.trim() || first.tag?.trim() || 'Borrower';
      const overdueCount = unnotified.filter((e) => e.returnDate! < today).length;
      const totalDueAmt = unnotified.reduce((sum, e) => sum + (e.amount || 0), 0);

      const title = overdueCount > 0 ? 'Lent Money Return Overdue' : 'Lent Money Due Back Today';
      const message =
        unnotified.length === 1
          ? `${formatCurrency(first.amount)} lent to ${borrower} was due ${first.returnDate === today ? 'today' : `on ${formatDate(first.returnDate!)}`}.`
          : `${unnotified.length} lent amounts totaling ${formatCurrency(totalDueAmt)} are due for return (including ${borrower}).`;

      setSyncNotification({
        id: `lend_due_${Date.now()}`,
        kind: 'lend_reminder',
        actionRoute: '/expenses',
        title,
        message,
        stats: {
          newExpenses: 0,
          newBills: 0,
          newLoans: 0,
          newDeposits: 0,
          totalNew: unnotified.length
        },
        timestamp: new Date().toISOString()
      });

      showLocalNotification({
        id: `lend_due_batch_${today}`,
        title,
        body: message
      });
    } catch (err) {
      console.warn('Lend return reminder check warning:', err);
    }
  }, [db, user.email]);

  useEffect(() => {
    checkLendReturnReminders();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkLendReturnReminders();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [checkLendReturnReminders]);

  return (
    <DatabaseContext.Provider
      value={{
        db,
        syncStatus,
        syncNotification,
        dismissSyncNotification,
        triggerSync,
        scheduleAutoSync,
        isOnline,
        budgetConfig,
        updateBudgetConfig,
        familyConfig,
        updateFamilyConfig,
        incomingRequests,
        incomingPermissionRequest,
        hidePermissionPopupForSession,
        denyPermissionRequest,
        approvePermissionRequest,
        checkIncomingPermissionRequests,
        familyMessages,
        familyAvatars,
        unreadFamilyMessagesByEmail,
        totalUnreadFamilyMessages,
        sendFamilyMessage,
        refreshFamilyMessages,
        markFamilyThreadRead,
        activeVideoCall,
        setActiveVideoCall,
        incomingVideoCall,
        startVideoCall,
        answerIncomingCall,
        declineIncomingCall,
        publishCallSignal,
        fetchPeerCallSignal,
        endActiveVideoCall,
        pendingSharedChoice,
        chooseSharedDestination,
        dismissSharedChoice,
        pendingSharedExpense,
        processingSharedExpense,
        clearPendingSharedExpense
      }}
    >
      {children}
    </DatabaseContext.Provider>
  );
};

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within a DatabaseProvider');
  return ctx;
}
