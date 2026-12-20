import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { Box, Button, Card, CardContent, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import type { PermissionAction, PermissionModule } from '@/types';
import { LoadingScreen } from '@/components/common/LoadingScreen';

export const ProtectedRoute: React.FC<{
  module?: PermissionModule;
  action?: PermissionAction;
  children?: React.ReactNode;
}> = ({ module, action = 'view', children }) => {
  const { userProfile, loading } = useAuth();
  const { can } = usePermissions();

  if (loading) return <LoadingScreen message="Verifying access..." />;
  if (!userProfile || userProfile.status !== 'Active') return <Navigate to="/login" replace />;

  if (module && !can(module, action)) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '55vh' }}>
        <Card sx={{ maxWidth: 460, textAlign: 'center' }}>
          <CardContent sx={{ p: 4 }}>
            <LockOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1.5 }} />
            <Typography variant="h6" gutterBottom>Access Restricted</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              You do not have permission to access this module. Contact your Registraria administrator if you believe this is an error.
            </Typography>
            <Button variant="contained" href="/">Return to Dashboard</Button>
          </CardContent>
        </Card>
      </Box>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};
