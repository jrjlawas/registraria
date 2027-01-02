import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  onDisconnect,
  onValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
} from 'firebase/database';
import { requireDb, rtdb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type {
  ChatMessage,
  Conversation,
  ConversationType,
  UserCommunicationSettings,
  UserProfile,
} from '@/types';

export interface UserPresenceRecord {
  uid: string;
  displayName?: string;
  state: 'online' | 'offline';
  lastSeen: number;
}

export interface TypingUserRecord {
  uid: string;
  displayName: string;
  updatedAt: number;
}

export const subscribeUserConversations = (
  uid: string,
  onUpdate: (conversations: Conversation[]) => void,
  onError?: (err: Error) => void
): Unsubscribe => {
  const q = query(
    collection(requireDb(), COLLECTIONS.conversations),
    where('participantIds', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
        .filter((c) => !c.retentionArchived);
      onUpdate(list);
    },
    (err) => onError?.(err)
  );
};

export const subscribeConversationMessages = (
  conversationId: string,
  messageLimit: number,
  onUpdate: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe => {
  const q = query(
    collection(requireDb(), COLLECTIONS.conversations, conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(messageLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
        .reverse();
      onUpdate(list);
    },
    (err) => onError?.(err)
  );
};

export const createOrOpenDirectConversation = async (
  currentUser: UserProfile,
  targetUser: UserProfile
): Promise<Conversation> => {
  const pair = [currentUser.uid, targetUser.uid].sort();
  const q = query(
    collection(requireDb(), COLLECTIONS.conversations),
    where('type', '==', 'direct'),
    where('participantIds', 'array-contains', currentUser.uid)
  );
  const snap = await getDocs(q);
  const existing = snap.docs.find((d) => {
    const data = d.data() as Conversation;
    return (
      data.participantIds.length === 2 &&
      data.participantIds.includes(pair[0]) &&
      data.participantIds.includes(pair[1])
    );
  });
  if (existing) {
    return { id: existing.id, ...(existing.data() as Omit<Conversation, 'id'>) };
  }

  const ref = doc(collection(requireDb(), COLLECTIONS.conversations));
  const payload = {
    type: 'direct' as ConversationType,
    title: `${currentUser.displayName} & ${targetUser.displayName}`,
    participantIds: pair,
    participantNames: {
      [currentUser.uid]: currentUser.displayName || currentUser.email,
      [targetUser.uid]: targetUser.displayName || targetUser.email,
    },
    ownerIds: pair,
    lastMessageText: 'Conversation started',
    lastMessageAt: serverTimestamp(),
    lastMessageSenderId: currentUser.uid,
    lastMessageSenderName: currentUser.displayName || currentUser.email,
    unreadCounts: { [currentUser.uid]: 0, [targetUser.uid]: 0 },
    mutedBy: [],
    archivedBy: [],
    createdBy: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  const created = await getDoc(ref);
  return { id: created.id, ...(created.data() as Omit<Conversation, 'id'>) };
};

export const createGroupConversation = async (params: {
  type: 'group' | 'department' | 'request';
  title: string;
  participants: UserProfile[];
  departmentId?: string;
  departmentName?: string;
  requestId?: string;
  requestReferenceNumber?: string;
  actor: UserProfile;
}): Promise<Conversation> => {
  const uniqueUsers = new Map<string, UserProfile>();
  uniqueUsers.set(params.actor.uid, params.actor);
  params.participants.forEach((u) => uniqueUsers.set(u.uid, u));

  const participantIds = Array.from(uniqueUsers.keys());
  const participantNames: Record<string, string> = {};
  const unreadCounts: Record<string, number> = {};
  uniqueUsers.forEach((u, uid) => {
    participantNames[uid] = u.displayName || u.email;
    unreadCounts[uid] = 0;
  });

  const ref = doc(collection(requireDb(), COLLECTIONS.conversations));
  const payload = {
    type: params.type,
    title: params.title.trim(),
    participantIds,
    participantNames,
    ownerIds: [params.actor.uid],
    ...(params.departmentId ? { departmentId: params.departmentId, departmentName: params.departmentName || '' } : {}),
    ...(params.requestId ? { requestId: params.requestId, requestReferenceNumber: params.requestReferenceNumber || '' } : {}),
    lastMessageText: `${params.actor.displayName || params.actor.email} created the conversation`,
    lastMessageAt: serverTimestamp(),
    lastMessageSenderId: params.actor.uid,
    lastMessageSenderName: params.actor.displayName || params.actor.email,
    unreadCounts,
    mutedBy: [],
    archivedBy: [],
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  const created = await getDoc(ref);
  return { id: created.id, ...(created.data() as Omit<Conversation, 'id'>) };
};

export const findOrCreateRequestConversation = async (
  requestId: string,
  requestReferenceNumber: string,
  participants: UserProfile[],
  actor: UserProfile
): Promise<Conversation> => {
  const q = query(
    collection(requireDb(), COLLECTIONS.conversations),
    where('type', '==', 'request'),
    where('requestId', '==', requestId)
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    const d = snap.docs[0];
    const conv = { id: d.id, ...(d.data() as Omit<Conversation, 'id'>) };
    if (!conv.participantIds.includes(actor.uid)) {
      await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conv.id), {
        participantIds: arrayUnion(actor.uid),
        [`participantNames.${actor.uid}`]: actor.displayName || actor.email,
      });
    }
    return conv;
  }
  return createGroupConversation({
    type: 'request',
    title: `Request ${requestReferenceNumber}`,
    participants,
    requestId,
    requestReferenceNumber,
    actor,
  });
};

export const sendChatMessage = async (
  conversation: Conversation,
  sender: UserProfile,
  text: string,
  replyTo?: ChatMessage | null,
  gifUrl?: string
): Promise<void> => {
  const clean = text.trim();
  const cleanGif = gifUrl?.trim() || '';
  if (!clean && !cleanGif) return;

  const msgCol = collection(requireDb(), COLLECTIONS.conversations, conversation.id, 'messages');
  await addDoc(msgCol, {
    conversationId: conversation.id,
    senderUid: sender.uid,
    senderName: sender.displayName || sender.email,
    senderPhotoURL: sender.photoURL || '',
    text: clean,
    ...(cleanGif ? { gifUrl: cleanGif } : {}),
    ...(replyTo
      ? {
          replyToMessageId: replyTo.id,
          replyToPreview: `${replyTo.senderName}: ${(replyTo.text || (replyTo.gifUrl ? '[GIF]' : '')).slice(0, 80)}`,
        }
      : {}),
    readBy: [sender.uid],
    isDeleted: false,
    createdAt: serverTimestamp(),
  });

  const unreadUpdates: Record<string, unknown> = {
    lastMessageText: clean ? clean.slice(0, 120) : 'Sent a GIF',
    lastMessageAt: serverTimestamp(),
    lastMessageSenderId: sender.uid,
    lastMessageSenderName: sender.displayName || sender.email,
    updatedAt: serverTimestamp(),
  };

  for (const pid of conversation.participantIds) {
    if (pid !== sender.uid) {
      unreadUpdates[`unreadCounts.${pid}`] = increment(1);
    }
  }

  await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversation.id), unreadUpdates);
};

export const markConversationRead = async (
  conversationId: string,
  uid: string,
  unreadMessages: ChatMessage[] = []
): Promise<void> => {
  await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId), {
    [`unreadCounts.${uid}`]: 0,
  });

  const toMark = unreadMessages.filter((m) => !m.readBy?.includes(uid)).slice(-15);
  await Promise.all(
    toMark.map((m) =>
      updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId, 'messages', m.id), {
        readBy: arrayUnion(uid),
      }).catch(() => undefined)
    )
  );
};

