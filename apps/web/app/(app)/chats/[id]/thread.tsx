"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  CHAT_QUICK_REACTIONS,
  chatChannelName,
  countStandaloneEmojis,
  formatDateDivider,
  formatFileSize,
  formatMessageTime,
  getArcenraySticker,
  groupReactions,
  isAllowedExpressiveMediaUrl,
  isReadByPeer,
  isSameCalendarDay,
  mergeChatMessages,
  parseMessageSegments,
  shouldGroupWithPrevious,
  type ChatReactionRow,
  type GifSearchItem,
} from "@repo/shared";
import { ArcenraySticker } from "../../../../components/chat/arcenray-sticker";
import {
  ChatAttachment,
  VoiceRecorderBar,
  uploadChatFileWeb,
} from "../../../../components/chat/attachment";
import { EmojiPicker } from "../../../../components/chat/emoji-picker";
import { ExpressivePicker } from "../../../../components/chat/expressive-picker";
import {
  FilmPickerModal,
  type PickedFilm,
} from "../../../../components/chat/film-picker-modal";
import {
  IconArrowDown,
  IconBack,
  IconCheck,
  IconCheckDouble,
  IconClose,
  IconCopy,
  IconEdit,
  IconFile,
  IconFilm,
  IconMic,
  IconMore,
  IconPaperclip,
  IconPlay,
  IconReply,
  IconSearch,
  IconSend,
  IconSmile,
  IconTrash,
} from "../../../../components/icons";
import { Avatar, Poster } from "../../../../components/media";
import { browserApi, newId } from "../../../../lib/client-api";
import { formatDuration, type FeedCreator } from "../../../../lib/feed";
import { personRole } from "../../../../lib/roles";
import styles from "../chats.module.css";

export type ThreadMessage = {
  id: string;
  client_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  film_id: string | null;
  attachment_id?: string | null;
  reply_to_id?: string | null;
  media_kind?: string | null;
  media_url?: string | null;
  sticker_id?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
};

export type ThreadFilm = {
  id: string;
  title: string;
  poster_key: string | null;
  duration_seconds: number | null;
  genres: string[];
};

type Local = ThreadMessage & { status?: "sending" | "failed" };

type StagedFile = {
  file: File;
  previewUrl: string | null;
  isImage: boolean;
  isAudio: boolean;
};

function emitChatListActivity(detail: {
  conversationId: string;
  body?: string;
  createdAt?: string;
  fromMe?: boolean;
  attachmentId?: string | null;
  filmId?: string | null;
  deleted?: boolean;
  markRead?: boolean;
}) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("arcenray:chat-activity", { detail }),
    );
  }
}

