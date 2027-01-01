"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppCard } from "@/components/ui/AppCard";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { UserProfileLink } from "@/components/ui/UserProfileLink";
import { ModulePage } from "../_components/ModulePage";
import { computeComposerHeight } from "./composerHeight";
import { getMyProfileIdentity, searchProfiles } from "@/lib/api/profile";
import { getTwoInitials } from "@/lib/utils/name";
import {
  ChatDetail,
  ChatMessageSummary,
  ChatSummary,
  ChatUserSummary,
  createDirectChat,
  createGroupChat,
  getChatById,
  listMyChats,
  markChatAsRead,
  readChatMessages,
  sendChatMessage,
} from "@/lib/api/chat";

type Thread = {
  summary: ChatSummary;
  detail: ChatDetail;
  displayName: string;
  roleLine: string;
  profileImageUrl: string | null;
  // The other participant in a direct chat (used to link the header name to their profile); null for groups.
  otherUserId: string | null;
};

type ContactOption = {
  userId: string;
  fullName: string;
  roleLine: string;
  profileImageUrl: string | null;
};

const CHAT_LIST_LIMIT = 30;
const MESSAGE_PAGE_SIZE = 30;
const POLLING_INTERVAL_MS = 10000;
const GROUP_MEMBER_PREVIEW_MAX_CHARS = 56;
const GROUP_HEADER_PREVIEW_MAX_CHARS = 84;
const COMPOSER_MAX_LINES = 10;
// How many messages must sit below the visible area before the "jump to latest" button shows up.
const JUMP_TO_LATEST_THRESHOLD = 6;

function resolveDateLocale(language: string) {
  return language.trim().toLowerCase().startsWith("en") ? "en-US" : "es-AR";
}

