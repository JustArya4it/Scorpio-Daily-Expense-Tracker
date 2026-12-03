import { Capacitor, registerPlugin } from '@capacitor/core';
import { suppressAppLockFor, clearAppLockSuppression } from './biometricAuth';

export interface InstalledUpiApp {
  packageName: string;
  label: string;
  isIcici: boolean;
}

export interface UpiPaymentResult {
  launched: boolean;
  status: 'SUCCESS' | 'PENDING' | 'FAILURE' | 'UNKNOWN' | 'NO_UPI_APP' | 'ERROR';
  txnId?: string;
  txnRef?: string;
  approvalRefNo?: string;
  responseCode?: string;
  rawResponse?: string;
  message?: string;
}

export interface SharedContentPayload {
  type: 'image' | 'text';
  dataUrl?: string;
  mimeType?: string;
  text?: string;
  receivedAt?: number;
}

interface ScorpioUpiNativePlugin {
  getInstalledUpiApps(): Promise<{ apps?: InstalledUpiApp[] }>;
  launchUpiPayment(options: { upiUrl: string; packageName?: string }): Promise<UpiPaymentResult>;
  consumePendingShare(): Promise<{ hasShare: boolean; share?: SharedContentPayload }>;
  addListener(
    eventName: 'sharedContentReceived',
    listenerFunc: (data: { hasShare: boolean }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ScorpioUpi = Capacitor.isNativePlatform()
  ? registerPlugin<ScorpioUpiNativePlugin>('ScorpioUpi')
  : null;

export function isNativeUpiSupported(): boolean {
  return Capacitor.isNativePlatform();
}

export async function getInstalledUpiApps(): Promise<InstalledUpiApp[]> {
  if (!ScorpioUpi) return [];
  try {
    const res = await ScorpioUpi.getInstalledUpiApps();
    return Array.isArray(res.apps) ? res.apps : [];
  } catch {
    return [];
  }
}

export async function launchUpiPayment(options: {
  upiUrl: string;
  packageName?: string;
}): Promise<UpiPaymentResult> {
  if (!ScorpioUpi) {
    // Web / mobile browser fallback using standard upi:// link navigation
    if (typeof window !== 'undefined') {
      window.location.href = options.upiUrl;
      return {
        launched: true,
        status: 'UNKNOWN',
        message: 'Opened UPI payment link in browser.'
      };
    }
    return {
      launched: false,
      status: 'NO_UPI_APP',
      message: 'UPI app launch is supported on Android devices.'
    };
  }

  // Prevent Scorpio App Lock from locking while user enters UPI PIN in ICICI iMobile
  suppressAppLockFor(120000);
  try {
    return await ScorpioUpi.launchUpiPayment({
      upiUrl: options.upiUrl,
      packageName: options.packageName || ''
    });
  } finally {
    setTimeout(clearAppLockSuppression, 1200);
  }
}

export async function consumePendingShare(): Promise<SharedContentPayload | null> {
  if (!ScorpioUpi) return null;
  try {
    const res = await ScorpioUpi.consumePendingShare();
    if (res?.hasShare && res.share) {
      return res.share;
    }
    return null;
  } catch {
    return null;
  }
}

export async function addSharedContentListener(
  callback: () => void
): Promise<() => void> {
  if (!ScorpioUpi) return () => {};
  const handle = await ScorpioUpi.addListener('sharedContentReceived', () => {
    callback();
  });
  return () => {
    handle.remove().catch(() => {});
  };
}
