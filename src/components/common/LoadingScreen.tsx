import React from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';

export const LoadingScreen: React.FC<{ message?: string }> = ({ message = 'Loading Registraria...' }) => (
  <Box sx={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, p: 3 }}>
    <CircularProgress />
    <Typography variant="body2" color="text.secondary">{message}</Typography>
  </Box>
);
