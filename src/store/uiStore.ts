import { create } from 'zustand';

export type Theme = 'dark' | 'light';

function readTheme(): Theme {
  try {
    return localStorage.getItem('hm-theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#08090b' : '#f5f5f7');
  try {
    localStorage.setItem('hm-theme', theme);
  } catch {
    /* private mode */
  }
}

interface UiState {
  theme: Theme;
  chatOpen: boolean;
  shortcutsOpen: boolean;
  /** Bumped to ask the search box to take focus. */
  searchFocusTick: number;
  toggleTheme: () => void;
  setChatOpen: (open: boolean) => void;
  toggleChat: () => void;
  setShortcutsOpen: (open: boolean) => void;
  focusSearch: () => void;
}

export const useUi = create<UiState>((set, get) => ({
  theme: readTheme(),
  chatOpen: false,
  shortcutsOpen: false,
  searchFocusTick: 0,
  toggleTheme: () => {
    const theme = get().theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    set({ theme });
  },
  setChatOpen: (open) => set({ chatOpen: open }),
  toggleChat: () => set({ chatOpen: !get().chatOpen }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  focusSearch: () => set({ searchFocusTick: get().searchFocusTick + 1 }),
}));
