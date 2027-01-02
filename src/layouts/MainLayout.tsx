import React, { useEffect, useMemo, useState } from 'react';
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
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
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
import {
  setupRealtimePresence,
  subscribeUserConversations,
} from '@/services/communication/communicationService';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { ProfilePictureDialog } from '@/components/dialogs/ProfilePictureDialog';
import { getInitials } from '@/utils';

const DRAWER_WIDTH = 264;
const COLLAPSED_DRAWER_WIDTH = 72;

export const MainLayout: React.FC = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('registraria.sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [profilePicOpen, setProfilePicOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const { userProfile, signOut } = useAuth();
  const { canViewModule } = usePermissions();
  const { settings } = useSettings();
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  useEffect(() => {
    if (!userProfile) return;
    const stopPresence = setupRealtimePresence(
      userProfile.uid,
      userProfile.displayName || userProfile.email
    );
    const stopConvs = subscribeUserConversations(userProfile.uid, (convs) => {
      const total = convs.reduce((sum, c) => sum + (c.unreadCounts?.[userProfile.uid] || 0), 0);
      setUnreadMessagesCount(total);
    });
    return () => {
      stopPresence();
      stopConvs();
    };
  }, [userProfile]);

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

  const toggleSidebarCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('registraria.sidebarCollapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const activeDrawerWidth = !isMobile && collapsed ? COLLAPSED_DRAWER_WIDTH : DRAWER_WIDTH;
  const isMini = !isMobile && collapsed;

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: isMini ? 1.25 : 2.5, py: 2, display: 'flex', alignItems: 'center', justifyContent: isMini ? 'center' : 'space-between', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0, cursor: 'pointer' }} onClick={() => { navigate('/'); if (isMobile) setMobileOpen(false); }}>
          <SchoolBrandLogo size={36} />
          {!isMini && (
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" noWrap sx={{ lineHeight: 1.2, fontWeight: 700, color: 'text.primary' }}>
                {settings.schoolShortName || 'Registraria'}
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.2 }}>
                {settings.registrarOfficeName || "Registrar's Office"}
              </Typography>
            </Box>
          )}
        </Box>
        {!isMobile && !isMini && (
          <Tooltip title="Minimize menu">
            <IconButton size="small" onClick={toggleSidebarCollapsed} aria-label="Minimize menu">
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1.5 }}>
        {sections.map((section) => (
          <Box key={section.title} sx={{ mb: 1.5 }}>
            {!isMini && (
              <Typography variant="overline" sx={{ px: 2.5, py: 0.5, display: 'block', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}>
                {section.title}
              </Typography>
            )}
            <List dense disablePadding>
              {section.items.map((item) => (
                <ListItem key={item.path} disablePadding sx={{ mb: 0.25 }}>
                  <Tooltip title={isMini ? item.label : ''} placement="right">
                    <ListItemButton
                      selected={isSelected(item.path)}
                      onClick={() => { navigate(item.path); if (isMobile) setMobileOpen(false); }}
                      sx={{ justifyContent: isMini ? 'center' : 'flex-start', px: isMini ? 1.5 : 2 }}
                    >
                      <ListItemIcon sx={{ minWidth: isMini ? 0 : 36, justifyContent: 'center' }}>
                        {item.path === '/messages' && isMini && unreadMessagesCount > 0 ? (
                          <Badge badgeContent={unreadMessagesCount} color="primary">{item.icon}</Badge>
                        ) : (
                          item.icon
                        )}
                      </ListItemIcon>
                      {!isMini && (
                        <>
                          <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 13.5, fontWeight: isSelected(item.path) ? 600 : 500 }} />
                          {item.path === '/messages' && unreadMessagesCount > 0 && (
                            <Badge badgeContent={unreadMessagesCount} color="primary" sx={{ mr: 1 }} />
                          )}
                        </>
                      )}
                    </ListItemButton>
                  </Tooltip>
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </Box>
      <Divider />
      {isMini ? (
        <Box sx={{ py: 1.25, display: 'flex', justifyContent: 'center' }}>
          <Tooltip title="Maximize menu" placement="right">
            <IconButton size="small" onClick={toggleSidebarCollapsed} aria-label="Maximize menu">
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ) : (
        <Box sx={{ px: 2.5, py: 1.75 }}>
          <Typography variant="caption" color="text.secondary" display="block" noWrap>{settings.schoolName}</Typography>
          <Typography variant="caption" color="text.disabled" display="block">Registraria v1.0</Typography>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" color="inherit" className="no-print" sx={{ width: { lg: `calc(100% - ${activeDrawerWidth}px)` }, ml: { lg: `${activeDrawerWidth}px` }, bgcolor: 'background.paper', transition: theme.transitions.create(['width', 'margin'], { duration: theme.transitions.duration.shorter }) }}>
        <Toolbar sx={{ gap: 1.5, minHeight: { xs: 60, sm: 64 } }}>
          {isMobile ? (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu">
              <MenuIcon />
            </IconButton>
          ) : (
            <Tooltip title={collapsed ? 'Maximize menu' : 'Minimize menu'}>
              <IconButton edge="start" onClick={toggleSidebarCollapsed} aria-label={collapsed ? 'Maximize menu' : 'Minimize menu'}>
                {collapsed ? <ChevronRightIcon /> : <MenuIcon />}
              </IconButton>
            </Tooltip>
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

      <Box component="nav" className="no-print" sx={{ width: { lg: activeDrawerWidth }, flexShrink: { lg: 0 }, transition: theme.transitions.create('width', { duration: theme.transitions.duration.shorter }) }}>
        <Drawer variant={isMobile ? 'temporary' : 'permanent'} open={isMobile ? mobileOpen : true} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { boxSizing: 'border-box', width: activeDrawerWidth, bgcolor: 'background.paper', overflowX: 'hidden', transition: theme.transitions.create('width', { duration: theme.transitions.duration.shorter }) } }}>
          {drawerContent}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, width: { lg: `calc(100% - ${activeDrawerWidth}px)` }, minHeight: '100vh', display: 'flex', flexDirection: 'column', transition: theme.transitions.create('width', { duration: theme.transitions.duration.shorter }) }}>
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
