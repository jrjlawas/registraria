import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Paper,
  Popover,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import SendIcon from '@mui/icons-material/Send';
import AddCommentOutlinedIcon from '@mui/icons-material/AddCommentOutlined';
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined';
import GifBoxOutlinedIcon from '@mui/icons-material/GifBoxOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import ReplyIcon from '@mui/icons-material/Reply';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import CloseIcon from '@mui/icons-material/Close';
import ExitToAppOutlinedIcon from '@mui/icons-material/ExitToAppOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { fetchUsers } from '@/services/users/userService';
import { fetchDepartments } from '@/services/settings/settingsService';
import {
  createGroupConversation,
  createOrOpenDirectConversation,
  editChatMessage,
  fetchUserCommunicationSettings,
  findOrCreateRequestConversation,
  leaveConversation,
  markConversationRead,
  saveUserCommunicationSettings,
  sendChatMessage,
  setTypingIndicator,
  softDeleteChatMessage,
  subscribeAllPresence,
  subscribeConversationMessages,
  subscribeTypingIndicators,
  subscribeUserConversations,
  toggleMuteConversation,
  updateGroupParticipants,
  type TypingUserRecord,
  type UserPresenceRecord,
} from '@/services/communication/communicationService';
import {
  isAudioPlaybackBlocked,
  playNotificationChime,
  unlockNotificationAudio,
} from '@/utils/soundUtils';
import type { ChatMessage, Conversation, Department, UserProfile } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { formatDateTime, getInitials, getReadableErrorMessage } from '@/utils';

