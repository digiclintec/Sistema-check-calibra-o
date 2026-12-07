/**
 * Sistema de Temas CalibraCheck / CalibraScan (baseado nos tokens Stitch)
 * 3 Temas Oficiais:
 *  1. dark-navy     — Escuro Naval (Padrão: #0B0F1A + Azul #2563EB)
 *  2. light-lab     — Laboratório Claro (#F8FAFC + Branco Puro + Azul #1D4ED8)
 *  3. clinical-green — Verde Clínico (#071312 + Esmeralda/Teal #0F766E)
 */

export const THEME_STORAGE_KEY = 'calibracheck_theme_v1';

export const THEMES = {
  'dark-navy': {
    id: 'dark-navy',
    name: 'Escuro Naval',
    shortName: 'Naval',
    description: 'Tema noturno azul-escuro de alto contraste',
    isDark: true,
    themeColor: '#0B0F1A',
    preview: {
      bg: '#0B0F1A',
      surface: '#161B2E',
      primary: '#2563EB',
      secondary: '#6D28D9',
      text: '#E2E8F0'
    }
  },
  'light-lab': {
    id: 'light-lab',
    name: 'Laboratório Claro',
    shortName: 'Claro',
    description: 'Tema claro hospitalar de alta legibilidade',
    isDark: false,
    themeColor: '#F8FAFC',
    preview: {
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      primary: '#1D4ED8',
      secondary: '#6D28D9',
      text: '#0F172A'
    }
  },
  'clinical-green': {
    id: 'clinical-green',
    name: 'Verde Clínico',
    shortName: 'Clínico',
    description: 'Tema escuro clínico em tons verde-esmeralda e petróleo',
    isDark: true,
    themeColor: '#071312',
    preview: {
      bg: '#071312',
      surface: '#112523',
      primary: '#0F766E',
      secondary: '#0369A1',
      text: '#E2F1EF'
    }
  }
};

export const THEME_LIST = Object.values(THEMES);

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && THEMES[saved]) return saved;
  } catch (e) {}
  return 'dark-navy';
}

export function applyTheme(themeId) {
  const theme = THEMES[themeId] || THEMES['dark-navy'];
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    if (theme.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme.themeColor);
    }
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch (e) {}

  return theme;
}