export function Thread({
  conversationId,
  me,
  other,
  initialMessages,
  initialHasOlder,
  initialPeerLastReadAt,
  initialReplyTargets,
  initialReactions,
  films,
  loadFailed,
}: {
  conversationId: string;
  me: string;
  other: FeedCreator | null;
  initialMessages: ThreadMessage[];
  initialHasOlder: boolean;
  initialPeerLastReadAt: string | null;
  initialReplyTargets: Record<string, ThreadMessage>;
  initialReactions: ChatReactionRow[];
  films: Record<string, ThreadFilm>;
  loadFailed: boolean;
}) {
  const router = useRouter();
  const nearBottom = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const cursor = useRef(initialMessages[0] ?? null);
  const historyLock = useRef(false);
  const restoreScroll = useRef<{ height: number; top: number } | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);
  const channelRef = useRef<ReturnType<
    ReturnType<typeof browserApi>["supabase"]["channel"]
  > | null>(null);

  const [messages, setMessages] = useState<Local[]>(initialMessages);
  const [replyTargets, setReplyTargets] =
    useState<Record<string, ThreadMessage>>(initialReplyTargets);
  const [reactions, setReactions] =
    useState<ChatReactionRow[]>(initialReactions);
  const [filmMap, setFilmMap] = useState<Record<string, ThreadFilm>>(films);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(
    initialPeerLastReadAt,
  );
  const [hasOlder, setHasOlder] = useState(initialHasOlder || loadFailed);
  const [historyError, setHistoryError] = useState(loadFailed);
  const [historyBusy, setHistoryBusy] = useState(false);

  const [live, setLive] = useState<"connecting" | "live" | "offline">(
    "connecting",
  );
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [showJumpDown, setShowJumpDown] = useState(false);
  const [unreadBelow, setUnreadBelow] = useState(0);
  const [flashId, setFlashId] = useState<string | null>(null);

  // Composer state
  const [draft, setDraft] = useState("");
  const [stagedFile, setStagedFile] = useState<StagedFile | null>(null);
  const [stagedFilm, setStagedFilm] = useState<PickedFilm | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [fileBusy, setFileBusy] = useState(false);
  const [composerError, setComposerError] = useState("");
  const [recording, setRecording] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [filmPickerOpen, setFilmPickerOpen] = useState(false);
  const [gifLightbox, setGifLightbox] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Reply / Edit / Delete / React / Search / More menu
  const [replyTo, setReplyTo] = useState<ThreadMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ThreadMessage | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reactionPickerId, setReactionPickerId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyMsg, setSafetyMsg] = useState("");

  const name = other?.full_name ?? "Someone on arcenray";
  const first = name.split(/\s+/)[0] || "them";

  const messageById = useMemo(() => {
    const map = new Map<string, ThreadMessage>();
    for (const [k, v] of Object.entries(replyTargets)) map.set(k, v);
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages, replyTargets]);

  const reactionsByMessage = useMemo(
    () => groupReactions(reactions, me),
    [reactions, me],
  );

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(156, Math.max(44, el.scrollHeight))}px`;
  }, [draft]);

  // Restore scroll position after prepending older messages
  useLayoutEffect(() => {
    const previous = restoreScroll.current;
    if (previous && scroller.current) {
      scroller.current.scrollTop =
        previous.top + scroller.current.scrollHeight - previous.height;
      restoreScroll.current = null;
    }
  }, [messages]);

  // Cleanup preview blob URL on unmount or change
  useEffect(() => {
    return () => {
      if (stagedFile?.previewUrl) URL.revokeObjectURL(stagedFile.previewUrl);
    };
  }, [stagedFile]);

  const scrollToMessage = useCallback((targetId: string) => {
    const el = document.getElementById(`msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashId(targetId);
    setTimeout(() => {
      setFlashId((curr) => (curr === targetId ? null : curr));
    }, 1600);
  }, []);

  // In-thread search matches
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter((m) => !m.deleted_at && m.body.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [messages, searchQuery]);

  const activeSearchId =
    searchMatches.length > 0
      ? searchMatches[searchIndex % searchMatches.length]
      : null;

  useEffect(() => {
    if (activeSearchId) scrollToMessage(activeSearchId);
  }, [activeSearchId, scrollToMessage]);

  async function loadOlder() {
    if (historyLock.current) return;
    historyLock.current = true;
    setHistoryBusy(true);
    setHistoryError(false);
    try {
      const db = browserApi().supabase;
      let query = db
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(51);
      const before = cursor.current;
      if (before) {
        query = query.or(
          `created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`,
        );
      }
      const { data, error } = await query;
      if (error) throw error;
      const rows = ((data ?? []) as ThreadMessage[]).slice(0, 50);

      const filmIds = [
        ...new Set(
          rows.map((r) => r.film_id).filter((id): id is string => Boolean(id)),
        ),
      ];
      const msgIds = rows.map((r) => r.id);

      const [linkedFilmsRes, reactionsRes] = await Promise.all([
        filmIds.length
          ? db
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .in("id", filmIds)
          : Promise.resolve({ data: [] }),
        msgIds.length
          ? db.from("message_reactions").select("*").in("message_id", msgIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (linkedFilmsRes.data?.length) {
        setFilmMap((current) => ({
          ...current,
          ...Object.fromEntries(linkedFilmsRes.data!.map((f) => [f.id, f])),
        }));
      }
      if (!("error" in reactionsRes && reactionsRes.error) && reactionsRes.data) {
        const incoming = reactionsRes.data as ChatReactionRow[];
        setReactions((prev) => {
          const keys = new Set(
            prev.map((r) => `${r.message_id}:${r.user_id}:${r.emoji}`),
          );
          const next = [...prev];
          for (const r of incoming) {
            const k = `${r.message_id}:${r.user_id}:${r.emoji}`;
            if (!keys.has(k)) {
              keys.add(k);
              next.push(r);
            }
          }
          return next;
        });
      }

      if (scroller.current && before) {
        restoreScroll.current = {
          height: scroller.current.scrollHeight,
          top: scroller.current.scrollTop,
        };
      }
      cursor.current = rows[rows.length - 1] ?? before;
      setHasOlder((data?.length ?? 0) > 50);
      setMessages((current) => mergeChatMessages(current, rows));
    } catch {
      setHistoryError(true);
    } finally {
      historyLock.current = false;
      setHistoryBusy(false);
    }
  }

  // Unified Realtime channel: messages INSERT/UPDATE, reactions INSERT/DELETE, read receipts, typing, presence
  useEffect(() => {
    const supabase = browserApi().supabase;
    let active = true;
    let syncing = false;
    let after = initialMessages.at(-1);

    const catchUp = async () => {
      if (!active || syncing || document.hidden) return;
      syncing = true;
      try {
        for (let page = 0; page < 20 && active; page++) {
          let query = supabase
            .from("messages")
            .select("*")
            .eq("conversation_id", conversationId)
            .order("created_at")
            .order("id")
            .limit(100);
          if (after) {
            query = query.or(
              `created_at.gt.${after.created_at},and(created_at.eq.${after.created_at},id.gt.${after.id})`,
            );
          }
          const reply = await query;
          if (reply.error || !active) return;
          const rows = (reply.data ?? []) as ThreadMessage[];
          if (rows.length) {
            setMessages((list) => mergeChatMessages(list, rows));
            after = rows.at(-1);
          }
          if (rows.length < 100) return;
        }
      } finally {
        syncing = false;
      }
    };

    const wake = () => void catchUp();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    const timer = window.setInterval(wake, 15_000);

    const channel = supabase
      .channel(chatChannelName(conversationId), {
        config: { presence: { key: me } },
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        ({ new: raw }) => {
          const row = raw as ThreadMessage;
          setMessages((list) => mergeChatMessages(list, [row]));
          if (row.sender_id !== me) {
            setPeerTyping(false);
            if (!nearBottom.current) {
              setUnreadBelow((n) => n + 1);
            }
          }
          if (row.film_id) {
            void supabase
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .eq("id", row.film_id)
              .maybeSingle()
              .then(({ data }) => {
                if (data && active) {
                  setFilmMap((curr) => ({ ...curr, [data.id]: data }));
                }
              });
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        ({ new: raw }) => {
          const row = raw as ThreadMessage;
          setMessages((list) => mergeChatMessages(list, [row]));
          if (row.deleted_at) {
            setReactions((prev) => prev.filter((r) => r.message_id !== row.id));
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_participants",
          filter: `conversation_id=eq.${conversationId}`,
        },
        ({ new: raw }) => {
          const row = raw as { user_id: string; last_read_at: string };
          if (row.user_id !== me) {
            setPeerLastReadAt(row.last_read_at);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "message_reactions",
        },
        ({ new: raw }) => {
          const row = raw as ChatReactionRow;
          setReactions((prev) => {
            if (
              prev.some(
                (r) =>
                  r.message_id === row.message_id &&
                  r.user_id === row.user_id &&
                  r.emoji === row.emoji,
              )
            ) {
              return prev;
            }
            return [...prev, row];
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "message_reactions",
        },
        ({ old: raw }) => {
          const row = raw as Partial<ChatReactionRow>;
          if (!row.message_id || !row.user_id || !row.emoji) return;
          setReactions((prev) =>
            prev.filter(
              (r) =>
                !(
                  r.message_id === row.message_id &&
                  r.user_id === row.user_id &&
                  r.emoji === row.emoji
                ),
            ),
          );
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const sender = (payload as { user_id?: string } | null)?.user_id;
        if (!sender || sender === me) return;
        setPeerTyping(true);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setPeerTyping(false), 3800);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        const keys = Object.keys(state);
        setPeerOnline(other ? keys.includes(other.id) : keys.length > 1);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void catchUp();
          void channel.track({ online_at: new Date().toISOString() });
        }
        setLive(
          status === "SUBSCRIBED"
            ? "live"
            : status === "CLOSED"
              ? "connecting"
              : "offline",
        );
      });

    channelRef.current = channel;

    return () => {
      active = false;
      channelRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      void supabase.removeChannel(channel);
    };
  }, [conversationId, me, other, initialMessages]);

  // Keep newest message in view when near bottom & mark read
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (nearBottom.current) {
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
    }
    if (document.hidden) return;
    const latest = messages.filter((m) => !m.status).at(-1);
    if (!latest) return;
    emitChatListActivity({ conversationId, markRead: true });
    void (async () => {
      await browserApi()
        .supabase.from("conversation_participants")
        .update({ last_read_at: latest.created_at })
        .eq("conversation_id", conversationId)
        .eq("user_id", me);
    })();
  }, [lastId, conversationId, me, messages]);

  function emitTyping() {
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 2000) return;
    lastTypingEmitRef.current = now;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: me },
    });
  }

  function stageLocalFile(file: File) {
    setComposerError("");
    if (file.size < 1 || file.size > 20 * 1024 * 1024) {
      setComposerError("Choose a file up to 20 MB.");
      return;
    }
    if (stagedFile?.previewUrl) URL.revokeObjectURL(stagedFile.previewUrl);
    const isImage = file.type.startsWith("image/");
    const isAudio = file.type.startsWith("audio/");
    const previewUrl = isImage || isAudio ? URL.createObjectURL(file) : null;
    setStagedFile({ file, previewUrl, isImage, isAudio });
    setAttachOpen(false);
  }

  function clearStagedFile() {
    if (fileBusy) {
      uploadAbortRef.current?.abort();
      return;
    }
    if (stagedFile?.previewUrl) URL.revokeObjectURL(stagedFile.previewUrl);
    setStagedFile(null);
    setUploadPct(0);
  }

  async function send(
    body: string,
    clientId = newId(),
    attachmentId: string | null = null,
    filmId: string | null = null,
    replyToId: string | null = null,
    expressive?: {
      media_kind: "gif" | "sticker";
      media_url?: string | null;
      sticker_id?: string | null;
    },
  ) {
    nearBottom.current = true;
    setShowJumpDown(false);
    setUnreadBelow(0);

    const optimistic: Local = {
      id: clientId,
      client_id: clientId,
      sender_id: me,
      body,
      created_at: new Date().toISOString(),
      film_id: filmId,
      attachment_id: attachmentId,
      reply_to_id: replyToId,
      media_kind: expressive?.media_kind ?? null,
      media_url: expressive?.media_url ?? null,
      sticker_id: expressive?.sticker_id ?? null,
      status: "sending",
    };

    setMessages((list) =>
      mergeChatMessages(
        list.filter((m) => m.sender_id !== me || m.client_id !== clientId),
        [optimistic],
      ),
    );
    emitChatListActivity({
      conversationId,
      body,
      createdAt: optimistic.created_at,
      fromMe: true,
      attachmentId,
      filmId,
    });

    try {
      const { data, error } = await browserApi().chat.send({
        conversation_id: conversationId,
        body,
        client_id: clientId,
        attachment_id: attachmentId,
        film_id: filmId,
        reply_to_id: replyToId,
        media_kind: expressive?.media_kind ?? null,
        media_url: expressive?.media_url ?? null,
        sticker_id: expressive?.sticker_id ?? null,
      });
      if (error || !data) {
        setMessages((list) =>
          list.map((m) =>
            m.sender_id === me && m.client_id === clientId
              ? { ...m, status: "failed" }
              : m,
          ),
        );
        return;
      }
      setMessages((list) => mergeChatMessages(list, [data as ThreadMessage]));
    } catch {
      setMessages((list) =>
        list.map((m) =>
          m.sender_id === me && m.client_id === clientId
            ? { ...m, status: "failed" }
            : m,
        ),
      );
    }
  }

  function sendExpressiveMedia(payload: {
    media_kind: "gif" | "sticker";
    media_url?: string | null;
    sticker_id?: string | null;
    body: string;
  }) {
    if (fileBusy || recording || editingMsg) return;
    const replyTargetId = replyTo?.id ?? null;
    setReplyTo(null);
    setEmojiOpen(false);
    void send(payload.body, newId(), null, null, replyTargetId, {
      media_kind: payload.media_kind,
      media_url: payload.media_url ?? null,
      sticker_id: payload.sticker_id ?? null,
    });
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (fileBusy || recording) return;

    if (editingMsg) {
      const trimmed = draft.trim();
      if (!trimmed) return;
      const target = editingMsg;
      setEditingMsg(null);
      setDraft("");
      const { data, error } = await browserApi().chat.edit(
        target.id,
        trimmed.slice(0, 5000),
      );
      if (error || !data) {
        setComposerError("Couldn’t save your edit. Please try again.");
        setEditingMsg(target);
        setDraft(trimmed);
        return;
      }
      setMessages((list) => mergeChatMessages(list, [data as ThreadMessage]));
      return;
    }

    const body =
      draft.trim() ||
      stagedFile?.file.name ||
      (stagedFilm ? `Shared ${stagedFilm.title}` : "");
    if (!body) return;

    setComposerError("");
    let attachmentId: string | null = null;
    if (stagedFile) {
      setFileBusy(true);
      setUploadPct(0);
      const ctrl = new AbortController();
      uploadAbortRef.current = ctrl;
      try {
        const uploaded = await uploadChatFileWeb(
          conversationId,
          stagedFile.file,
          setUploadPct,
          ctrl.signal,
        );
        attachmentId = uploaded.id;
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setComposerError(
            err instanceof Error ? err.message : "Couldn’t send this file.",
          );
        }
        setFileBusy(false);
        uploadAbortRef.current = null;
        return;
      }
      setFileBusy(false);
      uploadAbortRef.current = null;
    }

    const chosenFilm = stagedFilm;
    if (chosenFilm) {
      setFilmMap((curr) => ({ ...curr, [chosenFilm.id]: chosenFilm }));
    }
    const replyTargetId = replyTo?.id ?? null;

    setDraft("");
    if (stagedFile?.previewUrl) URL.revokeObjectURL(stagedFile.previewUrl);
    setStagedFile(null);
    setUploadPct(0);
    setStagedFilm(null);
    setReplyTo(null);
    setEmojiOpen(false);

    void send(
      body.slice(0, 5000),
      newId(),
      attachmentId,
      chosenFilm?.id ?? null,
      replyTargetId,
    );
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") {
      if (editingMsg) {
        setEditingMsg(null);
        setDraft("");
      } else if (replyTo) {
        setReplyTo(null);
      }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    setReactionPickerId(null);
    const existing = reactions.some(
      (r) => r.message_id === messageId && r.user_id === me && r.emoji === emoji,
    );
    if (existing) {
      setReactions((prev) =>
        prev.filter(
          (r) =>
            !(
              r.message_id === messageId &&
              r.user_id === me &&
              r.emoji === emoji
            ),
        ),
      );
      await browserApi().chat.reactions.remove(messageId, emoji);
    } else {
      const optimistic: ChatReactionRow = {
        message_id: messageId,
        user_id: me,
        emoji,
      };
      setReactions((prev) => [...prev, optimistic]);
      await browserApi().chat.reactions.add(messageId, emoji);
    }
  }

  async function confirmUnsend(messageId: string) {
    setConfirmDeleteId(null);
    const { data, error } = await browserApi().chat.remove(messageId);
    if (error || !data) {
      setComposerError("Couldn’t unsend this message.");
      return;
    }
    setMessages((list) => mergeChatMessages(list, [data as ThreadMessage]));
    setReactions((prev) => prev.filter((r) => r.message_id !== messageId));
  }

  async function reportTarget(messageId?: string) {
    if (safetyBusy) return;
    setSafetyBusy(true);
    setSafetyMsg("");
    try {
      const api = browserApi();
      if (!messageId && !other) return;
      const { error } = await api.supabase.from("content_reports").insert(
        messageId
          ? {
              reporter_id: me,
              message_id: messageId,
              reason: "Reported from direct chat",
            }
          : {
              reporter_id: me,
              profile_id: other!.id,
              reason: "Reported from direct chat",
            },
      );
      if (error) throw error;
      setSafetyMsg("Report submitted. Thank you for keeping Arcenray safe.");
      setMoreOpen(false);
    } catch {
      setSafetyMsg("Couldn’t submit report right now.");
    } finally {
      setSafetyBusy(false);
    }
  }

  async function blockPeer() {
    if (!other || safetyBusy) return;
    setSafetyBusy(true);
    setSafetyMsg("");
    try {
      const { error } = await browserApi()
        .supabase.from("user_blocks")
        .insert({ blocker_id: me, blocked_id: other.id });
      if (error) throw error;
      setMoreOpen(false);
      router.push("/chats");
      router.refresh();
    } catch {
      setSafetyMsg("Couldn’t block this person right now.");
    } finally {
      setSafetyBusy(false);
    }
  }

  function onDropFile(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) stageLocalFile(dropped);
  }

  const subtitle = peerTyping
    ? "typing…"
    : peerOnline
      ? "Active now"
      : [
          other?.roles.map(personRole).filter(Boolean)[0],
          other?.location_city,
        ]
          .filter(Boolean)
          .join(" · ") || (live === "offline" ? "Reconnecting…" : "");

  return (
    <section
      className={styles.thread}
      aria-label={`Conversation with ${name}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={onDropFile}
    >
      {dragOver ? (
        <div className={styles.dropOverlay}>
          <div className={styles.dropCard}>
            <IconPaperclip size={26} />
            <strong>Drop file to attach</strong>
            <span>Images, audio, PDFs up to 20 MB</span>
          </div>
        </div>
      ) : null}

      <header className={styles.threadHead}>
        <Link href="/chats" className={styles.back} aria-label="Back to chats">
          <IconBack size={22} />
        </Link>
        <span className={styles.avatarWrap}>
          <Avatar picKey={other?.profile_pic_key} name={name} size={42} />
          {peerOnline ? <span className={styles.onlineDot} /> : null}
        </span>
        <span className={styles.threadWho}>
          <span className={styles.threadName}>{name}</span>
          <span
            className={styles.threadRole}
            data-typing={peerTyping ? "true" : undefined}
            data-online={!peerTyping && peerOnline ? "true" : undefined}
          >
            {subtitle}
          </span>
        </span>

        <div className={styles.headActions}>
          <button
            type="button"
            className={styles.iconCircle}
            onClick={() => {
              setSearchOpen((v) => !v);
              setSearchQuery("");
            }}
            aria-label="Search in conversation"
            aria-pressed={searchOpen}
          >
            <IconSearch size={16} />
          </button>
          {other ? (
            <Link
              href={`/u/${other.handle}`}
              className={`pill ${styles.viewProfile}`}
            >
              View profile
            </Link>
          ) : null}
          <div style={{ position: "relative" }}>
            <button
              type="button"
              className={styles.iconCircle}
              onClick={() => {
                setMoreOpen((v) => !v);
                setSafetyMsg("");
              }}
              aria-label="Conversation options"
              aria-expanded={moreOpen}
            >
              <IconMore size={16} />
            </button>
            {moreOpen ? (
              <div className={styles.moreMenu} role="menu">
                {other ? (
                  <Link
                    href={`/u/${other.handle}`}
                    className={styles.moreItem}
                    onClick={() => setMoreOpen(false)}
                  >
                    View profile
                  </Link>
                ) : null}
                <button
                  type="button"
                  className={styles.moreItem}
                  disabled={safetyBusy}
                  onClick={() => void reportTarget()}
                >
                  Report conversation
                </button>
                {other ? (
                  <button
                    type="button"
                    className={`${styles.moreItem} ${styles.moreDanger}`}
                    disabled={safetyBusy}
                    onClick={() => void blockPeer()}
                  >
                    Block {first}
                  </button>
                ) : null}
                {safetyMsg ? (
                  <p className={styles.moreNote}>{safetyMsg}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {searchOpen ? (
        <div className={styles.threadSearch}>
          <IconSearch size={15} />
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchIndex(0);
            }}
            placeholder="Search messages…"
            aria-label="Search messages in this conversation"
          />
          {searchQuery.trim() ? (
            <span className={styles.searchCount}>
              {searchMatches.length === 0
                ? "0"
                : `${(searchIndex % searchMatches.length) + 1}/${searchMatches.length}`}
            </span>
          ) : null}
          {searchMatches.length > 1 ? (
            <>
              <button
                type="button"
                className={styles.searchNavBtn}
                onClick={() =>
                  setSearchIndex(
                    (i) => (i - 1 + searchMatches.length) % searchMatches.length,
                  )
                }
              >
                Prev
              </button>
              <button
                type="button"
                className={styles.searchNavBtn}
                onClick={() =>
                  setSearchIndex((i) => (i + 1) % searchMatches.length)
                }
              >
                Next
              </button>
            </>
          ) : null}
          <button
            type="button"
            className={styles.searchNavBtn}
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            aria-label="Close search"
          >
            <IconClose size={14} />
          </button>
        </div>
      ) : null}

      <div className={styles.feedWrap}>
        <div
          ref={scroller}
          className={styles.messages}
          aria-live="polite"
          onScroll={() => {
            const el = scroller.current;
            if (!el) return;
            const atBottom =
              el.scrollHeight - el.scrollTop - el.clientHeight < 110;
            nearBottom.current = atBottom;
            setShowJumpDown(!atBottom);
            if (atBottom) setUnreadBelow(0);
          }}
        >
          {hasOlder || historyError ? (
            <button
              type="button"
              className={`pill ${styles.loadOlder}`}
              disabled={historyBusy}
              onClick={() => void loadOlder()}
            >
              {historyBusy
                ? "Loading older messages…"
                : historyError
                  ? "Retry loading messages"
                  : "Load older messages"}
            </button>
          ) : null}
          {historyError ? (
            <p className="field-error" role="alert">
              Older messages didn&apos;t load. New ones will still appear.
            </p>
          ) : null}

          {messages.length === 0 ? (
            <div className={styles.start}>
              <Avatar picKey={other?.profile_pic_key} name={name} size={72} />
              <p>
                This is the start of your conversation with {first}. Say what
                you liked about their work, or pitch a collaboration.
              </p>
            </div>
          ) : null}

          {messages.map((m, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : undefined;
            const next =
              idx < messages.length - 1 ? messages[idx + 1] : undefined;
            const showDate =
              !prev || !isSameCalendarDay(prev.created_at, m.created_at);
            const groupedWithPrev = shouldGroupWithPrevious(prev, m);
            const groupedWithNext = next
              ? shouldGroupWithPrevious(m, next)
              : false;

            const mine = m.sender_id === me;
            const deleted = Boolean(m.deleted_at);
            const film = m.film_id ? filmMap[m.film_id] : undefined;
            const quoted = m.reply_to_id
              ? messageById.get(m.reply_to_id)
              : undefined;
            const msgReactions = reactionsByMessage.get(m.id) ?? [];
            const seen = isReadByPeer(m, peerLastReadAt, me);
            const highlighted =
              flashId === m.id || activeSearchId === m.id;
            const segments = deleted ? [] : parseMessageSegments(m.body);

            return (
              <div key={`${m.sender_id}:${m.client_id || m.id}`}>
                {showDate ? (
                  <div className={styles.dateDivider}>
                    <span>{formatDateDivider(m.created_at)}</span>
                  </div>
                ) : null}

                <div
                  id={`msg-${m.id}`}
                  className={styles.msgRow}
                  data-mine={mine ? "true" : undefined}
                  data-grouped={groupedWithPrev ? "true" : undefined}
                  data-flash={highlighted ? "true" : undefined}
                >
                  {!mine ? (
                    <span className={styles.peerGutter}>
                      {!groupedWithNext ? (
                        <Avatar
                          picKey={other?.profile_pic_key}
                          name={name}
                          size={28}
                        />
                      ) : null}
                    </span>
                  ) : null}

                  <div
                    className={styles.msgCol}
                    data-mine={mine ? "true" : undefined}
                  >
                    <div
                      className={styles.bubbleRow}
                      data-mine={mine ? "true" : undefined}
                    >
                      {!deleted && !m.status ? (
                        <div
                          className={styles.msgActions}
                          data-mine={mine ? "true" : undefined}
                        >
                          {CHAT_QUICK_REACTIONS.slice(0, 4).map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className={styles.actionBtn}
                              aria-label={`React with ${emoji}`}
                              onClick={() => void toggleReaction(m.id, emoji)}
                            >
                              {emoji}
                            </button>
                          ))}
                          <button
                            type="button"
                            className={styles.actionBtn}
                            aria-label="More reactions"
                            onClick={() =>
                              setReactionPickerId((curr) =>
                                curr === m.id ? null : m.id,
                              )
                            }
                          >
                            <IconSmile size={14} />
                          </button>
                          <button
                            type="button"
                            className={styles.actionBtn}
                            aria-label="Reply"
                            onClick={() => {
                              setEditingMsg(null);
                              setReplyTo(m);
                              textareaRef.current?.focus();
                            }}
                          >
                            <IconReply size={14} />
                          </button>
                          <button
                            type="button"
                            className={styles.actionBtn}
                            aria-label="Copy message"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(m.body)
                                .then(() => {
                                  setCopiedId(m.id);
                                  setTimeout(
                                    () =>
                                      setCopiedId((c) =>
                                        c === m.id ? null : c,
                                      ),
                                    1400,
                                  );
                                });
                            }}
                          >
                            {copiedId === m.id ? (
                              <IconCheck size={14} />
                            ) : (
                              <IconCopy size={14} />
                            )}
                          </button>
                          {mine ? (
                            <>
                              {!m.media_kind ? (
                                <button
                                  type="button"
                                  className={styles.actionBtn}
                                  aria-label="Edit message"
                                  onClick={() => {
                                    setReplyTo(null);
                                    setEditingMsg(m);
                                    setDraft(m.body);
                                    textareaRef.current?.focus();
                                  }}
                                >
                                  <IconEdit size={14} />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className={styles.actionBtn}
                                aria-label="Unsend message"
                                onClick={() => setConfirmDeleteId(m.id)}
                              >
                                <IconTrash size={14} />
                              </button>
                            </>
                          ) : null}
                        </div>
                      ) : null}

                      {reactionPickerId === m.id ? (
                        <div style={{ position: "relative" }}>
                          <EmojiPicker
                            onSelect={(emoji) => void toggleReaction(m.id, emoji)}
                            onClose={() => setReactionPickerId(null)}
                          />
                        </div>
                      ) : null}

                      {(() => {
                        const jumboCount =
                          !deleted &&
                          !m.media_kind &&
                          !m.attachment_id &&
                          !m.film_id &&
                          !quoted
                            ? countStandaloneEmojis(m.body)
                            : 0;
                        const isGif =
                          !deleted &&
                          m.media_kind === "gif" &&
                          isAllowedExpressiveMediaUrl(m.media_url);
                        const builtInSticker =
                          !deleted && m.media_kind === "sticker"
                            ? getArcenraySticker(m.sticker_id)
                            : null;
                        const isRemoteSticker =
                          !deleted &&
                          m.media_kind === "sticker" &&
                          !builtInSticker &&
                          isAllowedExpressiveMediaUrl(m.media_url);
                        const isExpressiveBubble =
                          jumboCount > 0 ||
                          isGif ||
                          Boolean(builtInSticker) ||
                          isRemoteSticker;

                        return (
                      <div
                        className={styles.bubble}
                        data-mine={mine ? "true" : undefined}
                        data-deleted={deleted ? "true" : undefined}
                        data-expressive={isExpressiveBubble ? "true" : undefined}
                        data-grouped-prev={groupedWithPrev ? "true" : undefined}
                        data-grouped-next={groupedWithNext ? "true" : undefined}
                      >
                        {quoted && !deleted ? (
                          <button
                            type="button"
                            className={styles.quoteBlock}
                            data-mine={mine ? "true" : undefined}
                            onClick={() => scrollToMessage(quoted.id)}
                          >
                            <span className={styles.quoteAuthor}>
                              {quoted.sender_id === me ? "You" : first}
                            </span>
                            <span className={styles.quoteText}>
                              {quoted.deleted_at
                                ? "Message deleted"
                                : quoted.media_kind === "gif"
                                  ? "🎞️ GIF"
                                  : quoted.media_kind === "sticker"
                                    ? `✨ ${getArcenraySticker(quoted.sticker_id)?.label || "Sticker"}`
                                    : quoted.body}
                            </span>
                          </button>
                        ) : null}

                        {deleted ? (
                          <span className={styles.deletedText}>
                            Message deleted
                          </span>
                        ) : isGif && m.media_url ? (
                          <button
                            type="button"
                            className={styles.gifBtn}
                            aria-label="View GIF"
                            onClick={() =>
                              setGifLightbox({
                                url: m.media_url!,
                                title: m.body || "GIF",
                              })
                            }
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.media_url}
                              alt={m.body || "GIF"}
                              className={styles.gifImg}
                            />
                            <span className={styles.gifCornerBadge}>GIF</span>
                          </button>
                        ) : builtInSticker ? (
                          <ArcenraySticker id={builtInSticker.id} size={136} />
                        ) : isRemoteSticker && m.media_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.media_url}
                            alt={m.body || "Sticker"}
                            className={styles.animatedStickerImg}
                          />
                        ) : jumboCount > 0 ? (
                          <div
                            className={styles.jumboEmoji}
                            style={{ fontSize: jumboCount === 1 ? 42 : 34 }}
                          >
                            {m.body.trim()}
                          </div>
                        ) : (
                          <div className={styles.bodyText}>
                            {segments.map((seg, sIdx) =>
                              seg.type === "link" ? (
                                <a
                                  key={sIdx}
                                  href={seg.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={styles.inlineLink}
                                >
                                  {seg.value}
                                </a>
                              ) : (
                                <span key={sIdx}>{seg.value}</span>
                              ),
                            )}
                          </div>
                        )}

                        {!deleted && m.attachment_id ? (
                          <ChatAttachment id={m.attachment_id} mine={mine} />
                        ) : null}

                        {!deleted && film ? (
                          <Link
                            href={`/films/${film.id}`}
                            className={styles.filmCard}
                          >
                            <span className={styles.filmArt}>
                              <Poster
                                posterKey={film.poster_key}
                                title={film.title}
                                sizes="320px"
                              />
                              <span
                                className={`${styles.filmPlay} glass`}
                                aria-hidden="true"
                              >
                                <IconPlay size={16} />
                              </span>
                            </span>
                            <span className={styles.filmText}>
                              <span className={styles.filmTitle}>
                                {film.title}
                              </span>
                              <span className={styles.filmMeta}>
                                {[
                                  film.genres[0],
                                  formatDuration(film.duration_seconds),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </span>
                          </Link>
                        ) : null}

                        <div
                          className={styles.msgMeta}
                          data-mine={mine ? "true" : undefined}
                        >
                          <span>{formatMessageTime(m.created_at)}</span>
                          {m.edited_at && !deleted ? (
                            <span>· edited</span>
                          ) : null}
                          {mine && !m.status && !deleted ? (
                            <span
                              className={styles.receipt}
                              data-seen={seen ? "true" : undefined}
                              title={seen ? "Seen" : "Sent"}
                            >
                              {seen ? (
                                <IconCheckDouble size={14} />
                              ) : (
                                <IconCheck size={13} />
                              )}
                            </span>
                          ) : null}
                        </div>
                      </div>
                        );
                      })()}
                    </div>

                    {confirmDeleteId === m.id ? (
                      <div className={styles.confirmRow}>
                        <span>Unsend this message?</span>
                        <button
                          type="button"
                          className={styles.confirmDanger}
                          onClick={() => void confirmUnsend(m.id)}
                        >
                          Unsend
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : null}

                    {msgReactions.length > 0 ? (
                      <div
                        className={styles.reactionsRow}
                        data-mine={mine ? "true" : undefined}
                      >
                        {msgReactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            className={styles.reactionChip}
                            data-active={r.mine ? "true" : undefined}
                            onClick={() => void toggleReaction(m.id, r.emoji)}
                            aria-pressed={r.mine}
                          >
                            <span>{r.emoji}</span>
                            {r.count > 1 ? <span>{r.count}</span> : null}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {m.status === "sending" ? (
                      <span className={styles.msgState}>Sending…</span>
                    ) : null}
                    {m.status === "failed" ? (
                      <span className={styles.msgState} data-failed="true">
                        Not sent ·{" "}
                        <button
                          type="button"
                          onClick={() =>
                            void send(
                              m.body,
                              m.client_id,
                              m.attachment_id ?? null,
                              m.film_id ?? null,
                              m.reply_to_id ?? null,
                            )
                          }
                        >
                          Retry
                        </button>
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}

          {peerTyping ? (
            <div className={styles.msgRow}>
              <span className={styles.peerGutter}>
                <Avatar picKey={other?.profile_pic_key} name={name} size={28} />
              </span>
              <div className={styles.typingBubble} aria-label={`${first} is typing`}>
                <span />
                <span />
                <span />
              </div>
            </div>
          ) : null}
        </div>

        {showJumpDown ? (
          <button
            type="button"
            className={styles.jumpDown}
            onClick={() => {
              nearBottom.current = true;
              setShowJumpDown(false);
              setUnreadBelow(0);
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: "smooth",
              });
            }}
            aria-label="Scroll to latest messages"
          >
            <IconArrowDown size={16} />
            {unreadBelow > 0 ? (
              <span className={styles.jumpBadge}>{unreadBelow}</span>
            ) : null}
          </button>
        ) : null}
      </div>

      {/* Composer */}
      <div className={styles.composerWrap}>
        {composerError ? (
          <p className={styles.composerError} role="alert">
            {composerError}
          </p>
        ) : null}

        {replyTo ? (
          <div className={styles.contextStrip}>
            <div className={styles.contextBar} />
            <div className={styles.contextBody}>
              <span className={styles.contextLabel}>
                Replying to {replyTo.sender_id === me ? "yourself" : first}
              </span>
              <span className={styles.contextText}>{replyTo.body}</span>
            </div>
            <button
              type="button"
              className={styles.contextClose}
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
            >
              <IconClose size={14} />
            </button>
          </div>
        ) : null}

        {editingMsg ? (
          <div className={styles.contextStrip}>
            <div className={styles.contextBar} />
            <div className={styles.contextBody}>
              <span className={styles.contextLabel}>Editing message</span>
              <span className={styles.contextText}>{editingMsg.body}</span>
            </div>
            <button
              type="button"
              className={styles.contextClose}
              onClick={() => {
                setEditingMsg(null);
                setDraft("");
              }}
              aria-label="Cancel edit"
            >
              <IconClose size={14} />
            </button>
          </div>
        ) : null}

        {stagedFile ? (
          <div className={styles.stagedStrip}>
            {stagedFile.isImage && stagedFile.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={stagedFile.previewUrl}
                alt={stagedFile.file.name}
                className={styles.stagedThumb}
              />
            ) : (
              <span className={styles.stagedIcon}>
                {stagedFile.isAudio ? (
                  <IconMic size={16} />
                ) : (
                  <IconFile size={16} />
                )}
              </span>
            )}
            <div className={styles.contextBody}>
              <span className={styles.contextLabel}>
                {stagedFile.file.name}
              </span>
              <span className={styles.contextText}>
                {fileBusy
                  ? `Uploading… ${uploadPct}%`
                  : formatFileSize(stagedFile.file.size)}
              </span>
              {fileBusy ? (
                <span className={styles.progressTrack}>
                  <span
                    className={styles.progressFill}
                    style={{ width: `${uploadPct}%` }}
                  />
                </span>
              ) : null}
            </div>
            <button
              type="button"
              className={styles.contextClose}
              onClick={clearStagedFile}
              aria-label={fileBusy ? "Cancel upload" : "Remove attachment"}
            >
              <IconClose size={14} />
            </button>
          </div>
        ) : null}

        {stagedFilm ? (
          <div className={styles.stagedStrip}>
            <span className={styles.stagedIcon}>
              <IconFilm size={16} />
            </span>
            <div className={styles.contextBody}>
              <span className={styles.contextLabel}>{stagedFilm.title}</span>
              <span className={styles.contextText}>
                {[
                  stagedFilm.genres[0],
                  formatDuration(stagedFilm.duration_seconds),
                ]
                  .filter(Boolean)
                  .join(" · ") || "Film attachment"}
              </span>
            </div>
            <button
              type="button"
              className={styles.contextClose}
              onClick={() => setStagedFilm(null)}
              aria-label="Remove film"
            >
              <IconClose size={14} />
            </button>
          </div>
        ) : null}

        <form className={styles.composer} onSubmit={(e) => void submit(e)}>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            aria-label="Attach file, image or audio"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) stageLocalFile(f);
              e.target.value = "";
            }}
          />

          {recording ? (
            <VoiceRecorderBar
              onCaptured={(file, previewUrl) => {
                setRecording(false);
                setStagedFile({
                  file,
                  previewUrl,
                  isImage: false,
                  isAudio: true,
                });
              }}
              onCancel={() => setRecording(false)}
              onError={(msg) => setComposerError(msg)}
            />
          ) : (
            <>
              {!editingMsg ? (
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    className={styles.composerBtn}
                    disabled={fileBusy}
                    aria-label="Attach media or film"
                    aria-expanded={attachOpen}
                    onClick={() => {
                      setEmojiOpen(false);
                      setAttachOpen((v) => !v);
                    }}
                  >
                    <IconPaperclip size={18} />
                  </button>
                  {attachOpen ? (
                    <div className={styles.attachMenu} role="menu">
                      <button
                        type="button"
                        className={styles.attachItem}
                        onClick={() => {
                          setAttachOpen(false);
                          fileInputRef.current?.click();
                        }}
                      >
                        <IconFile size={16} />
                        <span>Photo, audio, or file</span>
                      </button>
                      <button
                        type="button"
                        className={styles.attachItem}
                        onClick={() => {
                          setAttachOpen(false);
                          setFilmPickerOpen(true);
                        }}
                      >
                        <IconFilm size={16} />
                        <span>Share an Arcenray film</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className={styles.inputBox}>
                <label htmlFor="chat-draft" className="visually-hidden">
                  Message {first}
                </label>
                <textarea
                  ref={textareaRef}
                  id="chat-draft"
                  rows={1}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (!editingMsg && e.target.value.trim()) emitTyping();
                  }}
                  onKeyDown={onKey}
                  onPaste={(e) => {
                    const img = Array.from(e.clipboardData.files).find((f) =>
                      f.type.startsWith("image/"),
                    );
                    if (img && !editingMsg) {
                      e.preventDefault();
                      stageLocalFile(img);
                    }
                  }}
                  placeholder={
                    editingMsg ? "Edit your message…" : `Message ${first}`
                  }
                  maxLength={5000}
                  className={styles.draft}
                />

                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    className={styles.inlineIconBtn}
                    onClick={() => {
                      setAttachOpen(false);
                      setEmojiOpen((v) => !v);
                    }}
                    aria-label="Insert emoji"
                    aria-expanded={emojiOpen}
                  >
                    <IconSmile size={18} />
                  </button>
                  {emojiOpen ? (
                    <ExpressivePicker
                      mode="composer"
                      onSelectEmoji={(emoji) =>
                        setDraft((t) => (t + emoji).slice(0, 5000))
                      }
                      onSelectGif={(gif: GifSearchItem) =>
                        sendExpressiveMedia({
                          media_kind: "gif",
                          media_url: gif.url,
                          body: gif.title || "Sent a GIF",
                        })
                      }
                      onSelectSticker={(sticker) =>
                        sendExpressiveMedia({
                          media_kind: "sticker",
                          sticker_id: sticker.stickerId ?? null,
                          media_url: sticker.mediaUrl ?? null,
                          body: sticker.label || "Sticker",
                        })
                      }
                      onClose={() => setEmojiOpen(false)}
                    />
                  ) : null}
                </div>
              </div>

              {!editingMsg &&
              !draft.trim() &&
              !stagedFile &&
              !stagedFilm ? (
                <button
                  type="button"
                  className={styles.composerBtn}
                  disabled={fileBusy}
                  onClick={() => {
                    setAttachOpen(false);
                    setEmojiOpen(false);
                    setRecording(true);
                  }}
                  aria-label="Record voice note"
                >
                  <IconMic size={18} />
                </button>
              ) : (
                <button
                  type="submit"
                  className={styles.send}
                  data-ready={
                    !fileBusy &&
                    Boolean(draft.trim() || stagedFile || stagedFilm)
                      ? "true"
                      : undefined
                  }
                  disabled={
                    fileBusy ||
                    (!draft.trim() && !stagedFile && !stagedFilm)
                  }
                  aria-label={editingMsg ? "Save edit" : "Send message"}
                >
                  {editingMsg ? (
                    <IconCheck size={18} />
                  ) : (
                    <IconSend size={17} />
                  )}
                </button>
              )}
            </>
          )}
        </form>
      </div>

      {filmPickerOpen ? (
        <FilmPickerModal
          onSelect={(f) => {
            setStagedFilm(f);
            setFilmPickerOpen(false);
          }}
          onClose={() => setFilmPickerOpen(false)}
        />
      ) : null}

      {gifLightbox ? (
        <div
          role="dialog"
          aria-label="GIF preview"
          className={styles.gifLightboxBackdrop}
          onClick={() => setGifLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={gifLightbox.url}
            alt={gifLightbox.title}
            className={styles.gifLightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className={styles.btnGhost}
            onClick={() => setGifLightbox(null)}
          >
            Close
          </button>
        </div>
      ) : null}
    </section>
  );
}