export const editChatMessage = async (
  conversationId: string,
  messageId: string,
  newText: string
): Promise<void> => {
  const clean = newText.trim();
  if (!clean) return;
  await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId, 'messages', messageId), {
    text: clean,
    editedAt: serverTimestamp(),
  });
};

export const softDeleteChatMessage = async (
  conversationId: string,
  messageId: string,
  currentUid: string
): Promise<void> => {
  const msgRef = doc(requireDb(), COLLECTIONS.conversations, conversationId, 'messages', messageId);
  const snap = await getDoc(msgRef);
  if (!snap.exists()) return;
  const data = snap.data() as ChatMessage;
  if (data.senderUid !== currentUid) {
    throw new Error('You can only delete your own messages.');
  }
  await updateDoc(msgRef, {
    text: 'This message was deleted.',
    gifUrl: '',
    isDeleted: true,
    deletedAt: serverTimestamp(),
  });
};

export const toggleMuteConversation = async (
  conversationId: string,
  uid: string,
  currentMuted: boolean
): Promise<void> => {
  const snap = await getDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId));
  if (!snap.exists()) return;
  const mutedBy = ((snap.data() as Conversation).mutedBy ?? []).filter((id) => id !== uid);
  if (!currentMuted) mutedBy.push(uid);
  await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId), { mutedBy });
};