function humanizeTime(
  isoDate: string | null,
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  if (!isoDate) return "";

  const target = new Date(isoDate).getTime();
  const now = Date.now();
  const diffMinutes = Math.floor((now - target) / 60000);

  if (diffMinutes <= 1) return t("time.now");
  if (diffMinutes < 60) return `${diffMinutes}m`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  if (diffHours < 48) return t("time.yesterday");

  return new Intl.DateTimeFormat(resolveDateLocale(language), {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(isoDate));
}

function formatFullName(
  user: ChatUserSummary,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return fullName || t("fallbacks.user");
}

function formatRoleLine(
  user: ChatUserSummary,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  const values = [user.currentJobTitle, user.currentCompany].filter(Boolean);
  return values.length > 0 ? values.join(" · ") : t("fallbacks.noProfessionalData");
}

function truncateWithEllipsis(text: string, maxChars: number) {
  if (text.length <= maxChars) {
    return text;
  }

  const slice = text.slice(0, Math.max(0, maxChars - 3));
  const boundary = slice.lastIndexOf(" ");
  const compact = (boundary >= Math.floor(maxChars * 0.6) ? slice.slice(0, boundary) : slice).trim();

  return `${compact}...`;
}

function buildGroupMembersSummary(
  members: ChatDetail["members"],
  currentUserId: string | null,
  maxChars: number,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  if (members.length === 0) {
    return {
      fullText: t("fallbacks.noMembers"),
      previewText: t("fallbacks.noMembers"),
    };
  }

  const names = members.map((member) =>
    member.user.userId === currentUserId ? t("fallbacks.you") : formatFullName(member.user, t)
  );
  const fullText = names.join(", ");

  return {
    fullText,
    previewText: truncateWithEllipsis(fullText, maxChars),
  };
}

function deriveThreadPresentation(
  summary: ChatSummary,
  detail: ChatDetail,
  currentUserId: string | null,
  t: (key: string, options?: Record<string, unknown>) => string
): Thread {
  if (detail.type === "GROUP") {
    const groupMembersSummary = buildGroupMembersSummary(
      detail.members,
      currentUserId,
      GROUP_MEMBER_PREVIEW_MAX_CHARS,
      t
    );

    return {
      summary,
      detail,
      displayName: detail.title?.trim() || t("fallbacks.untitledGroup"),
      roleLine: groupMembersSummary.previewText,
      profileImageUrl: null,
      otherUserId: null,
    };
  }

  const otherMember = detail.members.find((member) => member.user.userId !== currentUserId);

  return {
    summary,
    detail,
    displayName: otherMember ? formatFullName(otherMember.user, t) : t("fallbacks.directChat"),
    roleLine: otherMember ? formatRoleLine(otherMember.user, t) : t("fallbacks.contact"),
    profileImageUrl: otherMember?.user.profileImageUrl ?? null,
    // A deleted account ("Usuario eliminado") has no profile to link to.
    otherUserId: otherMember && !otherMember.user.isDeleted ? otherMember.user.userId : null,
  };
}

function mergeAndSortMessages(existing: ChatMessageSummary[], incoming: ChatMessageSummary[]) {
  const map = new Map<string, ChatMessageSummary>();

  for (const message of existing) {
    map.set(message.id, message);
  }

  for (const message of incoming) {
    map.set(message.id, message);
  }

  return [...map.values()].sort((a, b) => {
    if (a.createdAt === b.createdAt) return a.id.localeCompare(b.id);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export default function MensajesPage() {
  const { t, i18n } = useTranslation("messages");
  const [currentUserId, setCurrentUserIdState] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedThreadId, setSelectedThreadIdState] = useState("");
  // Mirrors of the state above, read by async loaders so they always see the latest values without being
  // recreated on every selection (recreating them re-ran the bootstrap effect and caused a selection ping-pong).
  const selectedThreadIdRef = useRef("");
  const currentUserIdRef = useRef<string | null>(null);
  // Increases on every refreshThreads call; only the newest call may apply its result.
  const refreshThreadsSeqRef = useRef(0);
  const setSelectedThreadId = useCallback((chatId: string) => {
    selectedThreadIdRef.current = chatId;
    setSelectedThreadIdState(chatId);
  }, []);
  const setCurrentUserId = useCallback((userId: string | null) => {
    currentUserIdRef.current = userId;
    setCurrentUserIdState(userId);
  }, []);
  const [draftMessage, setDraftMessage] = useState("");
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [messagesByChatId, setMessagesByChatId] = useState<Record<string, ChatMessageSummary[]>>({});
  const [nextCursorByChatId, setNextCursorByChatId] = useState<Record<string, string | null>>({});
  const [loadingOlderByChatId, setLoadingOlderByChatId] = useState<Record<string, boolean>>({});
  const [loadingMessagesByChatId, setLoadingMessagesByChatId] = useState<Record<string, boolean>>({});

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [recipientContacts, setRecipientContacts] = useState<ContactOption[]>([]);
  const [contactSearchText, setContactSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<ContactOption[]>([]);
  const [isSearchingContacts, setIsSearchingContacts] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [isTitleModalOpen, setIsTitleModalOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupTitleError, setGroupTitleError] = useState<string | null>(null);
  const [pendingGroupMessage, setPendingGroupMessage] = useState("");
  const [isGroupMembersModalOpen, setIsGroupMembersModalOpen] = useState(false);
  const [mobileActivePanel, setMobileActivePanel] = useState<"list" | "detail">("list");
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [mobileDetailHeaderHeight, setMobileDetailHeaderHeight] = useState(88);
  const [mobileComposerHeight, setMobileComposerHeight] = useState(104);
  const [isSending, setIsSending] = useState(false);

  const messageViewportRef = useRef<HTMLDivElement | null>(null);
  // Chats with an older-page request in flight. A ref, not state: scroll events fire faster than
  // re-renders, and a state guard let several requests go out with the same cursor.
  const loadingOlderChatIdsRef = useRef<Set<string>>(new Set());
  // The message at the top of the view, and its distance to the viewport top, taken right before
  // prepending older messages. Restored on every commit until the load finishes (messages land
  // first, then the "loading older" banner disappears), so the view does not jump. Browser scroll
  // anchoring is disabled on the viewport: it is missing in Safari and skipped at scrollTop 0.
  const pendingScrollAnchorRef = useRef<{ chatId: string; messageId: string; offsetTop: number } | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const composerFooterRef = useRef<HTMLElement | null>(null);
  const mobileDetailHeaderRef = useRef<HTMLElement | null>(null);
  const pendingInitialBottomChatIdRef = useRef<string | null>(null);
  const isNearBottomRef = useRef(true);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const isInitializingConversationLoadRef = useRef(false);

  const scrollToBottom = useCallback(() => {
    const viewport = messageViewportRef.current;
    if (!viewport) {
      return;
    }

    viewport.scrollTop = viewport.scrollHeight;
    isNearBottomRef.current = true;
  }, []);

  // Shows the "jump to latest" button once enough messages sit below the visible area. Walks back from the
  // newest message and stops at the first visible one, so the cost stays at JUMP_TO_LATEST_THRESHOLD reads.
  const updateJumpToLatest = useCallback(() => {
    const viewport = messageViewportRef.current;
    const list = messageListRef.current;
    if (!viewport || !list) {
      setShowJumpToLatest(false);
      return;
    }

    const visibleBottom = viewport.getBoundingClientRect().bottom;
    let hiddenBelow = 0;
    for (let index = list.children.length - 1; index >= 0 && hiddenBelow < JUMP_TO_LATEST_THRESHOLD; index -= 1) {
      if (list.children[index].getBoundingClientRect().top < visibleBottom) {
        break;
      }
      hiddenBelow += 1;
    }

    setShowJumpToLatest(hiddenBelow >= JUMP_TO_LATEST_THRESHOLD);
  }, []);

  const jumpToLatest = useCallback(() => {
    const viewport = messageViewportRef.current;
    if (!viewport) {
      return;
    }

    viewport.scrollTo({ top: viewport.scrollHeight, behavior: "smooth" });
    isNearBottomRef.current = true;
  }, []);

  const adjustComposerTextareaHeight = useCallback((element: HTMLTextAreaElement | null) => {
    if (!element) {
      return;
    }

    const computed = window.getComputedStyle(element);
    element.style.height = "auto";
    const { height, overflowY } = computeComposerHeight(
      {
        scrollHeight: element.scrollHeight,
        lineHeight: Number.parseFloat(computed.lineHeight) || 20,
        paddingTop: Number.parseFloat(computed.paddingTop) || 0,
        paddingBottom: Number.parseFloat(computed.paddingBottom) || 0,
        borderTop: Number.parseFloat(computed.borderTopWidth) || 0,
        borderBottom: Number.parseFloat(computed.borderBottomWidth) || 0
      },
      COMPOSER_MAX_LINES
    );
    element.style.height = height === null ? "" : `${height}px`;
    element.style.overflowY = overflowY;
  }, []);

  const selectedThread = useMemo(
    () => threads.find((thread) => thread.summary.id === selectedThreadId) ?? null,
    [threads, selectedThreadId]
  );

  const isConversationDetailMode = !isComposerOpen && mobileActivePanel === "detail" && Boolean(selectedThread);
  const conversationSectionTopOffset = useMemo(
    () => (isMobileViewport && isConversationDetailMode ? mobileDetailHeaderHeight : 0),
    [isConversationDetailMode, isMobileViewport, mobileDetailHeaderHeight]
  );
  const conversationBottomInset = useMemo(() => {
    if (isMobileViewport && mobileActivePanel === "detail") {
      return 0;
    }

    return Math.max(16, mobileComposerHeight + 10);
  }, [isMobileViewport, mobileActivePanel, mobileComposerHeight]);

  const selectedMessages = useMemo(
    () => (selectedThread ? messagesByChatId[selectedThread.summary.id] ?? [] : []),
    [messagesByChatId, selectedThread]
  );

  const selectedThreadMemberNamesByUserId = useMemo(() => {
    if (!selectedThread) {
      return new Map<string, string>();
    }

    const map = new Map<string, string>();

    for (const member of selectedThread.detail.members) {
      map.set(member.user.userId, formatFullName(member.user, t));
    }

    return map;
  }, [selectedThread, t]);

  const selectedThreadBlockedReason = useMemo(() => {
    if (!selectedThread || selectedThread.detail.type !== "DIRECT") {
      return null;
    }

    // The other account was deleted: the history stays, but it cannot receive messages.
    if (selectedThread.detail.members.some((member) => member.user.userId !== currentUserId && member.user.isDeleted)) {
      return t("blocked.accountDeleted");
    }

    if (selectedThread.detail.isBlockedByOtherUser) {
      return t("blocked.blockedByOther");
    }

    if (selectedThread.detail.isBlockedByCurrentUser) {
      return t("blocked.blockedByYou");
    }

    return null;
  }, [currentUserId, selectedThread, t]);

  const isSelectedThreadComposerBlocked = !isComposerOpen && Boolean(selectedThreadBlockedReason);

  const selectedThreadGroupMembersSummary = useMemo(() => {
    if (!selectedThread || selectedThread.detail.type !== "GROUP") {
      return null;
    }

    return buildGroupMembersSummary(
      selectedThread.detail.members,
      currentUserId,
      GROUP_HEADER_PREVIEW_MAX_CHARS,
      t
    );
  }, [currentUserId, selectedThread, t]);

  const contactsFromExistingChats = useMemo(() => {
    const map = new Map<string, ContactOption>();

    for (const thread of threads) {
      for (const member of thread.detail.members) {
        if (member.user.userId === currentUserId) continue;

        if (!map.has(member.user.userId)) {
          map.set(member.user.userId, {
            userId: member.user.userId,
            fullName: formatFullName(member.user, t),
            roleLine: formatRoleLine(member.user, t),
            profileImageUrl: member.user.profileImageUrl ?? null,
          });
        }
      }
    }

    return [...map.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [threads, currentUserId, t]);

  const recipientUserIds = useMemo(
    () => recipientContacts.map((recipient) => recipient.userId),
    [recipientContacts]
  );

  const displayedContacts = useMemo(() => {
    const search = contactSearchText.trim();
    return search ? searchResults : contactsFromExistingChats;
  }, [contactSearchText, searchResults, contactsFromExistingChats]);

  const refreshThreads = useCallback(
    async (preferredChatId?: string, viewerUserId?: string | null) => {
      const seq = ++refreshThreadsSeqRef.current;
      const selectionAtStart = selectedThreadIdRef.current;
      const listResponse = await listMyChats(CHAT_LIST_LIMIT);
      const summaries = listResponse.data.chats;

      const detailResults = await Promise.allSettled(
        summaries.map((summary) => getChatById(summary.id))
      );

      const nextThreads: Thread[] = [];

      for (let index = 0; index < summaries.length; index += 1) {
        const detailResult = detailResults[index];
        const summary = summaries[index];

        if (!detailResult || detailResult.status !== "fulfilled") {
          continue;
        }

        nextThreads.push(
          deriveThreadPresentation(
            summary,
            detailResult.value.data,
            viewerUserId ?? currentUserIdRef.current,
            t
          )
        );
      }

      // A newer refresh started while this one was in flight: its result wins, this one is dropped.
      if (seq !== refreshThreadsSeqRef.current) {
        return selectedThreadIdRef.current;
      }

      setThreads(nextThreads);

      const currentSelection = selectedThreadIdRef.current;
      const exists = (chatId: string) => nextThreads.some((thread) => thread.summary.id === chatId);
      // If the user picked another chat while the list was loading, keep their choice over preferredChatId.
      const userChangedSelection = currentSelection !== selectionAtStart;

      let nextSelected = "";

      if (userChangedSelection && currentSelection) {
        nextSelected = currentSelection;
      } else if (preferredChatId && exists(preferredChatId)) {
        nextSelected = preferredChatId;
      } else if (currentSelection && exists(currentSelection)) {
        nextSelected = currentSelection;
      } else {
        nextSelected = nextThreads[0]?.summary.id ?? "";
      }

      if (nextSelected !== currentSelection) {
        if (nextSelected) {
          pendingInitialBottomChatIdRef.current = nextSelected;
        }
        setSelectedThreadId(nextSelected);
      }

      return nextSelected;
    },
    [setSelectedThreadId, t]
  );

  const loadLatestMessages = useCallback(async (chatId: string, markAsRead = false) => {
    setLoadingMessagesByChatId((current) => ({
      ...current,
      [chatId]: true,
    }));

    try {
      const messagesResponse = await readChatMessages(chatId, {
        limit: MESSAGE_PAGE_SIZE,
      });

      const latestMessagesAscending = [...messagesResponse.data.messages].reverse();

      setMessagesByChatId((current) => ({
        ...current,
        [chatId]: mergeAndSortMessages(current[chatId] ?? [], latestMessagesAscending),
      }));

      setNextCursorByChatId((current) => ({
        ...current,
        [chatId]: messagesResponse.data.nextCursor,
      }));

      // A slow response for a chat the user already left must not scroll the one now on screen.
      if ((markAsRead || isNearBottomRef.current) && chatId === selectedThreadIdRef.current) {
        requestAnimationFrame(() => {
          scrollToBottom();
        });
      }

      if (markAsRead) {
        await markChatAsRead(chatId);
        setThreads((current) =>
          current.map((thread) =>
            thread.summary.id === chatId
              ? {
                  ...thread,
                  summary: {
                    ...thread.summary,
                    unreadMessagesCount: 0,
                  },
                }
              : thread
          )
        );
      }
    } finally {
      setLoadingMessagesByChatId((current) => ({
        ...current,
        [chatId]: false,
      }));
    }
  }, [scrollToBottom]);

  // Keeps the anchored message in place (before paint) while older messages are prepended.
  useLayoutEffect(() => {
    const pending = pendingScrollAnchorRef.current;
    const viewport = messageViewportRef.current;
    if (!pending || !viewport) return;
    if (pending.chatId !== selectedThreadIdRef.current) {
      pendingScrollAnchorRef.current = null;
      return;
    }

    const anchorRow = Array.from(viewport.querySelectorAll<HTMLElement>("[data-message-id]")).find(
      (row) => row.dataset.messageId === pending.messageId
    );
    if (anchorRow) {
      const currentOffset = anchorRow.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      viewport.scrollTop += currentOffset - pending.offsetTop;
    }
    if (!loadingOlderByChatId[pending.chatId]) {
      pendingScrollAnchorRef.current = null;
    }
  }, [messagesByChatId, loadingOlderByChatId]);

  const loadOlderMessages = useCallback(async (chatId: string) => {
    const nextCursor = nextCursorByChatId[chatId];

    if (!nextCursor || loadingOlderChatIdsRef.current.has(chatId)) {
      return;
    }

    loadingOlderChatIdsRef.current.add(chatId);
    setLoadingOlderByChatId((current) => ({
      ...current,
      [chatId]: true,
    }));

    try {
      const response = await readChatMessages(chatId, {
        limit: MESSAGE_PAGE_SIZE,
        cursor: nextCursor,
      });

      const olderAscending = [...response.data.messages].reverse();

      const viewport = messageViewportRef.current;
      if (viewport && chatId === selectedThreadIdRef.current && olderAscending.length > 0) {
        const viewportTop = viewport.getBoundingClientRect().top;
        const rows = viewport.querySelectorAll<HTMLElement>("[data-message-id]");
        const anchorRow = Array.from(rows).find((row) => row.getBoundingClientRect().bottom > viewportTop) ?? rows[0];
        if (anchorRow?.dataset.messageId) {
          pendingScrollAnchorRef.current = {
            chatId,
            messageId: anchorRow.dataset.messageId,
            offsetTop: anchorRow.getBoundingClientRect().top - viewportTop,
          };
        }
      }

      setMessagesByChatId((current) => ({
        ...current,
        [chatId]: mergeAndSortMessages(olderAscending, current[chatId] ?? []),
      }));

      setNextCursorByChatId((current) => ({
        ...current,
        [chatId]: response.data.nextCursor,
      }));
    } finally {
      loadingOlderChatIdsRef.current.delete(chatId);
      setLoadingOlderByChatId((current) => ({
        ...current,
        [chatId]: false,
      }));
    }
  }, [nextCursorByChatId]);

  const runGroupCreationAndSend = useCallback(
    async (title: string, initialMessage: string) => {
      const sanitizedTitle = title.trim();

      if (!sanitizedTitle) {
        setGroupTitleError(t("errors.groupTitleRequired"));
        return;
      }

      setIsSending(true);
      setComposerError(null);

      try {
        const creation = await createGroupChat(sanitizedTitle, recipientUserIds);
        const chatId = creation.data.chat.id;

        await sendChatMessage(chatId, initialMessage);
        await refreshThreads(chatId);
        await loadLatestMessages(chatId, true);

        pendingInitialBottomChatIdRef.current = chatId;
        setSelectedThreadId(chatId);
        setMobileActivePanel("detail");
        setIsComposerOpen(false);
        setRecipientContacts([]);
        setContactSearchText("");
        setSearchResults([]);
        setDraftMessage("");
        setIsTitleModalOpen(false);
        setGroupTitle("");
        setPendingGroupMessage("");
      } catch {
        setComposerError(t("errors.createGroupOrSend"));
      } finally {
        setIsSending(false);
      }
    },
    [loadLatestMessages, recipientUserIds, refreshThreads, setSelectedThreadId, t]
  );

  const runGroupCreationOnly = useCallback(
    async (title: string) => {
      const sanitizedTitle = title.trim();

      if (!sanitizedTitle) {
        setGroupTitleError(t("errors.groupTitleRequired"));
        return;
      }

      setIsSending(true);
      setComposerError(null);

      try {
        const creation = await createGroupChat(sanitizedTitle, recipientUserIds);
        const chatId = creation.data.chat.id;

        await refreshThreads(chatId);
        await loadLatestMessages(chatId, true);

        pendingInitialBottomChatIdRef.current = chatId;
        setSelectedThreadId(chatId);
        setMobileActivePanel("detail");
        setIsComposerOpen(false);
        setRecipientContacts([]);
        setContactSearchText("");
        setSearchResults([]);
        setDraftMessage("");
        setIsTitleModalOpen(false);
        setGroupTitle("");
        setPendingGroupMessage("");
      } catch {
        setComposerError(t("errors.createGroup"));
      } finally {
        setIsSending(false);
      }
    },
    [loadLatestMessages, recipientUserIds, refreshThreads, setSelectedThreadId, t]
  );

  const onConfirmChatCreation = useCallback(async () => {
    if (!isComposerOpen || isSending) {
      return;
    }

    setComposerError(null);

    if (recipientUserIds.length === 0) {
      setComposerError(t("errors.selectContactCreateChat"));
      return;
    }

    if (recipientUserIds.length === 1) {
      setIsSending(true);

      try {
        const direct = await createDirectChat(recipientUserIds[0]);
        const chatId = direct.data.chat.id;

        await refreshThreads(chatId);
        await loadLatestMessages(chatId, true);

        pendingInitialBottomChatIdRef.current = chatId;
        setSelectedThreadId(chatId);
        setMobileActivePanel("detail");
        setIsComposerOpen(false);
        setRecipientContacts([]);
        setContactSearchText("");
        setSearchResults([]);
      } catch {
        setComposerError(t("errors.createDirectChat"));
      } finally {
        setIsSending(false);
      }

      return;
    }

    setGroupTitleError(null);
    setIsTitleModalOpen(true);
  }, [isComposerOpen, isSending, loadLatestMessages, recipientUserIds, refreshThreads, setSelectedThreadId, t]);

  const onSend = useCallback(async () => {
    const trimmedMessage = draftMessage.trim();

    if (!trimmedMessage || isSending) {
      return;
    }

    setComposerError(null);

    if (isComposerOpen) {
      if (recipientUserIds.length === 0) {
        setComposerError(t("errors.selectContactStartConversation"));
        return;
      }

      if (recipientUserIds.length === 1) {
        setIsSending(true);

        try {
          const direct = await createDirectChat(recipientUserIds[0]);
          const chatId = direct.data.chat.id;

          await sendChatMessage(chatId, trimmedMessage);
          await refreshThreads(chatId);
          await loadLatestMessages(chatId, true);

          pendingInitialBottomChatIdRef.current = chatId;
          setSelectedThreadId(chatId);
          setMobileActivePanel("detail");
          setDraftMessage("");
          setIsComposerOpen(false);
          setRecipientContacts([]);
          setContactSearchText("");
          setSearchResults([]);
        } catch {
          setComposerError(t("errors.openDirectOrSend"));
        } finally {
          setIsSending(false);
        }

        return;
      }

      setPendingGroupMessage(trimmedMessage);
      setGroupTitleError(null);
      setIsTitleModalOpen(true);
      return;
    }

    if (!selectedThreadId) {
      setComposerError(t("errors.selectConversation"));
      return;
    }

    if (selectedThreadBlockedReason) {
      setComposerError(selectedThreadBlockedReason);
      return;
    }

    setIsSending(true);

    try {
      const response = await sendChatMessage(selectedThreadId, trimmedMessage);

      setMessagesByChatId((current) => ({
        ...current,
        [selectedThreadId]: mergeAndSortMessages(current[selectedThreadId] ?? [], [response.data.message]),
      }));

      setThreads((current) =>
        current.map((thread) =>
          thread.summary.id === selectedThreadId
            ? {
                ...thread,
                summary: {
                  ...thread.summary,
                  lastMessageAt: response.data.message.createdAt,
                  lastMessagePreview: response.data.message.content,
                  lastMessageIsDeleted: false,
                },
              }
            : thread
        )
      );

      setDraftMessage("");
      scrollToBottom();
      await refreshThreads(selectedThreadId);
    } catch {
      setComposerError(t("errors.sendMessage"));
    } finally {
      setIsSending(false);
    }
  }, [
    draftMessage,
    isComposerOpen,
    isSending,
    loadLatestMessages,
    recipientUserIds,
    refreshThreads,
    scrollToBottom,
    selectedThreadBlockedReason,
    selectedThreadId,
    setSelectedThreadId,
    t,
  ]);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      setIsLoadingThreads(true);
      setGlobalError(null);

      try {
        const identity = await getMyProfileIdentity();

        if (!cancelled) {
          setCurrentUserId(identity);
        }

        const selectedChatId = await refreshThreads(undefined, identity);

        if (!cancelled && selectedChatId) {
          await loadLatestMessages(selectedChatId, true);
        }
      } catch {
        if (!cancelled) {
          setGlobalError(t("errors.loadConversations"));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingThreads(false);
        }
      }
    };

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [loadLatestMessages, refreshThreads, setCurrentUserId, t]);

  useEffect(() => {
    if (!selectedThreadId || isComposerOpen) return;

    const intervalId = window.setInterval(() => {
      refreshThreads(selectedThreadId)
        .then((resolvedSelectedId) => {
          const chatIdToLoad = resolvedSelectedId || selectedThreadId;
          return loadLatestMessages(chatIdToLoad, false);
        })
        .catch(() => {
          setGlobalError(t("errors.refreshConversations"));
        });
    }, POLLING_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isComposerOpen, loadLatestMessages, refreshThreads, selectedThreadId, t]);

  useEffect(() => {
    const search = contactSearchText.trim();

    if (!isComposerOpen || !search) {
      return;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      setIsSearchingContacts(true);

      try {
        const result = await searchProfiles(search);

        if (!cancelled) {
          setSearchResults(
            result.data
              .filter((item) => item.userId !== currentUserId)
              .map((item) => ({
                userId: item.userId,
                fullName: `${item.firstName} ${item.lastName}`.trim(),
                roleLine: t("fallbacks.searchResult"),
                profileImageUrl: item.profileImageUrl ?? null,
              }))
          );
        }
      } finally {
        if (!cancelled) {
          setIsSearchingContacts(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [contactSearchText, currentUserId, isComposerOpen, t]);

  useEffect(() => {
    if (!selectedThreadId || isComposerOpen) {
      return;
    }

    if (isMobileViewport && mobileActivePanel !== "detail") {
      return;
    }

    if (pendingInitialBottomChatIdRef.current !== selectedThreadId) {
      return;
    }

    if (loadingMessagesByChatId[selectedThreadId]) {
      return;
    }

    const viewport = messageViewportRef.current;
    if (!viewport) {
      return;
    }

    isInitializingConversationLoadRef.current = true;

    const releaseId = window.setTimeout(() => {
      isInitializingConversationLoadRef.current = false;
      pendingInitialBottomChatIdRef.current = null;
    }, 700);

    const observer = new ResizeObserver(() => {
      scrollToBottom();
    });

    observer.observe(viewport);
    requestAnimationFrame(() => {
      scrollToBottom();
    });

    return () => {
      observer.disconnect();
      window.clearTimeout(releaseId);
      isInitializingConversationLoadRef.current = false;
    };
  }, [
    isComposerOpen,
    isMobileViewport,
    loadingMessagesByChatId,
    mobileActivePanel,
    selectedMessages.length,
    selectedThreadId,
    scrollToBottom,
  ]);

  useEffect(() => {
    if (!(isMobileViewport && isConversationDetailMode && !isComposerOpen)) {
      return;
    }

    if (isNearBottomRef.current) {
      requestAnimationFrame(() => {
        scrollToBottom();
      });
    }
  }, [
    isComposerOpen,
    isConversationDetailMode,
    isMobileViewport,
    mobileComposerHeight,
    mobileDetailHeaderHeight,
    scrollToBottom,
  ]);

  useEffect(() => {
    const viewport = messageViewportRef.current;

    if (!viewport || !selectedThread || isComposerOpen) {
      return;
    }

    if (isMobileViewport && mobileActivePanel !== "detail") {
      return;
    }

    const updateNearBottom = () => {
      const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      isNearBottomRef.current = distanceFromBottom < 100;
    };

    const onScroll = () => {
      updateNearBottom();
      updateJumpToLatest();

      if (isInitializingConversationLoadRef.current) {
        return;
      }

      if (viewport.scrollTop <= 80) {
        loadOlderMessages(selectedThread.summary.id).catch(() => {
          setComposerError(t("errors.loadHistory"));
        });
      }
    };

    updateNearBottom();
    updateJumpToLatest();
    viewport.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      viewport.removeEventListener("scroll", onScroll);
    };
  }, [isComposerOpen, isMobileViewport, loadOlderMessages, mobileActivePanel, selectedThread, t, updateJumpToLatest]);

  // New messages can arrive while the user reads older ones; recheck without waiting for a scroll.
  useEffect(() => {
    updateJumpToLatest();
  }, [selectedMessages, updateJumpToLatest]);

  // On mobile the footer is hidden until a conversation opens, so measure again when it shows up.
  useEffect(() => {
    adjustComposerTextareaHeight(composerTextareaRef.current);
  }, [adjustComposerTextareaHeight, draftMessage, mobileActivePanel, selectedThreadId]);

  useEffect(() => {
    const footer = composerFooterRef.current;

    if (!footer) {
      return;
    }

    const updateHeight = () => {
      setMobileComposerHeight(footer.offsetHeight);
    };

    updateHeight();

    const observer = new ResizeObserver(() => {
      updateHeight();
    });

    observer.observe(footer);

    return () => {
      observer.disconnect();
    };
  }, [mobileActivePanel, isComposerOpen]);

  useEffect(() => {
    const header = mobileDetailHeaderRef.current;

    if (!header) {
      return;
    }

    const updateHeight = () => {
      setMobileDetailHeaderHeight(header.offsetHeight);
    };

    updateHeight();

    const observer = new ResizeObserver(() => {
      updateHeight();
    });

    observer.observe(header);

    return () => {
      observer.disconnect();
    };
  }, [isConversationDetailMode, selectedThread?.summary.id]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");

    const updateViewportSize = () => {
      setIsMobileViewport(mediaQuery.matches);
    };

    updateViewportSize();
    mediaQuery.addEventListener("change", updateViewportSize);

    return () => {
      mediaQuery.removeEventListener("change", updateViewportSize);
    };
  }, []);

  useEffect(() => {
    if (!isGroupMembersModalOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsGroupMembersModalOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isGroupMembersModalOpen]);

  return (
    <ModulePage
      title={t("page.title")}
      subtitle={t("page.subtitle")}
      // Owner decision: Messages has no title card at all (the top bar already says where you are), so
      // the layout never jumps when a conversation opens or closes.
      hideHeader
      lockDesktopScroll
      // Owner decision: like any chat app, the list and the conversation span the full width on desktop.
      fullWidth
    >
      <AppCard className="-mx-4 overflow-hidden rounded-none border-x-0 p-0 sm:-mx-6 md:mx-0 md:h-full md:min-h-0 md:border-0">
        <div className="relative min-h-[650px] border-[var(--line)] md:h-full md:min-h-0 md:max-h-none md:overflow-hidden">
          <div
            className={`flex min-h-[650px] w-[200%] transition-transform duration-300 ease-out md:h-full md:min-h-0 md:overflow-hidden lg:min-h-0 lg:grid lg:w-full lg:translate-x-0 lg:grid-cols-[330px_minmax(0,1fr)] ${
              mobileActivePanel === "detail" ? "-translate-x-1/2" : "translate-x-0"
            }`}
          >
          <aside className="w-1/2 border-r border-[var(--line)] bg-[var(--surface)] md:flex md:min-h-0 md:flex-col md:overflow-hidden lg:w-auto">
            <div className="border-b border-[var(--line)] p-4">
              <button
                type="button"
                onClick={() => {
                  setIsComposerOpen(true);
                  setMobileActivePanel("detail");
                  setComposerError(null);
                  setDraftMessage("");
                }}
                className="inline-flex w-full items-center justify-center rounded-full bg-[var(--brand-500)] px-4 py-2.5 text-sm font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)]"
              >
                {t("conversations.newConversationButton")}
              </button>
            </div>

            <div className="max-h-[560px] overflow-y-auto md:max-h-none md:min-h-0 md:flex-1">
              {isLoadingThreads ? (
                <div className="p-4 text-sm text-[var(--text-secondary)]">{t("conversations.loading")}</div>
              ) : null}

              {threads.map((thread) => {
                const initials = getTwoInitials({ fullName: thread.displayName });
                const isActive = !isComposerOpen && selectedThreadId === thread.summary.id;
                const lastPreview = thread.summary.lastMessageIsDeleted
                  ? t("fallbacks.deletedMessage")
                  : thread.summary.lastMessagePreview || t("fallbacks.noMessagesYet");

                return (
                  <button
                    key={thread.summary.id}
                    type="button"
                    onClick={() => {
                      setIsComposerOpen(false);
                      setMobileActivePanel("detail");
                      pendingInitialBottomChatIdRef.current = thread.summary.id;
                      setSelectedThreadId(thread.summary.id);
                      setComposerError(null);

                      loadLatestMessages(thread.summary.id, true).catch(() => {
                        setComposerError(t("errors.loadChatHistory"));
                      });
                    }}
                    className={`w-full border-b border-[var(--line)] px-4 py-3 text-left transition ${
                      isActive
                        ? "bg-[var(--brand-50)]"
                        : "hover:bg-[color-mix(in_srgb,var(--surface-muted)_70%,transparent)]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <UserAvatar
                        imageUrl={thread.profileImageUrl}
                        initials={initials}
                        label={t("aria.profilePhoto", { name: thread.displayName })}
                        className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-900)]"
                        initialsClassName="text-xs font-bold text-[var(--brand-300)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-[1rem] font-semibold text-[var(--text-primary)]">
                            {thread.displayName}
                          </p>
                          <span className="text-xs text-[var(--text-soft)]">
                            {humanizeTime(thread.summary.lastMessageAt, i18n.language, t)}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[var(--text-secondary)]">{thread.roleLine}</p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="truncate text-sm text-[var(--text-secondary)]">{lastPreview}</p>
                          {thread.summary.unreadMessagesCount > 0 ? (
                            <span className="rounded-full bg-[var(--brand-500)] px-2 py-0.5 text-[0.68rem] font-bold text-[var(--navy-900)]">
                              {thread.summary.unreadMessagesCount}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}

              {!isLoadingThreads && threads.length === 0 ? (
                <div className="p-4 text-sm text-[var(--text-secondary)]">
                  {t("conversations.empty")}
                </div>
              ) : null}
            </div>
          </aside>

          <section
            className="flex min-h-[650px] w-1/2 flex-col bg-[var(--surface)] pb-24 md:min-h-0 md:overflow-hidden md:pb-0 lg:w-auto"
            style={{
              paddingTop: `${conversationSectionTopOffset}px`,
            }}
          >
            {isComposerOpen ? (
              <>
                <header className="sticky top-0 z-10 hidden border-b border-[var(--line)] bg-[var(--surface)] px-5 py-4 md:block">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsComposerOpen(false);
                          setMobileActivePanel("list");
                          setComposerError(null);
                          setDraftMessage("");
                        }}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] text-lg font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)] lg:hidden"
                        aria-label={t("aria.backToConversations")}
                      >
                        ←
                      </button>
                      <h2 className="text-xl font-semibold text-[var(--text-primary)]">{t("composer.newConversation")}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onConfirmChatCreation().catch(() => {
                          setComposerError(t("errors.confirmCreation"));
                        });
                      }}
                      disabled={isSending}
                      className="rounded-full bg-[var(--brand-500)] px-3.5 py-2 text-xs font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isSending ? t("composer.confirming") : t("composer.confirm")}
                    </button>
                  </div>
                </header>

                <div className="border-b border-[var(--line)] px-5 py-4">
                  <label className="mb-2 block text-sm font-semibold text-[var(--text-secondary)]" htmlFor="contact-search">
                    {t("composer.to")}
                  </label>
                  <input
                    id="contact-search"
                    value={contactSearchText}
                    onChange={(event) => {
                      const value = event.target.value;
                      setContactSearchText(value);

                      if (!value.trim()) {
                        setSearchResults([]);
                      }
                    }}
                    placeholder={t("composer.searchMembers")}
                    className="w-full rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-300)_35%,transparent)]"
                  />

                  {recipientContacts.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {recipientContacts.map((recipient) => (
                        <button
                          key={recipient.userId}
                          type="button"
                          onClick={() => {
                            setRecipientContacts((current) =>
                              current.filter((item) => item.userId !== recipient.userId)
                            );
                          }}
                          className="rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand-300)]"
                        >
                          {recipient.fullName} x
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
                    {contactSearchText.trim() ? t("composer.searchResults") : t("composer.contacts")}
                  </p>

                  {isSearchingContacts ? (
                    <p className="text-sm text-[var(--text-secondary)]">{t("composer.searchingContacts")}</p>
                  ) : null}

                  <div className="space-y-2">
                    {displayedContacts.map((contact) => {
                      const selected = recipientUserIds.includes(contact.userId);
                      const initials = getTwoInitials({ fullName: contact.fullName });

                      return (
                        <button
                          key={contact.userId}
                          type="button"
                          onClick={() => {
                            setRecipientContacts((current) => {
                              if (current.some((item) => item.userId === contact.userId)) {
                                return current.filter((item) => item.userId !== contact.userId);
                              }

                              return [...current, contact];
                            });
                          }}
                          className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                            selected
                              ? "border-[var(--brand-700)] bg-[var(--brand-100)]"
                              : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--brand-300)] hover:bg-[var(--surface-2)]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar
                              imageUrl={contact.profileImageUrl}
                              initials={initials}
                              label={t("aria.profilePhoto", { name: contact.fullName })}
                              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-800)]"
                              initialsClassName="text-xs font-bold text-[var(--brand-300)]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-lg font-semibold text-[var(--text-primary)]">
                                {contact.fullName}
                              </p>
                              <p className="truncate text-sm text-[var(--text-secondary)]">{contact.roleLine}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {!isSearchingContacts && displayedContacts.length === 0 ? (
                      <p className="text-sm text-[var(--text-secondary)]">
                        {contactSearchText.trim()
                          ? t("composer.emptySearch")
                          : t("composer.emptyContacts")}
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            ) : selectedThread ? (
              <>
                <header className="sticky top-0 z-10 hidden border-b border-[var(--line)] bg-[var(--surface)] px-5 py-4 md:block">
                  {selectedThread.detail.type === "GROUP" ? (
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileActivePanel("list")}
                        className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-lg font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)] lg:hidden"
                        aria-label={t("aria.backToConversations")}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsGroupMembersModalOpen(true)}
                        className="w-full rounded-xl p-1 text-left outline-none transition hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--brand-300)_45%,transparent)]"
                        aria-label={t("aria.viewGroupMembers")}
                      >
                        <p className="text-2xl font-semibold text-[var(--text-primary)]">{selectedThread.displayName}</p>
                        <p
                          className="truncate text-sm text-[var(--text-secondary)]"
                          title={selectedThreadGroupMembersSummary?.fullText ?? undefined}
                        >
                          {selectedThreadGroupMembersSummary?.previewText ?? t("fallbacks.noMembers")}
                        </p>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileActivePanel("list")}
                        className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-lg font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)] lg:hidden"
                        aria-label={t("aria.backToConversations")}
                      >
                        ←
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-2xl font-semibold text-[var(--text-primary)]">
                          <UserProfileLink userId={selectedThread.otherUserId}>{selectedThread.displayName}</UserProfileLink>
                        </p>
                        <p className="truncate text-sm text-[var(--text-secondary)]">{selectedThread.roleLine}</p>
                      </div>
                    </div>
                  )}
                </header>

                <div
                  ref={messageViewportRef}
                  className="flex-1 overflow-y-auto px-5 [overflow-anchor:none] md:min-h-0"
                  style={{
                    paddingTop: "10px",
                    paddingBottom: `${conversationBottomInset}px`,
                    marginBottom: isMobileViewport ? "10px" : "0px",
                  }}
                >
                  {loadingOlderByChatId[selectedThread.summary.id] ? (
                    <div className="mb-3 text-center text-xs text-[var(--text-soft)]">{t("conversations.loadingOlder")}</div>
                  ) : null}

                  <div ref={messageListRef} className="flex min-h-full flex-col justify-end gap-3">
                    {selectedMessages.map((message) => {
                      const isMine = message.senderUserId === currentUserId;
                      const showSenderName = selectedThread.detail.type === "GROUP";
                      const senderName = isMine
                        ? t("fallbacks.you")
                        : (selectedThreadMemberNamesByUserId.get(message.senderUserId) ??
                          (message.sender ? formatFullName(message.sender, t) : t("fallbacks.user")));
                      const messageTime = new Intl.DateTimeFormat(resolveDateLocale(i18n.language), {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }).format(new Date(message.createdAt));

                      return (
                        <div
                          key={message.id}
                          data-message-id={message.id}
                          className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 sm:max-w-[72%] lg:max-w-[min(72%,26.5rem)] ${
                              isMine
                                ? "rounded-br-md bg-[var(--navy-900)] text-white"
                                : "rounded-bl-md bg-[var(--surface-2)] text-[var(--text-primary)]"
                            }`}
                          >
                            {showSenderName ? (
                              <p
                                className={`mb-1 text-[0.68rem] font-semibold leading-4 ${
                                  isMine ? "text-white/85" : "text-[var(--text-secondary)]"
                                }`}
                              >
                                <UserProfileLink userId={isMine || message.sender?.isDeleted ? null : message.senderUserId}>{senderName}</UserProfileLink>
                              </p>
                            ) : null}
                            <p>{message.isDeleted ? t("conversations.deletedMessage") : message.content}</p>
                            <p
                              className={`mt-1 text-[0.65rem] font-medium ${
                                isMine ? "text-white/80" : "text-[var(--text-soft)]"
                              }`}
                            >
                              {messageTime}
                            </p>
                          </div>
                        </div>
                      );
                    })}

                    {!loadingMessagesByChatId[selectedThread.summary.id] &&
                    selectedMessages.length === 0 ? (
                      <p className="text-sm text-[var(--text-secondary)]">{t("conversations.emptyThread")}</p>
                    ) : null}
                  </div>

                  {showJumpToLatest ? (
                    // Zero-height sticky row: pins to the visible bottom of the scroll area (above the composer
                    // overlay) without adding scroll height; the button is lifted above it by translate.
                    <div
                      className="pointer-events-none sticky flex h-0 justify-center"
                      style={{ bottom: `${conversationBottomInset + 12}px` }}
                    >
                      <button
                        type="button"
                        onClick={jumpToLatest}
                        aria-label={t("aria.jumpToLatest")}
                        title={t("aria.jumpToLatest")}
                        className="pointer-events-auto inline-flex h-9 w-9 -translate-y-full items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--text-secondary)] shadow-[0_4px_12px_rgba(0,0,0,0.14)] transition hover:border-[var(--line-strong)] hover:text-[var(--text-primary)]"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                          <path d="M12 5v13M6 12.5l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center text-sm text-[var(--text-secondary)]">
                <p>{t("conversations.selectToStart")}</p>
                <button
                  type="button"
                  onClick={() => setMobileActivePanel("list")}
                  className="rounded-full border border-[var(--line)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)] lg:hidden"
                >
                  {t("conversations.backToList")}
                </button>
              </div>
            )}

          </section>
          </div>

          {isConversationDetailMode ? (
            <header
              ref={mobileDetailHeaderRef}
              className="fixed inset-x-0 top-16 z-40 border-y border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 md:hidden"
            >
              {selectedThread?.detail.type === "GROUP" ? (
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileActivePanel("list")}
                    className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-lg font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)]"
                    aria-label={t("aria.backToConversations")}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGroupMembersModalOpen(true)}
                    className="w-full rounded-xl px-1 py-0.5 text-left outline-none transition hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--brand-300)_45%,transparent)]"
                    aria-label={t("aria.viewGroupMembers")}
                  >
                    <p className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">{selectedThread?.displayName ?? t("fallbacks.chat")}</p>
                    <p
                      className="truncate text-scale-1 text-[var(--text-secondary)]"
                      title={selectedThreadGroupMembersSummary?.fullText ?? undefined}
                    >
                      {selectedThreadGroupMembersSummary?.previewText ?? t("fallbacks.noMembers")}
                    </p>
                  </button>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileActivePanel("list")}
                    className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-lg font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)]"
                    aria-label={t("aria.backToConversations")}
                  >
                    ←
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                      <UserProfileLink userId={selectedThread?.otherUserId}>{selectedThread?.displayName ?? t("fallbacks.chat")}</UserProfileLink>
                    </p>
                    <p className="truncate text-scale-1 text-[var(--text-secondary)]">{selectedThread?.roleLine ?? ""}</p>
                  </div>
                </div>
              )}
            </header>
          ) : null}

          <footer
            ref={composerFooterRef}
            className={`z-20 border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[0_6px_18px_rgba(0,0,0,0.14)] sm:p-4 md:absolute md:bottom-0 md:left-[330px] md:right-0 md:z-10 md:border-x-0 md:border-b-0 md:shadow-none ${
              mobileActivePanel === "detail"
                ? "fixed inset-x-0 bottom-[calc(4.3rem+env(safe-area-inset-bottom))] border-x-0"
                : "hidden md:block"
            }`}
          >
            {composerError ? (
              <p className="mb-2 text-xs font-medium text-[var(--danger-500)]">{composerError}</p>
            ) : null}

            <div
              className="flex items-end gap-2"
              title={isSelectedThreadComposerBlocked ? selectedThreadBlockedReason ?? undefined : undefined}
            >
              <textarea
                ref={composerTextareaRef}
                disabled={isSelectedThreadComposerBlocked}
                value={draftMessage}
                onChange={(event) => {
                  setDraftMessage(event.target.value);
                  adjustComposerTextareaHeight(event.currentTarget);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    onSend();
                  }
                }}
                title={isSelectedThreadComposerBlocked ? selectedThreadBlockedReason ?? undefined : undefined}
                placeholder={selectedThreadBlockedReason ?? t("composer.writeMessage")}
                rows={1}
                className="w-full resize-none rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-300)_35%,transparent)]"
              />
              <button
                type="button"
                onClick={() => {
                  onSend().catch(() => {
                    setComposerError(t("errors.completeSend"));
                  });
                }}
                disabled={isSending || isSelectedThreadComposerBlocked}
                title={isSelectedThreadComposerBlocked ? selectedThreadBlockedReason ?? undefined : undefined}
                className="rounded-full bg-[var(--brand-500)] px-4 py-2 text-sm font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSending ? t("composer.sending") : t("composer.send")}
              </button>
            </div>
          </footer>
        </div>

        {isTitleModalOpen ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[color-mix(in_srgb,var(--navy-900)_45%,transparent)] px-4">
            <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl">
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">{t("groupTitleModal.title")}</h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {t("groupTitleModal.subtitle")}
              </p>

              <input
                value={groupTitle}
                onChange={(event) => {
                  setGroupTitle(event.target.value);
                  if (groupTitleError) {
                    setGroupTitleError(null);
                  }
                }}
                placeholder={t("groupTitleModal.placeholder")}
                className="mt-4 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-300)_35%,transparent)]"
              />

              {groupTitleError ? (
                <p className="mt-2 text-xs font-medium text-[var(--danger-500)]">{groupTitleError}</p>
              ) : null}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsTitleModalOpen(false);
                    setPendingGroupMessage("");
                    setGroupTitleError(null);
                  }}
                  className="rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)]"
                >
                  {t("groupTitleModal.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingGroupMessage.trim()) {
                      runGroupCreationAndSend(groupTitle, pendingGroupMessage).catch(() => {
                        setComposerError(t("errors.createGroup"));
                      });
                      return;
                    }

                    runGroupCreationOnly(groupTitle).catch(() => {
                      setComposerError(t("errors.createGroup"));
                    });
                  }}
                  disabled={isSending}
                  className="rounded-full bg-[var(--brand-500)] px-4 py-2 text-sm font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSending ? t("groupTitleModal.creating") : t("composer.confirmButton")}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {isGroupMembersModalOpen && selectedThread?.detail.type === "GROUP" ? (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-[color-mix(in_srgb,var(--navy-900)_55%,transparent)] px-4"
            onClick={() => setIsGroupMembersModalOpen(false)}
            role="presentation"
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("groupMembersModal.ariaLabel")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold text-[var(--text-primary)]">
                    {selectedThread.displayName}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {t("groupMembersModal.membersCount", { count: selectedThread.detail.members.length })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGroupMembersModalOpen(false)}
                  className="rounded-full border border-[var(--line)] px-3 py-1 text-sm font-semibold text-[var(--text-secondary)] transition hover:border-[var(--line-strong)]"
                >
                  {t("groupMembersModal.close")}
                </button>
              </div>

              <div className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto pr-1">
                {selectedThread.detail.members.map((member) => {
                  const memberName =
                    member.user.userId === currentUserId ? t("fallbacks.you") : formatFullName(member.user, t);
                  const initials = getTwoInitials({ fullName: memberName });
                  const memberRole = member.role === "ADMIN" ? t("groupMembersModal.roleAdmin") : t("groupMembersModal.roleMember");

                  return (
                    <div
                      key={member.user.userId}
                      className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2"
                    >
                      <UserAvatar
                        imageUrl={member.user.profileImageUrl ?? null}
                        initials={initials}
                        label={t("aria.profilePhoto", { name: memberName })}
                        className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-900)]"
                        initialsClassName="text-xs font-bold text-[var(--brand-300)]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          <UserProfileLink userId={member.user.userId === currentUserId || member.user.isDeleted ? null : member.user.userId}>
                            {memberName}
                          </UserProfileLink>
                        </p>
                        <p className="truncate text-xs text-[var(--text-secondary)]">{memberRole}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </AppCard>

      {globalError ? (
        <AppCard className="p-4 md:mx-4 md:mb-4">
          <p className="text-sm font-medium text-[var(--danger-500)]">{globalError}</p>
        </AppCard>
      ) : null}
    </ModulePage>
  );
}
