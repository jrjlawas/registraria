import { createTheme, alpha, type Theme } from '@mui/material/styles';
import type { SchoolSettings } from '@/types';

function isValidHex(color: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(color);
}

export function createAppTheme(settings: SchoolSettings): Theme {
  const mode = settings.themeMode === 'dark' ? 'dark' : 'light';
  const primary = isValidHex(settings.primaryColor) ? settings.primaryColor : '#1B365D';
  const secondary = isValidHex(settings.secondaryColor) ? settings.secondaryColor : '#2E6B9E';
  const accent = isValidHex(settings.accentColor) ? settings.accentColor : '#C59B27';

  return createTheme({
    palette: {
      mode,
      primary: { main: primary, contrastText: '#FFFFFF' },
      secondary: { main: secondary, contrastText: '#FFFFFF' },
      warning: { main: '#D97706' },
      success: { main: '#15803D' },
      error: { main: '#DC2626' },
      info: { main: '#0284C7' },
      background:
        mode === 'dark'
          ? { default: '#0F172A', paper: '#1E293B' }
          : { default: '#F4F6F9', paper: '#FFFFFF' },
      divider: mode === 'dark' ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.09)',
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily:
        "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
      h4: { fontWeight: 700, letterSpacing: '-0.02em' },
      h5: { fontWeight: 700, letterSpacing: '-0.015em' },
      h6: { fontWeight: 600, letterSpacing: '-0.01em' },
      subtitle1: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { borderRadius: 8, paddingLeft: 16, paddingRight: 16 } },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            border:
              mode === 'dark'
                ? '1px solid rgba(148,163,184,0.16)'
                : '1px solid rgba(15,23,42,0.08)',
            boxShadow:
              mode === 'dark'
                ? '0 1px 3px rgba(0,0,0,0.35)'
                : '0 1px 3px rgba(15,23,42,0.04)',
          },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 600, borderRadius: 6 } } },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 600,
            backgroundColor: mode === 'dark' ? '#0F172A' : '#F8FAFC',
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            marginLeft: 8,
            marginRight: 8,
            '&.Mui-selected': {
              backgroundColor: alpha(primary, mode === 'dark' ? 0.28 : 0.1),
              color: mode === 'dark' ? '#FFFFFF' : primary,
              '& .MuiListItemIcon-root': { color: mode === 'dark' ? accent : primary },
            },
          },
        },
      },
    },
  });
}