export const updateGroupParticipants = async (
  conversationId: string,
  participants: UserProfile[]
): Promise<void> => {
  const participantIds = participants.map((u) => u.uid);
  const participantNames: Record<string, string> = {};
  participants.forEach((u) => {
    participantNames[u.uid] = u.displayName || u.email;
  });
  await updateDoc(doc(requireDb(), COLLECTIONS.conversations, conversationId), {
    participantIds,
    participantNames,
    updatedAt: serverTimestamp(),
  });
};

export const leaveConversation = async (
  conversationId: string,
  uid: string,
  displayName: string
): Promise<void> => {
  const convRef = doc(requireDb(), COLLECTIONS.conversations, conversationId);
  await addDoc(collection(requireDb(), COLLECTIONS.conversations, conversationId, 'messages'), {
    conversationId,
    senderUid: uid,
    senderName: displayName,
    text: `${displayName} exited the conversation.`,
    readBy: [uid],
    isDeleted: false,
    createdAt: serverTimestamp(),
  });
  await updateDoc(convRef, {
    participantIds: arrayRemove(uid),
    ownerIds: arrayRemove(uid),
    lastMessageText: `${displayName} exited the conversation.`,
    lastMessageAt: serverTimestamp(),
    lastMessageSenderId: uid,
    lastMessageSenderName: displayName,
    updatedAt: serverTimestamp(),
  });
};

export const fetchUserCommunicationSettings = async (
  uid: string
): Promise<UserCommunicationSettings> => {
  const snap = await getDoc(doc(requireDb(), COLLECTIONS.userCommunicationSettings, uid));
  if (!snap.exists()) {
    return { uid, soundEnabled: true, desktopNotifications: true };
  }
  return snap.data() as UserCommunicationSettings;
};

export const saveUserCommunicationSettings = async (
  uid: string,
  settings: Partial<UserCommunicationSettings>
): Promise<void> => {
  await setDoc(
    doc(requireDb(), COLLECTIONS.userCommunicationSettings, uid),
    {
      uid,
      ...settings,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
};

// ---------- RTDB Presence & Live Typing ----------

export const setupRealtimePresence = (uid: string, displayName: string): (() => void) => {
  if (!rtdb) return () => undefined;
  const connectedRef = rtdbRef(rtdb, '.info/connected');
  const userStatusRef = rtdbRef(rtdb, `presence/${uid}`);

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() === false) return;
    onDisconnect(userStatusRef)
      .set({
        uid,
        displayName,
        state: 'offline',
        lastSeen: rtdbServerTimestamp(),
      })
      .then(() => {
        rtdbSet(userStatusRef, {
          uid,
          displayName,
          state: 'online',
          lastSeen: rtdbServerTimestamp(),
        });
      })
      .catch(() => undefined);
  });

  return () => {
    unsub();
    rtdbSet(userStatusRef, {
      uid,
      displayName,
      state: 'offline',
      lastSeen: rtdbServerTimestamp(),
    }).catch(() => undefined);
  };
};

export const subscribeAllPresence = (
  onUpdate: (map: Record<string, UserPresenceRecord>) => void
): (() => void) => {
  if (!rtdb) {
    onUpdate({});
    return () => undefined;
  }
  const allRef = rtdbRef(rtdb, 'presence');
  return onValue(allRef, (snap) => {
    onUpdate((snap.val() as Record<string, UserPresenceRecord>) || {});
  });
};

export const setTypingIndicator = async (
  conversationId: string,
  uid: string,
  displayName: string,
  isTyping: boolean
): Promise<void> => {
  if (!rtdb) return;
  const ref = rtdbRef(rtdb, `typing/${conversationId}/${uid}`);
  if (!isTyping) {
    await rtdbRemove(ref).catch(() => undefined);
    return;
  }
  await onDisconnect(ref).remove().catch(() => undefined);
  await rtdbSet(ref, {
    uid,
    displayName,
    updatedAt: Date.now(),
  }).catch(() => undefined);
};

export const subscribeTypingIndicators = (
  conversationId: string,
  currentUid: string,
  onUpdate: (typingUsers: TypingUserRecord[]) => void
): (() => void) => {
  if (!rtdb) {
    onUpdate([]);
    return () => undefined;
  }
  const ref = rtdbRef(rtdb, `typing/${conversationId}`);
  return onValue(ref, (snap) => {
    const val = (snap.val() as Record<string, TypingUserRecord>) || {};
    const now = Date.now();
    const active = Object.values(val).filter(
      (t) => t.uid !== currentUid && now - (t.updatedAt || 0) < 8000
    );
    onUpdate(active);
  });
};
