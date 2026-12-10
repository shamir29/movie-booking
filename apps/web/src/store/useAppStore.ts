import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UserRole } from '@lumora/shared';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl: string | null;
  phone: string | null;
  isEmailVerified: boolean;
}

export type ThemeMode = 'light' | 'dark';

interface AppState {
  city: string;
  setCity: (city: string) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  user: UserSession | null;
  setUser: (user: UserSession | null) => void;
  authChecked: boolean;
  setAuthChecked: (checked: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      city: 'Mumbai',
      setCity: (city) => set({ city }),
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      user: null,
      setUser: (user) => set({ user }),
      authChecked: false,
      setAuthChecked: (authChecked) => set({ authChecked }),
    }),
    {
      name: 'lumora-store',
      partialize: (state) => ({ city: state.city, theme: state.theme }),
    },
  ),
);
