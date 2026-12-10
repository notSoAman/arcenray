import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import { WebView } from "react-native-webview";
import {
  assetCategories,
  buildGoogleCalendarEventUrl,
  buildJitsiRoomUrl,
  countStandaloneEmojis,
  detectMeetingProvider,
  fetchShootWeather,
  formatDateDivider,
  formatMessageTime,
  getArcenraySticker,
  GOOGLE_MEET_NEW_URL,
  groupReactions,
  isAllowedExpressiveMediaUrl,
  isSameCalendarDay,
  parseMessageSegments,
  parseRoomMediaUrl,
  ROOM_QUICK_TEMPLATES,
  roomAssetSchema,
  roomChannelName,
  roomChannels,
  roomMessageSchema,
  roomPhases,
  roomScriptNoteSchema,
  roomStoryboardShotSchema,
  roomTaskSchema,
  roomTimecodeNoteSchema,
  safeHttpsUrl,
  shouldGroupWithPrevious,
  uuidSchema,
  type ChatReactionRow,
  type Database,
  type GifSearchItem,
  type ShootWeather,
} from "@repo/shared";
import { ArcenraySticker } from "../../src/arcenray-sticker";
import { Gate, useSession } from "../../src/session";
import { Avatar } from "../../src/visuals";
import { IconCheck, IconClose, IconPlus, IconSend, IconSmile } from "../../src/icons";
import {
  ExpressivePickerSheet,
  ImageLightboxModal,
  MessageActionSheet,
} from "../../src/chat-modals";
import {
  Busy,
  Button,
  DetailScreen,
  Field,
  IconButton,
  Kicker,
  Muted,
  Notice,
  Pill,
  SectionTitle,
  StatePanel,
  haptic,
  useResource,
} from "../../src/ui";
import { colors, fonts, radius, typography } from "../../src/theme";

type RoomRow = Database["public"]["Tables"]["project_rooms"]["Row"];
type MemberRow = Database["public"]["Tables"]["room_members"]["Row"];
type MessageRow = Database["public"]["Tables"]["room_messages"]["Row"];
type TaskRow = Database["public"]["Tables"]["room_tasks"]["Row"];
type ShotRow = Database["public"]["Tables"]["room_storyboard_shots"]["Row"];
type AssetRow = Database["public"]["Tables"]["room_assets"]["Row"];
type TimecodeNoteRow = Database["public"]["Tables"]["room_timecode_notes"]["Row"];
type ScriptNoteRow = Database["public"]["Tables"]["room_script_notes"]["Row"];

type RoomTab = "overview" | "script" | "dailies" | "chat" | "tasks" | "vault";
type RoomPhase = (typeof roomPhases)[number];
type RoomChannel = (typeof roomChannels)[number];
type AssetCategory = (typeof assetCategories)[number];

type ProfileStub = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
};

const roomTabs: readonly { key: RoomTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "script", label: "Script" },
  { key: "dailies", label: "Cuts" },
  { key: "chat", label: "Chat" },
  { key: "tasks", label: "Checklist" },
  { key: "vault", label: "Files" },
];

const phaseLabels: Record<RoomPhase, string> = {
  pre_prod: "Prep",
  shoot: "Shoot",
  post: "Edit",
  wrap: "Wrap",
};

const channelLabels: Record<RoomChannel, string> = {
  general: "General",
  "camera-lighting": "Camera & Light",
  "sound-score": "Sound & Music",
  "post-edit": "Edit & Color",
};

const categoryLabels: Record<AssetCategory, string> = {
  script: "Script",
  audio: "Audio",
  camera: "Camera",
  dailies: "Cuts",
  docs: "Docs",
};

const taskDepartments = ["General", "Camera", "Sound", "Edit", "Art"] as const;

function OutlinedChip({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "open" | "filled";
}) {
  const borderColor =
    tone === "open"
      ? "rgba(232,82,122,0.40)"
      : tone === "filled"
        ? "rgba(198,215,155,0.30)"
        : colors.line;
  const color =
    tone === "open" ? colors.pink : tone === "filled" ? colors.lime : colors.chead;
  return (
    <View
      style={{
        minHeight: 28,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radius.tag,
        borderWidth: 1,
        borderColor,
        justifyContent: "center",
      }}
    >
      <Text style={{ color, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 }}>
        {label}
      </Text>
    </View>
  );
}

function formatTimecode(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function parseTimecodeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isInteger(n) && n >= 0 && n <= 86400 ? n : null;
  }
  const parts = trimmed.split(":");
  if (parts.length === 2 || parts.length === 3) {
    if (!parts.every((p) => /^\d{1,2}$/.test(p))) return null;
    const nums = parts.map(Number);
    if (parts.length === 2) {
      const [m, s] = nums as [number, number];
      if (s >= 60) return null;
      const total = m * 60 + s;
      return total <= 86400 ? total : null;
    }
    const [h, m, s] = nums as [number, number, number];
    if (m >= 60 || s >= 60) return null;
    const total = h * 3600 + m * 60 + s;
    return total <= 86400 ? total : null;
  }
  return null;
}

function nextTaskStatus(status: string): "todo" | "in_progress" | "locked" {
  if (status === "todo") return "in_progress";
  if (status === "in_progress") return "locked";
  return "todo";
}

function taskStatusLabel(status: string) {
  if (status === "in_progress") return "In progress";
  if (status === "locked") return "Done";
  return "To do";
}

function nextShotStatus(status: string): "planned" | "shot" | "approved" {
  if (status === "planned") return "shot";
  if (status === "shot") return "approved";
  return "planned";
}

function shotStatusLabel(status: string) {
  if (status === "shot") return "Shot";
  if (status === "approved") return "Approved";
  return "Planned";
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DirectCutVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = false;
  });
  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: radius.input, overflow: "hidden", backgroundColor: "#000" }}>
      <VideoView
        player={player}
        nativeControls
        contentFit="contain"
        style={{ flex: 1 }}
      />
    </View>
  );
}

