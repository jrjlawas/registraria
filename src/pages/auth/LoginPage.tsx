import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/contexts/SettingsContext';
import {
  getSavedMagicLinkEmail,
  isMagicLinkCallback,
} from '@/services/auth/authService';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { getReadableErrorMessage } from '@/utils';

export const LoginPage: React.FC = () => {
  const {
    userProfile,
    loading,
    authError,
    signIn,
    signInWithPassword,
    sendMagicLink,
    completeMagicLink,
    clearAuthError,
  } = useAuth();
  const { settings } = useSettings();

  const loginMethods = settings.loginMethods ?? {
    usernamePassword: false,
    google: true,
    emailMagicLink: false,
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [magicEmail, setMagicEmail] = useState('');
  const [magicSent, setMagicSent] = useState(false);
  const [sendingMagic, setSendingMagic] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [needsMagicEmailConfirm, setNeedsMagicEmailConfirm] = useState(false);
  const [authTab, setAuthTab] = useState<'password' | 'magic'>(
    loginMethods.usernamePassword ? 'password' : 'magic'
  );

  useEffect(() => {
    if (!loginMethods.usernamePassword && loginMethods.emailMagicLink) {
      setAuthTab('magic');
    } else if (loginMethods.usernamePassword && !loginMethods.emailMagicLink) {
      setAuthTab('password');
    }
  }, [loginMethods.usernamePassword, loginMethods.emailMagicLink]);

  // Complete Email Magic Link callback automatically if saved email is present
  useEffect(() => {
    if (!isMagicLinkCallback()) return;
    const saved = getSavedMagicLinkEmail();
    if (!saved) {
      setNeedsMagicEmailConfirm(true);
      return;
    }
    completeMagicLink(saved).catch((err) => {
      setLocalError(getReadableErrorMessage(err));
    });
  }, [completeMagicLink]);

  if (userProfile && userProfile.status === 'Active') {
    return <Navigate to="/" replace />;
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password) {
      setLocalError('Please enter your email/username and password.');
      return;
    }
    await signInWithPassword(email.trim(), password);
  };

  const handleMagicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!magicEmail.trim().includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    setSendingMagic(true);
    try {
      await sendMagicLink(magicEmail.trim());
      setMagicSent(true);
    } catch (err) {
      setLocalError(getReadableErrorMessage(err));
    } finally {
      setSendingMagic(false);
    }
  };

  const handleCompleteMagicConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    try {
      await completeMagicLink(magicEmail.trim());
      setNeedsMagicEmailConfirm(false);
    } catch (err) {
      setLocalError(getReadableErrorMessage(err));
    }
  };

  const showEmailForms = loginMethods.usernamePassword || loginMethods.emailMagicLink;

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
          <Stack spacing={2.25} alignItems="center" textAlign="center">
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

            {(authError || localError) && (
              <Alert
                severity="error"
                onClose={() => {
                  clearAuthError();
                  setLocalError(null);
                }}
                sx={{ width: '100%', textAlign: 'left' }}
              >
                {authError || localError}
              </Alert>
            )}

            {needsMagicEmailConfirm ? (
              <Box component="form" onSubmit={handleCompleteMagicConfirm} sx={{ width: '100%' }}>
                <Stack spacing={1.5}>
                  <Alert severity="info" sx={{ textAlign: 'left' }}>
                    Confirm the email address that requested this Magic Link to finish signing in.
                  </Alert>
                  <TextField
                    fullWidth
                    size="small"
                    required
                    type="email"
                    label="Email Address"
                    value={magicEmail}
                    onChange={(e) => setMagicEmail(e.target.value)}
                  />
                  <Button type="submit" fullWidth variant="contained" disabled={loading}>
                    {loading ? 'Signing in...' : 'Complete Magic Link Sign-In'}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <>
                {showEmailForms && (
                  <Box sx={{ width: '100%' }}>
                    {loginMethods.usernamePassword && loginMethods.emailMagicLink && (
                      <Tabs
                        value={authTab}
                        onChange={(_, v) => setAuthTab(v)}
                        variant="fullWidth"
                        sx={{ mb: 2 }}
                      >
                        <Tab value="password" label="Password" />
                        <Tab value="magic" label="Magic Link" />
                      </Tabs>
                    )}

                    {authTab === 'password' && loginMethods.usernamePassword && (
                      <Box component="form" onSubmit={handlePasswordSubmit}>
                        <Stack spacing={1.5}>
                          <TextField
                            fullWidth
                            size="small"
                            required
                            type="text"
                            label="Username or Email Address"
                            placeholder="e.g. jdoe or user@school.edu"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={loading}
                          />
                          <TextField
                            fullWidth
                            size="small"
                            required
                            type="password"
                            label="Password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={loading}
                          />
                          <Button
                            type="submit"
                            fullWidth
                            size="large"
                            variant="contained"
                            disabled={loading}
                            startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <LockOutlinedIcon />}
                            sx={{ py: 1.25, bgcolor: settings.primaryColor, '&:hover': { bgcolor: settings.secondaryColor } }}
                          >
                            {loading ? 'Signing in...' : 'Sign In'}
                          </Button>
                        </Stack>
                      </Box>
                    )}

                    {authTab === 'magic' && loginMethods.emailMagicLink && (
                      <Box component="form" onSubmit={handleMagicSubmit}>
                        <Stack spacing={1.5}>
                          {magicSent && (
                            <Alert severity="success" sx={{ textAlign: 'left' }}>
                              Magic sign-in link sent to <strong>{magicEmail}</strong>. Check your inbox and click the link to log in.
                            </Alert>
                          )}
                          <TextField
                            fullWidth
                            size="small"
                            required
                            type="email"
                            label="Registered Email Address"
                            value={magicEmail}
                            onChange={(e) => setMagicEmail(e.target.value)}
                            disabled={sendingMagic}
                          />
                          <Button
                            type="submit"
                            fullWidth
                            size="large"
                            variant="contained"
                            disabled={sendingMagic}
                            startIcon={sendingMagic ? <CircularProgress size={18} color="inherit" /> : <MarkEmailReadOutlinedIcon />}
                            sx={{ py: 1.25, bgcolor: settings.primaryColor, '&:hover': { bgcolor: settings.secondaryColor } }}
                          >
                            {sendingMagic ? 'Sending Link...' : 'Send Email Magic Link'}
                          </Button>
                        </Stack>
                      </Box>
                    )}
                  </Box>
                )}

                {showEmailForms && loginMethods.google && (
                  <Divider sx={{ width: '100%' }}>
                    <Typography variant="caption" color="text.secondary">OR</Typography>
                  </Divider>
                )}

                {loginMethods.google && (
                  <Button
                    fullWidth
                    size="large"
                    variant={showEmailForms ? 'outlined' : 'contained'}
                    onClick={signIn}
                    disabled={loading}
                    startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <GoogleIcon />}
                    sx={
                      showEmailForms
                        ? { py: 1.25, fontSize: 15 }
                        : { py: 1.4, fontSize: 15, bgcolor: settings.primaryColor, '&:hover': { bgcolor: settings.secondaryColor } }
                    }
                  >
                    {loading ? 'Verifying account...' : 'Continue with Gmail / Google'}
                  </Button>
                )}
              </>
            )}

            <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ width: '100%', p: 1.5, borderRadius: 2, bgcolor: 'action.hover', textAlign: 'left' }}>
              <VerifiedUserOutlinedIcon fontSize="small" color="action" sx={{ mt: 0.25 }} />
              <Typography variant="caption" color="text.secondary" lineHeight={1.45}>
                Access is restricted to authorized, administrator-approved accounts. Public self-registration is disabled.
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.disabled">{settings.schoolName}</Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
};
