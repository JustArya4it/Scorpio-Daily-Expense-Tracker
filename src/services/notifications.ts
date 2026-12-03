import { Capacitor, registerPlugin } from '@capacitor/core';
import type { ExpenseRecord } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';

interface ScorpioNotificationNativePlugin {
  ensurePermission(): Promise<{ granted: boolean }>;
  scheduleLendReminder(options: {
    id: string;
    title: string;
    body: string;
    returnDate: string;
  }): Promise<{ scheduled: boolean; permissionDenied?: boolean; triggerAtMillis?: number }>;
  cancelLendReminder(options: { id: string }): Promise<{ cancelled: boolean }>;
  showNotification(options: { id: string; title: string; body: string }): Promise<void>;
}

const ScorpioNotification = Capacitor.isNativePlatform()
  ? registerPlugin<ScorpioNotificationNativePlugin>('ScorpioNotification')
  : null;

export function getLendReminderKey(expense: Pick<ExpenseRecord, 'id' | 'createdAt'>): string {
  if (expense.createdAt) return `lend_${expense.createdAt}`;
  return `lend_id_${expense.id || 'unknown'}`;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (ScorpioNotification) {
    try {
      const res = await ScorpioNotification.ensurePermission();
      return Boolean(res.granted);
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        return perm === 'granted';
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function showLocalNotification(options: {
  id: string;
  title: string;
  body: string;
}): Promise<void> {
  if (ScorpioNotification) {
    try {
      await ScorpioNotification.showNotification(options);
    } catch {
      // Ignore notification errors
    }
    return;
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(options.title, {
        body: options.body,
        icon: '/favicon.ico'
      });
    } catch {
      // Ignore browser notification errors
    }
  }
}

export async function scheduleLendReturnNotification(
  expense: ExpenseRecord
): Promise<{ scheduled: boolean; permissionDenied?: boolean }> {
  if (
    expense.category !== 'Lend Money' ||
    !expense.returnDate ||
    expense.lendStatus === 'Returned' ||
    expense.notifyOnReturn === false
  ) {
    return { scheduled: false };
  }

  const key = getLendReminderKey(expense);
  const borrower = expense.lentTo?.trim() || expense.tag?.trim() || 'Borrower';
  const title = 'Lend Money Return Reminder';
  const body = `${formatCurrency(expense.amount)} lent to ${borrower} is due back on ${formatDate(expense.returnDate)}.`;

  if (ScorpioNotification) {
    try {
      return await ScorpioNotification.scheduleLendReminder({
        id: key,
        title,
        body,
        returnDate: expense.returnDate
      });
    } catch {
      return { scheduled: false };
    }
  }

  // Web browsers cannot wake up from killed state; request permission so in-app/tab alerts work
  const granted = await ensureNotificationPermission();
  return { scheduled: granted, permissionDenied: !granted };
}

export async function cancelLendReturnNotification(
  expense: Pick<ExpenseRecord, 'id' | 'createdAt'>
): Promise<void> {
  if (!ScorpioNotification) return;
  try {
    await ScorpioNotification.cancelLendReminder({ id: getLendReminderKey(expense) });
  } catch {
    // Ignore cancellation errors
  }
}
