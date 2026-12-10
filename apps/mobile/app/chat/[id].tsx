import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import {
  chatChannelName,
  countStandaloneEmojis,
  formatAudioDuration,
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
  uuidSchema,
  type ChatReactionRow,
  type Database,
  type GifSearchItem,
} from "@repo/shared";
import { Gate, useSession } from "../../src/session";
import { useChatActivityActions } from "../../src/chat-activity";
import { Avatar, Poster } from "../../src/visuals";
import {
  IconArrowDown,
  IconCheck,
  IconCheckDouble,
  IconChevronLeft,
  IconClose,
  IconFile,
  IconFilm,
  IconImage,
  IconMic,
  IconMore,
  IconPlay,
  IconPlus,
  IconSearch,
  IconSend,
  IconSmile,
  IconStop,
  IconTrash,
} from "../../src/icons";
import {
  Button,
  Busy,
  IconButton,
  Muted,
  Notice,
  haptic,
} from "../../src/ui";
import { colors, fonts, radius } from "../../src/theme";
import {
  chatCursorAfter,
  chatFileLimit,
  chatFileType,
} from "../../src/chat-state";
import { ArcenraySticker } from "../../src/arcenray-sticker";
import {
  ChatAttachment,
  uploadChatFile,
  type SelectedChatFile,
} from "../../src/chat-attachment";
import {
  ExpressivePickerSheet,
  FilmPickerModal,
  ImageLightboxModal,
  MessageActionSheet,
  type PickedFilmMobile,
} from "../../src/chat-modals";

type Message = Database["public"]["Tables"]["messages"]["Row"];
type Local = Message & { delivery?: "sending" | "failed" };

type FilmCardData = {
  id: string;
  title: string;
  poster_key: string | null;
  duration_seconds: number | null;
  genres: string[];
};

