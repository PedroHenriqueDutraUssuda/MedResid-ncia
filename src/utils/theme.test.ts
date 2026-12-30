import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_MODE,
  THEME_STORAGE_KEY,
  getThemeColorMeta,
  normalizeThemeMode,
  persistTheme,
  readSavedTheme,
  resolveNextTheme,
  type ThemeStorageLike,
} from './theme';

function createMemoryStorage(initial: Record<string, string> = {}): ThemeStorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('normalizeThemeMode accepts valid values and falls back to default', () => {
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode(null), DEFAULT_THEME_MODE);
  assert.equal(normalizeThemeMode('sepia'), DEFAULT_THEME_MODE);
});

test('readSavedTheme and persistTheme round-trip light and dark modes', () => {
  const storage = createMemoryStorage();
  assert.equal(readSavedTheme(storage), 'dark');

  persistTheme('light', storage);
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'light');
  assert.equal(readSavedTheme(storage), 'light');

  persistTheme('dark', storage);
  assert.equal(readSavedTheme(storage), 'dark');
});

test('resolveNextTheme toggles between dark and light', () => {
  assert.equal(resolveNextTheme('dark'), 'light');
  assert.equal(resolveNextTheme('light'), 'dark');
});

test('getThemeColorMeta returns crisp light white and dark obsidian colors', () => {
  assert.equal(getThemeColorMeta('light'), '#F8FAFC');
  assert.equal(getThemeColorMeta('dark'), '#09090B');
});
