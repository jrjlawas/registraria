import React from 'react';
import { Box } from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import { useSettings } from '@/contexts/SettingsContext';

export const SchoolBrandLogo: React.FC<{ size?: number; variant?: 'primary' | 'secondary' }> = ({
  size = 40,
  variant = 'primary',
}) => {
  const { settings } = useSettings();
  const src = variant === 'secondary' ? settings.secondaryLogoUrl : settings.logoUrl;

  if (src) {
    return (
      <Box
        component="img"
        src={src}
        alt={settings.schoolName}
        sx={{ width: size, height: size, objectFit: 'contain', borderRadius: 1.5, flexShrink: 0 }}
      />
    );
  }

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: 1.5,
        bgcolor: settings.primaryColor || 'primary.main',
        color: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
      }}
    >
      <AccountBalanceIcon sx={{ fontSize: Math.round(size * 0.56) }} />
    </Box>
  );
};
