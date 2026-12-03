export interface UpiAppPreference {
  packageName: string;
  label: string;
}

function getUpiPrefKey(userEmail?: string): string {
  const safe = (userEmail || 'guest').toLowerCase().trim();
  return `scorpio_default_upi_app_${safe}`;
}

export function loadDefaultUpiApp(userEmail?: string): UpiAppPreference | null {
  try {
    const raw = localStorage.getItem(getUpiPrefKey(userEmail));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UpiAppPreference>;
    if (typeof parsed.packageName === 'string' && parsed.packageName.trim()) {
      return {
        packageName: parsed.packageName.trim(),
        label: typeof parsed.label === 'string' ? parsed.label : parsed.packageName.trim()
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDefaultUpiApp(
  userEmail: string | undefined,
  pref: UpiAppPreference | null
): void {
  try {
    const key = getUpiPrefKey(userEmail);
    if (!pref || !pref.packageName.trim()) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(pref));
    }
  } catch {
    // Ignore storage quota errors
  }
}
