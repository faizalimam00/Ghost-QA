import { create } from 'zustand';
import type { ThemeMode } from '../theme/theme';
import type { User } from '../types/api';

interface AppState {
  user: User | null;
  authChecked: boolean;
  htmlAudit: boolean;
  googleOAuth: boolean;
  googleOnly: boolean;
  setGoogleAuth: (googleOAuth: boolean, googleOnly: boolean) => void;
  setHtmlAudit: (enabled: boolean) => void;
  themeMode: ThemeMode;
  pendingUrl: string;
  setUser: (user: User | null) => void;
  setAuthChecked: (checked: boolean) => void;
  toggleTheme: () => void;
  setPendingUrl: (url: string) => void;
}

const savedTheme = (localStorage.getItem('ghostqa_theme_v2') as ThemeMode | null) || 'light';

export const useAppStore = create<AppState>((set) => ({
  user: null,
  authChecked: false,
  htmlAudit: false,
  googleOAuth: false,
  googleOnly: false,
  setGoogleAuth: (googleOAuth, googleOnly) => set({googleOAuth,googleOnly}),
  setHtmlAudit: (htmlAudit) => set({htmlAudit}),
  themeMode: savedTheme,
  pendingUrl: localStorage.getItem('ghostqa_pending_url') || '',
  setUser: (user) => set({ user }),
  setAuthChecked: (authChecked) => set({ authChecked }),
  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.themeMode === 'dark' ? 'light' : 'dark';
      localStorage.setItem('ghostqa_theme_v2', next);
      return { themeMode: next };
    }),
  setPendingUrl: (pendingUrl) => {
    if (pendingUrl) {
      localStorage.setItem('ghostqa_pending_url', pendingUrl);
    } else {
      localStorage.removeItem('ghostqa_pending_url');
    }
    set({ pendingUrl });
  },
}));
