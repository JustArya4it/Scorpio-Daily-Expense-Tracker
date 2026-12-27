import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

function hashToInt(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function scheduleBillReminder(bill: {
  id: number | string;
  title: string;
  totalDue: number;
  dueDate: string;
  status: string;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = hashToInt(`bill_${bill.id}`);
  try {
    if (bill.status === 'Paid' || !bill.dueDate) {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
      return;
    }

    const granted = await requestNotificationPermission();
    if (!granted) return;

    const [y, m, d] = bill.dueDate.split('-').map(Number);
    if (!y || !m || !d) return;
    const at = new Date(y, m - 1, d, 9, 0, 0, 0);

    // Cancel any existing reminder for this bill first
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] }).catch(() => {});

    // Only schedule future one-time reminders
    if (at.getTime() <= Date.now()) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `Bill Due: ${bill.title}`,
          body: `₹${Number(bill.totalDue || 0).toLocaleString('en-IN')} is due today.`,
          schedule: { at },
          sound: undefined,
          extra: { type: 'bill_reminder', billId: String(bill.id) },
        },
      ],
    });
  } catch (err) {
    console.warn('Failed to schedule bill reminder:', err);
  }
}

export async function cancelBillReminder(billId: number | string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = hashToInt(`bill_${billId}`);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
  } catch {
    // ignore
  }
}

export async function scheduleDepositReminder(deposit: {
  id: number | string;
  bankName: string;
  type: string;
  principalAmount: number;
  maturityAmount?: number;
  maturityDate: string;
  status?: string;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = hashToInt(`deposit_${deposit.id}`);
  try {
    if (deposit.status === 'Closed' || deposit.status === 'Matured' || !deposit.maturityDate) {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
      return;
    }

    const granted = await requestNotificationPermission();
    if (!granted) return;

    const [y, m, d] = deposit.maturityDate.split('-').map(Number);
    if (!y || !m || !d) return;
    const at = new Date(y, m - 1, d, 9, 0, 0, 0);

    await LocalNotifications.cancel({ notifications: [{ id: notifId }] }).catch(() => {});

    if (at.getTime() <= Date.now()) return;

    const amt = Number(deposit.maturityAmount || deposit.principalAmount || 0);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `${deposit.type || 'Deposit'} Maturing: ${deposit.bankName}`,
          body: `Your ${deposit.type || 'deposit'} of ₹${amt.toLocaleString('en-IN')} matures today.`,
          schedule: { at },
          extra: { type: 'deposit_maturity', depositId: String(deposit.id) },
        },
      ],
    });
  } catch (err) {
    console.warn('Failed to schedule deposit reminder:', err);
  }
}

export async function cancelDepositReminder(depositId: number | string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = hashToInt(`deposit_${depositId}`);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
  } catch {
    // ignore
  }
}

export async function notifyNewSyncedItems(count: number, summary?: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || count <= 0) return;
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return;
    const notifId = Math.floor(Date.now() % 2000000000);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `${count} new item${count === 1 ? '' : 's'} synced`,
          body: summary || 'New records have been synced from Google Drive.',
          schedule: { at: new Date(Date.now() + 500) },
          extra: { type: 'sync_new_items', count },
        },
      ],
    });
  } catch (err) {
    console.warn('Failed to send sync notification:', err);
  }
}
