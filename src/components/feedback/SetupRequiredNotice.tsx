import React from 'react';
import { Alert, Box, Card, CardContent, List, ListItem, ListItemIcon, ListItemText, Typography } from '@mui/material';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import { getMissingFirebaseEnvKeys } from '@/services/firebase/config';

export const SetupRequiredNotice: React.FC = () => {
  const missing = getMissingFirebaseEnvKeys();
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3, bgcolor: 'background.default' }}>
      <Card sx={{ maxWidth: 640, width: '100%' }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" gutterBottom>Firebase Configuration Required</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Registraria requires your Firebase project credentials before connecting to Authentication, Cloud Firestore, and Firebase Storage.
          </Typography>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Copy <strong>.env.example</strong> to <strong>.env</strong>, fill in the missing values below, and restart the Vite server.
          </Alert>
          <List dense>
            {missing.map((key) => (
              <ListItem key={key} disableGutters>
                <ListItemIcon sx={{ minWidth: 32 }}><KeyOutlinedIcon fontSize="small" color="warning" /></ListItemIcon>
                <ListItemText primary={key} primaryTypographyProps={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 600 }} />
              </ListItem>
            ))}
          </List>
        </CardContent>
      </Card>
    </Box>
  );
};
