import React from 'react';
import { Navigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';

export const LoginPage: React.FC = () => {
  const { userProfile, loading, authError, signIn, clearAuthError } = useAuth();
  const { settings } = useSettings();

  if (userProfile && userProfile.status === 'Active') {
    return <Navigate to="/" replace />;
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 2, sm: 3 },
        background: settings.loginBackgroundUrl
          ? `linear-gradient(rgba(15,23,42,0.68), rgba(15,23,42,0.78)), url(${settings.loginBackgroundUrl}) center/cover no-repeat`
          : `radial-gradient(circle at top left, ${settings.primaryColor}22 0%, transparent 45%), radial-gradient(circle at bottom right, ${settings.secondaryColor}20 0%, transparent 45%), linear-gradient(180deg, #F8FAFC 0%, #EEF2F7 100%)`,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 460, borderRadius: 3, boxShadow: '0 20px 45px rgba(15,23,42,0.12)', overflow: 'hidden' }}>
        <Box sx={{ height: 6, background: `linear-gradient(90deg, ${settings.primaryColor}, ${settings.secondaryColor}, ${settings.accentColor})` }} />
        <CardContent sx={{ p: { xs: 3.5, sm: 4.5 } }}>
          <Stack spacing={2.5} alignItems="center" textAlign="center">
            <SchoolBrandLogo size={68} />
            <Box>
              <Typography variant="h4" color="text.primary" sx={{ fontSize: 28 }}>
                {settings.schoolShortName || 'Registraria'}
              </Typography>
              <Typography variant="subtitle2" color="primary" sx={{ mt: 0.25, fontWeight: 600 }}>
                {settings.registrarOfficeName || 'Office of the Registrar'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.55 }}>
                {settings.schoolTagline}
              </Typography>
            </Box>
            <Divider sx={{ width: '100%' }} />
            {authError && (
              <Alert severity="error" onClose={clearAuthError} sx={{ width: '100%', textAlign: 'left' }}>
                {authError}
              </Alert>
            )}
            <Button
              fullWidth
              size="large"
              variant="contained"
              onClick={signIn}
              disabled={loading}
              startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <GoogleIcon />}
              sx={{ py: 1.4, fontSize: 15, bgcolor: settings.primaryColor, '&:hover': { bgcolor: settings.secondaryColor } }}
            >
              {loading ? 'Verifying account...' : 'Continue with Google'}
            </Button>
            <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ width: '100%', p: 1.5, borderRadius: 2, bgcolor: 'action.hover', textAlign: 'left' }}>
              <VerifiedUserOutlinedIcon fontSize="small" color="action" sx={{ mt: 0.25 }} />
              <Typography variant="caption" color="text.secondary" lineHeight={1.45}>
                Access is restricted to authorized, administrator-approved Google accounts. Public self-registration is disabled.
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.disabled">{settings.schoolName}</Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
};