function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me } = useSession();
  const meId = me!.id;
  const { markConversationRead } = useChatActivityActions();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<Local[]>([]);
  const [replyTargets, setReplyTargets] = useState<Record<string, Message>>({});
  const [reactions, setReactions] = useState<ChatReactionRow[]>([]);
  const [filmMap, setFilmMap] = useState<Record<string, FilmCardData>>({});
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null);

  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);

  const [selected, setSelected] = useState<SelectedChatFile | null>(null);
  const [stagedFilm, setStagedFilm] = useState<PickedFilmMobile | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [filmPickerOpen, setFilmPickerOpen] = useState(false);
  const [activeAudio, setActiveAudio] = useState<string | null>(null);

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [actionMsg, setActionMsg] = useState<Local | null>(null);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);
  const [gifLightbox, setGifLightbox] = useState<{
    url: string;
    title: string;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showJumpDown, setShowJumpDown] = useState(false);

  const [other, setOther] = useState<{
    id: string;
    full_name: string;
    handle: string;
    profile_pic_key: string | null;
    roles: string[];
    location_city: string | null;
  } | null>(null);
  const [recordBusy, setRecordBusy] = useState(false);

  const list = useRef<FlatList<Local>>(null);
  const nearBottom = useRef(true);
  const readAt = useRef("");
  const watermark = useRef<Message | null>(null);
  const catchingUp = useRef(false);
  const sending = useRef(new Set<string>());
  const upload = useRef<AbortController | null>(null);
  const current = useRef(true);
  const focused = useRef(true);
  const submitting = useRef(false);
  const oldest = useRef<Message | null>(null);
  const channelRef = useRef<ReturnType<
    NonNullable<typeof api>["supabase"]["channel"]
  > | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder, 250);
  const recordingNow = useRef(false);
  const recordingTransition = useRef(false);

  const messageById = useMemo(() => {
    const map = new Map<string, Message>();
    for (const [k, v] of Object.entries(replyTargets)) map.set(k, v);
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages, replyTargets]);

  const reactionsByMessage = useMemo(
    () => groupReactions(reactions, meId),
    [reactions, meId],
  );

  const fetchFilmsForRows = useCallback(
    async (rows: Message[]) => {
      const fIds = [
        ...new Set(
          rows.map((r) => r.film_id).filter((x): x is string => Boolean(x)),
        ),
      ];
      if (!fIds.length || !api) return;
      const { data } = await api.supabase
        .from("films")
        .select("id,title,poster_key,duration_seconds,genres")
        .in("id", fIds);
      if (data?.length && current.current) {
        setFilmMap((prev) => ({
          ...prev,
          ...Object.fromEntries(data.map((f) => [f.id, f])),
        }));
      }
    },
    [api],
  );

  const markRead = useCallback(
    async (rows: Message[]) => {
      if (
        !focused.current ||
        AppState.currentState !== "active" ||
        !nearBottom.current
      )
        return;
      const last = rows.filter((row) => !("delivery" in row)).at(-1);
      if (!last || readAt.current >= last.created_at) return;
      try {
        const result = await api!.supabase
          .from("conversation_participants")
          .update({ last_read_at: last.created_at })
          .eq("conversation_id", id)
          .eq("user_id", meId);
        if (!result.error) {
          readAt.current = last.created_at;
          markConversationRead(id, last.created_at);
        }
      } catch {
        /* Reconnect will retry the read receipt. */
      }
    },
    [api, id, meId, markConversationRead],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      uuidSchema.parse(id);
      const participants = await api!.supabase
        .from("conversation_participants")
        .select("user_id,last_read_at")
        .eq("conversation_id", id);
      if (
        participants.error ||
        !participants.data?.some((p) => p.user_id === meId)
      ) {
        throw new Error("Conversation unavailable.");
      }
      const peerPart = participants.data.find((p) => p.user_id !== meId);
      if (peerPart) setPeerLastReadAt(peerPart.last_read_at);

      if (peerPart?.user_id) {
        const peer = await api!.supabase
          .from("profiles")
          .select("id,full_name,handle,profile_pic_key,roles,location_city")
          .eq("id", peerPart.user_id)
          .maybeSingle();
        if (!peer.error && peer.data) setOther(peer.data);
      }

      const reply = await api!.supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(51);
      if (reply.error) {
        throw new Error("Couldn’t load this conversation. Try again.");
      }
      if (!current.current) return;
      const rows = reply.data.slice(0, 50).reverse();
      setMessages((previous) => mergeChatMessages(previous, rows));
      watermark.current = rows.at(-1) ?? null;
      oldest.current = rows[0] ?? null;
      setHasOlder(reply.data.length > 50);

      // Load linked films, missing reply targets, and reactions in parallel
      const loadedIds = new Set(rows.map((r) => r.id));
      const missingReplies = [
        ...new Set(
          rows
            .map((r) => r.reply_to_id)
            .filter((rid): rid is string => Boolean(rid) && !loadedIds.has(rid!)),
        ),
      ];
      const msgIds = rows.map((r) => r.id);

      const [, replyRes, reactRes] = await Promise.all([
        fetchFilmsForRows(rows),
        missingReplies.length
          ? api!.supabase
              .from("messages")
              .select("*")
              .eq("conversation_id", id)
              .in("id", missingReplies)
          : Promise.resolve({ data: [], error: null }),
        msgIds.length
          ? api!.chat.reactions.list(msgIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!current.current) return;
      if (!replyRes.error && replyRes.data?.length) {
        setReplyTargets(
          Object.fromEntries(replyRes.data.map((m) => [m.id, m])),
        );
      }
      if (!reactRes.error && reactRes.data) {
        setReactions(reactRes.data as ChatReactionRow[]);
      }

      setReady(true);
      void markRead(rows);
    } catch (cause) {
      if (current.current) {
        setError(
          cause instanceof Error ? cause.message : "Couldn’t load messages.",
        );
      }
    }
  }, [api, id, meId, markRead, fetchFilmsForRows]);

  const catchUp = useCallback(async () => {
    if (!ready || catchingUp.current || AppState.currentState !== "active")
      return;
    catchingUp.current = true;
    try {
      for (let page = 0; page < 20 && current.current; page++) {
        let query = api!.supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", id)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .limit(100);
        if (watermark.current) {
          query = query.or(chatCursorAfter(watermark.current));
        }
        const reply = await query;
        if (reply.error) break;
        if (!current.current) return;
        const rows = reply.data;
        setMessages((previous) => mergeChatMessages(previous, rows));
        if (rows.length) {
          watermark.current = rows.at(-1)!;
          void fetchFilmsForRows(rows);
        }
        void markRead(rows);
        if (rows.length < 100) break;
      }
    } catch {
      // Native connectivity changes can reject before response.
    } finally {
      catchingUp.current = false;
    }
  }, [api, id, ready, markRead, fetchFilmsForRows]);

  useEffect(() => {
    current.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      current.current = false;
      upload.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    if (!ready) return;
    const channel = api!.supabase
      .channel(chatChannelName(id), {
        config: { presence: { key: meId } },
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const row = payload.new as Message;
          setMessages((previous) => mergeChatMessages(previous, [row]));
          if (row.sender_id !== meId) setPeerTyping(false);
          if (row.film_id) void fetchFilmsForRows([row]);
          void markRead([row]);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const row = payload.new as Message;
          setMessages((previous) => mergeChatMessages(previous, [row]));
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
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const row = payload.new as { user_id: string; last_read_at: string };
          if (row.user_id !== meId) setPeerLastReadAt(row.last_read_at);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "message_reactions",
        },
        (payload) => {
          const row = payload.new as ChatReactionRow;
          setReactions((prev) =>
            prev.some(
              (r) =>
                r.message_id === row.message_id &&
                r.user_id === row.user_id &&
                r.emoji === row.emoji,
            )
              ? prev
              : [...prev, row],
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "message_reactions",
        },
        (payload) => {
          const row = payload.old as Partial<ChatReactionRow>;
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
        if (!sender || sender === meId) return;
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
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") {
          void catchUp();
          void channel.track({ online_at: new Date().toISOString() });
        }
      });

    channelRef.current = channel;
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") void catchUp();
      else upload.current?.abort();
    });
    const timer = setInterval(() => void catchUp(), 15_000);
    return () => {
      channelRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      foreground.remove();
      clearInterval(timer);
      void api!.supabase.removeChannel(channel);
    };
  }, [api, id, meId, other, ready, catchUp, markRead, fetchFilmsForRows]);

  const stopRecording = useCallback(
    async (discard = false) => {
      if (!recordingNow.current || recordingTransition.current) return;
      recordingTransition.current = true;
      setRecordBusy(true);
      try {
        await recorder.stop();
        recordingNow.current = false;
        const uri = recorder.uri;
        if (!discard && uri && current.current) {
          const file = new File(uri);
          if (!file.exists || file.size < 1 || file.size > chatFileLimit) {
            throw new Error(
              "The voice note could not be saved. Try a shorter recording.",
            );
          }
          setSelected({
            uri,
            name: `Voice note ${new Date().toISOString().replace(/[:.]/g, "-")}.m4a`,
            contentType: "audio/mp4",
            size: file.size,
          });
        }
      } catch {
        if (!discard && current.current) {
          setError("Couldn’t finish this voice note. Please try again.");
        }
      } finally {
        recordingNow.current = false;
        recordingTransition.current = false;
        void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        if (current.current) setRecordBusy(false);
      }
    },
    [recorder],
  );

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void catchUp();
      return () => {
        focused.current = false;
        upload.current?.abort();
        setActiveAudio(null);
        void stopRecording(true);
      };
    }, [catchUp, stopRecording]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") void stopRecording(true);
    });
    return () => {
      sub.remove();
      if (recordingNow.current) void recorder.stop().catch(() => {});
    };
  }, [recorder, stopRecording]);

  useEffect(() => {
    if (recording.isRecording && recording.durationMillis >= 120_000) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void stopRecording(false);
    }
  }, [recording.durationMillis, recording.isRecording, stopRecording]);

  function emitTyping() {
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 2000) return;
    lastTypingEmitRef.current = now;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: meId },
    });
  }

  async function startRecording() {
    if (recordBusy || fileBusy || recordingTransition.current) return;
    setError(null);
    setRecordBusy(true);
    recordingTransition.current = true;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (
        !current.current ||
        !focused.current ||
        AppState.currentState !== "active"
      )
        return;
      if (!permission.granted) {
        throw new Error(
          "Allow microphone access in device settings to record a voice note.",
        );
      }
      setActiveAudio(null);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      if (
        !current.current ||
        !focused.current ||
        AppState.currentState !== "active"
      ) {
        await recorder.stop();
        return;
      }
      recorder.record();
      recordingNow.current = true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Couldn’t start recording.",
      );
    } finally {
      if (!recordingNow.current) {
        void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
      if (current.current) setRecordBusy(false);
      recordingTransition.current = false;
    }
  }

  async function pickImage() {
    setAttachSheetOpen(false);
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.88,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      if (!file.exists || file.size < 1 || file.size > chatFileLimit) {
        throw new Error("Choose an image up to 20 MB.");
      }
      const name = asset.fileName || `photo-${Date.now()}.jpg`;
      setSelected({
        uri: asset.uri,
        name: name.slice(0, 180),
        contentType: chatFileType(name, asset.mimeType),
        size: file.size,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Couldn’t open this photo.",
      );
    }
  }

  async function pickFile() {
    setAttachSheetOpen(false);
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !current.current || !focused.current) return;
      const chosen = result.assets[0]!;
      const file = new File(chosen.uri);
      if (!file.exists || file.size < 1 || file.size > chatFileLimit) {
        throw new Error("Choose a file up to 20 MB.");
      }
      setSelected({
        uri: chosen.uri,
        name: chosen.name.slice(0, 180),
        contentType: chatFileType(chosen.name, chosen.mimeType),
        size: file.size,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Couldn’t open this file.",
      );
    }
  }

  async function send(
    body: string,
    attachmentId: string | null,
    clientId = Crypto.randomUUID(),
    filmId: string | null = null,
    replyToId: string | null = null,
    expressive?: {
      media_kind: "gif" | "sticker";
      media_url?: string | null;
      sticker_id?: string | null;
    },
  ) {
    if (sending.current.has(clientId)) return;
    sending.current.add(clientId);
    nearBottom.current = true;
    setShowJumpDown(false);

    const optimistic: Local = {
      id: clientId,
      conversation_id: id,
      sender_id: meId,
      client_id: clientId,
      body,
      attachment_id: attachmentId,
      film_id: filmId,
      reply_to_id: replyToId,
      media_kind: expressive?.media_kind ?? null,
      media_url: expressive?.media_url ?? null,
      sticker_id: expressive?.sticker_id ?? null,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      delivery: "sending",
    };
    setMessages((previous) => mergeChatMessages(previous, [optimistic]));
    try {
      const reply = await api!.chat.send({
        conversation_id: id,
        body,
        client_id: clientId,
        attachment_id: attachmentId,
        film_id: filmId,
        reply_to_id: replyToId,
        media_kind: expressive?.media_kind ?? null,
        media_url: expressive?.media_url ?? null,
        sticker_id: expressive?.sticker_id ?? null,
      });
      let confirmed = reply.data;
      if (reply.error?.code === "23505") {
        const recovered = await api!.supabase
          .from("messages")
          .select("*")
          .eq("sender_id", meId)
          .eq("client_id", clientId)
          .eq("conversation_id", id)
          .maybeSingle();
        confirmed = recovered.data;
      }
      if (!confirmed) throw new Error("Message not sent.");
      if (current.current) {
        setMessages((previous) => mergeChatMessages(previous, [confirmed!]));
      }
    } catch {
      if (current.current) {
        setMessages((previous) =>
          previous.map((row) =>
            row.sender_id === meId &&
            row.client_id === clientId &&
            row.delivery
              ? { ...row, delivery: "failed" }
              : row,
          ),
        );
      }
    } finally {
      sending.current.delete(clientId);
    }
  }

  function sendExpressive(payload: {
    media_kind: "gif" | "sticker";
    media_url?: string | null;
    sticker_id?: string | null;
    body: string;
  }) {
    if (submitting.current || fileBusy || recording.isRecording || editingMsg) {
      return;
    }
    const replyTargetId = replyTo?.id ?? null;
    setReplyTo(null);
    setEmojiOpen(false);
    void send(payload.body, null, Crypto.randomUUID(), null, replyTargetId, {
      media_kind: payload.media_kind,
      media_url: payload.media_url ?? null,
      sticker_id: payload.sticker_id ?? null,
    });
  }

  async function submit() {
    if (submitting.current || upload.current || !focused.current) return;
    if (editingMsg) {
      const trimmed = text.trim();
      if (!trimmed) return;
      submitting.current = true;
      const target = editingMsg;
      setEditingMsg(null);
      setText("");
      try {
        const { data, error: editErr } = await api!.chat.edit(
          target.id,
          trimmed.slice(0, 5000),
        );
        if (editErr || !data) throw new Error("Couldn’t save edit.");
        setMessages((prev) => mergeChatMessages(prev, [data]));
      } catch {
        setError("Couldn’t save edit. Please try again.");
        setEditingMsg(target);
        setText(trimmed);
      } finally {
        submitting.current = false;
      }
      return;
    }

    if (
      fileBusy ||
      recording.isRecording ||
      recordBusy ||
      (!text.trim() && !selected && !stagedFilm)
    )
      return;

    submitting.current = true;
    try {
      const body =
        text.trim() ||
        selected?.name ||
        (stagedFilm ? `Shared ${stagedFilm.title}` : "");
      setError(null);
      let attachment: string | null = null;
      if (selected) {
        setFileBusy(true);
        setProgress(0);
        const controller = new AbortController();
        upload.current = controller;
        try {
          attachment = await uploadChatFile(
            api!,
            id,
            selected,
            controller.signal,
            setProgress,
          );
        } catch (cause) {
          setError(
            controller.signal.aborted
              ? "File sending paused. Keep this screen open and try again."
              : cause instanceof Error
                ? cause.message
                : "Couldn’t send this file.",
          );
          return;
        } finally {
          setFileBusy(false);
          upload.current = null;
        }
      }
      const chosenFilm = stagedFilm;
      if (chosenFilm) {
        setFilmMap((prev) => ({ ...prev, [chosenFilm.id]: chosenFilm }));
      }
      const replyTargetId = replyTo?.id ?? null;

      setText("");
      setSelected(null);
      setStagedFilm(null);
      setReplyTo(null);
      setEmojiOpen(false);

      if (!current.current || !focused.current) return;
      await send(
        body,
        attachment,
        Crypto.randomUUID(),
        chosenFilm?.id ?? null,
        replyTargetId,
      );
    } finally {
      submitting.current = false;
    }
  }

  async function loadOlder() {
    if (olderBusy || !oldest.current) return;
    setOlderBusy(true);
    setError(null);
    nearBottom.current = false;
    try {
      const before = oldest.current;
      const reply = await api!.supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .or(
          `created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`,
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(51);
      if (reply.error) throw new Error("Couldn’t load older messages.");
      const rows = reply.data.slice(0, 50).reverse();
      setMessages((previous) => mergeChatMessages(previous, rows));
      if (rows.length) {
        oldest.current = rows[0]!;
        void fetchFilmsForRows(rows);
        const reactRes = await api!.chat.reactions.list(rows.map((r) => r.id));
        if (!reactRes.error && reactRes.data?.length) {
          setReactions((prev) => {
            const keys = new Set(
              prev.map((r) => `${r.message_id}:${r.user_id}:${r.emoji}`),
            );
            const next = [...prev];
            for (const r of reactRes.data as ChatReactionRow[]) {
              const k = `${r.message_id}:${r.user_id}:${r.emoji}`;
              if (!keys.has(k)) {
                keys.add(k);
                next.push(r);
              }
            }
            return next;
          });
        }
      }
      setHasOlder(reply.data.length > 50);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn’t load older messages.",
      );
    } finally {
      setOlderBusy(false);
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    const exists = reactions.some(
      (r) =>
        r.message_id === messageId && r.user_id === meId && r.emoji === emoji,
    );
    if (exists) {
      setReactions((prev) =>
        prev.filter(
          (r) =>
            !(
              r.message_id === messageId &&
              r.user_id === meId &&
              r.emoji === emoji
            ),
        ),
      );
      await api!.chat.reactions.remove(messageId, emoji);
    } else {
      setReactions((prev) => [
        ...prev,
        { message_id: messageId, user_id: meId, emoji },
      ]);
      await api!.chat.reactions.add(messageId, emoji);
    }
  }

  async function unsendMessage(messageId: string) {
    const { data, error: delErr } = await api!.chat.remove(messageId);
    if (delErr || !data) {
      setError("Couldn’t unsend this message.");
      return;
    }
    setMessages((prev) => mergeChatMessages(prev, [data]));
    setReactions((prev) => prev.filter((r) => r.message_id !== messageId));
  }

  async function reportTarget(messageId?: string) {
    if (!api) return;
    if (!messageId && !other) return;
    try {
      await api.supabase.from("content_reports").insert(
        messageId
          ? {
              reporter_id: meId,
              message_id: messageId,
              reason: "Reported from mobile chat",
            }
          : {
              reporter_id: meId,
              profile_id: other!.id,
              reason: "Reported from mobile chat",
            },
      );
      setMoreOpen(false);
      setError("Report submitted.");
    } catch {
      setError("Couldn’t submit report.");
    }
  }

  async function blockPeer() {
    if (!api || !other) return;
    try {
      await api.supabase
        .from("user_blocks")
        .insert({ blocker_id: meId, blocked_id: other.id });
      setMoreOpen(false);
      router.replace("/chats");
    } catch {
      setError("Couldn’t block this person.");
    }
  }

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

  const scrollToMessage = useCallback(
    (targetId: string) => {
      const idx = messages.findIndex((m) => m.id === targetId);
      if (idx >= 0) {
        list.current?.scrollToIndex({
          index: idx,
          animated: true,
          viewPosition: 0.5,
        });
      }
    },
    [messages],
  );

  useEffect(() => {
    if (activeSearchId) scrollToMessage(activeSearchId);
  }, [activeSearchId, scrollToMessage]);

  const peerName = other?.full_name ?? "Conversation";
  const peerFirst = peerName.split(/\s+/)[0] || "them";
  const headerSubtitle = peerTyping
    ? "typing…"
    : peerOnline
      ? "Active now"
      : [other?.roles[0], other?.location_city].filter(Boolean).join(" · ") ||
        (live ? "Private · live" : "Connecting…");

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <View style={[s.header, { paddingTop: insets.top + 6 }]}>
        <IconButton
          label="Back to chats"
          glass={false}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/chats")
          }
          icon={<IconChevronLeft size={22} color={colors.bone} />}
        />
        <Pressable
          accessibilityRole="link"
          disabled={!other}
          onPress={() =>
            other &&
            router.push({
              pathname: "/u/[handle]",
              params: { handle: other.handle },
            })
          }
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          {other ? (
            <View>
              <Avatar
                picKey={other.profile_pic_key}
                name={other.full_name}
                size={38}
              />
              {peerOnline ? <View style={s.onlineDot} /> : null}
            </View>
          ) : null}
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={s.headerName}>
              {peerName}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                s.headerMeta,
                peerTyping && { color: colors.pink, fontFamily: fonts.semibold },
                !peerTyping && peerOnline && { color: colors.lime },
              ]}
            >
              {headerSubtitle}
            </Text>
          </View>
        </Pressable>

        <IconButton
          label="Search messages"
          glass={false}
          onPress={() => {
            setSearchOpen((v) => !v);
            setSearchQuery("");
          }}
          icon={<IconSearch size={18} color={colors.bone} />}
        />
        <IconButton
          label="Conversation options"
          glass={false}
          onPress={() => setMoreOpen(true)}
          icon={<IconMore size={18} color={colors.bone} />}
        />
      </View>

      {searchOpen ? (
        <View style={s.searchBar}>
          <IconSearch size={15} color={colors.faint} />
          <TextInput
            autoFocus
            value={searchQuery}
            onChangeText={(v) => {
              setSearchQuery(v);
              setSearchIndex(0);
            }}
            placeholder="Search messages…"
            placeholderTextColor={colors.faint}
            style={s.searchInput}
          />
          {searchQuery.trim() ? (
            <Text style={s.searchCount}>
              {searchMatches.length === 0
                ? "0"
                : `${(searchIndex % searchMatches.length) + 1}/${searchMatches.length}`}
            </Text>
          ) : null}
          {searchMatches.length > 1 ? (
            <Pressable
              onPress={() =>
                setSearchIndex((i) => (i + 1) % searchMatches.length)
              }
              style={s.searchNextBtn}
            >
              <Text style={s.searchNextText}>Next</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
          >
            <IconClose size={16} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}

      {!ready && !error ? <Busy /> : null}

      <View style={{ flex: 1 }}>
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(row) => `${row.sender_id}:${row.client_id}`}
          style={{ flex: 1 }}
          contentContainerStyle={s.history}
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScrollToIndexFailed={() => {}}
          onScroll={(event) => {
            const { contentOffset, layoutMeasurement, contentSize } =
              event.nativeEvent;
            const atBottom =
              contentOffset.y + layoutMeasurement.height >=
              contentSize.height - 120;
            nearBottom.current = atBottom;
            setShowJumpDown(!atBottom);
            if (atBottom) void markRead(messages);
          }}
          scrollEventThrottle={150}
          onContentSizeChange={() => {
            if (nearBottom.current) {
              list.current?.scrollToEnd({ animated: false });
            }
          }}
          ListHeaderComponent={
            hasOlder ? (
              <Button
                title={olderBusy ? "Loading…" : "Load older messages"}
                disabled={olderBusy}
                variant="ghost"
                onPress={() => void loadOlder()}
              />
            ) : undefined
          }
          ListEmptyComponent={
            ready ? <Muted>Start your conversation.</Muted> : undefined
          }
          ListFooterComponent={
            peerTyping ? (
              <View style={s.typingPill}>
                <Text style={s.typingText}>{peerFirst} is typing…</Text>
              </View>
            ) : undefined
          }
          renderItem={({ item: row, index }) => {
            const prev = index > 0 ? messages[index - 1] : undefined;
            const next =
              index < messages.length - 1 ? messages[index + 1] : undefined;
            const showDate =
              !prev || !isSameCalendarDay(prev.created_at, row.created_at);
            const groupedPrev = shouldGroupWithPrevious(prev, row);
            const groupedNext = next
              ? shouldGroupWithPrevious(row, next)
              : false;
            const mine = row.sender_id === meId;
            const deleted = Boolean(row.deleted_at);
            const film = row.film_id ? filmMap[row.film_id] : undefined;
            const quoted = row.reply_to_id
              ? messageById.get(row.reply_to_id)
              : undefined;
            const msgReactions = reactionsByMessage.get(row.id) ?? [];
            const seen = isReadByPeer(row, peerLastReadAt, meId);
            const isSearchHit = activeSearchId === row.id;
            const segments = deleted ? [] : parseMessageSegments(row.body);

            const jumboCount =
              !deleted &&
              !row.media_kind &&
              !row.attachment_id &&
              !row.film_id &&
              !quoted
                ? countStandaloneEmojis(row.body)
                : 0;
            const isGif =
              !deleted &&
              row.media_kind === "gif" &&
              isAllowedExpressiveMediaUrl(row.media_url);
            const builtInSticker =
              !deleted && row.media_kind === "sticker"
                ? getArcenraySticker(row.sticker_id)
                : null;
            const isRemoteSticker =
              !deleted &&
              row.media_kind === "sticker" &&
              !builtInSticker &&
              isAllowedExpressiveMediaUrl(row.media_url);
            const isExpressiveBubble =
              jumboCount > 0 ||
              isGif ||
              Boolean(builtInSticker) ||
              isRemoteSticker;

            return (
              <View style={{ marginTop: groupedPrev ? 2 : 8 }}>
                {showDate ? (
                  <View style={s.dateDivider}>
                    <Text style={s.dateDividerText}>
                      {formatDateDivider(row.created_at)}
                    </Text>
                  </View>
                ) : null}

                <Pressable
                  onLongPress={() => {
                    haptic();
                    setActionMsg(row);
                  }}
                  style={[
                    s.bubble,
                    mine && s.mine,
                    groupedPrev &&
                      (mine ? s.mineGroupedPrev : s.peerGroupedPrev),
                    groupedNext &&
                      (mine ? s.mineGroupedNext : s.peerGroupedNext),
                    deleted && s.deletedBubble,
                    isExpressiveBubble && s.expressiveBubble,
                    isSearchHit && s.searchHitBubble,
                  ]}
                >
                  {quoted && !deleted ? (
                    <Pressable
                      onPress={() => scrollToMessage(quoted.id)}
                      style={[
                        s.quoteBlock,
                        mine && { backgroundColor: "rgba(14,15,14,0.08)" },
                      ]}
                    >
                      <Text
                        style={[
                          s.quoteAuthor,
                          mine && { color: colors.ember },
                        ]}
                      >
                        {quoted.sender_id === meId ? "You" : peerFirst}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[
                          s.quoteText,
                          mine && { color: "rgba(14,15,14,0.72)" },
                        ]}
                      >
                        {quoted.deleted_at
                          ? "Message deleted"
                          : quoted.media_kind === "gif"
                            ? "🎞️ GIF"
                            : quoted.media_kind === "sticker"
                              ? `✨ ${getArcenraySticker(quoted.sticker_id)?.label || "Sticker"}`
                              : quoted.body}
                      </Text>
                    </Pressable>
                  ) : null}

                  {deleted ? (
                    <Text style={s.deletedText}>Message deleted</Text>
                  ) : isGif && row.media_url ? (
                    <Pressable
                      onPress={() =>
                        setGifLightbox({
                          url: row.media_url!,
                          title: row.body || "GIF",
                        })
                      }
                      onLongPress={() => {
                        haptic();
                        setActionMsg(row);
                      }}
                      style={s.gifWrap}
                    >
                      <Image
                        source={{ uri: row.media_url }}
                        style={s.gifImg}
                        resizeMode="cover"
                      />
                      <View style={s.gifBadge}>
                        <Text style={s.gifBadgeText}>GIF</Text>
                      </View>
                    </Pressable>
                  ) : builtInSticker ? (
                    <ArcenraySticker id={builtInSticker.id} size={136} />
                  ) : isRemoteSticker && row.media_url ? (
                    <Image
                      source={{ uri: row.media_url }}
                      style={s.remoteStickerImg}
                      resizeMode="contain"
                    />
                  ) : jumboCount > 0 ? (
                    <Text
                      style={{
                        fontSize: jumboCount === 1 ? 42 : 34,
                        lineHeight: jumboCount === 1 ? 48 : 40,
                      }}
                    >
                      {row.body.trim()}
                    </Text>
                  ) : (
                    <Text
                      style={[s.text, mine && { color: colors.void }]}
                      selectable
                    >
                      {segments.map((seg, sIdx) =>
                        seg.type === "link" ? (
                          <Text
                            key={sIdx}
                            style={{
                              textDecorationLine: "underline",
                              color: mine ? colors.ember : colors.pink,
                            }}
                            onPress={() =>
                              void Linking.openURL(seg.href).catch(() => {})
                            }
                          >
                            {seg.value}
                          </Text>
                        ) : (
                          seg.value
                        ),
                      )}
                    </Text>
                  )}

                  {!deleted && row.attachment_id ? (
                    <ChatAttachment
                      id={row.attachment_id}
                      api={api!}
                      activeAudio={activeAudio}
                      onAudio={setActiveAudio}
                      mine={mine}
                    />
                  ) : null}

                  {!deleted && film ? (
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/film/[id]",
                          params: { id: film.id },
                        })
                      }
                      style={s.filmCard}
                    >
                      <View style={{ position: "relative" }}>
                        <Poster
                          posterKey={film.poster_key}
                          title={film.title}
                          aspect={16 / 9}
                        />
                        <View style={s.filmPlay}>
                          <IconPlay size={14} color="#fff" />
                        </View>
                      </View>
                      <View style={{ padding: 10, gap: 2 }}>
                        <Text numberOfLines={1} style={s.filmTitle}>
                          {film.title}
                        </Text>
                        <Text style={s.filmMeta}>
                          {film.genres[0] || "Short film"}
                        </Text>
                      </View>
                    </Pressable>
                  ) : null}

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: 4,
                    }}
                  >
                    <Text
                      style={[
                        s.time,
                        mine &&
                          !isExpressiveBubble && {
                            color: "rgba(14,15,14,0.55)",
                          },
                      ]}
                    >
                      {formatMessageTime(row.created_at)}
                      {row.edited_at && !deleted ? " · edited" : ""}
                      {row.delivery === "sending" ? " · Sending…" : ""}
                    </Text>
                    {mine && !row.delivery && !deleted ? (
                      seen ? (
                        <IconCheckDouble size={13} color={colors.ember} />
                      ) : (
                        <IconCheck
                          size={12}
                          color={
                            isExpressiveBubble
                              ? colors.muted
                              : "rgba(14,15,14,0.55)"
                          }
                        />
                      )
                    ) : null}
                  </View>

                  {row.delivery === "failed" ? (
                    <Button
                      title="Not sent · Retry"
                      variant="ghost"
                      onPress={() =>
                        void send(
                          row.body,
                          row.attachment_id,
                          row.client_id,
                          row.film_id,
                          row.reply_to_id,
                        )
                      }
                    />
                  ) : null}
                </Pressable>

                {msgReactions.length > 0 ? (
                  <View
                    style={[
                      s.reactionsRow,
                      mine && { justifyContent: "flex-end" },
                    ]}
                  >
                    {msgReactions.map((r) => (
                      <Pressable
                        key={r.emoji}
                        onPress={() => {
                          haptic();
                          void toggleReaction(row.id, r.emoji);
                        }}
                        style={[
                          s.reactionChip,
                          r.mine && s.reactionChipActive,
                        ]}
                      >
                        <Text style={{ fontSize: 12 }}>
                          {r.emoji}
                          {r.count > 1 ? ` ${r.count}` : ""}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          }}
        />

        {showJumpDown ? (
          <Pressable
            accessibilityLabel="Scroll to latest messages"
            onPress={() => {
              nearBottom.current = true;
              setShowJumpDown(false);
              list.current?.scrollToEnd({ animated: true });
            }}
            style={s.jumpBtn}
          >
            <IconArrowDown size={17} color={colors.bone} />
          </Pressable>
        ) : null}
      </View>

      <View
        style={[s.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        <Notice
          message={error}
          retry={!ready ? () => void load() : undefined}
        />

        {replyTo ? (
          <View style={s.contextStrip}>
            <View style={s.contextBar} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.contextLabel}>
                Replying to {replyTo.sender_id === meId ? "yourself" : peerFirst}
              </Text>
              <Text numberOfLines={1} style={s.contextText}>
                {replyTo.body}
              </Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)}>
              <IconClose size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {editingMsg ? (
          <View style={s.contextStrip}>
            <View style={s.contextBar} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.contextLabel}>Editing message</Text>
              <Text numberOfLines={1} style={s.contextText}>
                {editingMsg.body}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setEditingMsg(null);
                setText("");
              }}
            >
              <IconClose size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {selected ? (
          <View style={s.contextStrip}>
            {selected.contentType.startsWith("image/") ? (
              <Image
                source={{ uri: selected.uri }}
                style={{ width: 38, height: 38, borderRadius: 8 }}
              />
            ) : (
              <IconFile size={18} color={colors.pink} />
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={s.contextLabel}>
                {selected.name}
              </Text>
              <Text style={s.contextText}>
                {fileBusy
                  ? `Uploading… ${progress}%`
                  : formatFileSize(selected.size)}
              </Text>
            </View>
            <Pressable
              onPress={() =>
                fileBusy ? upload.current?.abort() : setSelected(null)
              }
            >
              <IconClose size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {stagedFilm ? (
          <View style={s.contextStrip}>
            <IconFilm size={18} color={colors.pink} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={s.contextLabel}>
                {stagedFilm.title}
              </Text>
              <Text numberOfLines={1} style={s.contextText}>
                {stagedFilm.genres[0] || "Film attachment"}
              </Text>
            </View>
            <Pressable onPress={() => setStagedFilm(null)}>
              <IconClose size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {recording.isRecording ? (
          <View style={s.recBar}>
            <View style={s.recDot} />
            <Text style={s.recTimer}>
              Recording {formatAudioDuration(recording.durationMillis / 1000)} /
              2:00
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityLabel="Discard voice note"
              onPress={() => void stopRecording(true)}
              style={s.recBtn}
            >
              <IconTrash size={16} color={colors.bone} />
            </Pressable>
            <Pressable
              accessibilityLabel="Finish voice note"
              onPress={() => void stopRecording(false)}
              style={[s.recBtn, { backgroundColor: colors.ember }]}
            >
              <IconStop size={14} color="#fff" />
            </Pressable>
          </View>
        ) : (
          <View style={s.composerRow}>
            {!editingMsg ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach media or film"
                disabled={!ready || fileBusy || recordBusy}
                style={s.composerIcon}
                onPress={() => setAttachSheetOpen(true)}
              >
                <IconPlus size={19} color={colors.chead} />
              </Pressable>
            ) : null}
            <View style={s.inputWrap}>
              <TextInput
                accessibilityLabel="Message"
                multiline
                maxLength={5000}
                value={text}
                onChangeText={(val) => {
                  setText(val);
                  if (!editingMsg && val.trim()) emitTyping();
                }}
                editable={ready && !fileBusy}
                placeholder={editingMsg ? "Edit message…" : `Message ${peerFirst}`}
                placeholderTextColor={colors.faint}
                style={s.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose emoji"
                disabled={!ready || fileBusy}
                style={s.inlineEmoji}
                onPress={() => setEmojiOpen(true)}
              >
                <IconSmile size={19} color={colors.muted} />
              </Pressable>
            </View>

            {!editingMsg && !text.trim() && !selected && !stagedFilm ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Record voice note"
                disabled={!ready || fileBusy || recordBusy}
                style={s.composerIcon}
                onPress={() => void startRecording()}
              >
                <IconMic size={19} color={colors.chead} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editingMsg ? "Save edit" : "Send message"}
                disabled={
                  !ready ||
                  fileBusy ||
                  recordBusy ||
                  (!text.trim() && !selected && !stagedFilm)
                }
                onPress={() => void submit()}
                style={[
                  s.send,
                  (text.trim() || selected || stagedFilm) &&
                    ready &&
                    !fileBusy && { backgroundColor: colors.ember },
                ]}
              >
                {editingMsg ? (
                  <IconCheck size={18} color="#fff" />
                ) : (
                  <IconSend size={17} color="#fff" />
                )}
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Attach options sheet */}
      <Modal
        visible={attachSheetOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setAttachSheetOpen(false)}
      >
        <Pressable
          style={s.sheetBackdrop}
          onPress={() => setAttachSheetOpen(false)}
        >
          <View
            style={[
              s.attachSheet,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <Pressable style={s.attachRow} onPress={() => void pickImage()}>
              <IconImage size={19} color={colors.bone} />
              <Text style={s.attachLabel}>Photo from library</Text>
            </Pressable>
            <Pressable style={s.attachRow} onPress={() => void pickFile()}>
              <IconFile size={19} color={colors.bone} />
              <Text style={s.attachLabel}>File or audio</Text>
            </Pressable>
            <Pressable
              style={s.attachRow}
              onPress={() => {
                setAttachSheetOpen(false);
                setFilmPickerOpen(true);
              }}
            >
              <IconFilm size={19} color={colors.bone} />
              <Text style={s.attachLabel}>Share an Arcenray film</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Conversation options modal */}
      <Modal
        visible={moreOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setMoreOpen(false)}
      >
        <Pressable style={s.sheetBackdrop} onPress={() => setMoreOpen(false)}>
          <View
            style={[
              s.attachSheet,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            {other ? (
              <Pressable
                style={s.attachRow}
                onPress={() => {
                  setMoreOpen(false);
                  router.push({
                    pathname: "/u/[handle]",
                    params: { handle: other.handle },
                  });
                }}
              >
                <Text style={s.attachLabel}>View profile</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={s.attachRow}
              onPress={() => void reportTarget()}
            >
              <Text style={s.attachLabel}>Report conversation</Text>
            </Pressable>
            {other ? (
              <Pressable
                style={s.attachRow}
                onPress={() => void blockPeer()}
              >
                <Text style={[s.attachLabel, { color: colors.pink }]}>
                  Block {peerFirst}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      <ExpressivePickerSheet
        visible={emojiOpen}
        api={api}
        mode="composer"
        onSelectEmoji={(emoji) => setText((v) => (v + emoji).slice(0, 5000))}
        onSelectGif={(gif: GifSearchItem) =>
          sendExpressive({
            media_kind: "gif",
            media_url: gif.url,
            body: gif.title || "Sent a GIF",
          })
        }
        onSelectSticker={(sticker) =>
          sendExpressive({
            media_kind: "sticker",
            sticker_id: sticker.stickerId ?? null,
            media_url: sticker.mediaUrl ?? null,
            body: sticker.label || "Sticker",
          })
        }
        onClose={() => setEmojiOpen(false)}
      />

      <ExpressivePickerSheet
        visible={Boolean(reactingMsgId)}
        mode="reaction"
        onSelectEmoji={(emoji) => {
          if (reactingMsgId) {
            void toggleReaction(reactingMsgId, emoji);
            setReactingMsgId(null);
          }
        }}
        onClose={() => setReactingMsgId(null)}
      />

      <ImageLightboxModal
        visible={Boolean(gifLightbox)}
        url={gifLightbox?.url ?? null}
        name={gifLightbox?.title ?? "GIF"}
        onClose={() => setGifLightbox(null)}
      />

      {api ? (
        <FilmPickerModal
          visible={filmPickerOpen}
          api={api}
          onSelect={(f) => {
            setStagedFilm(f);
            setFilmPickerOpen(false);
          }}
          onClose={() => setFilmPickerOpen(false)}
        />
      ) : null}

      <MessageActionSheet
        visible={Boolean(actionMsg)}
        isMine={actionMsg?.sender_id === meId}
        isDeleted={Boolean(actionMsg?.deleted_at)}
        onReact={(emoji) => {
          if (actionMsg) void toggleReaction(actionMsg.id, emoji);
        }}
        onMoreReactions={
          actionMsg && !actionMsg.deleted_at
            ? () => setReactingMsgId(actionMsg.id)
            : undefined
        }
        onReply={() => {
          if (actionMsg) {
            setEditingMsg(null);
            setReplyTo(actionMsg);
          }
        }}
        onCopy={() => {
          if (actionMsg) void Share.share({ message: actionMsg.body });
        }}
        onEdit={
          actionMsg?.sender_id === meId && !actionMsg?.media_kind
            ? () => {
                setReplyTo(null);
                setEditingMsg(actionMsg);
                setText(actionMsg.body);
              }
            : undefined
        }
        onDelete={
          actionMsg?.sender_id === meId
            ? () => void unsendMessage(actionMsg.id)
            : undefined
        }
        onReport={
          actionMsg && actionMsg.sender_id !== meId
            ? () => void reportTarget(actionMsg.id)
            : undefined
        }
        onClose={() => setActionMsg(null)}
      />
    </KeyboardAvoidingView>
  );
}

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Gate>
      <Thread key={id} />
    </Gate>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.void },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(243,239,233,0.06)",
  },
  onlineDot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.void,
  },
  headerName: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: 16.5,
  },
  headerMeta: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.graphite,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineFaint,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: colors.bone,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  searchCount: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  searchNextBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  searchNextText: {
    color: colors.bone,
    fontFamily: fonts.semibold,
    fontSize: 11,
  },
  history: { padding: 14, gap: 4 },
  dateDivider: {
    alignSelf: "center",
    marginVertical: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(243,239,233,0.05)",
  },
  dateDividerText: {
    color: colors.faint,
    fontFamily: fonts.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  bubble: {
    backgroundColor: colors.graphite,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
    alignSelf: "flex-start",
    maxWidth: "85%",
  },
  mine: {
    alignSelf: "flex-end",
    backgroundColor: colors.bone,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 6,
  },
  peerGroupedPrev: { borderTopLeftRadius: 8 },
  peerGroupedNext: { borderBottomLeftRadius: 8 },
  mineGroupedPrev: { borderTopRightRadius: 8 },
  mineGroupedNext: { borderBottomRightRadius: 8 },
  deletedBubble: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.line,
  },
  expressiveBubble: {
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  gifWrap: {
    position: "relative",
    width: 224,
    height: 168,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#141417",
  },
  gifImg: {
    width: "100%",
    height: "100%",
  },
  gifBadge: {
    position: "absolute",
    left: 8,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(10, 10, 12, 0.72)",
  },
  gifBadgeText: {
    color: colors.bone,
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  remoteStickerImg: {
    width: 144,
    height: 144,
  },
  searchHitBubble: {
    borderWidth: 1.5,
    borderColor: colors.pink,
  },
  deletedText: {
    color: colors.faint,
    fontFamily: fonts.regular,
    fontStyle: "italic",
    fontSize: 13.5,
  },
  quoteBlock: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: colors.pink,
    backgroundColor: "rgba(14,15,14,0.35)",
    gap: 2,
  },
  quoteAuthor: {
    color: colors.pink,
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  quoteText: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  text: { color: colors.bone, fontSize: 15, lineHeight: 21 },
  time: { color: colors.muted, fontSize: 10 },
  filmCard: {
    width: 240,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#111211",
    borderWidth: 1,
    borderColor: colors.line,
  },
  filmPlay: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: -20,
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(14,15,14,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  filmTitle: {
    color: colors.bone,
    fontFamily: fonts.bold,
    fontSize: 13.5,
  },
  filmMeta: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 11.5,
  },
  reactionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 4,
  },
  reactionChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.graphite,
    borderWidth: 1,
    borderColor: colors.line,
  },
  reactionChipActive: {
    borderColor: colors.pink,
    backgroundColor: "rgba(232,82,122,0.16)",
  },
  typingPill: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.graphite,
  },
  typingText: {
    color: colors.pink,
    fontFamily: fonts.medium,
    fontSize: 12,
  },
  jumpBtn: {
    position: "absolute",
    right: 16,
    bottom: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.graphiteRaised,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  composer: {
    paddingHorizontal: 10,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(243,239,233,0.06)",
    backgroundColor: colors.void,
  },
  contextStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.graphite,
  },
  contextBar: {
    width: 3,
    alignSelf: "stretch",
    borderRadius: 2,
    backgroundColor: colors.pink,
  },
  contextLabel: {
    color: colors.bone,
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  contextText: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  composerRow: { flexDirection: "row", alignItems: "flex-end", gap: 7 },
  composerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.graphite,
  },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 22,
    backgroundColor: colors.graphite,
    paddingLeft: 14,
    paddingRight: 6,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingVertical: 10,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
  },
  inlineEmoji: {
    width: 34,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.graphite,
  },
  recBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 24,
    backgroundColor: "rgba(194,35,75,0.14)",
    borderWidth: 1,
    borderColor: "rgba(232,82,122,0.35)",
  },
  recDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ember,
  },
  recTimer: {
    color: colors.bone,
    fontFamily: fonts.monoBold,
    fontSize: 12,
  },
  recBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.graphite,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(10,11,10,0.75)",
    justifyContent: "flex-end",
  },
  attachSheet: {
    backgroundColor: "#18181a",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 4,
  },
  attachRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  attachLabel: {
    color: colors.bone,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
});
