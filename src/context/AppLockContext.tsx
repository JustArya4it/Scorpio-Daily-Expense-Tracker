import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext';
import {
  addNativeLifecycleListener,
  authenticateWithBiometric,
  checkBiometricAvailability,
  enrollWebBiometric,
  generatePinSalt,
  hashPin,
  isAppLockSuppressed,
  verifyPinHash,
  type BiometricAvailability
} from '../services/biometricAuth';

export type LockTimeoutSeconds = 0 | 30 | 60 | 300;

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string;
  pinSalt: string;
  pinLength: number;
  biometricEnabled: boolean;
  lockTimeoutSeconds: LockTimeoutSeconds;
  webCredentialId?: string;
}

const DEFAULT_CONFIG: AppLockConfig = {
  enabled: false,
  pinHash: '',
  pinSalt: '',
  pinLength: 4,
  biometricEnabled: false,
  lockTimeoutSeconds: 0
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30000;

function getStorageKey(email?: string): string {
  const safe = (email || 'guest').toLowerCase().trim();
  return `scorpio_app_lock_${safe}`;
}

function getAttemptsKey(email?: string): string {
  const safe = (email || 'guest').toLowerCase().trim();
  return `scorpio_app_lock_attempts_${safe}`;
}

function loadAppLockConfig(email?: string): AppLockConfig {
  try {
    const raw = localStorage.getItem(getStorageKey(email));
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash && parsed.pinSalt),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : '',
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : '',
      pinLength:
        typeof parsed.pinLength === 'number' && parsed.pinLength >= 4 && parsed.pinLength <= 6
          ? parsed.pinLength
          : 4,
      biometricEnabled: Boolean(parsed.biometricEnabled),
      lockTimeoutSeconds:
        parsed.lockTimeoutSeconds === 0 ||
        parsed.lockTimeoutSeconds === 30 ||
        parsed.lockTimeoutSeconds === 60 ||
        parsed.lockTimeoutSeconds === 300
          ? parsed.lockTimeoutSeconds
          : 0,
      webCredentialId: typeof parsed.webCredentialId === 'string' ? parsed.webCredentialId : undefined
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveAppLockConfig(email: string | undefined, config: AppLockConfig): void {
  try {
    localStorage.setItem(getStorageKey(email), JSON.stringify(config));
  } catch (err) {
    console.warn('Failed to persist app lock config:', err);
  }
}

function loadAttempts(email?: string): { failedAttempts: number; lockoutUntil: number | null } {
  try {
    const raw = localStorage.getItem(getAttemptsKey(email));
    if (!raw) return { failedAttempts: 0, lockoutUntil: null };
    const parsed = JSON.parse(raw);
    const lockoutUntil =
      typeof parsed.lockoutUntil === 'number' && parsed.lockoutUntil > Date.now()
        ? parsed.lockoutUntil
        : null;
    return {
      failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockoutUntil
    };
  } catch {
    return { failedAttempts: 0, lockoutUntil: null };
  }
}

function saveAttempts(email: string | undefined, failedAttempts: number, lockoutUntil: number | null): void {
  try {
    localStorage.setItem(getAttemptsKey(email), JSON.stringify({ failedAttempts, lockoutUntil }));
  } catch {
    // Ignore storage quota errors
  }
}

interface AppLockContextType {
  config: AppLockConfig;
  isLocked: boolean;
  lockEpoch: number;
  biometricAvailability: BiometricAvailability;
  failedAttempts: number;
  lockoutUntil: number | null;
  lockApp: () => void;
  unlockWithPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  unlockWithBiometric: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  verifyCurrentPin: (pin: string) => Promise<boolean>;
  enablePinLock: (
    pin: string,
    enableBiometric?: boolean
  ) => Promise<{ ok: boolean; error?: string; warning?: string }>;
  changePin: (currentPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  setBiometricEnabled: (enabled: boolean) => Promise<{ ok: boolean; error?: string }>;
  setLockTimeout: (seconds: LockTimeoutSeconds) => void;
  disableAppLock: (verification: {
    pin?: string;
    viaBiometric?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  refreshBiometricAvailability: () => Promise<void>;
}

const AppLockContext = createContext<AppLockContextType | undefined>(undefined);

export const AppLockProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const userEmail = user.email || 'guest';

  const [config, setConfig] = useState<AppLockConfig>(() => loadAppLockConfig(userEmail));
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const initial = loadAppLockConfig(userEmail);
    return initial.enabled && Boolean(initial.pinHash);
  });
  const [lockEpoch, setLockEpoch] = useState<number>(() => {
    const initial = loadAppLockConfig(userEmail);
    return initial.enabled && Boolean(initial.pinHash) ? 1 : 0;
  });

  const initialAttempts = loadAttempts(userEmail);
  const [failedAttempts, setFailedAttempts] = useState<number>(initialAttempts.failedAttempts);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(initialAttempts.lockoutUntil);

  const [biometricAvailability, setBiometricAvailability] = useState<BiometricAvailability>({
    available: false,
    hasEnrolled: false,
    biometryType: 'none',
    message: 'Checking biometric support...',
    isNative: false
  });

  const backgroundedAtRef = useRef<number | null>(null);
  const loadedEmailRef = useRef<string>(userEmail);

  const refreshBiometricAvailability = useCallback(async () => {
    const status = await checkBiometricAvailability();
    setBiometricAvailability(status);
  }, []);

  useEffect(() => {
    refreshBiometricAvailability();
  }, [refreshBiometricAvailability]);

  // Reload per-user security config when active account changes
  useEffect(() => {
    if (loadedEmailRef.current === userEmail) return;
    loadedEmailRef.current = userEmail;

    const nextConfig = loadAppLockConfig(userEmail);
    const nextAttempts = loadAttempts(userEmail);
    setConfig(nextConfig);
    setFailedAttempts(nextAttempts.failedAttempts);
    setLockoutUntil(nextAttempts.lockoutUntil);
    backgroundedAtRef.current = null;

    const shouldLock = nextConfig.enabled && Boolean(nextConfig.pinHash);
    setIsLocked(shouldLock);
    if (shouldLock) {
      setLockEpoch((e) => e + 1);
    }
  }, [userEmail]);

  const lockApp = useCallback(() => {
    if (!config.enabled || !config.pinHash) return;
    setIsLocked(true);
    setLockEpoch((e) => e + 1);
  }, [config.enabled, config.pinHash]);

  // Lock on background -> foreground transition (both native Android lifecycle & web visibilitychange)
  useEffect(() => {
    if (!config.enabled || !config.pinHash) {
      backgroundedAtRef.current = null;
      return;
    }

    const handleBackground = () => {
      if (isAppLockSuppressed()) {
        backgroundedAtRef.current = null;
        return;
      }
      if (backgroundedAtRef.current === null) {
        backgroundedAtRef.current = Date.now();
      }
    };

    const handleForeground = () => {
      refreshBiometricAvailability();
      if (isAppLockSuppressed()) {
        backgroundedAtRef.current = null;
        return;
      }
      if (backgroundedAtRef.current !== null) {
        const elapsed = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (elapsed >= config.lockTimeoutSeconds * 1000) {
          setIsLocked((prev) => {
            if (!prev) {
              setLockEpoch((e) => e + 1);
            }
            return true;
          });
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBackground();
      } else if (document.visibilityState === 'visible') {
        handleForeground();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    let removeNative: () => void = () => {};
    let active = true;

    addNativeLifecycleListener((state) => {
      if (state === 'background') handleBackground();
      else if (state === 'foreground') handleForeground();
    }).then((cleanup) => {
      if (active) {
        removeNative = cleanup;
      } else {
        cleanup();
      }
    });

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      removeNative();
    };
  }, [config.enabled, config.pinHash, config.lockTimeoutSeconds, refreshBiometricAvailability]);

  const clearAttempts = useCallback(() => {
    setFailedAttempts(0);
    setLockoutUntil(null);
    saveAttempts(userEmail, 0, null);
  }, [userEmail]);

  const recordFailedAttempt = useCallback((): { nextAttempts: number; nextLockout: number | null } => {
    const nextAttempts = failedAttempts + 1;
    let nextLockout: number | null = null;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      nextLockout = Date.now() + LOCKOUT_DURATION_MS;
    }
    setFailedAttempts(nextAttempts);
    setLockoutUntil(nextLockout);
    saveAttempts(userEmail, nextAttempts, nextLockout);
    return { nextAttempts, nextLockout };
  }, [failedAttempts, userEmail]);

  const verifyCurrentPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!config.pinSalt || !config.pinHash) return false;
      return verifyPinHash(pin, config.pinSalt, config.pinHash);
    },
    [config.pinSalt, config.pinHash]
  );

  const unlockWithPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      if (lockoutUntil && Date.now() < lockoutUntil) {
        const secs = Math.ceil((lockoutUntil - Date.now()) / 1000);
        return { ok: false, error: `Too many wrong attempts. Try again in ${secs}s.` };
      }
      if (lockoutUntil && Date.now() >= lockoutUntil) {
        clearAttempts();
      }

      const valid = await verifyCurrentPin(pin);
      if (valid) {
        clearAttempts();
        setIsLocked(false);
        return { ok: true };
      }

      const { nextAttempts, nextLockout } = recordFailedAttempt();
      if (nextLockout) {
        return { ok: false, error: 'Too many wrong attempts. Locked for 30 seconds.' };
      }
      const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
      return {
        ok: false,
        error: `Incorrect PIN (${remaining} attempt${remaining === 1 ? '' : 's'} left)`
      };
    },
    [lockoutUntil, clearAttempts, verifyCurrentPin, recordFailedAttempt]
  );

  const unlockWithBiometric = useCallback(async (): Promise<{
    ok: boolean;
    cancelled?: boolean;
    error?: string;
  }> => {
    if (!config.enabled || !config.biometricEnabled) {
      return { ok: false, error: 'Biometric unlock is not enabled.' };
    }

    const res = await authenticateWithBiometric({
      title: 'Unlock Scorpio Finance',
      subtitle: 'Verify your fingerprint or biometrics',
      negativeButtonText: 'Use PIN',
      webCredentialId: config.webCredentialId
    });

    if (res.authenticated) {
      clearAttempts();
      setIsLocked(false);
      return { ok: true };
    }

    return {
      ok: false,
      cancelled: res.cancelled,
      error: res.cancelled ? undefined : res.errorMessage || 'Fingerprint not recognized'
    };
  }, [config.enabled, config.biometricEnabled, config.webCredentialId, clearAttempts]);

  const enablePinLock = useCallback(
    async (
      pin: string,
      enableBiometric: boolean = false
    ): Promise<{ ok: boolean; error?: string; warning?: string }> => {
      if (!/^\d{4,6}$/.test(pin)) {
        return { ok: false, error: 'PIN must be 4 to 6 digits.' };
      }

      const salt = generatePinSalt();
      const pinHash = await hashPin(pin, salt);

      let biometricActive = false;
      let webCredentialId: string | undefined = config.webCredentialId;
      let warning: string | undefined;

      if (enableBiometric) {
        const avail = await checkBiometricAvailability();
        setBiometricAvailability(avail);
        if (!avail.available) {
          warning = `PIN enabled. Fingerprint skipped (${avail.message}).`;
        } else if (avail.isNative) {
          const check = await authenticateWithBiometric({
            title: 'Enable Fingerprint Unlock',
            subtitle: 'Confirm your fingerprint to pair with Scorpio Finance',
            negativeButtonText: 'Cancel'
          });
          if (check.authenticated) {
            biometricActive = true;
          } else {
            warning = check.cancelled
              ? 'PIN enabled. Fingerprint setup was cancelled.'
              : check.errorMessage || 'PIN enabled, but fingerprint verification failed.';
          }
        } else {
          const credId = await enrollWebBiometric(userEmail);
          if (credId) {
            webCredentialId = credId;
            biometricActive = true;
          } else {
            warning = 'PIN enabled. Browser biometric setup was cancelled or unavailable.';
          }
        }
      }

      const next: AppLockConfig = {
        enabled: true,
        pinHash,
        pinSalt: salt,
        pinLength: pin.length,
        biometricEnabled: biometricActive,
        lockTimeoutSeconds: config.lockTimeoutSeconds ?? 0,
        webCredentialId
      };
      setConfig(next);
      saveAppLockConfig(userEmail, next);
      clearAttempts();
      setIsLocked(false);
      return { ok: true, warning };
    },
    [config.lockTimeoutSeconds, config.webCredentialId, userEmail, clearAttempts]
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!config.enabled) {
        return { ok: false, error: 'App Lock is currently disabled.' };
      }
      const valid = await verifyCurrentPin(currentPin);
      if (!valid) {
        return { ok: false, error: 'Current PIN is incorrect.' };
      }
      if (!/^\d{4,6}$/.test(newPin)) {
        return { ok: false, error: 'New PIN must be 4 to 6 digits.' };
      }
      const salt = generatePinSalt();
      const pinHash = await hashPin(newPin, salt);
      const next: AppLockConfig = {
        ...config,
        pinHash,
        pinSalt: salt,
        pinLength: newPin.length
      };
      setConfig(next);
      saveAppLockConfig(userEmail, next);
      clearAttempts();
      return { ok: true };
    },
    [config, verifyCurrentPin, userEmail, clearAttempts]
  );

  const setBiometricEnabled = useCallback(
    async (enabled: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!config.enabled) {
        return { ok: false, error: 'Please enable PIN lock first.' };
      }

      if (!enabled) {
        const next: AppLockConfig = { ...config, biometricEnabled: false };
        setConfig(next);
        saveAppLockConfig(userEmail, next);
        return { ok: true };
      }

      const avail = await checkBiometricAvailability();
      setBiometricAvailability(avail);
      if (!avail.available) {
        return { ok: false, error: avail.message };
      }

      if (avail.isNative) {
        const check = await authenticateWithBiometric({
          title: 'Enable Fingerprint Unlock',
          subtitle: 'Verify your fingerprint to turn on biometric unlock',
          negativeButtonText: 'Cancel'
        });
        if (!check.authenticated) {
          return {
            ok: false,
            error: check.cancelled
              ? 'Fingerprint verification cancelled.'
              : check.errorMessage || 'Fingerprint verification failed.'
          };
        }
        const next: AppLockConfig = { ...config, biometricEnabled: true };
        setConfig(next);
        saveAppLockConfig(userEmail, next);
        return { ok: true };
      }

      const credId = await enrollWebBiometric(userEmail);
      if (!credId) {
        return {
          ok: false,
          error: 'Could not register browser biometric credential.'
        };
      }
      const next: AppLockConfig = {
        ...config,
        biometricEnabled: true,
        webCredentialId: credId
      };
      setConfig(next);
      saveAppLockConfig(userEmail, next);
      return { ok: true };
    },
    [config, userEmail]
  );

  const setLockTimeout = useCallback(
    (seconds: LockTimeoutSeconds) => {
      const next: AppLockConfig = { ...config, lockTimeoutSeconds: seconds };
      setConfig(next);
      saveAppLockConfig(userEmail, next);
    },
    [config, userEmail]
  );

  const disableAppLock = useCallback(
    async (verification: { pin?: string; viaBiometric?: boolean }): Promise<{
      ok: boolean;
      error?: string;
    }> => {
      if (!config.enabled) return { ok: true };

      if (verification.viaBiometric) {
        if (!config.biometricEnabled) {
          return { ok: false, error: 'Biometric unlock is not enabled.' };
        }
        const check = await authenticateWithBiometric({
          title: 'Disable App Security',
          subtitle: 'Confirm your identity to turn off PIN & Fingerprint lock',
          negativeButtonText: 'Cancel',
          webCredentialId: config.webCredentialId
        });
        if (!check.authenticated) {
          return {
            ok: false,
            error: check.cancelled
              ? 'Verification cancelled.'
              : check.errorMessage || 'Biometric verification failed.'
          };
        }
      } else {
        const valid = await verifyCurrentPin(verification.pin || '');
        if (!valid) {
          return { ok: false, error: 'Incorrect PIN.' };
        }
      }

      const next: AppLockConfig = {
        ...DEFAULT_CONFIG
      };
      setConfig(next);
      saveAppLockConfig(userEmail, next);
      clearAttempts();
      setIsLocked(false);
      return { ok: true };
    },
    [config, verifyCurrentPin, userEmail, clearAttempts]
  );

  return (
    <AppLockContext.Provider
      value={{
        config,
        isLocked,
        lockEpoch,
        biometricAvailability,
        failedAttempts,
        lockoutUntil,
        lockApp,
        unlockWithPin,
        unlockWithBiometric,
        verifyCurrentPin,
        enablePinLock,
        changePin,
        setBiometricEnabled,
        setLockTimeout,
        disableAppLock,
        refreshBiometricAvailability
      }}
    >
      {children}
    </AppLockContext.Provider>
  );
};

export function useAppLock() {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error('useAppLock must be used within an AppLockProvider');
  return ctx;
}