function RoomCutPreview({
  asset,
  onOpenExternal,
}: {
  asset: AssetRow;
  onOpenExternal: (url: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const parsed = parseRoomMediaUrl(asset.asset_url, asset.category);
  if (!parsed) return null;

  if (parsed.mode === "embed") {
    if (!expanded) {
      return (
        <Button
          title={`Play inline (${parsed.label})`}
          variant="primary"
          size="sm"
          onPress={() => setExpanded(true)}
        />
      );
    }
    return (
      <View style={{ gap: 8 }}>
        <View
          style={{
            aspectRatio: parsed.kind === "audio" ? 16 / 6 : 16 / 9,
            borderRadius: radius.input,
            overflow: "hidden",
            backgroundColor: "#000",
          }}
        >
          <WebView
            source={{ uri: parsed.embedUrl, headers: { Referer: "https://arcenray.com/" } }}
            style={{ flex: 1, backgroundColor: "#000" }}
            javaScriptEnabled
            domStorageEnabled
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
          />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button
            title="Hide player"
            variant="ghost"
            size="sm"
            onPress={() => setExpanded(false)}
          />
          <Button
            title={`Open on ${parsed.label}`}
            variant="ghost"
            size="sm"
            onPress={() => onOpenExternal(parsed.url)}
          />
        </View>
      </View>
    );
  }

  if (parsed.provider === "direct_video") {
    if (!expanded) {
      return (
        <Button
          title="Play video inline"
          variant="primary"
          size="sm"
          onPress={() => setExpanded(true)}
        />
      );
    }
    return (
      <View style={{ gap: 8 }}>
        <DirectCutVideo uri={parsed.url} />
        <Button
          title="Hide player"
          variant="ghost"
          size="sm"
          onPress={() => setExpanded(false)}
        />
      </View>
    );
  }

  return null;
}

function RoomContent() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const roomId = useMemo(() => {
    const parsed = uuidSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }, [raw]);
  const { api, me } = useSession();
  const meId = me!.id;
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<RoomTab>("overview");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Overview huddle edit modal
  const [huddleOpen, setHuddleOpen] = useState(false);
  const [huddleInput, setHuddleInput] = useState("");
  const [huddleError, setHuddleError] = useState<string | null>(null);

  // Script edit modal + margin note + shotlist
  const [scriptOpen, setScriptOpen] = useState(false);
  const [scriptTextInput, setScriptTextInput] = useState("");
  const [scriptVersionInput, setScriptVersionInput] = useState("v1.0");
  const [scriptError, setScriptError] = useState<string | null>(null);

  const [sceneHeading, setSceneHeading] = useState("");
  const [marginBody, setMarginBody] = useState("");
  const [shotOpen, setShotOpen] = useState(false);
  const [shotCode, setShotCode] = useState("");
  const [shotLens, setShotLens] = useState("");
  const [shotMovement, setShotMovement] = useState("");
  const [shotAudioCue, setShotAudioCue] = useState("");
  const [shotError, setShotError] = useState<string | null>(null);

  // Dailies timecode note form
  const [tcAssetId, setTcAssetId] = useState<string | null>(null);
  const [tcInput, setTcInput] = useState("00:15");
  const [tcBody, setTcBody] = useState("");

  // Chat state + realtime
  const [activeChannel, setActiveChannel] = useState<RoomChannel>("general");
  const [realtimeMessages, setRealtimeMessages] = useState<MessageRow[]>([]);
  const [roomReactions, setRoomReactions] = useState<ChatReactionRow[]>([]);
  const [live, setLive] = useState(false);
  const [presenceCount, setPresenceCount] = useState(1);
  const [chatText, setChatText] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [replyToMsg, setReplyToMsg] = useState<MessageRow | null>(null);
  const [editingRoomMsg, setEditingRoomMsg] = useState<MessageRow | null>(null);
  const [actionRoomMsg, setActionRoomMsg] = useState<MessageRow | null>(null);
  const [roomEmojiOpen, setRoomEmojiOpen] = useState(false);
  const [reactingRoomMsgId, setReactingRoomMsgId] = useState<string | null>(
    null,
  );
  const [roomGifLightbox, setRoomGifLightbox] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [typingByChannel, setTypingByChannel] = useState<Record<string, string>>({});
  const chatListRef = useRef<FlatList<MessageRow>>(null);
  const roomChannelRef = useRef<ReturnType<
    NonNullable<typeof api>["supabase"]["channel"]
  > | null>(null);
  const lastRoomTypingRef = useRef(0);
  const roomTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tasks form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDept, setTaskDept] = useState<string>("General");

  // Vault filter + add modal
  const [vaultFilter, setVaultFilter] = useState<"all" | AssetCategory>("all");
  const [vaultOpen, setVaultOpen] = useState(false);
  const [assetName, setAssetName] = useState("");
  const [assetCategory, setAssetCategory] = useState<AssetCategory>("docs");
  const [assetVersion, setAssetVersion] = useState("v1.0");
  const [assetUrl, setAssetUrl] = useState("");
  const [assetNotes, setAssetNotes] = useState("");
  const [assetError, setAssetError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api || !roomId) return null;
    const roomRes = await api.rooms.get(roomId);
    if (roomRes.error) throw roomRes.error;
    const room = roomRes.data as RoomRow | null;
    if (!room) return null;

    const [membersRes, messagesRes, tasksRes, shotsRes, assetsRes, tcRes, scriptNotesRes, noticeCityRes] =
      await Promise.all([
        api.rooms.members(roomId),
        api.rooms.messages.list(roomId),
        api.rooms.tasks.list(roomId),
        api.rooms.shots.list(roomId),
        api.rooms.assets.list(roomId),
        api.rooms.timecodeNotes.list(roomId),
        api.rooms.scriptNotes.list(roomId),
        room.notice_id
          ? api.supabase
              .from("project_notices")
              .select("location_city")
              .eq("id", room.notice_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

    if (
      membersRes.error ||
      messagesRes.error ||
      tasksRes.error ||
      shotsRes.error ||
      assetsRes.error ||
      tcRes.error ||
      scriptNotesRes.error
    ) {
      throw (
        membersRes.error ??
        messagesRes.error ??
        tasksRes.error ??
        shotsRes.error ??
        assetsRes.error ??
        tcRes.error ??
        scriptNotesRes.error
      );
    }

    const members = (membersRes.data ?? []) as MemberRow[];
    const messages = (messagesRes.data ?? []) as MessageRow[];
    const tasks = (tasksRes.data ?? []) as TaskRow[];
    const shots = (shotsRes.data ?? []) as ShotRow[];
    const assets = (assetsRes.data ?? []) as AssetRow[];
    const timecodeNotes = (tcRes.data ?? []) as TimecodeNoteRow[];
    const scriptNotes = (scriptNotesRes.data ?? []) as ScriptNoteRow[];

    const profileIds = [
      ...new Set([
        room.owner_id,
        ...members.map((m) => m.profile_id),
        ...messages.map((m) => m.sender_id),
        ...tasks.map((t) => t.created_by),
        ...assets.map((a) => a.uploaded_by),
        ...timecodeNotes.map((n) => n.author_id),
        ...scriptNotes.map((n) => n.author_id),
      ]),
    ];

    const profilesRes = profileIds.length
      ? await api.supabase
          .from("profiles")
          .select("id,full_name,handle,profile_pic_key")
          .in("id", profileIds)
      : { data: [], error: null };

    if (profilesRes.error) throw profilesRes.error;

    const locationCity =
      (noticeCityRes.data as { location_city?: string | null } | null)
        ?.location_city ?? null;
    let shootWeather: ShootWeather | null = null;
    if (locationCity) {
      try {
        shootWeather = await fetchShootWeather(locationCity);
      } catch {
        shootWeather = null;
      }
    }

    return {
      room,
      locationCity,
      shootWeather,
      isOwner: room.owner_id === meId,
      members,
      messages,
      tasks,
      shots,
      assets,
      timecodeNotes,
      scriptNotes,
      profiles: new Map<string, ProfileStub>(
        ((profilesRes.data ?? []) as ProfileStub[]).map((p) => [p.id, p]),
      ),
    };
  }, [api, meId, roomId]);

  const r = useResource(load);
  const d = r.data;

  // Realtime subscription on room_messages, reactions, typing, and presence
  useEffect(() => {
    if (!api || !roomId || !d?.room) return;
    const msgIds = d.messages.map((m) => m.id);
    if (msgIds.length) {
      void api.rooms.messages.reactions.list(msgIds).then((res) => {
        if (!res.error && res.data) {
          setRoomReactions(res.data as ChatReactionRow[]);
        }
      });
    }
    const meProfile = d.profiles.get(meId);
    const meName = meProfile?.full_name || (meProfile ? `@${meProfile.handle}` : "Crew");
    const channel = api.supabase
      .channel(roomChannelName(roomId), {
        config: { presence: { key: meId } },
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as MessageRow;
          setRealtimeMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === row.id);
            if (idx >= 0) {
              const next = prev.slice();
              next[idx] = row;
              return next;
            }
            return [...prev, row];
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as MessageRow;
          setRealtimeMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === row.id);
            if (idx >= 0) {
              const next = prev.slice();
              next[idx] = row;
              return next;
            }
            return [...prev, row];
          });
          if (row.deleted_at) {
            setRoomReactions((prev) =>
              prev.filter((r) => r.message_id !== row.id),
            );
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "room_message_reactions",
        },
        (payload) => {
          const r = payload.new as ChatReactionRow;
          setRoomReactions((prev) =>
            prev.some(
              (x) =>
                x.message_id === r.message_id &&
                x.user_id === r.user_id &&
                x.emoji === r.emoji,
            )
              ? prev
              : [...prev, r],
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "room_message_reactions",
        },
        (payload) => {
          const r = payload.old as Partial<ChatReactionRow>;
          if (!r.message_id || !r.user_id || !r.emoji) return;
          setRoomReactions((prev) =>
            prev.filter(
              (x) =>
                !(
                  x.message_id === r.message_id &&
                  x.user_id === r.user_id &&
                  x.emoji === r.emoji
                ),
            ),
          );
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as {
          user_id?: string;
          name?: string;
          channel?: string;
        } | null;
        if (!p?.user_id || p.user_id === meId || !p.channel) return;
        const ch = p.channel;
        setTypingByChannel((prev) => ({
          ...prev,
          [ch]: p.name || "Someone",
        }));
        if (roomTypingTimerRef.current) clearTimeout(roomTypingTimerRef.current);
        roomTypingTimerRef.current = setTimeout(() => {
          setTypingByChannel((prev) => {
            const next = { ...prev };
            delete next[ch];
            return next;
          });
        }, 3800);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setPresenceCount(Math.max(1, Object.keys(state).length));
      })
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") {
          void channel.track({
            profile_id: meId,
            name: meName,
            online_at: new Date().toISOString(),
          });
        }
      });
    roomChannelRef.current = channel;
    return () => {
      roomChannelRef.current = null;
      if (roomTypingTimerRef.current) clearTimeout(roomTypingTimerRef.current);
      setLive(false);
      void api.supabase.removeChannel(channel);
    };
  }, [api, d?.messages, d?.profiles, d?.room, meId, roomId]);

  const allMergedMessages = useMemo(() => {
    const byId = new Map<string, MessageRow>();
    for (const m of d?.messages ?? []) byId.set(m.id, m);
    for (const m of realtimeMessages) byId.set(m.id, m);
    return [...byId.values()];
  }, [d?.messages, realtimeMessages]);

  const roomMessageById = useMemo(() => {
    const map = new Map<string, MessageRow>();
    for (const m of allMergedMessages) map.set(m.id, m);
    return map;
  }, [allMergedMessages]);

  const roomReactionsByMsg = useMemo(
    () => groupReactions(roomReactions, meId),
    [roomReactions, meId],
  );

  const mergedMessages = useMemo(() => {
    return allMergedMessages
      .filter((m) => m.channel === activeChannel)
      .sort(
        (a, b) =>
          a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
      );
  }, [activeChannel, allMergedMessages]);

  async function openExternalUrl(url: string | null | undefined) {
    const safe = safeHttpsUrl(url);
    if (!safe) {
      setActionError("Only https:// links can be opened.");
      return;
    }
    try {
      await Linking.openURL(safe);
    } catch {
      setActionError("Could not open this link on your device.");
    }
  }

  async function switchPhase(phase: RoomPhase) {
    if (!d || !api || !d.isOwner || busyKey) return;
    if (d.room.phase === phase) return;
    setActionError(null);
    setBusyKey(`phase:${phase}`);
    try {
      const res = await api.rooms.update(d.room.id, { phase });
      if (res.error) throw res.error;
      haptic("light");
      r.reload();
    } catch {
      setActionError("Could not update production phase.");
    } finally {
      setBusyKey(null);
    }
  }

  async function saveHuddle() {
    if (!d || !api || busyKey) return;
    setHuddleError(null);
    const trimmed = huddleInput.trim();
    const safe = trimmed ? safeHttpsUrl(trimmed, 500) : null;
    if (trimmed && !safe) {
      setHuddleError("Call link must be a valid https:// URL without credentials.");
      return;
    }
    setBusyKey("huddle");
    try {
      const res = await api.rooms.update(d.room.id, {
        huddle_url: safe,
      });
      if (res.error) throw res.error;
      haptic("success");
      setHuddleOpen(false);
      r.reload();
    } catch {
      setHuddleError("Could not save call link.");
    } finally {
      setBusyKey(null);
    }
  }

  async function createJitsiCall() {
    if (!d || !api || !d.isOwner || busyKey) return;
    setActionError(null);
    setBusyKey("jitsi");
    try {
      const url = buildJitsiRoomUrl(d.room.id, d.room.title);
      const res = await api.rooms.update(d.room.id, { huddle_url: url });
      if (res.error) throw res.error;
      haptic("success");
      r.reload();
    } catch {
      setActionError("Could not create instant Jitsi room.");
    } finally {
      setBusyKey(null);
    }
  }

  async function startGoogleMeet() {
    if (!d || !d.isOwner) return;
    setHuddleError(null);
    setHuddleInput(d.room.huddle_url ?? "");
    setHuddleOpen(true);
    await openExternalUrl(GOOGLE_MEET_NEW_URL);
  }

  async function saveScript() {
    if (!d || !api || busyKey) return;
    setScriptError(null);
    const version = scriptVersionInput.trim() || "v1.0";
    if (version.length > 40) {
      setScriptError("Version label must be 40 characters or fewer.");
      return;
    }
    setBusyKey("script");
    try {
      const res = await api.rooms.update(d.room.id, {
        script_version: version,
        script_text: scriptTextInput,
      });
      if (res.error) throw res.error;
      haptic("success");
      setScriptOpen(false);
      r.reload();
    } catch {
      setScriptError("Could not save screenplay changes.");
    } finally {
      setBusyKey(null);
    }
  }

  async function addScriptNote() {
    if (!d || !api || busyKey) return;
    setActionError(null);
    const parsed = roomScriptNoteSchema.safeParse({
      room_id: d.room.id,
      scene_heading: sceneHeading,
      body: marginBody,
    });
    if (!parsed.success) {
      setActionError(
        parsed.error.issues[0]?.message ?? "Enter a scene heading and note.",
      );
      return;
    }
    setBusyKey("scriptNote");
    try {
      const res = await api.rooms.scriptNotes.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setSceneHeading("");
      setMarginBody("");
      r.reload();
    } catch {
      setActionError("Could not add margin note.");
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleShotStatus(shot: ShotRow) {
    if (!api || busyKey) return;
    setActionError(null);
    setBusyKey(`shot:${shot.id}`);
    try {
      const res = await api.rooms.shots.updateStatus(
        shot.id,
        nextShotStatus(shot.status),
      );
      if (res.error) throw res.error;
      haptic("light");
      r.reload();
    } catch {
      setActionError("Could not update shot status.");
    } finally {
      setBusyKey(null);
    }
  }

  async function createShot() {
    if (!d || !api || busyKey) return;
    setShotError(null);
    const parsed = roomStoryboardShotSchema.safeParse({
      room_id: d.room.id,
      shot_code: shotCode,
      lens: shotLens.trim(),
      movement: shotMovement.trim(),
      audio_cue: shotAudioCue.trim(),
    });
    if (!parsed.success) {
      setShotError(parsed.error.issues[0]?.message ?? "Enter a shot code.");
      return;
    }
    setBusyKey("createShot");
    try {
      const res = await api.rooms.shots.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setShotOpen(false);
      setShotCode("");
      setShotLens("");
      setShotMovement("");
      setShotAudioCue("");
      r.reload();
    } catch {
      setShotError("Could not add shot.");
    } finally {
      setBusyKey(null);
    }
  }

  async function addTimecodeNote() {
    if (!d || !api || busyKey) return;
    setActionError(null);
    const seconds = parseTimecodeInput(tcInput);
    if (seconds === null) {
      setActionError("Enter a valid timecode like 01:14 or seconds (0-86400).");
      return;
    }
    const parsed = roomTimecodeNoteSchema.safeParse({
      room_id: d.room.id,
      asset_id: tcAssetId,
      timecode_seconds: seconds,
      body: tcBody,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Write a timecode note.");
      return;
    }
    setBusyKey("tcNote");
    try {
      const res = await api.rooms.timecodeNotes.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setTcBody("");
      r.reload();
    } catch {
      setActionError("Could not pin timecode note.");
    } finally {
      setBusyKey(null);
    }
  }

  function emitRoomTyping() {
    if (!d) return;
    const now = Date.now();
    if (now - lastRoomTypingRef.current < 2000) return;
    lastRoomTypingRef.current = now;
    const meProfile = d.profiles.get(meId);
    const meName = meProfile?.full_name || (meProfile ? `@${meProfile.handle}` : "Crew");
    void roomChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: meId, name: meName, channel: activeChannel },
    });
  }

  async function sendRoomMessage() {
    if (!d || !api || chatBusy) return;
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setActionError(null);
    if (editingRoomMsg) {
      setChatBusy(true);
      try {
        const res = await api.rooms.messages.edit(editingRoomMsg.id, trimmed);
        if (res.error || !res.data) throw res.error ?? new Error("Edit failed");
        const updated = res.data as MessageRow;
        setRealtimeMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === updated.id);
          if (idx >= 0) {
            const next = prev.slice();
            next[idx] = updated;
            return next;
          }
          return [...prev, updated];
        });
        setEditingRoomMsg(null);
        setChatText("");
        haptic("light");
      } catch {
        setActionError("Could not edit message.");
      } finally {
        setChatBusy(false);
      }
      return;
    }

    const parsed = roomMessageSchema.safeParse({
      room_id: d.room.id,
      channel: activeChannel,
      body: trimmed,
      reply_to_id: replyToMsg?.id ?? null,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Write a message first.");
      return;
    }
    setChatBusy(true);
    try {
      const res = await api.rooms.messages.send(parsed.data);
      if (res.error || !res.data) throw res.error ?? new Error("Send failed");
      const sent = res.data as MessageRow;
      setRealtimeMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent],
      );
      setChatText("");
      setReplyToMsg(null);
      setRoomEmojiOpen(false);
      haptic("light");
    } catch {
      setActionError("Could not send message. Check your connection and retry.");
    } finally {
      setChatBusy(false);
    }
  }

  async function sendRoomExpressive(payload: {
    media_kind: "gif" | "sticker";
    media_url?: string | null;
    sticker_id?: string | null;
    body: string;
  }) {
    if (!d || !api || chatBusy || editingRoomMsg) return;
    setActionError(null);
    setRoomEmojiOpen(false);
    const parsed = roomMessageSchema.safeParse({
      room_id: d.room.id,
      channel: activeChannel,
      body: payload.body,
      reply_to_id: replyToMsg?.id ?? null,
      media_kind: payload.media_kind,
      media_url: payload.media_url ?? null,
      sticker_id: payload.sticker_id ?? null,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Could not send.");
      return;
    }
    setChatBusy(true);
    try {
      const res = await api.rooms.messages.send(parsed.data);
      if (res.error || !res.data) throw res.error ?? new Error("Send failed");
      const sent = res.data as MessageRow;
      setRealtimeMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent],
      );
      setReplyToMsg(null);
      haptic("light");
    } catch {
      setActionError("Could not send expressive media.");
    } finally {
      setChatBusy(false);
    }
  }

  async function toggleRoomReaction(messageId: string, emoji: string) {
    if (!api) return;
    const exists = roomReactions.some(
      (r) =>
        r.message_id === messageId &&
        r.user_id === meId &&
        r.emoji === emoji,
    );
    if (exists) {
      setRoomReactions((prev) =>
        prev.filter(
          (r) =>
            !(
              r.message_id === messageId &&
              r.user_id === meId &&
              r.emoji === emoji
            ),
        ),
      );
      await api.rooms.messages.reactions.remove(messageId, emoji);
    } else {
      setRoomReactions((prev) => [
        ...prev,
        { message_id: messageId, user_id: meId, emoji },
      ]);
      await api.rooms.messages.reactions.add(messageId, emoji);
    }
  }

  async function unsendRoomMessage(messageId: string) {
    if (!api) return;
    const res = await api.rooms.messages.remove(messageId);
    if (res.error || !res.data) {
      setActionError("Could not unsend this message.");
      return;
    }
    const updated = res.data as MessageRow;
    setRealtimeMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === updated.id);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = updated;
        return next;
      }
      return [...prev, updated];
    });
    setRoomReactions((prev) => prev.filter((r) => r.message_id !== messageId));
  }

  async function createTask() {
    if (!d || !api || busyKey) return;
    setActionError(null);
    const parsed = roomTaskSchema.safeParse({
      room_id: d.room.id,
      title: taskTitle,
      department: taskDept,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Enter a task title.");
      return;
    }
    setBusyKey("createTask");
    try {
      const res = await api.rooms.tasks.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setTaskTitle("");
      r.reload();
    } catch {
      setActionError("Could not add task.");
    } finally {
      setBusyKey(null);
    }
  }

  async function advanceTask(task: TaskRow) {
    if (!api || busyKey) return;
    setActionError(null);
    setBusyKey(`task:${task.id}`);
    try {
      const res = await api.rooms.tasks.updateStatus(
        task.id,
        nextTaskStatus(task.status),
      );
      if (res.error) throw res.error;
      haptic("light");
      r.reload();
    } catch {
      setActionError("Could not update task status.");
    } finally {
      setBusyKey(null);
    }
  }

  async function createVaultAsset() {
    if (!d || !api || busyKey) return;
    setAssetError(null);
    const parsed = roomAssetSchema.safeParse({
      room_id: d.room.id,
      name: assetName,
      category: assetCategory,
      version_label: assetVersion.trim() || "v1.0",
      asset_url: assetUrl,
      notes: assetNotes,
    });
    if (!parsed.success) {
      setAssetError(
        parsed.error.issues[0]?.message ??
          "Provide a name and an https:// asset URL.",
      );
      return;
    }
    setBusyKey("createAsset");
    try {
      const res = await api.rooms.assets.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setVaultOpen(false);
      setAssetName("");
      setAssetVersion("v1.0");
      setAssetUrl("");
      setAssetNotes("");
      r.reload();
    } catch {
      setAssetError("Could not save asset link.");
    } finally {
      setBusyKey(null);
    }
  }

  const dailiesAssets = (d?.assets ?? []).filter(
    (a) => a.category === "dailies" || a.category === "audio" || a.category === "camera",
  );
  const vaultAssets = (d?.assets ?? []).filter(
    (a) => vaultFilter === "all" || a.category === vaultFilter,
  );
  const assetById = new Map((d?.assets ?? []).map((a) => [a.id, a]));

  return (
    <DetailScreen
      title={d ? d.room.title : "Project room"}
      kicker={
        d
          ? `Room · ${phaseLabels[d.room.phase as RoomPhase] ?? d.room.phase}`
          : "Project room"
      }
      scroll={false}
    >
      {!roomId ? (
        <View style={{ padding: 20 }}>
          <StatePanel
            error
            title="Room unavailable"
            body="This project room link is invalid."
          >
            <Button title="Back to projects" onPress={() => router.replace("/board")} />
          </StatePanel>
        </View>
      ) : r.loading ? (
        <Busy label="Opening project room…" />
      ) : r.error ? (
        <View style={{ padding: 20 }}>
          <Notice message={r.error} retry={r.reload} />
        </View>
      ) : !d ? (
        <View style={{ padding: 20 }}>
          <StatePanel
            title="Room unavailable"
            body="You need to be on the crew or the creator to enter this room."
          >
            <Button title="Back to projects" onPress={() => router.replace("/board")} />
          </StatePanel>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Horizontal scrollable underline tabs */}
          <View
            style={{
              borderBottomWidth: 1,
              borderBottomColor: "rgba(243,239,233,0.08)",
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityRole="tablist"
              contentContainerStyle={{ paddingHorizontal: 16, gap: 4 }}
            >
              {roomTabs.map((tab) => {
                const on = activeTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      haptic();
                      setActiveTab(tab.key);
                    }}
                    style={{
                      minHeight: 46,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                      borderBottomWidth: 2,
                      borderBottomColor: on ? colors.ember : "transparent",
                    }}
                  >
                    <Text
                      style={{
                        color: on ? colors.bone : colors.muted,
                        fontFamily: fonts.bold,
                        fontSize: 15,
                      }}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {actionError ? (
            <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
              <Notice message={actionError} />
            </View>
          ) : null}

          {activeTab === "chat" ? (
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              keyboardVerticalOffset={90}
            >
              {/* 4 channel pills */}
              <View style={{ paddingVertical: 12 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                >
                  {roomChannels.map((ch) => {
                    const count = allMergedMessages.filter(
                      (m) => m.channel === ch,
                    ).length;
                    return (
                      <Pill
                        key={ch}
                        label={`${channelLabels[ch]} (${count})`}
                        on={activeChannel === ch}
                        onPress={() => setActiveChannel(ch)}
                      />
                    );
                  })}
                </ScrollView>
              </View>

              <View
                style={{
                  paddingHorizontal: 20,
                  paddingBottom: 6,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Kicker color={live ? colors.lime : colors.faint}>
                  {channelLabels[activeChannel]} · {live ? "Live" : "Connecting"}
                </Kicker>
                <Kicker color={colors.muted}>{presenceCount} here</Kicker>
              </View>

              <FlatList
                ref={chatListRef}
                data={mergedMessages}
                keyExtractor={(item) => item.id}
                style={{ flex: 1 }}
                contentContainerStyle={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  gap: 4,
                }}
                keyboardShouldPersistTaps="handled"
                onScrollToIndexFailed={() => {}}
                onContentSizeChange={() =>
                  chatListRef.current?.scrollToEnd({ animated: false })
                }
                ListEmptyComponent={
                  <Muted>
                    No messages in {channelLabels[activeChannel]} yet. Start the thread below.
                  </Muted>
                }
                ListFooterComponent={
                  typingByChannel[activeChannel] ? (
                    <Text
                      style={{
                        color: colors.pink,
                        fontFamily: fonts.medium,
                        fontSize: 12,
                        marginTop: 6,
                      }}
                    >
                      {typingByChannel[activeChannel]} is typing…
                    </Text>
                  ) : undefined
                }
                renderItem={({ item, index }) => {
                  const prev = index > 0 ? mergedMessages[index - 1] : undefined;
                  const showDate =
                    !prev ||
                    !isSameCalendarDay(prev.created_at, item.created_at);

                  if (item.is_system) {
                    return (
                      <View>
                        {showDate ? (
                          <View
                            style={{
                              alignSelf: "center",
                              marginVertical: 8,
                              paddingHorizontal: 12,
                              paddingVertical: 4,
                              borderRadius: radius.pill,
                              backgroundColor: "rgba(243,239,233,0.05)",
                            }}
                          >
                            <Text
                              style={{
                                color: colors.faint,
                                fontFamily: fonts.monoBold,
                                fontSize: 10,
                              }}
                            >
                              {formatDateDivider(item.created_at)}
                            </Text>
                          </View>
                        ) : null}
                        <View
                          style={{
                            alignSelf: "center",
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            borderRadius: radius.pill,
                            backgroundColor: colors.ink,
                            borderWidth: 1,
                            borderColor: colors.lineFaint,
                            marginVertical: 4,
                          }}
                        >
                          <Text
                            style={{
                              color: colors.muted,
                              fontFamily: fonts.mono,
                              fontSize: 11,
                              textAlign: "center",
                            }}
                          >
                            {item.body}
                          </Text>
                        </View>
                      </View>
                    );
                  }

                  const mine = item.sender_id === meId;
                  const deleted = Boolean(item.deleted_at);
                  const grouped = shouldGroupWithPrevious(prev, item);
                  const sender = d.profiles.get(item.sender_id);
                  const senderName =
                    sender?.full_name ||
                    (sender?.handle ? `@${sender.handle}` : "Crew");
                  const quoted = item.reply_to_id
                    ? roomMessageById.get(item.reply_to_id)
                    : undefined;
                  const msgReactions = roomReactionsByMsg.get(item.id) ?? [];
                  const segments = deleted
                    ? []
                    : parseMessageSegments(item.body);

                  return (
                    <View style={{ marginTop: grouped ? 2 : 8 }}>
                      {showDate ? (
                        <View
                          style={{
                            alignSelf: "center",
                            marginVertical: 8,
                            paddingHorizontal: 12,
                            paddingVertical: 4,
                            borderRadius: radius.pill,
                            backgroundColor: "rgba(243,239,233,0.05)",
                          }}
                        >
                          <Text
                            style={{
                              color: colors.faint,
                              fontFamily: fonts.monoBold,
                              fontSize: 10,
                            }}
                          >
                            {formatDateDivider(item.created_at)}
                          </Text>
                        </View>
                      ) : null}

                      {!grouped && !mine ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            marginBottom: 4,
                          }}
                        >
                          <Avatar
                            picKey={sender?.profile_pic_key}
                            name={senderName}
                            size={20}
                          />
                          <Text
                            style={{
                              color: colors.pink,
                              fontFamily: fonts.bold,
                              fontSize: 11.5,
                            }}
                          >
                            {senderName}
                          </Text>
                        </View>
                      ) : null}

                      {(() => {
                        const jumboCount =
                          !deleted && !item.media_kind && !quoted
                            ? countStandaloneEmojis(item.body)
                            : 0;
                        const isGif =
                          !deleted &&
                          item.media_kind === "gif" &&
                          isAllowedExpressiveMediaUrl(item.media_url);
                        const builtInSticker =
                          !deleted && item.media_kind === "sticker"
                            ? getArcenraySticker(item.sticker_id)
                            : null;
                        const isRemoteSticker =
                          !deleted &&
                          item.media_kind === "sticker" &&
                          !builtInSticker &&
                          isAllowedExpressiveMediaUrl(item.media_url);
                        const isExpressiveBubble =
                          jumboCount > 0 ||
                          isGif ||
                          Boolean(builtInSticker) ||
                          isRemoteSticker;

                        return (
                      <Pressable
                        onLongPress={() => {
                          haptic();
                          setActionRoomMsg(item);
                        }}
                        style={{
                          alignSelf: mine ? "flex-end" : "flex-start",
                          maxWidth: "85%",
                          paddingHorizontal: isExpressiveBubble ? 2 : 14,
                          paddingVertical: isExpressiveBubble ? 2 : 10,
                          borderRadius: 20,
                          borderBottomRightRadius: mine ? 6 : 20,
                          borderBottomLeftRadius: mine ? 20 : 6,
                          backgroundColor:
                            deleted || isExpressiveBubble
                              ? "transparent"
                              : mine
                                ? colors.bone
                                : colors.graphite,
                          borderWidth: deleted ? 1 : 0,
                          borderStyle: deleted ? "dashed" : "solid",
                          borderColor: colors.line,
                          gap: 5,
                        }}
                      >
                        {quoted && !deleted ? (
                          <View
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 10,
                              borderLeftWidth: 3,
                              borderLeftColor: mine ? colors.ember : colors.pink,
                              backgroundColor: mine
                                ? "rgba(14,15,14,0.08)"
                                : "rgba(14,15,14,0.35)",
                              gap: 2,
                            }}
                          >
                            <Text
                              style={{
                                color: mine ? colors.ember : colors.pink,
                                fontFamily: fonts.bold,
                                fontSize: 11,
                              }}
                            >
                              {quoted.sender_id === meId
                                ? "You"
                                : d.profiles.get(quoted.sender_id)?.full_name ||
                                  "Crew"}
                            </Text>
                            <Text
                              numberOfLines={2}
                              style={{
                                color: mine
                                  ? "rgba(14,15,14,0.72)"
                                  : colors.muted,
                                fontFamily: fonts.regular,
                                fontSize: 12,
                              }}
                            >
                              {quoted.deleted_at
                                ? "Message deleted"
                                : quoted.media_kind === "gif"
                                  ? "🎞️ GIF"
                                  : quoted.media_kind === "sticker"
                                    ? `✨ ${getArcenraySticker(quoted.sticker_id)?.label || "Sticker"}`
                                    : quoted.body}
                            </Text>
                          </View>
                        ) : null}

                        {deleted ? (
                          <Text
                            style={{
                              color: colors.faint,
                              fontStyle: "italic",
                              fontSize: 13.5,
                            }}
                          >
                            Message deleted
                          </Text>
                        ) : isGif && item.media_url ? (
                          <Pressable
                            onPress={() =>
                              setRoomGifLightbox({
                                url: item.media_url!,
                                title: item.body || "GIF",
                              })
                            }
                            onLongPress={() => {
                              haptic();
                              setActionRoomMsg(item);
                            }}
                            style={{
                              position: "relative",
                              width: 220,
                              height: 165,
                              borderRadius: 16,
                              overflow: "hidden",
                              backgroundColor: "#141417",
                            }}
                          >
                            <Image
                              source={{ uri: item.media_url }}
                              style={{ width: "100%", height: "100%" }}
                              resizeMode="cover"
                            />
                            <View
                              style={{
                                position: "absolute",
                                left: 8,
                                bottom: 8,
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 6,
                                backgroundColor: "rgba(10, 10, 12, 0.72)",
                              }}
                            >
                              <Text
                                style={{
                                  color: colors.bone,
                                  fontFamily: fonts.bold,
                                  fontSize: 10,
                                }}
                              >
                                GIF
                              </Text>
                            </View>
                          </Pressable>
                        ) : builtInSticker ? (
                          <ArcenraySticker id={builtInSticker.id} size={132} />
                        ) : isRemoteSticker && item.media_url ? (
                          <Image
                            source={{ uri: item.media_url }}
                            style={{ width: 140, height: 140 }}
                            resizeMode="contain"
                          />
                        ) : jumboCount > 0 ? (
                          <Text
                            style={{
                              fontSize: jumboCount === 1 ? 42 : 34,
                              lineHeight: jumboCount === 1 ? 48 : 40,
                            }}
                          >
                            {item.body.trim()}
                          </Text>
                        ) : (
                          <Text
                            selectable
                            style={{
                              color: mine ? colors.void : colors.bone,
                              fontFamily: fonts.regular,
                              fontSize: 15,
                              lineHeight: 21,
                            }}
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
                                    void Linking.openURL(seg.href).catch(
                                      () => {},
                                    )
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
                        <Text
                          style={{
                            color:
                              mine && !isExpressiveBubble
                                ? "rgba(14,15,14,0.55)"
                                : colors.muted,
                            fontFamily: fonts.regular,
                            fontSize: 10,
                            alignSelf: "flex-end",
                          }}
                        >
                          {formatMessageTime(item.created_at)}
                          {item.edited_at && !deleted ? " · edited" : ""}
                        </Text>
                      </Pressable>
                        );
                      })()}

                      {msgReactions.length > 0 ? (
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 4,
                            marginTop: 4,
                            justifyContent: mine ? "flex-end" : "flex-start",
                          }}
                        >
                          {msgReactions.map((r) => (
                            <Pressable
                              key={r.emoji}
                              onPress={() => {
                                haptic();
                                void toggleRoomReaction(item.id, r.emoji);
                              }}
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: radius.pill,
                                backgroundColor: r.mine
                                  ? "rgba(232,82,122,0.16)"
                                  : colors.graphite,
                                borderWidth: 1,
                                borderColor: r.mine ? colors.pink : colors.line,
                              }}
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

              <View
                style={{
                  paddingHorizontal: 14,
                  paddingTop: 8,
                  paddingBottom: Math.max(insets.bottom, 12),
                  borderTopWidth: 1,
                  borderTopColor: colors.lineFaint,
                  backgroundColor: colors.void,
                  gap: 8,
                }}
              >
                {replyToMsg ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 14,
                      backgroundColor: colors.graphite,
                    }}
                  >
                    <View
                      style={{
                        width: 3,
                        alignSelf: "stretch",
                        borderRadius: 2,
                        backgroundColor: colors.pink,
                      }}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          color: colors.bone,
                          fontFamily: fonts.bold,
                          fontSize: 12,
                        }}
                      >
                        Replying to{" "}
                        {replyToMsg.sender_id === meId
                          ? "yourself"
                          : d.profiles.get(replyToMsg.sender_id)?.full_name ||
                            "Crew"}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.muted,
                          fontFamily: fonts.regular,
                          fontSize: 12,
                        }}
                      >
                        {replyToMsg.body}
                      </Text>
                    </View>
                    <Pressable onPress={() => setReplyToMsg(null)}>
                      <IconClose size={16} color={colors.muted} />
                    </Pressable>
                  </View>
                ) : null}

                {editingRoomMsg ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 14,
                      backgroundColor: colors.graphite,
                    }}
                  >
                    <View
                      style={{
                        width: 3,
                        alignSelf: "stretch",
                        borderRadius: 2,
                        backgroundColor: colors.pink,
                      }}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          color: colors.bone,
                          fontFamily: fonts.bold,
                          fontSize: 12,
                        }}
                      >
                        Editing message
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.muted,
                          fontFamily: fonts.regular,
                          fontSize: 12,
                        }}
                      >
                        {editingRoomMsg.body}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setEditingRoomMsg(null);
                        setChatText("");
                      }}
                    >
                      <IconClose size={16} color={colors.muted} />
                    </Pressable>
                  </View>
                ) : null}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-end",
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "flex-end",
                      borderRadius: 22,
                      backgroundColor: colors.graphite,
                      paddingLeft: 14,
                      paddingRight: 6,
                    }}
                  >
                    <TextInput
                      accessibilityLabel={`Message ${channelLabels[activeChannel]}`}
                      value={chatText}
                      onChangeText={(val) => {
                        setChatText(val);
                        if (!editingRoomMsg && val.trim()) emitRoomTyping();
                      }}
                      multiline
                      maxLength={4000}
                      placeholder={
                        editingRoomMsg
                          ? "Edit message…"
                          : `Message #${activeChannel}`
                      }
                      placeholderTextColor={colors.faint}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        maxHeight: 120,
                        paddingVertical: 11,
                        color: colors.text,
                        fontFamily: fonts.regular,
                        fontSize: 15,
                      }}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Choose emoji"
                      onPress={() => setRoomEmojiOpen(true)}
                      style={{
                        width: 34,
                        height: 44,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <IconSmile size={19} color={colors.muted} />
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      editingRoomMsg ? "Save edit" : "Send room message"
                    }
                    disabled={chatBusy || !chatText.trim()}
                    onPress={() => void sendRoomMessage()}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: chatText.trim()
                        ? colors.ember
                        : colors.graphite,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: pressed || chatBusy ? 0.7 : 1,
                    })}
                  >
                    {editingRoomMsg ? (
                      <IconCheck size={18} color={colors.white} />
                    ) : (
                      <IconSend size={17} color={colors.white} />
                    )}
                  </Pressable>
                </View>
              </View>

              <ExpressivePickerSheet
                visible={roomEmojiOpen}
                api={api}
                mode="composer"
                onSelectEmoji={(emoji) =>
                  setChatText((v) => (v + emoji).slice(0, 4000))
                }
                onSelectGif={(gif: GifSearchItem) =>
                  void sendRoomExpressive({
                    media_kind: "gif",
                    media_url: gif.url,
                    body: gif.title || "Sent a GIF",
                  })
                }
                onSelectSticker={(sticker) =>
                  void sendRoomExpressive({
                    media_kind: "sticker",
                    sticker_id: sticker.stickerId ?? null,
                    media_url: sticker.mediaUrl ?? null,
                    body: sticker.label || "Sticker",
                  })
                }
                onClose={() => setRoomEmojiOpen(false)}
              />

              <ExpressivePickerSheet
                visible={Boolean(reactingRoomMsgId)}
                mode="reaction"
                onSelectEmoji={(emoji) => {
                  if (reactingRoomMsgId) {
                    void toggleRoomReaction(reactingRoomMsgId, emoji);
                    setReactingRoomMsgId(null);
                  }
                }}
                onClose={() => setReactingRoomMsgId(null)}
              />

              <ImageLightboxModal
                visible={Boolean(roomGifLightbox)}
                url={roomGifLightbox?.url ?? null}
                name={roomGifLightbox?.title ?? "GIF"}
                onClose={() => setRoomGifLightbox(null)}
              />

              <MessageActionSheet
                visible={Boolean(actionRoomMsg)}
                isMine={actionRoomMsg?.sender_id === meId}
                isDeleted={Boolean(actionRoomMsg?.deleted_at)}
                onReact={(emoji) => {
                  if (actionRoomMsg) {
                    void toggleRoomReaction(actionRoomMsg.id, emoji);
                  }
                }}
                onMoreReactions={
                  actionRoomMsg && !actionRoomMsg.deleted_at
                    ? () => setReactingRoomMsgId(actionRoomMsg.id)
                    : undefined
                }
                onReply={() => {
                  if (actionRoomMsg) {
                    setEditingRoomMsg(null);
                    setReplyToMsg(actionRoomMsg);
                  }
                }}
                onCopy={() => {
                  if (actionRoomMsg) {
                    void Share.share({ message: actionRoomMsg.body });
                  }
                }}
                onEdit={
                  actionRoomMsg?.sender_id === meId && !actionRoomMsg?.media_kind
                    ? () => {
                        setReplyToMsg(null);
                        setEditingRoomMsg(actionRoomMsg);
                        setChatText(actionRoomMsg.body);
                      }
                    : undefined
                }
                onDelete={
                  actionRoomMsg?.sender_id === meId
                    ? () => void unsendRoomMessage(actionRoomMsg.id)
                    : undefined
                }
                onClose={() => setActionRoomMsg(null)}
              />
            </KeyboardAvoidingView>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                padding: 20,
                paddingBottom: 48 + insets.bottom,
                gap: 20,
              }}
            >
              {/* OVERVIEW TAB */}
              {activeTab === "overview" ? (
                <>
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <Kicker color={colors.orange}>Production overview</Kicker>
                    <SectionTitle size={24}>{d.room.title}</SectionTitle>
                    {d.room.synopsis ? (
                      <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                        {d.room.synopsis}
                      </Text>
                    ) : null}

                    <View style={{ gap: 8 }}>
                      <Kicker>Stage</Kicker>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {roomPhases.map((phase) => (
                          <Pill
                            key={phase}
                            label={phaseLabels[phase]}
                            on={d.room.phase === phase}
                            disabled={!d.isOwner || !!busyKey}
                            onPress={() => void switchPhase(phase)}
                          />
                        ))}
                      </View>
                      {!d.isOwner ? (
                        <Muted>Only the creator can change the stage.</Muted>
                      ) : null}
                    </View>
                  </View>

                  {/* Call link & Meetings hub */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: d.room.huddle_url ? colors.plum : colors.graphite,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Kicker color={colors.pink}>Meetings &amp; call link</Kicker>
                      {detectMeetingProvider(d.room.huddle_url) ? (
                        <OutlinedChip
                          label={detectMeetingProvider(d.room.huddle_url)!.label}
                          tone="filled"
                        />
                      ) : null}
                    </View>
                    {d.room.huddle_url ? (
                      <>
                        <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                          A call link is saved for this room.
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.chead, fontFamily: fonts.mono, fontSize: 12 }}
                        >
                          {d.room.huddle_url}
                        </Text>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                          <Button
                            title={`Join ${detectMeetingProvider(d.room.huddle_url)?.label ?? "call"}`}
                            variant="primary"
                            size="md"
                            onPress={() => void openExternalUrl(d.room.huddle_url)}
                          />
                          {d.isOwner ? (
                            <Button
                              title="Edit link"
                              variant="ghost"
                              size="md"
                              onPress={() => {
                                setHuddleError(null);
                                setHuddleInput(d.room.huddle_url ?? "");
                                setHuddleOpen(true);
                              }}
                            />
                          ) : null}
                        </View>
                      </>
                    ) : (
                      <>
                        <Muted>No call link yet. Start a free Google Meet or instant Jitsi room.</Muted>
                        {d.isOwner ? (
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                            <Button
                              title="Start Google Meet"
                              variant="primary"
                              size="sm"
                              onPress={() => void startGoogleMeet()}
                            />
                            <Button
                              title="Instant Jitsi room"
                              variant="ghost"
                              size="sm"
                              busy={busyKey === "jitsi"}
                              disabled={!!busyKey}
                              onPress={() => void createJitsiCall()}
                            />
                            <Button
                              title="Paste link"
                              variant="ghost"
                              size="sm"
                              onPress={() => {
                                setHuddleError(null);
                                setHuddleInput("");
                                setHuddleOpen(true);
                              }}
                            />
                          </View>
                        ) : null}
                      </>
                    )}
                    <Button
                      title="Schedule on Google Calendar"
                      variant="ghost"
                      size="sm"
                      onPress={() =>
                        void openExternalUrl(
                          buildGoogleCalendarEventUrl({
                            title: `${d.room.title} — Crew Call`,
                            details: d.room.huddle_url
                              ? `Join call: ${d.room.huddle_url}`
                              : d.room.synopsis || "Arcenray Project Room call",
                            location: d.room.huddle_url ?? d.locationCity ?? undefined,
                          }),
                        )
                      }
                    />
                  </View>

                  {/* Shoot Weather & Golden Hour */}
                  {d.shootWeather ? (
                    <View
                      style={{
                        padding: 20,
                        borderRadius: radius.card,
                        backgroundColor: colors.graphite,
                        gap: 10,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Kicker color={colors.orange}>
                          Shoot weather · {d.shootWeather.city}
                        </Kicker>
                        <OutlinedChip label="Open-Meteo" tone="neutral" />
                      </View>
                      <Text style={{ color: colors.bone, fontFamily: fonts.bold, fontSize: 16 }}>
                        {d.shootWeather.condition} · {d.shootWeather.tempMinC}°–{d.shootWeather.tempMaxC}°C
                        {d.shootWeather.precipitationProbability !== null
                          ? ` (${d.shootWeather.precipitationProbability}% rain)`
                          : ""}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.mono, fontSize: 12 }}>
                        Morning golden hour: {d.shootWeather.morningGoldenHour}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.mono, fontSize: 12 }}>
                        Evening golden hour: {d.shootWeather.eveningGoldenHour}
                      </Text>
                    </View>
                  ) : null}

                  {/* Crew */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ gap: 4 }}>
                      <Kicker>Crew</Kicker>
                      <SectionTitle size={20}>
                        Collaborators ({d.members.length})
                      </SectionTitle>
                    </View>
                    {d.members.map((member) => {
                      const profile = d.profiles.get(member.profile_id);
                      return (
                        <Pressable
                          key={member.profile_id}
                          accessibilityRole="link"
                          disabled={!profile}
                          onPress={() =>
                            profile &&
                            router.push({
                              pathname: "/u/[handle]",
                              params: { handle: profile.handle },
                            })
                          }
                          style={({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            padding: 12,
                            borderRadius: radius.input,
                            backgroundColor: colors.ink,
                            borderWidth: 1,
                            borderColor: colors.lineFaint,
                            opacity: pressed ? 0.8 : 1,
                          })}
                        >
                          <Avatar
                            picKey={profile?.profile_pic_key}
                            name={profile?.full_name || profile?.handle || "Crew"}
                            size={40}
                          />
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <Text numberOfLines={1} style={{ color: colors.bone, fontFamily: fonts.bold, fontSize: 15 }}>
                              {profile?.full_name || (profile ? `@${profile.handle}` : "Member")}
                            </Text>
                            {profile ? (
                              <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>
                                @{profile.handle}
                              </Text>
                            ) : null}
                          </View>
                          <OutlinedChip
                            label={member.is_owner ? "Creator" : member.role}
                            tone={member.is_owner ? "filled" : "neutral"}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* SCRIPT TAB */}
              {activeTab === "script" ? (
                <>
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <Kicker color={colors.orange}>
                        Script · {d.room.script_version}
                      </Kicker>
                      {d.isOwner ? (
                        <Button
                          title="Edit script"
                          variant="ghost"
                          size="sm"
                          onPress={() => {
                            setScriptError(null);
                            setScriptVersionInput(d.room.script_version);
                            setScriptTextInput(d.room.script_text);
                            setScriptOpen(true);
                          }}
                        />
                      ) : null}
                    </View>
                    <View
                      style={{
                        padding: 16,
                        borderRadius: radius.input,
                        backgroundColor: colors.ink,
                        borderWidth: 1,
                        borderColor: colors.lineFaint,
                      }}
                    >
                      {d.room.script_text.trim() ? (
                        <Text
                          selectable
                          style={{
                            color: colors.textSoft,
                            fontFamily: fonts.mono,
                            fontSize: 13,
                            lineHeight: 20,
                          }}
                        >
                          {d.room.script_text}
                        </Text>
                      ) : (
                        <Muted>No screenplay pages added yet.</Muted>
                      )}
                    </View>
                  </View>

                  {/* Margin notes */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ gap: 4 }}>
                      <Kicker color={colors.pink}>Margin notes</Kicker>
                      <SectionTitle size={20}>
                        Script notes ({d.scriptNotes.length})
                      </SectionTitle>
                    </View>

                    {d.scriptNotes.length === 0 ? (
                      <Muted>Pin scene-specific notes for the crew below.</Muted>
                    ) : (
                      d.scriptNotes.map((note) => {
                        const author = d.profiles.get(note.author_id);
                        return (
                          <View
                            key={note.id}
                            style={{
                              padding: 14,
                              borderRadius: radius.input,
                              backgroundColor: colors.ink,
                              borderWidth: 1,
                              borderColor: colors.lineFaint,
                              gap: 6,
                            }}
                          >
                            <Kicker color={colors.orange}>{note.scene_heading}</Kicker>
                            <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                              {note.body}
                            </Text>
                            <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 11 }}>
                              {author?.full_name || (author ? `@${author.handle}` : "Crew")} ·{" "}
                              {formatTime(note.created_at)}
                            </Text>
                          </View>
                        );
                      })
                    )}

                    <View style={{ gap: 10, paddingTop: 4 }}>
                      <Field
                        label="Scene heading"
                        value={sceneHeading}
                        onChangeText={setSceneHeading}
                        maxLength={160}
                        placeholder="INT. SOUND BOOTH - NIGHT"
                        style={{ fontFamily: fonts.mono, fontSize: 13 }}
                      />
                      <Field
                        label="Margin note"
                        value={marginBody}
                        onChangeText={setMarginBody}
                        maxLength={1000}
                        multiline
                        placeholder="Pacing, lighting, or sound note on this scene"
                      />
                      <Button
                        title="Add margin note"
                        variant="accent"
                        size="md"
                        busy={busyKey === "scriptNote"}
                        disabled={!!busyKey}
                        onPress={() => void addScriptNote()}
                      />
                    </View>
                  </View>

                  {/* Shotlist */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <View style={{ gap: 2 }}>
                        <Kicker>Storyboard</Kicker>
                        <SectionTitle size={20}>
                          Shotlist ({d.shots.length})
                        </SectionTitle>
                      </View>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <Button
                          title="Excalidraw"
                          variant="ghost"
                          size="sm"
                          onPress={() => void openExternalUrl("https://excalidraw.com/")}
                        />
                        <Button
                          title="Add shot"
                          variant="ghost"
                          size="sm"
                          icon={<IconPlus size={14} color={colors.white} />}
                          onPress={() => {
                            setShotError(null);
                            setShotOpen(true);
                          }}
                        />
                      </View>
                    </View>

                    {d.shots.length === 0 ? (
                      <Muted>No shots logged yet. Add shots as coverage is planned.</Muted>
                    ) : (
                      d.shots.map((shot) => {
                        const tone =
                          shot.status === "approved"
                            ? "filled"
                            : shot.status === "shot"
                              ? "open"
                              : "neutral";
                        return (
                          <View
                            key={shot.id}
                            style={{
                              padding: 14,
                              borderRadius: radius.input,
                              backgroundColor: colors.ink,
                              borderWidth: 1,
                              borderColor: colors.lineFaint,
                              gap: 10,
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                              <Text style={{ color: colors.bone, fontFamily: fonts.monoBold, fontSize: 14 }}>
                                {shot.shot_code}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Advance shot ${shot.shot_code} status`}
                                disabled={busyKey === `shot:${shot.id}`}
                                onPress={() => void toggleShotStatus(shot)}
                                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                              >
                                <OutlinedChip label={shotStatusLabel(shot.status)} tone={tone} />
                              </Pressable>
                            </View>
                            {(shot.lens || shot.movement || shot.audio_cue) ? (
                              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 }}>
                                {[shot.lens, shot.movement, shot.audio_cue]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })
                    )}
                  </View>
                </>
              ) : null}

              {/* DAILIES TAB */}
              {activeTab === "dailies" ? (
                <>
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ gap: 4 }}>
                      <Kicker color={colors.orange}>Cuts &amp; audio</Kicker>
                      <SectionTitle size={22}>
                        Clips &amp; tracks ({dailiesAssets.length})
                      </SectionTitle>
                    </View>

                    {dailiesAssets.length === 0 ? (
                      <Muted>
                        No cuts, camera, or audio links yet. Add one in Files to review here.
                      </Muted>
                    ) : (
                      dailiesAssets.map((asset) => (
                        <View
                          key={asset.id}
                          style={{
                            padding: 14,
                            borderRadius: radius.input,
                            backgroundColor: colors.ink,
                            borderWidth: 1,
                            borderColor: colors.lineFaint,
                            gap: 10,
                          }}
                        >
                          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                            <Text style={{ flex: 1, color: colors.bone, fontFamily: fonts.bold, fontSize: 15 }}>
                              {asset.name}
                            </Text>
                            <OutlinedChip
                              label={`${categoryLabels[asset.category as AssetCategory] ?? asset.category} · ${asset.version_label}`}
                              tone="neutral"
                            />
                          </View>
                          {asset.notes ? (
                            <Muted>{asset.notes}</Muted>
                          ) : null}
                          <RoomCutPreview
                            asset={asset}
                            onOpenExternal={(url) => void openExternalUrl(url)}
                          />
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                            <Button
                              title="Open link"
                              variant="ghost"
                              size="sm"
                              onPress={() => void openExternalUrl(asset.asset_url)}
                            />
                            <Button
                              title={tcAssetId === asset.id ? "Pinning note" : "Target for note"}
                              variant="ghost"
                              size="sm"
                              onPress={() =>
                                setTcAssetId((prev) => (prev === asset.id ? null : asset.id))
                              }
                            />
                          </View>
                        </View>
                      ))
                    )}
                  </View>

                  {/* Timecode-pinned notes */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ gap: 4 }}>
                      <Kicker color={colors.pink}>Timestamp notes</Kicker>
                      <SectionTitle size={20}>
                        Pinned feedback ({d.timecodeNotes.length})
                      </SectionTitle>
                    </View>

                    {d.timecodeNotes.length === 0 ? (
                      <Muted>No timestamp notes yet. Pin a note below.</Muted>
                    ) : (
                      d.timecodeNotes.map((note) => {
                        const author = d.profiles.get(note.author_id);
                        const linkedAsset = note.asset_id ? assetById.get(note.asset_id) : null;
                        return (
                          <View
                            key={note.id}
                            style={{
                              padding: 14,
                              borderRadius: radius.input,
                              backgroundColor: colors.ink,
                              borderWidth: 1,
                              borderColor: colors.lineFaint,
                              gap: 8,
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                              <View
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 4,
                                  borderRadius: radius.tag,
                                  borderWidth: 1,
                                  borderColor: "rgba(232,82,122,0.40)",
                                }}
                              >
                                <Text style={{ color: colors.pink, fontFamily: fonts.monoBold, fontSize: 12 }}>
                                  {formatTimecode(note.timecode_seconds)}
                                </Text>
                              </View>
                              {linkedAsset ? (
                                <Text numberOfLines={1} style={{ flex: 1, color: colors.muted, fontFamily: fonts.medium, fontSize: 12, textAlign: "right" }}>
                                  {linkedAsset.name}
                                </Text>
                              ) : null}
                            </View>
                            <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                              {note.body}
                            </Text>
                            <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 11 }}>
                              {author?.full_name || (author ? `@${author.handle}` : "Crew")} ·{" "}
                              {formatTime(note.created_at)}
                            </Text>
                          </View>
                        );
                      })
                    )}

                    <View style={{ gap: 10, paddingTop: 4 }}>
                      {dailiesAssets.length > 0 ? (
                        <View style={{ gap: 8 }}>
                          <Kicker>Target clip (optional)</Kicker>
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                            <Pill
                              label="General"
                              on={tcAssetId === null}
                              onPress={() => setTcAssetId(null)}
                            />
                            {dailiesAssets.map((asset) => (
                              <Pill
                                key={asset.id}
                                label={asset.name}
                                on={tcAssetId === asset.id}
                                onPress={() => setTcAssetId(asset.id)}
                              />
                            ))}
                          </View>
                        </View>
                      ) : null}

                      <Field
                        label="Timecode (MM:SS or seconds)"
                        value={tcInput}
                        onChangeText={setTcInput}
                        placeholder="01:14"
                        style={{ fontFamily: fonts.mono, fontSize: 14 }}
                      />
                      <Field
                        label="Note"
                        value={tcBody}
                        onChangeText={setTcBody}
                        maxLength={1000}
                        multiline
                        placeholder="Trim 12 frames off booth door close"
                      />
                      <Button
                        title="Save timestamp note"
                        variant="accent"
                        size="md"
                        busy={busyKey === "tcNote"}
                        disabled={!!busyKey}
                        onPress={() => void addTimecodeNote()}
                      />
                    </View>
                  </View>
                </>
              ) : null}

              {/* TASKS TAB */}
              {activeTab === "tasks" ? (
                <>
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <View style={{ gap: 4 }}>
                      <Kicker color={colors.orange}>Checklist</Kicker>
                      <SectionTitle size={22}>
                        To-dos ({d.tasks.length})
                      </SectionTitle>
                    </View>

                    {d.tasks.length === 0 ? (
                      <Muted>No to-dos yet. Keep track of what needs doing below.</Muted>
                    ) : (
                      d.tasks.map((task) => {
                        const tone =
                          task.status === "locked"
                            ? "filled"
                            : task.status === "in_progress"
                              ? "open"
                              : "neutral";
                        return (
                          <View
                            key={task.id}
                            style={{
                              padding: 14,
                              borderRadius: radius.input,
                              backgroundColor: colors.ink,
                              borderWidth: 1,
                              borderColor: colors.lineFaint,
                              gap: 10,
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                              <Kicker color={colors.orange}>{task.department}</Kicker>
                              <OutlinedChip label={taskStatusLabel(task.status)} tone={tone} />
                            </View>
                            <Text style={{ color: colors.bone, fontFamily: fonts.bold, fontSize: 16 }}>
                              {task.title}
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-start" }}>
                              <Button
                                title={
                                  task.status === "locked"
                                    ? "Reopen"
                                    : task.status === "in_progress"
                                      ? "Mark done"
                                      : "Start"
                                }
                                variant="ghost"
                                size="sm"
                                busy={busyKey === `task:${task.id}`}
                                disabled={!!busyKey}
                                icon={
                                  task.status === "in_progress" ? (
                                    <IconCheck size={14} color={colors.white} />
                                  ) : undefined
                                }
                                onPress={() => void advanceTask(task)}
                              />
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>

                  {/* Add task */}
                  <View
                    style={{
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: colors.graphite,
                      gap: 14,
                    }}
                  >
                    <Kicker color={colors.pink}>Add to-do</Kicker>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {taskDepartments.map((dept) => (
                        <Pill
                          key={dept}
                          label={dept}
                          on={taskDept === dept}
                          onPress={() => setTaskDept(dept)}
                        />
                      ))}
                    </View>
                    <Field
                      label="To-do"
                      value={taskTitle}
                      onChangeText={setTaskTitle}
                      maxLength={200}
                      placeholder="e.g. Lock sound stems for reel 1"
                    />
                    <Button
                      title="Add to-do"
                      variant="accent"
                      size="md"
                      busy={busyKey === "createTask"}
                      disabled={!!busyKey}
                      onPress={() => void createTask()}
                    />
                  </View>
                </>
              ) : null}

              {/* FILES TAB */}
              {activeTab === "vault" ? (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <View style={{ gap: 2 }}>
                      <Kicker color={colors.orange}>Shared links</Kicker>
                      <SectionTitle size={22}>Files ({d.assets.length})</SectionTitle>
                    </View>
                    <Button
                      title="Add link"
                      variant="accent"
                      size="sm"
                      icon={<IconPlus size={14} color={colors.white} />}
                      onPress={() => {
                        setAssetError(null);
                        setVaultOpen(true);
                      }}
                    />
                  </View>

                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {ROOM_QUICK_TEMPLATES.map((tpl) => (
                      <Pill
                        key={tpl.id}
                        label={tpl.label}
                        on={false}
                        onPress={() => void openExternalUrl(tpl.url)}
                      />
                    ))}
                  </View>

                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <Pill
                      label="All"
                      on={vaultFilter === "all"}
                      onPress={() => setVaultFilter("all")}
                    />
                    {assetCategories.map((cat) => (
                      <Pill
                        key={cat}
                        label={categoryLabels[cat]}
                        on={vaultFilter === cat}
                        onPress={() => setVaultFilter(cat)}
                      />
                    ))}
                  </View>

                  {vaultAssets.length === 0 ? (
                    <StatePanel
                      title="No files here yet"
                      body="Share external https:// links to scripts, LUTs, rough cuts, audio tracks, or schedules."
                    >
                      <Button
                        title="Add a link"
                        onPress={() => {
                          setAssetError(null);
                          setVaultOpen(true);
                        }}
                      />
                    </StatePanel>
                  ) : (
                    vaultAssets.map((asset) => {
                      const uploader = d.profiles.get(asset.uploaded_by);
                      const parsedMedia = parseRoomMediaUrl(asset.asset_url, asset.category);
                      return (
                        <View
                          key={asset.id}
                          style={{
                            padding: 20,
                            borderRadius: radius.card,
                            backgroundColor: colors.graphite,
                            gap: 12,
                          }}
                        >
                          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                            <Kicker color={colors.lime}>
                              {categoryLabels[asset.category as AssetCategory] ?? asset.category}
                              {parsedMedia ? ` · ${parsedMedia.label}` : ""}
                            </Kicker>
                            <OutlinedChip label={asset.version_label} tone="neutral" />
                          </View>
                          <SectionTitle size={20}>{asset.name}</SectionTitle>
                          {asset.notes ? (
                            <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                              {asset.notes}
                            </Text>
                          ) : null}
                          <View
                            style={{
                              padding: 12,
                              borderRadius: radius.input,
                              backgroundColor: colors.ink,
                              borderWidth: 1,
                              borderColor: colors.lineFaint,
                              gap: 4,
                            }}
                          >
                            <Text numberOfLines={1} style={{ color: colors.chead, fontFamily: fonts.mono, fontSize: 12 }}>
                              {asset.asset_url}
                            </Text>
                            <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 11 }}>
                              Added by {uploader?.full_name || (uploader ? `@${uploader.handle}` : "Crew")}
                            </Text>
                          </View>
                          <Button
                            title="Open link"
                            variant="primary"
                            size="sm"
                            onPress={() => void openExternalUrl(asset.asset_url)}
                          />
                        </View>
                      );
                    })
                  )}
                </>
              ) : null}
            </ScrollView>
          )}
        </View>
      )}

      {/* Huddle URL Modal */}
      <Modal
        visible={huddleOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setHuddleOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.void }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              paddingTop: insets.top + 12,
              paddingHorizontal: 20,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.lineFaint,
            }}
          >
            <SectionTitle size={22}>Call link</SectionTitle>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setHuddleOpen(false)}
              icon={<IconClose size={20} color={colors.bone} />}
            />
          </View>
          <View style={{ padding: 20, gap: 16 }}>
            <Notice message={huddleError} />
            <Field
              label="Call URL (https://)"
              value={huddleInput}
              onChangeText={setHuddleInput}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https://meet.example.com/your-call"
              hint="Leave empty to remove the current call link."
            />
            <Button
              title="Save call link"
              variant="accent"
              block
              busy={busyKey === "huddle"}
              disabled={!!busyKey}
              onPress={() => void saveHuddle()}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Script Modal */}
      <Modal
        visible={scriptOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setScriptOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.void }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              paddingTop: insets.top + 12,
              paddingHorizontal: 20,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.lineFaint,
            }}
          >
            <SectionTitle size={22}>Edit screenplay</SectionTitle>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setScriptOpen(false)}
              icon={<IconClose size={20} color={colors.bone} />}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, paddingBottom: 40 + insets.bottom, gap: 16 }}
          >
            <Notice message={scriptError} />
            <Field
              label="Draft version"
              value={scriptVersionInput}
              onChangeText={setScriptVersionInput}
              maxLength={40}
              placeholder="v1.1"
            />
            <Field
              label="Screenplay text"
              value={scriptTextInput}
              onChangeText={setScriptTextInput}
              multiline
              placeholder="INT. ROOM - NIGHT"
              style={{ fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, minHeight: 240 }}
            />
            <Button
              title="Save script"
              variant="accent"
              block
              busy={busyKey === "script"}
              disabled={!!busyKey}
              onPress={() => void saveScript()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Shot Modal */}
      <Modal
        visible={shotOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShotOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.void }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              paddingTop: insets.top + 12,
              paddingHorizontal: 20,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.lineFaint,
            }}
          >
            <SectionTitle size={22}>Add storyboard shot</SectionTitle>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setShotOpen(false)}
              icon={<IconClose size={20} color={colors.bone} />}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, paddingBottom: 40 + insets.bottom, gap: 16 }}
          >
            <Notice message={shotError} />
            <Field
              label="Shot code"
              value={shotCode}
              onChangeText={setShotCode}
              maxLength={40}
              placeholder="1A"
            />
            <Field
              label="Lens (optional)"
              value={shotLens}
              onChangeText={setShotLens}
              maxLength={80}
              placeholder="35mm anamorphic"
            />
            <Field
              label="Camera movement (optional)"
              value={shotMovement}
              onChangeText={setShotMovement}
              maxLength={80}
              placeholder="Slow dolly push"
            />
            <Field
              label="Audio cue (optional)"
              value={shotAudioCue}
              onChangeText={setShotAudioCue}
              maxLength={160}
              placeholder="Room tone + distant rain"
            />
            <Button
              title="Save shot"
              variant="accent"
              block
              busy={busyKey === "createShot"}
              disabled={!!busyKey}
              onPress={() => void createShot()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Vault Asset Modal */}
      <Modal
        visible={vaultOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVaultOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.void }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              paddingTop: insets.top + 12,
              paddingHorizontal: 20,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.lineFaint,
            }}
          >
            <SectionTitle size={22}>Add a link</SectionTitle>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setVaultOpen(false)}
              icon={<IconClose size={20} color={colors.bone} />}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, paddingBottom: 40 + insets.bottom, gap: 16 }}
          >
            <Notice message={assetError} />
            <Field
              label="Asset name"
              value={assetName}
              onChangeText={setAssetName}
              maxLength={180}
              placeholder="Scene 3 assembly cut"
            />
            <View style={{ gap: 8 }}>
              <Kicker>Category</Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {assetCategories.map((cat) => (
                  <Pill
                    key={cat}
                    label={categoryLabels[cat]}
                    on={assetCategory === cat}
                    onPress={() => setAssetCategory(cat)}
                  />
                ))}
              </View>
            </View>
            <Field
              label="Version label"
              value={assetVersion}
              onChangeText={setAssetVersion}
              maxLength={40}
              placeholder="v1.0"
            />
            <Field
              label="Link URL (https://)"
              value={assetUrl}
              onChangeText={setAssetUrl}
              maxLength={1000}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https://drive.example.com/reel-cut"
            />
            <Field
              label="Notes (optional)"
              value={assetNotes}
              onChangeText={setAssetNotes}
              maxLength={1000}
              multiline
              placeholder="Codec, password hint, or review context"
            />
            <Button
              title="Save link"
              variant="accent"
              block
              busy={busyKey === "createAsset"}
              disabled={!!busyKey}
              onPress={() => void createVaultAsset()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </DetailScreen>
  );
}

export default function RoomRoute() {
  return (
    <Gate>
      <RoomContent />
    </Gate>
  );
}
