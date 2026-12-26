import React, { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RestoreOutlinedIcon from '@mui/icons-material/RestoreOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { updateOwnProfilePicture } from '@/services/users/userService';
import {
  fileToBase64Avatar,
  getInitials,
  getReadableErrorMessage,
} from '@/utils';

interface ProfilePictureDialogProps {
  open: boolean;
  onClose: () => void;
}

export const ProfilePictureDialog: React.FC<ProfilePictureDialogProps> = ({
  open,
  onClose,
}) => {
  const { firebaseUser, userProfile } = useAuth();
  const { enqueueSnackbar } = useSnackbar();

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPreviewUrl(userProfile?.photoURL || '');
      setError(null);
    }
  }, [open, userProfile?.photoURL]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const base64 = await fileToBase64Avatar(file, { size: 256, quality: 0.85 });
      setPreviewUrl(base64);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  const handleSave = async () => {
    if (!userProfile) return;
    setSaving(true);
    setError(null);
    try {
      await updateOwnProfilePicture(userProfile.uid, previewUrl, userProfile);
      enqueueSnackbar('Profile picture updated.', { variant: 'success' });
      onClose();
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const googlePhoto = firebaseUser?.photoURL || '';
  const hasChanged = previewUrl !== (userProfile?.photoURL || '');
  const isBase64 = previewUrl.startsWith('data:image/');
  const approxKb = isBase64 ? Math.round((previewUrl.length * 3) / 4 / 1024) : null;

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>Customize Profile Picture</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} alignItems="center" sx={{ py: 1 }}>
          <Avatar
            src={previewUrl || undefined}
            sx={{
              width: 112,
              height: 112,
              bgcolor: 'primary.main',
              fontSize: 36,
              fontWeight: 700,
              boxShadow: '0 4px 14px rgba(15,23,42,0.14)',
            }}
          >
            {getInitials(userProfile?.displayName || userProfile?.email || 'U')}
          </Avatar>

          <Box textAlign="center">
            <Typography variant="subtitle1" fontWeight={600}>
              {userProfile?.displayName}
            </Typography>
            {approxKb !== null && (
              <Typography variant="caption" color="primary" display="block" sx={{ mt: 0.5 }}>
                Encoded Base64 size: ~{approxKb} KB
              </Typography>
            )}
          </Box>

          {error && (
            <Alert severity="error" sx={{ width: '100%' }}>
              {error}
            </Alert>
          )}

          <Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="center" useFlexGap>
            <Button
              component="label"
              variant="outlined"
              startIcon={
                processing ? (
                  <CircularProgress size={16} />
                ) : (
                  <PhotoCameraOutlinedIcon />
                )
              }
              disabled={processing || saving}
            >
              {processing ? 'Processing...' : 'Upload Photo'}
              <input
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
              />
            </Button>

            {googlePhoto && previewUrl !== googlePhoto && (
              <Button
                variant="outlined"
                color="secondary"
                startIcon={<RestoreOutlinedIcon />}
                disabled={processing || saving}
                onClick={() => {
                  setError(null);
                  setPreviewUrl(googlePhoto);
                }}
              >
                Use Google Photo
              </Button>
            )}

            {previewUrl && (
              <Button
                variant="text"
                color="error"
                startIcon={<DeleteOutlineIcon />}
                disabled={processing || saving}
                onClick={() => {
                  setError(null);
                  setPreviewUrl('');
                }}
              >
                Remove
              </Button>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={saving || processing || !hasChanged}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {saving ? 'Saving...' : 'Save Picture'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
