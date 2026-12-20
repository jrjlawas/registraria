import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, CssBaseline } from '@mui/material';
import type { SchoolSettings } from '@/types';
import { DEFAULT_SCHOOL_SETTINGS } from '@/config/constants';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { fetchSchoolSettings, subscribeSchoolSettings } from '@/services/settings/settingsService';
import { createAppTheme } from '@/theme/createAppTheme';

interface SettingsContextValue {
  settings: SchoolSettings;
  loading: boolean;
  refreshSettings: () => Promise<void>;
  applyPreviewSettings: (preview: Partial<SchoolSettings> | null) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SCHOOL_SETTINGS,
  loading: false,
  refreshSettings: async () => {},
  applyPreviewSettings: () => {},
});

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [previewOverride, setPreviewOverride] = useState<Partial<SchoolSettings> | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = subscribeSchoolSettings(
        (data) => { setSettings(data); setLoading(false); },
        () => { setSettings(DEFAULT_SCHOOL_SETTINGS); setLoading(false); }
      );
    } catch {
      setLoading(false);
    }
    return () => { if (unsubscribe) unsubscribe(); };
  }, []);

  const refreshSettings = async () => {
    if (!isFirebaseConfigured) return;
    setSettings(await fetchSchoolSettings());
  };

  const effectiveSettings = useMemo<SchoolSettings>(
    () => (previewOverride ? { ...settings, ...previewOverride } : settings),
    [settings, previewOverride]
  );

  useEffect(() => {
    document.title = `${effectiveSettings.schoolShortName || 'Registraria'} — ${effectiveSettings.registrarOfficeName || 'Student Records & Requests'}`;
  }, [effectiveSettings.schoolShortName, effectiveSettings.registrarOfficeName]);

  const theme = useMemo(() => createAppTheme(effectiveSettings), [effectiveSettings]);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings: effectiveSettings, loading, refreshSettings, applyPreviewSettings: setPreviewOverride }),
    [effectiveSettings, loading]
  );

  return (
    <SettingsContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </SettingsContext.Provider>
  );
};

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
