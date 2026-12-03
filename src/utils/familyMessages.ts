import type { FamilyMessage } from '../types';

function sanitizeEmailKey(email: string): string {
  return (email || 'guest').toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
}

export function normalizeEmail(email: string): string {
  return (email || '').toLowerCase().trim();
}

function getMessagesStorageKey(userEmail: string = 'guest'): string {
  return `scorpio_family_messages_${sanitizeEmailKey(userEmail)}`;
}

function getReadMapStorageKey(userEmail: string = 'guest'): string {
  return `scorpio_family_msg_read_${sanitizeEmailKey(userEmail)}`;
}

function getLocalMsgInboxKey(recipientEmail: string): string {
  return `scorpio_family_msg_inbox_${sanitizeEmailKey(recipientEmail)}`;
}

export function loadFamilyMessages(userEmail: string = 'guest'): FamilyMessage[] {
  try {
    const raw = localStorage.getItem(getMessagesStorageKey(userEmail));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is FamilyMessage =>
        Boolean(m && m.id && m.senderEmail && m.recipientEmail && typeof m.text === 'string' && m.sentAt)
    );
  } catch {
    return [];
  }
}

export function saveFamilyMessages(userEmail: string = 'guest', messages: FamilyMessage[]): void {
  try {
    // Keep up to latest 500 messages to remain compact in localStorage
    const sorted = [...messages].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    const trimmed = sorted.length > 500 ? sorted.slice(sorted.length - 500) : sorted;
    localStorage.setItem(getMessagesStorageKey(userEmail), JSON.stringify(trimmed));
  } catch (err) {
    console.warn('Failed to save family messages:', err);
  }
}

export function mergeFamilyMessages(
  existing: FamilyMessage[],
  incoming: FamilyMessage[],
  myEmail: string
): { merged: FamilyMessage[]; newlyAddedIncoming: FamilyMessage[] } {
  const normalizedMe = normalizeEmail(myEmail);
  const byId = new Map<string, FamilyMessage>();

  for (const msg of existing) {
    byId.set(msg.id, msg);
  }

  const newlyAddedIncoming: FamilyMessage[] = [];
  for (const msg of incoming) {
    const existed = byId.has(msg.id);
    if (!existed) {
      byId.set(msg.id, msg);
      if (normalizeEmail(msg.senderEmail) !== normalizedMe) {
        newlyAddedIncoming.push(msg);
      }
    } else if (msg.source === 'drive' && byId.get(msg.id)?.source !== 'drive') {
      byId.set(msg.id, msg);
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  return { merged, newlyAddedIncoming };
}

export function pushLocalFamilyMessage(msg: FamilyMessage): void {
  const recipient = normalizeEmail(msg.recipientEmail);
  if (!recipient || recipient === 'guest') return;
  try {
    const key = getLocalMsgInboxKey(recipient);
    const raw = localStorage.getItem(key);
    const list: FamilyMessage[] = raw ? JSON.parse(raw) : [];
    if (!list.some((item) => item.id === msg.id)) {
      list.push({ ...msg, source: 'local' });
      localStorage.setItem(key, JSON.stringify(list.slice(-200)));
    }
  } catch {}
}

export function loadLocalIncomingFamilyMessages(myEmail: string): FamilyMessage[] {
  const normalized = normalizeEmail(myEmail);
  if (!normalized || normalized === 'guest') return [];
  try {
    const raw = localStorage.getItem(getLocalMsgInboxKey(normalized));
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function loadMessageReadMap(userEmail: string = 'guest'): Record<string, string> {
  try {
    const raw = localStorage.getItem(getReadMapStorageKey(userEmail));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMessageReadMap(userEmail: string = 'guest', readMap: Record<string, string>): void {
  try {
    localStorage.setItem(getReadMapStorageKey(userEmail), JSON.stringify(readMap));
  } catch {}
}

export function computeUnreadByEmail(
  messages: FamilyMessage[],
  myEmail: string,
  readMap: Record<string, string>
): Record<string, number> {
  const normalizedMe = normalizeEmail(myEmail);
  const counts: Record<string, number> = {};

  for (const msg of messages) {
    const sender = normalizeEmail(msg.senderEmail);
    const recipient = normalizeEmail(msg.recipientEmail);
    if (sender === normalizedMe) continue;
    if (normalizedMe && normalizedMe !== 'guest' && recipient !== normalizedMe) continue;

    const lastReadIso = readMap[sender] || '';
    if (!lastReadIso || msg.sentAt > lastReadIso) {
      counts[sender] = (counts[sender] || 0) + 1;
    }
  }

  return counts;
}

export function getThreadMessages(
  messages: FamilyMessage[],
  myEmail: string,
  peerEmail: string
): FamilyMessage[] {
  const me = normalizeEmail(myEmail);
  const peer = normalizeEmail(peerEmail);
  return messages
    .filter((msg) => {
      const s = normalizeEmail(msg.senderEmail);
      const r = normalizeEmail(msg.recipientEmail);
      return (s === me && r === peer) || (s === peer && r === me);
    })
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}

function getAvatarMapStorageKey(userEmail: string = 'guest'): string {
  return `scorpio_family_avatars_${sanitizeEmailKey(userEmail)}`;
}

export function loadFamilyAvatars(userEmail: string = 'guest'): Record<string, string> {
  try {
    const raw = localStorage.getItem(getAvatarMapStorageKey(userEmail));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFamilyAvatars(userEmail: string = 'guest', map: Record<string, string>): void {
  try {
    localStorage.setItem(getAvatarMapStorageKey(userEmail), JSON.stringify(map));
  } catch {}
}

export function isValidPhotoUrl(value: unknown): value is string {
  return typeof value === 'string' && /^(https?:\/\/|data:image\/|blob:)/i.test(value.trim());
}

/**
 * Generates an encrypted-parameter peer-to-peer VDO.Ninja video call URL requiring no signup or login.
 */
export function buildFamilyVideoRoom(
  senderEmail: string,
  peerEmail: string,
  senderName: string
): { roomUrl: string; roomId: string } {
  const pair = [normalizeEmail(senderEmail), normalizeEmail(peerEmail)].sort().join('|');
  let hash = 0;
  for (let i = 0; i < pair.length; i++) {
    hash = ((hash << 5) - hash + pair.charCodeAt(i)) | 0;
  }
  const suffix = Math.random().toString(36).slice(2, 8);
  const pass = Math.random().toString(36).slice(2, 10);
  const roomId = `scorpio_${Math.abs(hash).toString(36)}_${suffix}`;
  const label = encodeURIComponent((senderName || senderEmail || 'Scorpio').trim().slice(0, 32));
  const roomUrl = `https://vdo.ninja/?room=${roomId}&password=${pass}&label=${label}`;
  return { roomUrl, roomId };
}

/**
 * Customizes a shared VDO.Ninja room URL with the joining participant's display name.
 */
export function buildVideoCallJoinUrl(roomUrl: string, myName: string): string {
  try {
    const url = new URL(roomUrl);
    if (url.hostname.includes('vdo.ninja') && myName.trim()) {
      url.searchParams.set('label', myName.trim().slice(0, 32));
    }
    return url.toString();
  } catch {
    return roomUrl;
  }
}

export function openExternalVideoCall(url: string): void {
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      window.location.href = url;
    }
  } catch {
    window.location.href = url;
  }
}
