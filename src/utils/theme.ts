export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'ph_residencia_theme';
export const DEFAULT_THEME_MODE: ThemeMode = 'dark';

export interface ThemeStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function normalizeThemeMode(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark') {
    return raw;
  }
  return DEFAULT_THEME_MODE;
}

export function readSavedTheme(storage?: ThemeStorageLike | null): ThemeMode {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return DEFAULT_THEME_MODE;
    return normalizeThemeMode(store.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function persistTheme(theme: ThemeMode, storage?: ThemeStorageLike | null): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function resolveNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function getThemeColorMeta(theme: ThemeMode): string {
  return theme === 'light' ? '#F8FAFC' : '#09090B';
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-theme', theme);
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', getThemeColorMeta(theme));
  }
}
