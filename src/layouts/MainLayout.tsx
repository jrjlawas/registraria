import React, { useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Breadcrumbs,
  Divider,
  Drawer,
  IconButton,
  Link,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { useSettings } from '@/contexts/SettingsContext';
import { NAV_ITEMS, ROUTE_LABELS } from '@/config/navigation';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { ProfilePictureDialog } from '@/components/dialogs/ProfilePictureDialog';
import { getInitials } from '@/utils';

const DRAWER_WIDTH = 264;

export const MainLayout: React.FC = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [profilePicOpen, setProfilePicOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const { userProfile, signOut } = useAuth();
  const { canViewModule } = usePermissions();
  const { settings } = useSettings();

  const accessibleNav = useMemo(() => NAV_ITEMS.filter((item) => canViewModule(item.module)), [canViewModule]);

  const sections = useMemo(() => {
    const order: Array<'Main' | 'Records' | 'Configuration' | 'Administration'> = ['Main', 'Records', 'Configuration', 'Administration'];
    return order.map((sec) => ({ title: sec, items: accessibleNav.filter((item) => item.section === sec) })).filter((sec) => sec.items.length > 0);
  }, [accessibleNav]);

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return [{ label: 'Dashboard', to: '/' }];
    const crumbs: Array<{ label: string; to: string }> = [{ label: 'Dashboard', to: '/' }];
    let accum = '';
    for (const part of parts) {
      accum += `/${part}`;
      const label = ROUTE_LABELS[part] ?? (part.length > 16 ? 'Details' : part);
      crumbs.push({ label, to: accum });
    }
    return crumbs;
  }, [location.pathname]);

  const isSelected = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`));

  const handleLogout = async () => {
    setProfileAnchor(null);
    await signOut();
    navigate('/login');
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2.5, py: 2.25, display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer' }} onClick={() => { navigate('/'); if (isMobile) setMobileOpen(false); }}>
        <SchoolBrandLogo size={38} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" noWrap sx={{ lineHeight: 1.2, fontWeight: 700, color: 'text.primary' }}>
            {settings.schoolShortName || 'Registraria'}
          </Typography>
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.2 }}>
            {settings.registrarOfficeName || "Registrar's Office"}
          </Typography>
        </Box>
      </Box>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1.5 }}>
        {sections.map((section) => (
          <Box key={section.title} sx={{ mb: 1.5 }}>
            <Typography variant="overline" sx={{ px: 2.5, py: 0.5, display: 'block', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}>
              {section.title}
            </Typography>
            <List dense disablePadding>
              {section.items.map((item) => (
                <ListItem key={item.path} disablePadding sx={{ mb: 0.25 }}>
                  <ListItemButton selected={isSelected(item.path)} onClick={() => { navigate(item.path); if (isMobile) setMobileOpen(false); }}>
                    <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                    <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 13.5, fontWeight: isSelected(item.path) ? 600 : 500 }} />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </Box>
      <Divider />
      <Box sx={{ px: 2.5, py: 1.75 }}>
        <Typography variant="caption" color="text.secondary" display="block" noWrap>{settings.schoolName}</Typography>
        <Typography variant="caption" color="text.disabled" display="block">Registraria v1.0</Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" color="inherit" className="no-print" sx={{ width: { lg: `calc(100% - ${DRAWER_WIDTH}px)` }, ml: { lg: `${DRAWER_WIDTH}px` }, bgcolor: 'background.paper' }}>
        <Toolbar sx={{ gap: 1.5, minHeight: { xs: 60, sm: 64 } }}>
          {isMobile && (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu">
              <MenuIcon />
            </IconButton>
          )}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Breadcrumbs separator={<NavigateNextIcon fontSize="small" />} aria-label="breadcrumb" sx={{ '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' } }}>
              {breadcrumbs.map((crumb, idx) =>
                idx === breadcrumbs.length - 1 ? (
                  <Typography key={crumb.to} variant="body2" color="text.primary" fontWeight={600} noWrap>{crumb.label}</Typography>
                ) : (
                  <Link key={crumb.to} component={RouterLink} to={crumb.to} underline="hover" color="text.secondary" variant="body2" noWrap>{crumb.label}</Link>
                )
              )}
            </Breadcrumbs>
          </Box>

          <Tooltip title="Notifications">
            <IconButton size="small" onClick={(e) => setNotifAnchor(e.currentTarget)} aria-label="Notifications">
              <Badge color="error" variant="dot" invisible><NotificationsOutlinedIcon fontSize="small" /></Badge>
            </IconButton>
          </Tooltip>
          <Popover open={Boolean(notifAnchor)} anchorEl={notifAnchor} onClose={() => setNotifAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
            <Box sx={{ p: 2.5, width: 320 }}>
              <Typography variant="subtitle2" gutterBottom>Notifications</Typography>
              <Divider sx={{ mb: 1.5 }} />
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ py: 1 }}>
                <CheckCircleOutlineIcon color="success" fontSize="small" />
                <Box>
                  <Typography variant="body2" fontWeight={500}>Session Active</Typography>
                  <Typography variant="caption" color="text.secondary">Check the Dashboard for overdue tasks and requests ready for release.</Typography>
                </Box>
              </Stack>
            </Box>
          </Popover>

          <Stack direction="row" spacing={1} alignItems="center" onClick={(e) => setProfileAnchor(e.currentTarget)} sx={{ cursor: 'pointer', px: 1, py: 0.5, borderRadius: 2, '&:hover': { bgcolor: 'action.hover' } }}>
            <Avatar src={userProfile?.photoURL || undefined} sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 13, fontWeight: 700 }}>
              {getInitials(userProfile?.displayName || userProfile?.email || 'U')}
            </Avatar>
            <Box sx={{ display: { xs: 'none', sm: 'block' }, maxWidth: 180 }}>
              <Typography variant="body2" fontWeight={600} noWrap>{userProfile?.displayName}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {userProfile?.role}{userProfile?.departmentName ? ` • ${userProfile.departmentName}` : ''}
              </Typography>
            </Box>
          </Stack>

          <Menu anchorEl={profileAnchor} open={Boolean(profileAnchor)} onClose={() => setProfileAnchor(null)} transformOrigin={{ horizontal: 'right', vertical: 'top' }} anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }} PaperProps={{ sx: { minWidth: 230, mt: 1 } }}>
            <Box sx={{ px: 2, py: 1.25 }}>
              <Typography variant="subtitle2" noWrap>{userProfile?.displayName}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">{userProfile?.email}</Typography>
            </Box>
            <Divider />
            <MenuItem onClick={() => { setProfileAnchor(null); navigate('/'); }}>
              <ListItemIcon><PersonOutlineIcon fontSize="small" /></ListItemIcon>
              Role: {userProfile?.role}
            </MenuItem>
            <MenuItem onClick={() => { setProfileAnchor(null); setProfilePicOpen(true); }}>
              <ListItemIcon><PhotoCameraOutlinedIcon fontSize="small" /></ListItemIcon>
              Customize Profile Picture
            </MenuItem>
            <MenuItem onClick={handleLogout}>
              <ListItemIcon><LogoutOutlinedIcon fontSize="small" color="error" /></ListItemIcon>
              <Typography color="error.main" variant="body2" fontWeight={600}>Sign out</Typography>
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" className="no-print" sx={{ width: { lg: DRAWER_WIDTH }, flexShrink: { lg: 0 } }}>
        <Drawer variant={isMobile ? 'temporary' : 'permanent'} open={isMobile ? mobileOpen : true} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH, bgcolor: 'background.paper' } }}>
          {drawerContent}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, width: { lg: `calc(100% - ${DRAWER_WIDTH}px)` }, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Toolbar className="no-print" sx={{ minHeight: { xs: 60, sm: 64 } }} />
        <Box sx={{ flex: 1, p: { xs: 2, sm: 3 }, maxWidth: 1600, width: '100%', mx: 'auto' }}>
          <Outlet />
        </Box>
      </Box>

      <ProfilePictureDialog
        open={profilePicOpen}
        onClose={() => setProfilePicOpen(false)}
      />
    </Box>
  );
};