export const MessagesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { userProfile } = useAuth();
  const { isAdmin, communicationPermissions } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [msgLimit, setMsgLimit] = useState(40);
  const [searchConv, setSearchConv] = useState('');
  const [searchMsg, setSearchMsg] = useState('');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, UserPresenceRecord>>({});
  const [typingUsers, setTypingUsers] = useState<TypingUserRecord[]>([]);

  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<{ id: string; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioBlockedNotice, setAudioBlockedNotice] = useState(false);

  // Emoji & GIF pickers
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null);
  const [gifAnchor, setGifAnchor] = useState<HTMLElement | null>(null);
  const [gifTab, setGifTab] = useState(0);
  const [gifSearch, setGifSearch] = useState('');
  const [customGifUrl, setCustomGifUrl] = useState('');

  const EMOJI_GROUPS = useMemo(
    () => [
      { label: 'Reactions', items: ['👍', '👏', '🙌', '🎉', '✅', '❤️', '🙏', '🔥', '💯', '⭐'] },
      { label: 'Faces', items: ['😀', '😊', '😂', '😅', '😉', '🤔', '😮', '😢', '😎', '🥳'] },
      { label: 'Office', items: ['📄', '📁', '📌', '📝', '📬', '⏰', '💻', '🔍', '✔️', '❗'] },
    ],
    []
  );

  const CURATED_GIFS = useMemo(
    () => [
      { title: 'Approved / Check', url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
      { title: 'Thumbs Up', url: 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif' },
      { title: 'Thank You', url: 'https://media.giphy.com/media/osjgQPWRx3cac/giphy.gif' },
      { title: 'Celebration', url: 'https://media.giphy.com/media/g9582DNuQppxC/giphy.gif' },
      { title: 'Working On It', url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
      { title: 'Noted / Saluting', url: 'https://media.giphy.com/media/l0ExbnGIX9sMFSrPG/giphy.gif' },
      { title: 'High Five', url: 'https://media.giphy.com/media/3oEjHV0z8S7WM4MwnK/giphy.gif' },
      { title: 'Done / Finished', url: 'https://media.giphy.com/media/xT0xezQGU5xCDJuCPe/giphy.gif' },
    ],
    []
  );

  const filteredGifs = useMemo(() => {
    const q = gifSearch.trim().toLowerCase();
    if (!q) return CURATED_GIFS;
    return CURATED_GIFS.filter((g) => g.title.toLowerCase().includes(q));
  }, [CURATED_GIFS, gifSearch]);

  // New conversation dialog
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [newType, setNewType] = useState<'direct' | 'group' | 'department'>('direct');
  const [targetUserId, setTargetUserId] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupParticipantIds, setGroupParticipantIds] = useState<string[]>([]);
  const [deptId, setDeptId] = useState('');

  // Manage participants dialog
  const [participantsDialogOpen, setParticipantsDialogOpen] = useState(false);
  const [editParticipantIds, setEditParticipantIds] = useState<string[]>([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const playedMsgIdsRef = useRef<Set<string>>(new Set());
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  // Load directory & user communication settings
  useEffect(() => {
    if (!userProfile) return;
    Promise.all([
      fetchUsers().then((u) => setUsers(u.filter((x) => x.status === 'Active'))),
      fetchDepartments(true).then(setDepartments),
      fetchUserCommunicationSettings(userProfile.uid).then((s) => setSoundEnabled(s.soundEnabled)),
    ]).catch(() => undefined);
  }, [userProfile]);

  // Subscribe to conversations & presence
  useEffect(() => {
    if (!userProfile) return;
    const unsubConv = subscribeUserConversations(
      userProfile.uid,
      (list) => {
        setConversations(list);
        if (!selectedConvId && list.length > 0) {
          setSelectedConvId(list[0].id);
        }
      },
      (err) => enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' })
    );
    const unsubPresence = subscribeAllPresence(setPresenceMap);
    return () => {
      unsubConv();
      unsubPresence();
    };
  }, [userProfile, selectedConvId, enqueueSnackbar]);

  // Handle ?requestId=...&ref=... deep link
  useEffect(() => {
    const reqId = searchParams.get('requestId');
    const refNum = searchParams.get('ref');
    if (!reqId || !userProfile || !communicationPermissions.canAccessRequestChat) return;
    findOrCreateRequestConversation(reqId, refNum || reqId, [userProfile], userProfile)
      .then((conv) => {
        setSelectedConvId(conv.id);
        setSearchParams({});
      })
      .catch((err) => enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }));
  }, [searchParams, setSearchParams, userProfile, communicationPermissions.canAccessRequestChat, enqueueSnackbar]);

  // Subscribe to messages & typing for selected conversation
  useEffect(() => {
    if (!selectedConvId || !userProfile) {
      setMessages([]);
      setTypingUsers([]);
      return;
    }

    const unsubMsgs = subscribeConversationMessages(
      selectedConvId,
      msgLimit,
      (list) => {
        setMessages(list);
        // Play chime for newest unseen incoming message
        const latest = list[list.length - 1];
        if (
          latest &&
          latest.senderUid !== userProfile.uid &&
          !playedMsgIdsRef.current.has(latest.id)
        ) {
          playedMsgIdsRef.current.add(latest.id);
          const isMuted = selectedConversation?.mutedBy?.includes(userProfile.uid);
          if (soundEnabled && !isMuted) {
            playNotificationChime().then((ok) => {
              if (!ok && isAudioPlaybackBlocked()) setAudioBlockedNotice(true);
            });
          }
        }
      },
      (err) => enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' })
    );

    const unsubTyping = subscribeTypingIndicators(selectedConvId, userProfile.uid, setTypingUsers);

    return () => {
      unsubMsgs();
      unsubTyping();
      setTypingIndicator(selectedConvId, userProfile.uid, userProfile.displayName || userProfile.email, false);
    };
  }, [selectedConvId, msgLimit, userProfile, soundEnabled, selectedConversation?.mutedBy, enqueueSnackbar]);

  // Mark conversation read when messages load or change
  useEffect(() => {
    if (!selectedConversation || !userProfile || messages.length === 0) return;
    const unreadCount = selectedConversation.unreadCounts?.[userProfile.uid] ?? 0;
    const hasUnreadMsgs = messages.some((m) => !m.readBy?.includes(userProfile.uid));
    if (unreadCount > 0 || hasUnreadMsgs) {
      markConversationRead(selectedConversation.id, userProfile.uid, messages).catch(() => undefined);
    }
  }, [selectedConversation, userProfile, messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedConvId]);

  const getConversationDisplayTitle = useCallback(
    (conv: Conversation): string => {
      if (conv.type === 'direct' && userProfile) {
        const otherId = conv.participantIds.find((id) => id !== userProfile.uid);
        if (otherId) return conv.participantNames?.[otherId] || conv.title;
      }
      return conv.title;
    },
    [userProfile]
  );

  const getDirectPartnerPresence = useCallback(
    (conv: Conversation | null): UserPresenceRecord | null => {
      if (!conv || conv.type !== 'direct' || !userProfile) return null;
      const otherId = conv.participantIds.find((id) => id !== userProfile.uid);
      return otherId ? presenceMap[otherId] || null : null;
    },
    [userProfile, presenceMap]
  );

  const filteredConversations = useMemo(() => {
    const q = searchConv.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.type === 'department' && !communicationPermissions.canAccessDepartmentChat && !isAdmin) return false;
      if (c.type === 'request' && !communicationPermissions.canAccessRequestChat && !isAdmin) return false;
      if (!q) return true;
      return (
        getConversationDisplayTitle(c).toLowerCase().includes(q) ||
        (c.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, searchConv, communicationPermissions, isAdmin, getConversationDisplayTitle]);

  const visibleMessages = useMemo(() => {
    const q = searchMsg.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) => m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)
    );
  }, [messages, searchMsg]);

  const handleTyping = (val: string) => {
    setComposerText(val);
    if (!selectedConvId || !userProfile) return;
    setTypingIndicator(selectedConvId, userProfile.uid, userProfile.displayName || userProfile.email, val.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setTypingIndicator(selectedConvId, userProfile.uid, userProfile.displayName || userProfile.email, false);
    }, 3000);
  };

  const handleSend = async () => {
    if (!selectedConversation || !userProfile || !composerText.trim()) return;
    setSending(true);
    try {
      await unlockNotificationAudio();
      await sendChatMessage(selectedConversation, userProfile, composerText, replyTo);
      setComposerText('');
      setReplyTo(null);
      await setTypingIndicator(selectedConversation.id, userProfile.uid, userProfile.displayName || userProfile.email, false);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleSendGif = async (gifUrl: string) => {
    const cleanUrl = gifUrl.trim();
    if (!selectedConversation || !userProfile || !cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl)) {
      enqueueSnackbar('Please enter a valid http(s) GIF URL.', { variant: 'warning' });
      return;
    }
    setSending(true);
    try {
      await unlockNotificationAudio();
      await sendChatMessage(selectedConversation, userProfile, composerText, replyTo, cleanUrl);
      setComposerText('');
      setReplyTo(null);
      setGifAnchor(null);
      setCustomGifUrl('');
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleCreateConversation = async () => {
    if (!userProfile) return;
    try {
      if (newType === 'direct') {
        const target = users.find((u) => u.uid === targetUserId);
        if (!target) return;
        const conv = await createOrOpenDirectConversation(userProfile, target);
        setSelectedConvId(conv.id);
      } else if (newType === 'group') {
        if (!groupTitle.trim()) {
          enqueueSnackbar('Group name is required.', { variant: 'warning' });
          return;
        }
        const selectedUsers = users.filter((u) => groupParticipantIds.includes(u.uid));
        const conv = await createGroupConversation({
          type: 'group',
          title: groupTitle,
          participants: selectedUsers,
          actor: userProfile,
        });
        setSelectedConvId(conv.id);
      } else if (newType === 'department') {
        const dept = departments.find((d) => d.id === deptId);
        if (!dept) return;
        const deptUsers = users.filter(
          (u) =>
            u.departmentIds?.includes(dept.id) ||
            u.departmentId === dept.id ||
            dept.assignedUserIds?.includes(u.uid)
        );
        const conv = await createGroupConversation({
          type: 'department',
          title: `${dept.departmentName} Channel`,
          participants: deptUsers,
          departmentId: dept.id,
          departmentName: dept.departmentName,
          actor: userProfile,
        });
        setSelectedConvId(conv.id);
      }
      setNewDialogOpen(false);
      setTargetUserId('');
      setGroupTitle('');
      setGroupParticipantIds([]);
      setDeptId('');
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const partnerPresence = getDirectPartnerPresence(selectedConversation);
  const isMuted = Boolean(userProfile && selectedConversation?.mutedBy?.includes(userProfile.uid));
  const canManageGroup = Boolean(
    selectedConversation &&
      selectedConversation.type !== 'direct' &&
      (isAdmin ||
        communicationPermissions.canManageGroup ||
        (userProfile && selectedConversation.ownerIds?.includes(userProfile.uid)))
  );

  return (
    <Box>
      <PageHeader
        title="Messages & Real-Time Communication"
        subtitle="Direct messages, department channels, and request coordination with live presence and typing indicators."
        actions={
          <Stack direction="row" spacing={1} alignItems="center">
            <Tooltip title={soundEnabled ? 'Mute incoming message sound' : 'Enable incoming message sound'}>
              <IconButton
                onClick={async () => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) {
                    const ok = await unlockNotificationAudio();
                    setAudioBlockedNotice(!ok);
                  }
                  if (userProfile) {
                    await saveUserCommunicationSettings(userProfile.uid, { soundEnabled: next });
                  }
                }}
              >
                {soundEnabled ? <VolumeUpOutlinedIcon /> : <VolumeOffOutlinedIcon />}
              </IconButton>
            </Tooltip>
            <Button
              size="small"
              variant="outlined"
              onClick={async () => {
                const ok = await playNotificationChime();
                setAudioBlockedNotice(!ok);
                enqueueSnackbar(ok ? 'Notification sound played.' : 'Audio blocked by browser — click anywhere and retry.', {
                  variant: ok ? 'info' : 'warning',
                });
              }}
            >
              Test Sound
            </Button>
            {(isAdmin || communicationPermissions.canCreateConversation || communicationPermissions.canCreateGroup) && (
              <Button
                variant="contained"
                startIcon={<AddCommentOutlinedIcon />}
                onClick={() => setNewDialogOpen(true)}
              >
                New Chat
              </Button>
            )}
          </Stack>
        }
      />

      {audioBlockedNotice && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              color="inherit"
              onClick={async () => {
                const ok = await playNotificationChime();
                if (ok) setAudioBlockedNotice(false);
              }}
            >
              Enable Audio
            </Button>
          }
        >
          Browser autoplay blocked the notification chime. Click &quot;Enable Audio&quot; to allow incoming message sounds.
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* Conversation List */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: 640, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search conversations..."
                value={searchConv}
                onChange={(e) => setSearchConv(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>
            <List sx={{ flex: 1, overflowY: 'auto', p: 0 }}>
              {filteredConversations.length === 0 ? (
                <Box sx={{ p: 3, textAlign: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    No conversations yet. Start a new chat to begin collaborating.
                  </Typography>
                </Box>
              ) : (
                filteredConversations.map((conv) => {
                  const title = getConversationDisplayTitle(conv);
                  const unread = userProfile ? conv.unreadCounts?.[userProfile.uid] || 0 : 0;
                  const p = getDirectPartnerPresence(conv);
                  const convMuted = Boolean(userProfile && conv.mutedBy?.includes(userProfile.uid));
                  return (
                    <ListItemButton
                      key={conv.id}
                      selected={conv.id === selectedConvId}
                      onClick={() => {
                        setSelectedConvId(conv.id);
                        setMsgLimit(40);
                      }}
                      divider
                    >
                      <ListItemAvatar>
                        <Badge
                          overlap="circular"
                          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                          variant={p ? 'dot' : 'standard'}
                          color={p?.state === 'online' ? 'success' : 'default'}
                        >
                          <Avatar sx={{ bgcolor: conv.type === 'request' ? 'secondary.main' : 'primary.main' }}>
                            {getInitials(title)}
                          </Avatar>
                        </Badge>
                      </ListItemAvatar>
                      <ListItemText
                        primary={
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="body2" fontWeight={unread > 0 ? 700 : 600} noWrap sx={{ maxWidth: 165 }}>
                              {title}
                            </Typography>
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              {convMuted && <NotificationsOffOutlinedIcon sx={{ fontSize: 14, color: 'text.disabled' }} />}
                              {unread > 0 && <Chip size="small" color="primary" label={unread} sx={{ height: 18, fontSize: 11 }} />}
                            </Stack>
                          </Stack>
                        }
                        secondary={
                          <Typography variant="caption" color="text.secondary" noWrap display="block">
                            {conv.lastMessageText || 'No messages yet'}
                          </Typography>
                        }
                      />
                    </ListItemButton>
                  );
                })
              )}
            </List>
          </Card>
        </Grid>

        {/* Message Panel */}
        <Grid item xs={12} md={8}>
          <Card sx={{ height: 640, display: 'flex', flexDirection: 'column' }}>
            {selectedConversation ? (
              <>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}
                >
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="subtitle1" fontWeight={700}>
                        {getConversationDisplayTitle(selectedConversation)}
                      </Typography>
                      <Chip size="small" label={selectedConversation.type} variant="outlined" sx={{ textTransform: 'capitalize', height: 20, fontSize: 11 }} />
                      {selectedConversation.requestId && (
                        <Button
                          size="small"
                          onClick={() => navigate(`/document-requests/${selectedConversation.requestId}`)}
                        >
                          View Request
                        </Button>
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {partnerPresence
                        ? partnerPresence.state === 'online'
                          ? '● Online'
                          : `Offline • Last seen ${formatDateTime(new Date(partnerPresence.lastSeen))}`
                        : `${selectedConversation.participantIds.length} participant(s)`}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      size="small"
                      placeholder="Search messages..."
                      value={searchMsg}
                      onChange={(e) => setSearchMsg(e.target.value)}
                      sx={{ width: 170 }}
                    />
                    <Tooltip title={isMuted ? 'Unmute conversation' : 'Mute conversation'}>
                      <IconButton
                        size="small"
                        onClick={() =>
                          userProfile &&
                          toggleMuteConversation(selectedConversation.id, userProfile.uid, isMuted)
                        }
                      >
                        {isMuted ? <NotificationsOffOutlinedIcon fontSize="small" /> : <NotificationsActiveOutlinedIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                    {canManageGroup && (
                      <Tooltip title="Manage Participants">
                        <IconButton
                          size="small"
                          onClick={() => {
                            setEditParticipantIds(selectedConversation.participantIds);
                            setParticipantsDialogOpen(true);
                          }}
                        >
                          <GroupAddOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Exit Conversation">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => setExitConfirmOpen(true)}
                        aria-label="Exit conversation"
                      >
                        <ExitToAppOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>

                <Box sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: '#F8FAFC' }}>
                  {messages.length >= msgLimit && (
                    <Box sx={{ textAlign: 'center', mb: 2 }}>
                      <Button size="small" onClick={() => setMsgLimit((n) => n + 40)}>
                        Load Older Messages
                      </Button>
                    </Box>
                  )}

                  <Stack spacing={1.5}>
                    {visibleMessages.map((msg) => {
                      const isOwn = msg.senderUid === userProfile?.uid;
                      const canEditThis =
                        !msg.isDeleted &&
                        isOwn &&
                        (isAdmin || communicationPermissions.canEditMessages);
                      const canDeleteThis =
                        !msg.isDeleted &&
                        isOwn &&
                        (isAdmin || communicationPermissions.canDeleteMessages);

                      return (
                        <Box
                          key={msg.id}
                          sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: isOwn ? 'flex-end' : 'flex-start',
                          }}
                        >
                          <Typography variant="caption" color="text.secondary" sx={{ mb: 0.25, px: 0.5 }}>
                            {msg.senderName} • {formatDateTime(msg.createdAt)}
                            {msg.editedAt ? ' (edited)' : ''}
                          </Typography>
                          <Paper
                            elevation={0}
                            sx={{
                              px: 1.75,
                              py: 1,
                              maxWidth: '75%',
                              borderRadius: 2,
                              bgcolor: msg.isDeleted
                                ? 'grey.200'
                                : isOwn
                                  ? 'primary.main'
                                  : 'background.paper',
                              color: msg.isDeleted ? 'text.secondary' : isOwn ? '#fff' : 'text.primary',
                              border: isOwn ? 'none' : '1px solid',
                              borderColor: 'divider',
                            }}
                          >
                            {msg.replyToPreview && (
                              <Box
                                sx={{
                                  p: 0.75,
                                  mb: 0.75,
                                  borderRadius: 1,
                                  bgcolor: isOwn ? 'rgba(255,255,255,0.16)' : 'grey.100',
                                  fontSize: 11,
                                }}
                              >
                                {msg.replyToPreview}
                              </Box>
                            )}
                            {editingMsg?.id === msg.id ? (
                              <Stack spacing={1}>
                                <TextField
                                  size="small"
                                  fullWidth
                                  value={editingMsg.text}
                                  onChange={(e) => setEditingMsg({ ...editingMsg, text: e.target.value })}
                                  sx={{ bgcolor: '#fff', borderRadius: 1 }}
                                />
                                <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                                  <Button size="small" color="inherit" onClick={() => setEditingMsg(null)}>Cancel</Button>
                                  <Button
                                    size="small"
                                    variant="contained"
                                    color="secondary"
                                    onClick={async () => {
                                      await editChatMessage(selectedConversation.id, msg.id, editingMsg.text);
                                      setEditingMsg(null);
                                    }}
                                  >
                                    Save
                                  </Button>
                                </Stack>
                              </Stack>
                            ) : (
                              <>
                                {msg.gifUrl && !msg.isDeleted && (
                                  <Box
                                    component="img"
                                    src={msg.gifUrl}
                                    alt="GIF"
                                    loading="lazy"
                                    sx={{
                                      display: 'block',
                                      maxWidth: 240,
                                      maxHeight: 200,
                                      borderRadius: 1.5,
                                      mb: msg.text ? 0.75 : 0,
                                      objectFit: 'cover',
                                    }}
                                  />
                                )}
                                {msg.text && (
                                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', fontStyle: msg.isDeleted ? 'italic' : 'normal' }}>
                                    {msg.text}
                                  </Typography>
                                )}
                              </>
                            )}
                          </Paper>

                          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.25 }}>
                            {isOwn && msg.readBy && msg.readBy.length > 1 && (
                              <Tooltip title={`Seen by ${msg.readBy.length - 1} other(s)`}>
                                <DoneAllIcon sx={{ fontSize: 14, color: 'primary.main' }} />
                              </Tooltip>
                            )}
                            {!msg.isDeleted && (
                              <IconButton size="small" onClick={() => setReplyTo(msg)} sx={{ p: 0.25 }}>
                                <ReplyIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            )}
                            {canEditThis && (
                              <IconButton size="small" onClick={() => setEditingMsg({ id: msg.id, text: msg.text })} sx={{ p: 0.25 }}>
                                <EditOutlinedIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            )}
                            {canDeleteThis && (
                              <IconButton
                                size="small"
                                color="error"
                                onClick={async () => {
                                  if (!userProfile) return;
                                  try {
                                    await softDeleteChatMessage(selectedConversation.id, msg.id, userProfile.uid);
                                  } catch (err) {
                                    enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
                                  }
                                }}
                                sx={{ p: 0.25 }}
                              >
                                <DeleteOutlineIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            )}
                          </Stack>
                        </Box>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </Stack>
                </Box>

                {typingUsers.length > 0 && (
                  <Box sx={{ px: 2, py: 0.5, bgcolor: '#F8FAFC', borderTop: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="caption" color="primary" fontStyle="italic">
                      {typingUsers.map((t) => t.displayName).join(', ')}{' '}
                      {typingUsers.length === 1 ? 'is' : 'are'} typing...
                    </Typography>
                  </Box>
                )}

                {replyTo && (
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ px: 2, py: 0.75, bgcolor: 'grey.100', borderTop: '1px solid', borderColor: 'divider' }}
                  >
                    <Typography variant="caption" noWrap>
                      Replying to <strong>{replyTo.senderName}</strong>: {replyTo.text}
                    </Typography>
                    <IconButton size="small" onClick={() => setReplyTo(null)}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                )}

                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ p: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Tooltip title="Insert Emoji">
                    <IconButton
                      size="small"
                      onClick={(e) => setEmojiAnchor(e.currentTarget)}
                      disabled={sending}
                      aria-label="Insert emoji"
                    >
                      <EmojiEmotionsOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Send GIF">
                    <IconButton
                      size="small"
                      onClick={(e) => setGifAnchor(e.currentTarget)}
                      disabled={sending}
                      aria-label="Send GIF"
                    >
                      <GifBoxOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Type a message..."
                    value={composerText}
                    onChange={(e) => handleTyping(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    disabled={sending}
                  />
                  <Button
                    variant="contained"
                    endIcon={<SendIcon />}
                    onClick={handleSend}
                    disabled={sending || !composerText.trim()}
                  >
                    Send
                  </Button>
                </Stack>

                {/* Emoji Picker Popover */}
                <Popover
                  open={Boolean(emojiAnchor)}
                  anchorEl={emojiAnchor}
                  onClose={() => setEmojiAnchor(null)}
                  anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                  transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                >
                  <Box sx={{ p: 1.5, width: 290 }}>
                    {EMOJI_GROUPS.map((grp) => (
                      <Box key={grp.label} sx={{ mb: 1 }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>
                          {grp.label}
                        </Typography>
                        <Stack direction="row" flexWrap="wrap" gap={0.25}>
                          {grp.items.map((emoji) => (
                            <IconButton
                              key={emoji}
                              size="small"
                              onClick={() => {
                                handleTyping(`${composerText}${emoji}`);
                                setEmojiAnchor(null);
                              }}
                              sx={{ fontSize: 18, width: 34, height: 34 }}
                            >
                              {emoji}
                            </IconButton>
                          ))}
                        </Stack>
                      </Box>
                    ))}
                  </Box>
                </Popover>

                {/* GIF Picker Popover */}
                <Popover
                  open={Boolean(gifAnchor)}
                  anchorEl={gifAnchor}
                  onClose={() => setGifAnchor(null)}
                  anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                  transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                >
                  <Box sx={{ p: 1.5, width: 340 }}>
                    <Tabs value={gifTab} onChange={(_, v) => setGifTab(v)} variant="fullWidth" sx={{ mb: 1.25, minHeight: 36 }}>
                      <Tab label="Quick GIFs" sx={{ minHeight: 36, py: 0.5 }} />
                      <Tab label="GIF URL" sx={{ minHeight: 36, py: 0.5 }} />
                    </Tabs>
                    {gifTab === 0 ? (
                      <>
                        <TextField
                          fullWidth
                          size="small"
                          placeholder="Filter GIFs..."
                          value={gifSearch}
                          onChange={(e) => setGifSearch(e.target.value)}
                          sx={{ mb: 1 }}
                        />
                        <Grid container spacing={1} sx={{ maxHeight: 240, overflowY: 'auto' }}>
                          {filteredGifs.map((g) => (
                            <Grid item xs={6} key={g.url}>
                              <Paper
                                variant="outlined"
                                onClick={() => handleSendGif(g.url)}
                                sx={{
                                  cursor: 'pointer',
                                  overflow: 'hidden',
                                  '&:hover': { borderColor: 'primary.main', boxShadow: 1 },
                                }}
                              >
                                <Box
                                  component="img"
                                  src={g.url}
                                  alt={g.title}
                                  loading="lazy"
                                  sx={{ width: '100%', height: 84, objectFit: 'cover', display: 'block' }}
                                />
                                <Typography variant="caption" noWrap display="block" sx={{ px: 0.75, py: 0.25, fontWeight: 600 }}>
                                  {g.title}
                                </Typography>
                              </Paper>
                            </Grid>
                          ))}
                        </Grid>
                      </>
                    ) : (
                      <Stack spacing={1.25}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Paste GIF Image URL"
                          placeholder="https://media.giphy.com/media/.../giphy.gif"
                          value={customGifUrl}
                          onChange={(e) => setCustomGifUrl(e.target.value)}
                        />
                        <Button
                          variant="contained"
                          size="small"
                          disabled={!customGifUrl.trim() || sending}
                          onClick={() => handleSendGif(customGifUrl)}
                        >
                          Send GIF
                        </Button>
                      </Stack>
                    )}
                  </Box>
                </Popover>
              </>
            ) : (
              <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                <Typography variant="body2" color="text.secondary">
                  Select a conversation or start a new chat to begin messaging.
                </Typography>
              </Box>
            )}
          </Card>
        </Grid>
      </Grid>

      {/* New Chat Dialog */}
      <Dialog open={newDialogOpen} onClose={() => setNewDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Start New Conversation</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Conversation Type</InputLabel>
              <Select
                label="Conversation Type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
              >
                {(isAdmin || communicationPermissions.canCreateConversation) && (
                  <MenuItem value="direct">One-to-One Direct Chat</MenuItem>
                )}
                {(isAdmin || communicationPermissions.canCreateGroup) && (
                  <MenuItem value="group">Group Chat</MenuItem>
                )}
                {(isAdmin || communicationPermissions.canAccessDepartmentChat) && (
                  <MenuItem value="department">Department Channel</MenuItem>
                )}
              </Select>
            </FormControl>

            {newType === 'direct' && (
              <FormControl fullWidth size="small">
                <InputLabel>Select User</InputLabel>
                <Select
                  label="Select User"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                >
                  {users
                    .filter((u) => u.uid !== userProfile?.uid)
                    .map((u) => (
                      <MenuItem key={u.uid} value={u.uid}>
                        {u.displayName} ({u.primaryDepartmentName || u.departmentName || u.email})
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            )}

            {newType === 'group' && (
              <>
                <TextField
                  fullWidth
                  size="small"
                  label="Group Name"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                />
                <FormControl fullWidth size="small">
                  <InputLabel>Participants</InputLabel>
                  <Select
                    multiple
                    value={groupParticipantIds}
                    onChange={(e) => setGroupParticipantIds(e.target.value as string[])}
                    input={<OutlinedInput label="Participants" />}
                    renderValue={(sel) =>
                      sel.map((id) => users.find((u) => u.uid === id)?.displayName || id).join(', ')
                    }
                  >
                    {users
                      .filter((u) => u.uid !== userProfile?.uid)
                      .map((u) => (
                        <MenuItem key={u.uid} value={u.uid}>
                          <Checkbox size="small" checked={groupParticipantIds.includes(u.uid)} />
                          <ListItemText primary={u.displayName} secondary={u.email} />
                        </MenuItem>
                      ))}
                  </Select>
                </FormControl>
              </>
            )}

            {newType === 'department' && (
              <FormControl fullWidth size="small">
                <InputLabel>Select Department</InputLabel>
                <Select
                  label="Select Department"
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                >
                  {departments.map((d) => (
                    <MenuItem key={d.id} value={d.id}>{d.departmentName}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewDialogOpen(false)} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={handleCreateConversation}>Start Chat</Button>
        </DialogActions>
      </Dialog>

      {/* Manage Group Participants Dialog */}
      <Dialog open={participantsDialogOpen} onClose={() => setParticipantsDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Manage Participants</DialogTitle>
        <DialogContent dividers>
          <FormControl fullWidth size="small" sx={{ mt: 0.5 }}>
            <InputLabel>Participants</InputLabel>
            <Select
              multiple
              value={editParticipantIds}
              onChange={(e) => setEditParticipantIds(e.target.value as string[])}
              input={<OutlinedInput label="Participants" />}
              renderValue={(sel) =>
                sel.map((id) => users.find((u) => u.uid === id)?.displayName || id).join(', ')
              }
            >
              {users.map((u) => (
                <MenuItem key={u.uid} value={u.uid}>
                  <Checkbox size="small" checked={editParticipantIds.includes(u.uid)} />
                  <ListItemText primary={u.displayName} secondary={u.email} />
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setParticipantsDialogOpen(false)} color="inherit">Cancel</Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (!selectedConversation) return;
              const selectedUsers = users.filter((u) => editParticipantIds.includes(u.uid));
              await updateGroupParticipants(selectedConversation.id, selectedUsers);
              enqueueSnackbar('Participants updated.', { variant: 'success' });
              setParticipantsDialogOpen(false);
            }}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={exitConfirmOpen}
        title="Exit Conversation"
        message={`Are you sure you want to leave "${selectedConversation ? getConversationDisplayTitle(selectedConversation) : ''}"? You will no longer receive messages from this conversation.`}
        confirmLabel="Exit Conversation"
        onConfirm={async () => {
          if (!selectedConversation || !userProfile) return;
          try {
            await leaveConversation(
              selectedConversation.id,
              userProfile.uid,
              userProfile.displayName || userProfile.email
            );
            enqueueSnackbar('You have exited the conversation.', { variant: 'info' });
            setExitConfirmOpen(false);
            setSelectedConvId(null);
          } catch (err) {
            enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
          }
        }}
        onCancel={() => setExitConfirmOpen(false)}
      />
    </Box>
  );
};
