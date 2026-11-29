import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const THEME_STORAGE_KEY = 'admin_theme';

/** Colours for code that needs plain values (charts); the CSS tokens in design/tokens.css match them. */
export const THEME_COLORS = {
  primary: '#4F46E5',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  text: '#0F172A',
  accent: '#8B5CF6',
  warning: '#F59E0B'
};

export const DARK_THEME_COLORS = {
  primary: '#818CF8',
  background: '#0B1026',
  surface: '#111838',
  text: '#E2E8F0',
  accent: '#A78BFA',
  warning: '#FBBF24'
};

const ThemeContext = createContext(null);

function systemPrefersDark() {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches === true;
  } catch {
    return false;
  }
}

/** The saved choice, or the system preference when nothing has been chosen yet. */
function readSavedMode() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    /* storage unavailable: fall back to the system preference */
  }
  return systemPrefersDark();
}

function persistMode(isDark) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch {
    /* storage unavailable: the choice simply is not persisted */
  }
}

export function ThemeProvider({ children }) {
  const [darkMode, setDarkMode] = useState(readSavedMode);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    persistMode(darkMode);
  }, [darkMode]);

  const toggleTheme = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const value = useMemo(
    () => ({ darkMode, toggleTheme, setDarkMode, colors: darkMode ? DARK_THEME_COLORS : THEME_COLORS }),
    [darkMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside a ThemeProvider');
  }
  return context;
}
