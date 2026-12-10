"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  buildGoogleCalendarEventUrl,
  buildIcsInvite,
  buildJitsiRoomUrl,
  CHAT_QUICK_REACTIONS,
  countStandaloneEmojis,
  detectMeetingProvider,
  formatDateDivider,
  formatMessageTime,
  getArcenraySticker,
  groupReactions,
  isAllowedExpressiveMediaUrl,
  isSameCalendarDay,
  parseMessageSegments,
  parseRoomMediaUrl,
  ROOM_QUICK_TEMPLATES,
  roomChannelName,
  safeHttpsUrl,
  shouldGroupWithPrevious,
  type ChatReactionRow,
  type Database,
  type GifSearchItem,
  type ShootWeather,
} from "@repo/shared";
import { ArcenraySticker } from "../../../../components/chat/arcenray-sticker";
import { EmojiPicker } from "../../../../components/chat/emoji-picker";
import { ExpressivePicker } from "../../../../components/chat/expressive-picker";
import {
  IconCheck,
  IconClose,
  IconCopy,
  IconEdit,
  IconPause,
  IconPlay,
  IconReply,
  IconSend,
  IconSmile,
  IconTrash,
  IconVolume,
} from "../../../../components/icons";
import { Avatar } from "../../../../components/media";
import { browserApi } from "../../../../lib/client-api";
import { formatClock } from "../../../../lib/feed";
import styles from "./room.module.css";

type ProjectRoom = Database["public"]["Tables"]["project_rooms"]["Row"];
type RoomMessage = Database["public"]["Tables"]["room_messages"]["Row"];
type RoomTask = Database["public"]["Tables"]["room_tasks"]["Row"];
type RoomShot = Database["public"]["Tables"]["room_storyboard_shots"]["Row"];
type RoomAsset = Database["public"]["Tables"]["room_assets"]["Row"];
type RoomTimecodeNote =
  Database["public"]["Tables"]["room_timecode_notes"]["Row"];
type RoomScriptNote = Database["public"]["Tables"]["room_script_notes"]["Row"];

export type RoomMemberProfile = {
  id: string;
  full_name: string;
  handle: string;
  roles: string[];
  location_city: string | null;
  profile_pic_key: string | null;
};

export type RoomMemberView = {
  room_id: string;
  profile_id: string;
  role: string;
  is_owner: boolean;
  joined_at: string;
  profile: RoomMemberProfile | null;
};

type RoomPhase = "pre_prod" | "shoot" | "post" | "wrap";
type RoomTab =
  | "overview"
  | "script"
  | "dailies"
  | "chat"
  | "tasks"
  | "vault";
type RoomChannel = "general" | "camera-lighting" | "sound-score" | "post-edit";
type AssetCategory = "script" | "audio" | "camera" | "dailies" | "docs";
type TaskStatus = "todo" | "in_progress" | "locked";
type ShotStatus = "planned" | "shot" | "approved";

const PHASES: { id: RoomPhase; label: string }[] = [
  { id: "pre_prod", label: "Prep" },
  { id: "shoot", label: "Shoot" },
  { id: "post", label: "Edit" },
  { id: "wrap", label: "Wrap" },
];

const CHANNELS: { id: RoomChannel; label: string; hint: string }[] = [
  { id: "general", label: "General", hint: "Schedule, call times, room updates" },
  {
    id: "camera-lighting",
    label: "Camera & light",
    hint: "Lenses, framing, LUTs, lighting",
  },
  {
    id: "sound-score",
    label: "Sound & music",
    hint: "Tracks, mixes, dialogue, cues",
  },
  {
    id: "post-edit",
    label: "Edit & color",
    hint: "Rough cuts, color, finishing",
  },
];

const ASSET_CATEGORIES: { id: "all" | AssetCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "script", label: "Script" },
  { id: "audio", label: "Audio" },
  { id: "camera", label: "Camera" },
  { id: "dailies", label: "Cuts" },
  { id: "docs", label: "Docs" },
];

const WAVEFORM_BARS = [
  24, 42, 30, 56, 48, 22, 60, 38, 50, 28, 46, 58, 34, 44, 26, 54, 40, 32, 52,
  36, 48, 28, 44, 30,
];

function isAudioAsset(asset: RoomAsset) {
  if (asset.category === "audio") return true;
  return /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(asset.asset_url);
}

function nextShotStatus(current: string): ShotStatus {
  if (current === "planned") return "shot";
  if (current === "shot") return "approved";
  return "planned";
}

function nextTaskStatus(current: string): TaskStatus {
  if (current === "todo") return "in_progress";
  if (current === "in_progress") return "locked";
  return "todo";
}

function parseTimecodeInput(raw: string): number {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, Math.min(86400, Number(trimmed)));
  }
  const parts = trimmed.split(":");
  if (parts.length === 2 && /^\d{1,2}$/.test(parts[0] ?? "") && /^\d{1,2}$/.test(parts[1] ?? "")) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (secs < 60) return Math.max(0, Math.min(86400, mins * 60 + secs));
  }
  return 0;
}

function phaseLabel(phase: string) {
  return PHASES.find((p) => p.id === phase)?.label ?? "Prep";
}

function errorText(err: unknown, fallback: string) {
  if (err && typeof err === "object" && "message" in err && err.message) {
    return String(err.message);
  }
  return fallback;
}

export function RoomWorkspaceClient({
  room: initialRoom,
  locationCity = null,
  viewerId,
  viewerName,
  initialMembers,
  initialMessages,
  initialReactions = [],
  initialTasks,
  initialShots,
  initialAssets,
  initialTimecodeNotes,
  initialScriptNotes,
}: {
  room: ProjectRoom;
  locationCity?: string | null;
  viewerId: string;
  viewerName: string;
  initialMembers: RoomMemberView[];
  initialMessages: RoomMessage[];
  initialReactions?: ChatReactionRow[];
  initialTasks: RoomTask[];
  initialShots: RoomShot[];
  initialAssets: RoomAsset[];
  initialTimecodeNotes: RoomTimecodeNote[];
  initialScriptNotes: RoomScriptNote[];
}) {
  const [room, setRoom] = useState<ProjectRoom>(initialRoom);
  const [activeTab, setActiveTab] = useState<RoomTab>("overview");
  const [presenceCount, setPresenceCount] = useState(1);

  const isOwner = room.owner_id === viewerId;

  // Shared lookup for member names & avatars
  const memberById = useMemo(() => {
    const map = new Map<string, RoomMemberView>();
    for (const m of initialMembers) map.set(m.profile_id, m);
    return map;
  }, [initialMembers]);

  function displayMember(profileId: string) {
    const member = memberById.get(profileId);
    if (!member) return "Crew member";
    return (
      member.profile?.full_name?.trim() ||
      (member.profile?.handle ? `@${member.profile.handle}` : "Crew member")
    );
  }

  // Hero / Overview state
  const [phaseBusy, setPhaseBusy] = useState(false);
  const [phaseError, setPhaseError] = useState("");
  const [huddleOpen, setHuddleOpen] = useState(false);
  const [huddleDraft, setHuddleDraft] = useState(room.huddle_url ?? "");
  const [huddleBusy, setHuddleBusy] = useState(false);
  const [huddleError, setHuddleError] = useState("");
  const [huddleHint, setHuddleHint] = useState("");
  const [shootWeather, setShootWeather] = useState<ShootWeather | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const huddleInputRef = useRef<HTMLInputElement>(null);

  // Script & Storyboard state
  const [scriptView, setScriptView] = useState<"screenplay" | "storyboard">(
    "screenplay",
  );
  const [editingScript, setEditingScript] = useState(false);
  const [scriptDraft, setScriptDraft] = useState(room.script_text);
  const [scriptVersionDraft, setScriptVersionDraft] = useState(
    room.script_version,
  );
  const [scriptBusy, setScriptBusy] = useState(false);
  const [scriptError, setScriptError] = useState("");
  const [scriptNotes, setScriptNotes] =
    useState<RoomScriptNote[]>(initialScriptNotes);
  const [noteScene, setNoteScene] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState("");

  const [shots, setShots] = useState<RoomShot[]>(initialShots);
  const [shotFormOpen, setShotFormOpen] = useState(false);
  const [shotCode, setShotCode] = useState("");
  const [shotLens, setShotLens] = useState("");
  const [shotMovement, setShotMovement] = useState("");
  const [shotAudioCue, setShotAudioCue] = useState("");
  const [shotBusy, setShotBusy] = useState(false);
  const [shotError, setShotError] = useState("");

  // Assets / Vault / Dailies state
  const [assets, setAssets] = useState<RoomAsset[]>(initialAssets);
  const [vaultFilter, setVaultFilter] = useState<"all" | AssetCategory>("all");
  const [vaultName, setVaultName] = useState("");
  const [vaultCategory, setVaultCategory] = useState<AssetCategory>("docs");
  const [vaultVersion, setVaultVersion] = useState("v1.0");
  const [vaultUrl, setVaultUrl] = useState("");
  const [vaultNotes, setVaultNotes] = useState("");
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState("");

  // Dailies player state
  const dailiesAssets = useMemo(
    () =>
      assets.filter((a) => a.category === "dailies" || a.category === "audio"),
    [assets],
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    () =>
      initialAssets.find(
        (a) => a.category === "dailies" || a.category === "audio",
      )?.id ?? null,
  );
  const selectedAsset = useMemo(
    () =>
      dailiesAssets.find((a) => a.id === selectedAssetId) ??
      dailiesAssets[0] ??
      null,
    [dailiesAssets, selectedAssetId],
  );
  const [dailiesFormOpen, setDailiesFormOpen] = useState(false);
  const [cutName, setCutName] = useState("");
  const [cutCategory, setCutCategory] = useState<"dailies" | "audio">(
    "dailies",
  );
  const [cutVersion, setCutVersion] = useState("v1.0");
  const [cutUrl, setCutUrl] = useState("");
  const [cutNotes, setCutNotes] = useState("");
  const [cutBusy, setCutBusy] = useState(false);
  const [cutError, setCutError] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [mediaError, setMediaError] = useState("");

  const [timecodeNotes, setTimecodeNotes] =
    useState<RoomTimecodeNote[]>(initialTimecodeNotes);
  const [tcManual, setTcManual] = useState("00:15");
  const [tcBody, setTcBody] = useState("");
  const [tcBusy, setTcBusy] = useState(false);
  const [tcError, setTcError] = useState("");
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Room chat state
  const [activeChannel, setActiveChannel] = useState<RoomChannel>("general");
  const [messages, setMessages] = useState<RoomMessage[]>(initialMessages);
  const [roomReactions, setRoomReactions] =
    useState<ChatReactionRow[]>(initialReactions);
  const [chatDraft, setChatDraft] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [replyToMsg, setReplyToMsg] = useState<RoomMessage | null>(null);
  const [editingRoomMsg, setEditingRoomMsg] = useState<RoomMessage | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [roomReactionPickerId, setRoomReactionPickerId] = useState<string | null>(null);
  const [roomEmojiOpen, setRoomEmojiOpen] = useState(false);
  const [roomGifLightbox, setRoomGifLightbox] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);
  const [typingByChannel, setTypingByChannel] = useState<Record<string, string>>({});
  const [realtimeState, setRealtimeState] = useState<
    "connecting" | "live" | "offline"
  >("connecting");
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const roomChannelRef = useRef<ReturnType<
    ReturnType<typeof browserApi>["supabase"]["channel"]
  > | null>(null);
  const lastRoomTypingEmitRef = useRef(0);
  const roomTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tasks state
  const [tasks, setTasks] = useState<RoomTask[]>(initialTasks);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDept, setTaskDept] = useState("General");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("todo");
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState("");

  // Reset player state when selected daily asset changes
  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setMediaError("");
    setActiveNoteId(null);
  }, [selectedAsset?.id]);

  // Fetch free shoot weather & golden hour when locationCity is set
  useEffect(() => {
    if (!locationCity?.trim()) return;
    let cancelled = false;
    void fetch(
      `/api/integrations/shoot-weather?city=${encodeURIComponent(locationCity.trim())}`,
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { weather?: ShootWeather | null } | null) => {
        if (!cancelled && payload?.weather) {
          setShootWeather(payload.weather);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locationCity]);

  // Supabase Realtime for room_messages, reactions, typing, and room presence
  useEffect(() => {
    const supabase = browserApi().supabase;
    const channel = supabase
      .channel(roomChannelName(room.id), {
        config: { presence: { key: viewerId } },
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${room.id}`,
        },
        ({ new: row }) => {
          const incoming = row as RoomMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming].sort((a, b) =>
              a.created_at.localeCompare(b.created_at),
            );
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${room.id}`,
        },
        ({ new: row }) => {
          const updated = row as RoomMessage;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m)),
          );
          if (updated.deleted_at) {
            setRoomReactions((prev) =>
              prev.filter((r) => r.message_id !== updated.id),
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
        ({ new: row }) => {
          const r = row as ChatReactionRow;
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
        ({ old: row }) => {
          const r = row as Partial<ChatReactionRow>;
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
        if (!p?.user_id || p.user_id === viewerId || !p.channel) return;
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
        const count = Object.keys(state).length;
        setPresenceCount(Math.max(1, count));
      })
      .subscribe((status) => {
        setRealtimeState(
          status === "SUBSCRIBED"
            ? "live"
            : status === "CLOSED"
              ? "connecting"
              : "offline",
        );
        if (status === "SUBSCRIBED") {
          void channel.track({
            profile_id: viewerId,
            name: viewerName,
            online_at: new Date().toISOString(),
          });
        }
      });

    roomChannelRef.current = channel;

    return () => {
      roomChannelRef.current = null;
      if (roomTypingTimerRef.current) clearTimeout(roomTypingTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [room.id, viewerId, viewerName]);

  // Scroll chat to bottom when active channel or messages change
  const channelMessages = useMemo(
    () => messages.filter((m) => m.channel === activeChannel),
    [messages, activeChannel],
  );
  useEffect(() => {
    if (activeTab !== "chat") return;
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeTab, activeChannel, channelMessages.length]);

  // Phase update
  async function updatePhase(nextPhase: RoomPhase) {
    if (!isOwner || phaseBusy || room.phase === nextPhase) return;
    setPhaseBusy(true);
    setPhaseError("");
    try {
      const { data, error } = await browserApi().rooms.update(room.id, {
        phase: nextPhase,
      });
      if (error || !data) throw error ?? new Error("Could not update phase.");
      setRoom(data);
    } catch (err) {
      setPhaseError(errorText(err, "Could not update room phase."));
    } finally {
      setPhaseBusy(false);
    }
  }

  // Call link update
  async function saveHuddle(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || huddleBusy) return;
    const trimmed = huddleDraft.trim();
    const safeHuddle = trimmed ? safeHttpsUrl(trimmed, 500) : null;
    if (trimmed && !safeHuddle) {
      setHuddleError(
        "Call link must be a valid https:// URL without credentials.",
      );
      return;
    }
    setHuddleBusy(true);
    setHuddleError("");
    setHuddleHint("");
    try {
      const { data, error } = await browserApi().rooms.update(room.id, {
        huddle_url: safeHuddle,
      });
      if (error || !data)
        throw error ?? new Error("Could not update call link.");
      setRoom(data);
      setHuddleOpen(false);
    } catch (err) {
      setHuddleError(errorText(err, "Could not update call link."));
    } finally {
      setHuddleBusy(false);
    }
  }

  async function handleCreateGoogleMeet() {
    if (!isOwner || huddleBusy) return;
    setHuddleBusy(true);
    setHuddleError("");
    setHuddleHint("");
    try {
      const res = await fetch("/api/integrations/google-meet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: room.id, title: room.title }),
      });
      const payload = (await res.json()) as {
        configured?: boolean;
        huddle_url?: string;
        launch_url?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Could not create Google Meet.");
      }
      if (payload.configured && payload.huddle_url) {
        setRoom((prev) => ({ ...prev, huddle_url: payload.huddle_url! }));
        setHuddleDraft(payload.huddle_url);
        setHuddleOpen(false);
        setHuddleHint("Google Meet link created and saved for your crew.");
      } else {
        const launchUrl = payload.launch_url || "https://meet.google.com/new";
        window.open(launchUrl, "_blank", "noopener,noreferrer");
        setHuddleOpen(true);
        setHuddleHint(
          "Google Meet opened in a new tab — copy the meet.google.com link and paste it below to share with your crew.",
        );
        setTimeout(() => huddleInputRef.current?.focus(), 60);
      }
    } catch (err) {
      setHuddleError(errorText(err, "Could not start Google Meet."));
    } finally {
      setHuddleBusy(false);
    }
  }

  async function handleCreateJitsiRoom() {
    if (!isOwner || huddleBusy) return;
    setHuddleBusy(true);
    setHuddleError("");
    setHuddleHint("");
    try {
      const jitsiUrl = buildJitsiRoomUrl(room.id, room.title);
      const { data, error } = await browserApi().rooms.update(room.id, {
        huddle_url: jitsiUrl,
      });
      if (error || !data)
        throw error ?? new Error("Could not create instant room.");
      setRoom(data);
      setHuddleDraft(jitsiUrl);
      setHuddleOpen(false);
      setHuddleHint("Free Jitsi Meet room saved for your crew.");
    } catch (err) {
      setHuddleError(errorText(err, "Could not create instant room."));
    } finally {
      setHuddleBusy(false);
    }
  }

  function downloadRoomIcs() {
    const ics = buildIcsInvite({
      uid: `arcenray-room-${room.id}`,
      title: `${room.title} — Crew Call`,
      description: safeHuddleUrl
        ? `Join call: ${safeHuddleUrl}`
        : room.synopsis || "Arcenray Project Room call",
      location: safeHuddleUrl ?? locationCity ?? undefined,
      url: safeHuddleUrl,
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${room.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "arcenray"}-call.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  // Save screenplay
  async function saveScreenplay(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || scriptBusy) return;
    setScriptBusy(true);
    setScriptError("");
    try {
      const { data, error } = await browserApi().rooms.update(room.id, {
        script_text: scriptDraft,
        script_version: scriptVersionDraft.trim() || "v1.0",
      });
      if (error || !data)
        throw error ?? new Error("Could not save screenplay.");
      setRoom(data);
      setEditingScript(false);
    } catch (err) {
      setScriptError(errorText(err, "Could not save screenplay."));
    } finally {
      setScriptBusy(false);
    }
  }

  // Add script note
  async function addScriptNote(e: FormEvent) {
    e.preventDefault();
    if (noteBusy) return;
    if (!noteScene.trim() || !noteBody.trim()) {
      setNoteError("Add a scene heading and note.");
      return;
    }
    setNoteBusy(true);
    setNoteError("");
    try {
      const { data, error } = await browserApi().rooms.scriptNotes.create({
        room_id: room.id,
        scene_heading: noteScene.trim(),
        body: noteBody.trim(),
      });
      if (error || !data) throw error ?? new Error("Could not add note.");
      setScriptNotes((prev) => [...prev, data]);
      setNoteScene("");
      setNoteBody("");
    } catch (err) {
      setNoteError(errorText(err, "Could not add margin note."));
    } finally {
      setNoteBusy(false);
    }
  }

  // Storyboard shots
  async function addShot(e: FormEvent) {
    e.preventDefault();
    if (shotBusy) return;
    if (!shotCode.trim()) {
      setShotError("Enter a shot code (e.g. SC01-A).");
      return;
    }
    setShotBusy(true);
    setShotError("");
    try {
      const { data, error } = await browserApi().rooms.shots.create({
        room_id: room.id,
        shot_code: shotCode.trim(),
        lens: shotLens.trim(),
        movement: shotMovement.trim(),
        audio_cue: shotAudioCue.trim(),
        status: "planned",
      });
      if (error || !data) throw error ?? new Error("Could not create shot.");
      setShots((prev) => [...prev, data]);
      setShotCode("");
      setShotLens("");
      setShotMovement("");
      setShotAudioCue("");
      setShotFormOpen(false);
    } catch (err) {
      setShotError(errorText(err, "Could not add shot."));
    } finally {
      setShotBusy(false);
    }
  }

  async function cycleShot(shot: RoomShot) {
    const next = nextShotStatus(shot.status);
    setShotError("");
    setShots((prev) =>
      prev.map((s) => (s.id === shot.id ? { ...s, status: next } : s)),
    );
    try {
      const { data, error } = await browserApi().rooms.shots.updateStatus(
        shot.id,
        next,
      );
      if (error || !data) throw error ?? new Error("Could not update shot.");
      setShots((prev) => prev.map((s) => (s.id === shot.id ? data : s)));
    } catch (err) {
      setShots((prev) => prev.map((s) => (s.id === shot.id ? shot : s)));
      setShotError(errorText(err, "Could not update shot status."));
    }
  }

  async function removeShot(shotId: string) {
    setShotError("");
    const prev = shots;
    setShots((list) => list.filter((s) => s.id !== shotId));
    try {
      const { error } = await browserApi().rooms.shots.remove(shotId);
      if (error) throw error;
    } catch (err) {
      setShots(prev);
      setShotError(errorText(err, "Could not remove shot."));
    }
  }

  // Dailies player controls
  function activeMediaElement(): HTMLMediaElement | null {
    if (!selectedAsset) return null;
    return isAudioAsset(selectedAsset) ? audioRef.current : videoRef.current;
  }

  function togglePlay() {
    const el = activeMediaElement();
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => setMediaError("Could not start playback."));
    } else {
      el.pause();
    }
  }

  function seekTo(seconds: number) {
    const el = activeMediaElement();
    if (!el) return;
    const bounded = Math.max(
      0,
      Math.min(seconds, Number.isFinite(el.duration) ? el.duration : seconds),
    );
    el.currentTime = bounded;
    setCurrentTime(bounded);
  }

  function toggleMute() {
    const el = activeMediaElement();
    const next = !muted;
    if (el) el.muted = next;
    setMuted(next);
  }

  async function addDailiesAsset(e: FormEvent) {
    e.preventDefault();
    if (cutBusy) return;
    const safeUrl = safeHttpsUrl(cutUrl, 1000);
    if (!cutName.trim() || !safeUrl) {
      setCutError(
        "Enter a title and a valid https:// media URL without credentials.",
      );
      return;
    }
    setCutBusy(true);
    setCutError("");
    try {
      const { data, error } = await browserApi().rooms.assets.create({
        room_id: room.id,
        name: cutName.trim(),
        category: cutCategory,
        version_label: cutVersion.trim() || "v1.0",
        asset_url: safeUrl,
        notes: cutNotes.trim(),
      });
      if (error || !data)
        throw error ?? new Error("Could not add cut or audio track.");
      setAssets((prev) => [data, ...prev]);
      setSelectedAssetId(data.id);
      setCutName("");
      setCutUrl("");
      setCutNotes("");
      setDailiesFormOpen(false);
    } catch (err) {
      setCutError(errorText(err, "Could not add cut or audio track."));
    } finally {
      setCutBusy(false);
    }
  }

  async function addTimecodeNote(e: FormEvent) {
    e.preventDefault();
    if (tcBusy) return;
    if (!tcBody.trim()) {
      setTcError("Write a note to pin at this timecode.");
      return;
    }
    setTcBusy(true);
    setTcError("");
    const isEmbed = selectedMedia?.mode === "embed";
    const tcSeconds = isEmbed
      ? parseTimecodeInput(tcManual)
      : Math.max(0, Math.min(86400, Math.floor(currentTime)));
    try {
      const { data, error } = await browserApi().rooms.timecodeNotes.create({
        room_id: room.id,
        asset_id: selectedAsset?.id ?? null,
        timecode_seconds: tcSeconds,
        body: tcBody.trim(),
      });
      if (error || !data)
        throw error ?? new Error("Could not save timestamp note.");
      setTimecodeNotes((prev) =>
        [...prev, data].sort(
          (a, b) =>
            a.timecode_seconds - b.timecode_seconds ||
            a.created_at.localeCompare(b.created_at),
        ),
      );
      setActiveNoteId(data.id);
      setTcBody("");
    } catch (err) {
      setTcError(errorText(err, "Could not save timestamp note."));
    } finally {
      setTcBusy(false);
    }
  }

  // Room chat
  const roomMessageById = useMemo(() => {
    const map = new Map<string, RoomMessage>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const roomReactionsByMsg = useMemo(
    () => groupReactions(roomReactions, viewerId),
    [roomReactions, viewerId],
  );

  function emitRoomTyping() {
    const now = Date.now();
    if (now - lastRoomTypingEmitRef.current < 2000) return;
    lastRoomTypingEmitRef.current = now;
    void roomChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: viewerId, name: viewerName, channel: activeChannel },
    });
  }

  async function sendRoomMessage(e?: FormEvent) {
    e?.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed || chatBusy) return;
    setChatBusy(true);
    setChatError("");
    try {
      if (editingRoomMsg) {
        const { data, error } = await browserApi().rooms.messages.edit(
          editingRoomMsg.id,
          trimmed,
        );
        if (error || !data) throw error ?? new Error("Could not edit message.");
        setMessages((prev) =>
          prev.map((m) => (m.id === data.id ? data : m)),
        );
        setEditingRoomMsg(null);
        setChatDraft("");
        return;
      }
      const { data, error } = await browserApi().rooms.messages.send({
        room_id: room.id,
        channel: activeChannel,
        body: trimmed,
        reply_to_id: replyToMsg?.id ?? null,
      });
      if (error || !data) throw error ?? new Error("Could not send message.");
      setMessages((prev) => {
        if (prev.some((m) => m.id === data.id)) return prev;
        return [...prev, data];
      });
      setChatDraft("");
      setReplyToMsg(null);
      setRoomEmojiOpen(false);
    } catch (err) {
      setChatError(errorText(err, "Could not send message."));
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
    if (chatBusy || editingRoomMsg) return;
    setChatBusy(true);
    setChatError("");
    setRoomEmojiOpen(false);
    try {
      const { data, error } = await browserApi().rooms.messages.send({
        room_id: room.id,
        channel: activeChannel,
        body: payload.body,
        reply_to_id: replyToMsg?.id ?? null,
        media_kind: payload.media_kind,
        media_url: payload.media_url ?? null,
        sticker_id: payload.sticker_id ?? null,
      });
      if (error || !data) throw error ?? new Error("Could not send.");
      setMessages((prev) => {
        if (prev.some((m) => m.id === data.id)) return prev;
        return [...prev, data];
      });
      setReplyToMsg(null);
    } catch (err) {
      setChatError(errorText(err, "Could not send expressive media."));
    } finally {
      setChatBusy(false);
    }
  }

  async function toggleRoomReaction(messageId: string, emoji: string) {
    setRoomReactionPickerId(null);
    const exists = roomReactions.some(
      (r) =>
        r.message_id === messageId &&
        r.user_id === viewerId &&
        r.emoji === emoji,
    );
    if (exists) {
      setRoomReactions((prev) =>
        prev.filter(
          (r) =>
            !(
              r.message_id === messageId &&
              r.user_id === viewerId &&
              r.emoji === emoji
            ),
        ),
      );
      await browserApi().rooms.messages.reactions.remove(messageId, emoji);
    } else {
      setRoomReactions((prev) => [
        ...prev,
        { message_id: messageId, user_id: viewerId, emoji },
      ]);
      await browserApi().rooms.messages.reactions.add(messageId, emoji);
    }
  }

  async function confirmDeleteRoomMsg(messageId: string) {
    setConfirmDeleteRoomId(null);
    const { data, error } = await browserApi().rooms.messages.remove(messageId);
    if (error || !data) {
      setChatError("Could not unsend this message.");
      return;
    }
    setMessages((prev) => prev.map((m) => (m.id === data.id ? data : m)));
    setRoomReactions((prev) => prev.filter((r) => r.message_id !== messageId));
  }

  function onChatKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") {
      if (editingRoomMsg) {
        setEditingRoomMsg(null);
        setChatDraft("");
      } else if (replyToMsg) {
        setReplyToMsg(null);
      }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendRoomMessage();
    }
  }

  // Tasks
  async function addTask(e: FormEvent) {
    e.preventDefault();
    if (taskBusy || !taskTitle.trim()) {
      if (!taskTitle.trim()) setTaskError("Enter a task title.");
      return;
    }
    setTaskBusy(true);
    setTaskError("");
    try {
      const { data, error } = await browserApi().rooms.tasks.create({
        room_id: room.id,
        title: taskTitle.trim(),
        department: taskDept.trim() || "General",
        status: taskStatus,
      });
      if (error || !data) throw error ?? new Error("Could not create task.");
      setTasks((prev) => [...prev, data]);
      setTaskTitle("");
    } catch (err) {
      setTaskError(errorText(err, "Could not add task."));
    } finally {
      setTaskBusy(false);
    }
  }

  async function advanceTask(task: RoomTask) {
    const next = nextTaskStatus(task.status);
    setTaskError("");
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)),
    );
    try {
      const { data, error } = await browserApi().rooms.tasks.updateStatus(
        task.id,
        next,
      );
      if (error || !data) throw error ?? new Error("Could not advance task.");
      setTasks((prev) => prev.map((t) => (t.id === task.id ? data : t)));
    } catch (err) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      setTaskError(errorText(err, "Could not update task status."));
    }
  }

  async function removeTask(taskId: string) {
    setTaskError("");
    const prev = tasks;
    setTasks((list) => list.filter((t) => t.id !== taskId));
    try {
      const { error } = await browserApi().rooms.tasks.remove(taskId);
      if (error) throw error;
    } catch (err) {
      setTasks(prev);
      setTaskError(errorText(err, "Could not delete task."));
    }
  }

  // Vault asset creation
  async function addVaultAsset(e: FormEvent) {
    e.preventDefault();
    if (vaultBusy) return;
    const safeUrl = safeHttpsUrl(vaultUrl, 1000);
    if (!vaultName.trim() || !safeUrl) {
      setVaultError(
        "Enter an asset name and a valid https:// link without credentials.",
      );
      return;
    }
    setVaultBusy(true);
    setVaultError("");
    try {
      const { data, error } = await browserApi().rooms.assets.create({
        room_id: room.id,
        name: vaultName.trim(),
        category: vaultCategory,
        version_label: vaultVersion.trim() || "v1.0",
        asset_url: safeUrl,
        notes: vaultNotes.trim(),
      });
      if (error || !data) throw error ?? new Error("Could not add asset.");
      setAssets((prev) => [data, ...prev]);
      setVaultName("");
      setVaultUrl("");
      setVaultNotes("");
    } catch (err) {
      setVaultError(errorText(err, "Could not save file link."));
    } finally {
      setVaultBusy(false);
    }
  }

  // Derived metrics
  const lockedTasksCount = tasks.filter((t) => t.status === "locked").length;
  const approvedShotsCount = shots.filter(
    (s) => s.status === "approved",
  ).length;
  const filteredTimecodeNotes = useMemo(
    () =>
      timecodeNotes.filter(
        (n) => !selectedAsset || n.asset_id === selectedAsset.id || !n.asset_id,
      ),
    [timecodeNotes, selectedAsset],
  );
  const filteredVaultAssets = useMemo(
    () =>
      vaultFilter === "all"
        ? assets
        : assets.filter((a) => a.category === vaultFilter),
    [assets, vaultFilter],
  );
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const safeHuddleUrl = safeHttpsUrl(room.huddle_url, 500);
  const meetingProvider = detectMeetingProvider(safeHuddleUrl);
  const googleCalUrl = buildGoogleCalendarEventUrl({
    title: `${room.title} — Crew Call`,
    details: safeHuddleUrl
      ? `Join call: ${safeHuddleUrl}`
      : room.synopsis || "Arcenray Project Room call",
    location: safeHuddleUrl ?? locationCity ?? undefined,
  });
  const safeSelectedAssetUrl = selectedAsset
    ? safeHttpsUrl(selectedAsset.asset_url, 1000)
    : null;
  const selectedMedia = selectedAsset
    ? parseRoomMediaUrl(selectedAsset.asset_url, selectedAsset.category)
    : null;

  return (
    <main className="app-main">
      {/* Room Hero Header */}
      <section className={styles.hero} aria-label="Project room header">
        <div className={`${styles.banner} spectrum-strip`}>
          <span className={styles.bannerShade} aria-hidden="true" />
        </div>
        <div className={styles.heroCard}>
          <div className={styles.heroIdentity}>
            <p className="kicker">PROJECT ROOM</p>
            <h1 className={styles.title}>{room.title}</h1>
            <div className={styles.heroMeta}>
              <div className={styles.phaseRow} aria-label="Project stage">
                {PHASES.map((p) => {
                  const active = room.phase === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={styles.phasePill}
                      aria-pressed={active}
                      data-active={active ? "true" : undefined}
                      disabled={!isOwner || phaseBusy}
                      onClick={() => void updatePhase(p.id)}
                      title={
                        isOwner
                          ? `Switch phase to ${p.label}`
                          : `Current phase: ${p.label}`
                      }
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <span className={styles.presence}>
                <span className={styles.presenceDot} aria-hidden="true" />
                {presenceCount} active · {initialMembers.length} crew
              </span>
            </div>
            {phaseError ? (
              <p className={styles.errorText} role="alert">
                {phaseError}
              </p>
            ) : null}
          </div>

          <div className={styles.heroActions}>
            {safeHuddleUrl ? (
              <a
                href={safeHuddleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                Join {meetingProvider?.label ?? "call"}
              </a>
            ) : null}
            {isOwner ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setHuddleDraft(safeHuddleUrl ?? "");
                  setHuddleError("");
                  setHuddleHint("");
                  setHuddleOpen((open) => !open);
                }}
              >
                {safeHuddleUrl ? "Edit call link" : "Add call link"}
              </button>
            ) : !safeHuddleUrl ? (
              <span className={styles.faint}>No call link yet</span>
            ) : null}
            <Link
              href={`/publish?fromRoom=${room.id}`}
              className="btn btn-accent"
            >
              Publish film
            </Link>
          </div>
        </div>

        {isOwner && huddleOpen ? (
          <form className={styles.huddleEditor} onSubmit={saveHuddle}>
            <label htmlFor="hero-huddle-url" className="visually-hidden">
              Call link
            </label>
            <input
              ref={huddleInputRef}
              id="hero-huddle-url"
              type="url"
              value={huddleDraft}
              onChange={(e) => setHuddleDraft(e.target.value)}
              placeholder="https://meet.google.com/xxx-xxxx-xxx"
              maxLength={500}
            />
            <button
              type="submit"
              className={`btn btn-primary ${styles.btnSm}`}
              disabled={huddleBusy}
            >
              {huddleBusy ? "Saving..." : "Save call link"}
            </button>
            <button
              type="button"
              className={`btn btn-ghost ${styles.btnSm}`}
              disabled={huddleBusy}
              onClick={() => void handleCreateGoogleMeet()}
            >
              Create Google Meet
            </button>
            <button
              type="button"
              className={`btn btn-ghost ${styles.btnSm}`}
              disabled={huddleBusy}
              onClick={() => void handleCreateJitsiRoom()}
            >
              Instant free room (Jitsi)
            </button>
            <button
              type="button"
              className={`btn btn-ghost ${styles.btnSm}`}
              onClick={() => setHuddleOpen(false)}
            >
              Cancel
            </button>
            {huddleHint ? (
              <span className={styles.successText} role="status">
                {huddleHint}
              </span>
            ) : null}
            {huddleError ? (
              <span className={styles.errorText} role="alert">
                {huddleError}
              </span>
            ) : null}
          </form>
        ) : null}
      </section>

      {/* Underline Scopes Navigation */}
      <nav
        className={styles.scopes}
        role="tablist"
        aria-label="Project room sections"
      >
        {(
          [
            { id: "overview", label: "Overview" },
            {
              id: "script",
              label: "Script & shots",
              count: shots.length,
            },
            {
              id: "dailies",
              label: "Cuts & audio",
              count: dailiesAssets.length,
            },
            { id: "chat", label: "Chat", count: messages.length },
            { id: "tasks", label: "Checklist", count: tasks.length },
            { id: "vault", label: "Files", count: assets.length },
          ] as { id: RoomTab; label: string; count?: number }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className={styles.scope}
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" ? (
              <span className={styles.scopeCount}>{tab.count}</span>
            ) : null}
          </button>
        ))}
      </nav>

      {/* Tab Content */}
      <section className={styles.workspace} aria-live="polite">
        {activeTab === "overview" ? (
          <>
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <span className="kicker">Stage</span>
                <strong className={styles.statValue}>
                  {phaseLabel(room.phase)}
                </strong>
                <span className={styles.faint}>
                  Script {room.script_version}
                </span>
              </div>
              <div className={styles.statCard}>
                <span className="kicker">Checklist done</span>
                <strong className={styles.statValue}>
                  {lockedTasksCount} / {tasks.length}
                </strong>
                <span className={styles.faint}>
                  {tasks.filter((t) => t.status === "in_progress").length} in
                  progress
                </span>
              </div>
              <div className={styles.statCard}>
                <span className="kicker">Shots approved</span>
                <strong className={styles.statValue}>
                  {approvedShotsCount} / {shots.length}
                </strong>
                <span className={styles.faint}>
                  {shots.filter((s) => s.status === "shot").length} shot
                </span>
              </div>
              <div className={styles.statCard}>
                <span className="kicker">Files &amp; cuts</span>
                <strong className={styles.statValue}>{assets.length}</strong>
                <span className={styles.faint}>
                  {dailiesAssets.length} playable cuts or tracks
                </span>
              </div>
            </div>

            <div className={styles.overviewGrid}>
              <div className={styles.card}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionHeading}>About this project</h2>
                  <span className={styles.badge}>{room.script_version}</span>
                </div>
                <p className={styles.muted}>
                  {room.synopsis.trim() ||
                    "No project summary yet. Add your script or publish your film when ready."}
                </p>

                <div className={styles.nestedPane}>
                  <div className={styles.sectionHead}>
                    <div>
                      <p className="kicker">Project stage</p>
                      <p className={styles.faint}>
                        {isOwner
                          ? "Let your crew know where the project is at."
                          : "Only the creator can change the stage."}
                      </p>
                    </div>
                  </div>
                  <div
                    className={styles.phaseRow}
                    style={{ marginTop: 12 }}
                  >
                    {PHASES.map((p) => {
                      const active = room.phase === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={styles.phasePill}
                          aria-pressed={active}
                          disabled={!isOwner || phaseBusy}
                          onClick={() => void updatePhase(p.id)}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.nestedPane}>
                  <div className={styles.sectionHead}>
                    <p className="kicker">Meetings &amp; call link</p>
                    {meetingProvider ? (
                      <span className={styles.badge}>
                        {meetingProvider.label}
                      </span>
                    ) : null}
                  </div>
                  <p className={styles.muted} style={{ marginTop: 6 }}>
                    {safeHuddleUrl ? (
                      <a
                        href={safeHuddleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ textDecoration: "underline" }}
                      >
                        {safeHuddleUrl}
                      </a>
                    ) : (
                      "No call link yet. Start a free Google Meet or instant Jitsi room."
                    )}
                  </p>
                  <div
                    className={styles.formActions}
                    style={{ marginTop: 12 }}
                  >
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          className={`btn btn-ghost ${styles.btnSm}`}
                          disabled={huddleBusy}
                          onClick={() => void handleCreateGoogleMeet()}
                        >
                          Create Google Meet
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost ${styles.btnSm}`}
                          disabled={huddleBusy}
                          onClick={() => void handleCreateJitsiRoom()}
                        >
                          Instant free room (Jitsi)
                        </button>
                      </>
                    ) : null}
                    <a
                      href={googleCalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`btn btn-ghost ${styles.btnSm}`}
                    >
                      Schedule in Google Calendar
                    </a>
                    <button
                      type="button"
                      className={`btn btn-ghost ${styles.btnSm}`}
                      onClick={downloadRoomIcs}
                    >
                      Download .ics
                    </button>
                  </div>
                  {isOwner ? (
                    <form
                      className={styles.formActions}
                      style={{ marginTop: 12 }}
                      onSubmit={saveHuddle}
                    >
                      <input
                        className={styles.inlineInput}
                        style={{ flex: "1 1 240px" }}
                        type="url"
                        value={huddleDraft}
                        onChange={(e) => setHuddleDraft(e.target.value)}
                        placeholder="https://meet.google.com/xxx-xxxx-xxx"
                        maxLength={500}
                      />
                      <button
                        type="submit"
                        className={`btn btn-primary ${styles.btnSm}`}
                        disabled={huddleBusy}
                      >
                        {huddleBusy ? "Saving..." : "Update link"}
                      </button>
                      {huddleHint ? (
                        <span className={styles.successText} role="status">
                          {huddleHint}
                        </span>
                      ) : null}
                      {huddleError ? (
                        <span className={styles.errorText} role="alert">
                          {huddleError}
                        </span>
                      ) : null}
                    </form>
                  ) : null}
                </div>

                {shootWeather ? (
                  <div className={styles.nestedPane}>
                    <div className={styles.sectionHead}>
                      <p className="kicker">
                        Shoot weather &amp; golden hour · {shootWeather.city}
                      </p>
                      <span className={styles.badge}>Open-Meteo</span>
                    </div>
                    <div
                      className={styles.weatherGrid}
                      style={{ marginTop: 10 }}
                    >
                      <div className={styles.weatherItem}>
                        <span className={styles.faint}>Forecast</span>
                        <strong>{shootWeather.condition}</strong>
                        <span className={styles.faint}>
                          {shootWeather.tempMinC}°–{shootWeather.tempMaxC}°C
                          {shootWeather.precipitationProbability !== null
                            ? ` · ${shootWeather.precipitationProbability}% rain`
                            : ""}
                        </span>
                      </div>
                      <div className={styles.weatherItem}>
                        <span className={styles.faint}>Morning golden hour</span>
                        <strong>{shootWeather.morningGoldenHour}</strong>
                        <span className={styles.faint}>
                          Sunrise {shootWeather.sunrise}
                        </span>
                      </div>
                      <div className={styles.weatherItem}>
                        <span className={styles.faint}>Evening golden hour</span>
                        <strong>{shootWeather.eveningGoldenHour}</strong>
                        <span className={styles.faint}>
                          Sunset {shootWeather.sunset}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className={styles.card}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionHeading}>Crew</h2>
                  <span className={styles.faint}>
                    {initialMembers.length} {initialMembers.length === 1 ? "member" : "members"}
                  </span>
                </div>
                <ul className={styles.crewList}>
                  {initialMembers.map((member) => {
                    const name = displayMember(member.profile_id);
                    const handle = member.profile?.handle;
                    return (
                      <li key={member.profile_id} className={styles.crewRow}>
                        <Avatar
                          picKey={member.profile?.profile_pic_key}
                          name={name}
                          size={44}
                        />
                        <div className={styles.crewInfo}>
                          {handle ? (
                            <Link
                              href={`/u/${handle}`}
                              className={styles.crewName}
                            >
                              {name}
                            </Link>
                          ) : (
                            <span className={styles.crewName}>{name}</span>
                          )}
                          <span className={styles.crewRole}>
                            {member.role}
                            {handle ? ` · @${handle}` : ""}
                          </span>
                        </div>
                        {member.is_owner ? (
                          <span className={`${styles.badge} ${styles.badgeAccent}`}>
                            Creator
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </>
        ) : null}

        {activeTab === "script" ? (
          <>
            <div className={styles.sectionHead}>
              <div
                className={styles.segmented}
                role="group"
                aria-label="Script and storyboard mode"
              >
                <button
                  type="button"
                  className={styles.segmentBtn}
                  aria-pressed={scriptView === "screenplay"}
                  onClick={() => setScriptView("screenplay")}
                >
                  Script
                </button>
                <button
                  type="button"
                  className={styles.segmentBtn}
                  aria-pressed={scriptView === "storyboard"}
                  onClick={() => setScriptView("storyboard")}
                >
                  Shot list
                </button>
              </div>
              {scriptView === "storyboard" ? (
                <div className={styles.formActions}>
                  <a
                    href="https://excalidraw.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`btn btn-ghost ${styles.btnSm}`}
                  >
                    Open Excalidraw storyboard
                  </a>
                  <button
                    type="button"
                    className={`btn btn-primary ${styles.btnSm}`}
                    onClick={() => setShotFormOpen((v) => !v)}
                  >
                    {shotFormOpen ? "Close shot form" : "Add shot"}
                  </button>
                </div>
              ) : null}
            </div>

            {scriptView === "screenplay" ? (
              <div className={styles.scriptLayout}>
                <div className={styles.card}>
                  <div className={styles.sectionHead}>
                    <div>
                      <p className="kicker">Script</p>
                      <h2 className={styles.sectionHeading}>
                        {room.title} ({room.script_version})
                      </h2>
                    </div>
                    {isOwner && !editingScript ? (
                      <button
                        type="button"
                        className={`btn btn-ghost ${styles.btnSm}`}
                        onClick={() => {
                          setScriptDraft(room.script_text);
                          setScriptVersionDraft(room.script_version);
                          setScriptError("");
                          setEditingScript(true);
                        }}
                      >
                        Edit script
                      </button>
                    ) : null}
                  </div>

                  {editingScript && isOwner ? (
                    <form
                      onSubmit={saveScreenplay}
                      style={{ display: "flex", flexDirection: "column", gap: 12 }}
                    >
                      <label className={styles.fieldCol}>
                        Version label
                        <input
                          className={styles.inlineInput}
                          value={scriptVersionDraft}
                          onChange={(e) => setScriptVersionDraft(e.target.value)}
                          maxLength={40}
                          placeholder="v1.1"
                        />
                      </label>
                      <label className={styles.fieldCol}>
                        Script pages
                        <textarea
                          className={styles.scriptTextarea}
                          value={scriptDraft}
                          onChange={(e) => setScriptDraft(e.target.value)}
                          maxLength={40000}
                          placeholder="INT. STUDIO NIGHT..."
                        />
                      </label>
                      {scriptError ? (
                        <p className={styles.errorText} role="alert">
                          {scriptError}
                        </p>
                      ) : null}
                      <div className={styles.formActions}>
                        <button
                          type="submit"
                          className={`btn btn-primary ${styles.btnSm}`}
                          disabled={scriptBusy}
                        >
                          {scriptBusy ? "Saving..." : "Save screenplay"}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost ${styles.btnSm}`}
                          onClick={() => setEditingScript(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <pre className={styles.scriptSheet}>
                      {room.script_text.trim() ||
                        "No screenplay pages added yet."}
                    </pre>
                  )}
                </div>

                <div className={styles.card}>
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionHeading}>Script notes</h2>
                    <span className={styles.faint}>
                      {scriptNotes.length} notes
                    </span>
                  </div>
                  <ul className={styles.notesList}>
                    {scriptNotes.length ? (
                      scriptNotes.map((note) => (
                        <li key={note.id} className={styles.noteCard}>
                          <div className={styles.noteHead}>
                            <span className={styles.tcBadge}>
                              {note.scene_heading}
                            </span>
                            <span className={styles.faint}>
                              {displayMember(note.author_id)}
                            </span>
                          </div>
                          <p className={styles.noteBody}>{note.body}</p>
                        </li>
                      ))
                    ) : (
                      <li className={styles.muted}>
                        No script margin notes yet. Pin a scene heading note
                        below.
                      </li>
                    )}
                  </ul>
                  <form
                    onSubmit={addScriptNote}
                    style={{ display: "flex", flexDirection: "column", gap: 10 }}
                  >
                    <label className={styles.fieldCol}>
                      Scene heading
                      <input
                        className={styles.inlineInput}
                        value={noteScene}
                        onChange={(e) => setNoteScene(e.target.value)}
                        maxLength={160}
                        placeholder="INT. DARKROOM - NIGHT"
                      />
                    </label>
                    <label className={styles.fieldCol}>
                      Margin note
                      <textarea
                        className={styles.inlineTextarea}
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        maxLength={1000}
                        placeholder="Beat timing, lens note, or dialogue adjustment..."
                      />
                    </label>
                    {noteError ? (
                      <p className={styles.errorText} role="alert">
                        {noteError}
                      </p>
                    ) : null}
                    <button
                      type="submit"
                      className={`btn btn-primary ${styles.btnSm}`}
                      disabled={noteBusy}
                    >
                      {noteBusy ? "Adding..." : "Add margin note"}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className={styles.card}>
                {shotFormOpen ? (
                  <form
                    className={styles.nestedPane}
                    onSubmit={addShot}
                    style={{ display: "flex", flexDirection: "column", gap: 12 }}
                  >
                    <p className="kicker">Add a shot</p>
                    <div className={styles.formGrid}>
                      <label className={styles.fieldCol}>
                        Shot code
                        <input
                          className={styles.inlineInput}
                          value={shotCode}
                          onChange={(e) => setShotCode(e.target.value)}
                          placeholder="SC01-A"
                          maxLength={40}
                          required
                        />
                      </label>
                      <label className={styles.fieldCol}>
                        Lens
                        <input
                          className={styles.inlineInput}
                          value={shotLens}
                          onChange={(e) => setShotLens(e.target.value)}
                          placeholder="35mm anamorphic"
                          maxLength={80}
                        />
                      </label>
                      <label className={styles.fieldCol}>
                        Movement
                        <input
                          className={styles.inlineInput}
                          value={shotMovement}
                          onChange={(e) => setShotMovement(e.target.value)}
                          placeholder="Slow dolly push"
                          maxLength={80}
                        />
                      </label>
                      <label className={styles.fieldCol}>
                        Audio cue
                        <input
                          className={styles.inlineInput}
                          value={shotAudioCue}
                          onChange={(e) => setShotAudioCue(e.target.value)}
                          placeholder="Room tone + distant hum"
                          maxLength={160}
                        />
                      </label>
                    </div>
                    <div className={styles.formActions}>
                      <button
                        type="submit"
                        className={`btn btn-primary ${styles.btnSm}`}
                        disabled={shotBusy}
                      >
                        {shotBusy ? "Saving..." : "Add shot"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {shotError ? (
                  <p className={styles.errorText} role="alert">
                    {shotError}
                  </p>
                ) : null}

                {shots.length ? (
                  <div className={styles.shotGrid}>
                    {shots.map((shot) => {
                      const badgeTone =
                        shot.status === "approved"
                          ? styles.badgeSuccess
                          : shot.status === "shot"
                            ? styles.badgeWarn
                            : "";
                      return (
                        <article key={shot.id} className={styles.shotCard}>
                          <div className={styles.shotTop}>
                            <span className={styles.shotCode}>
                              {shot.shot_code}
                            </span>
                            <span className={`${styles.badge} ${badgeTone}`}>
                              {shot.status}
                            </span>
                          </div>
                          <div className={styles.shotSpecs}>
                            <span>Lens: {shot.lens || "TBD"}</span>
                            <span>Movement: {shot.movement || "Static"}</span>
                            <span>Audio cue: {shot.audio_cue || "None"}</span>
                          </div>
                          <div className={styles.formActions}>
                            <button
                              type="button"
                              className={`btn btn-ghost ${styles.btnSm}`}
                              onClick={() => void cycleShot(shot)}
                            >
                              Mark as {nextShotStatus(shot.status)}
                            </button>
                            <button
                              type="button"
                              className={`btn btn-ghost ${styles.btnSm}`}
                              onClick={() => void removeShot(shot.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.plumPanel}>
                    <h3>No shots yet</h3>
                    <p className={styles.muted}>
                      Break down your script into shots with lens, movement, and
                      audio notes.
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}

        {activeTab === "dailies" ? (
          <>
            <div className={styles.sectionHead}>
              <div className={styles.dailiesSelector}>
                {dailiesAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    className="pill"
                    aria-pressed={selectedAsset?.id === asset.id}
                    onClick={() => setSelectedAssetId(asset.id)}
                  >
                    {asset.name} ({asset.version_label})
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`btn btn-ghost ${styles.btnSm}`}
                onClick={() => setDailiesFormOpen((v) => !v)}
              >
                {dailiesFormOpen ? "Close form" : "Add cut or track"}
              </button>
            </div>

            {dailiesFormOpen ? (
              <form className={styles.card} onSubmit={addDailiesAsset}>
                <p className="kicker">Add playable cut or audio track</p>
                <div className={styles.formGrid}>
                  <label className={styles.fieldCol}>
                    Title
                    <input
                      className={styles.inlineInput}
                      value={cutName}
                      onChange={(e) => setCutName(e.target.value)}
                      placeholder="Rough Cut 01"
                      maxLength={180}
                      required
                    />
                  </label>
                  <label className={styles.fieldCol}>
                    Type
                    <select
                      className={styles.inlineSelect}
                      value={cutCategory}
                      onChange={(e) =>
                        setCutCategory(
                          e.target.value === "audio" ? "audio" : "dailies",
                        )
                      }
                    >
                      <option value="dailies">Video cut</option>
                      <option value="audio">Audio track</option>
                    </select>
                  </label>
                  <label className={styles.fieldCol}>
                    Version
                    <input
                      className={styles.inlineInput}
                      value={cutVersion}
                      onChange={(e) => setCutVersion(e.target.value)}
                      placeholder="v1.0"
                      maxLength={40}
                    />
                  </label>
                  <label className={styles.fieldCol}>
                    Media URL (YouTube, Vimeo, Drive, SoundCloud, Loom, or https:// MP4/audio)
                    <input
                      className={styles.inlineInput}
                      type="url"
                      value={cutUrl}
                      onChange={(e) => setCutUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      maxLength={1000}
                      required
                    />
                  </label>
                </div>
                <label className={styles.fieldCol}>
                  Notes
                  <input
                    className={styles.inlineInput}
                    value={cutNotes}
                    onChange={(e) => setCutNotes(e.target.value)}
                    placeholder="Temp score, LUT applied, or sync status"
                    maxLength={1000}
                  />
                </label>
                {cutError ? (
                  <p className={styles.errorText} role="alert">
                    {cutError}
                  </p>
                ) : null}
                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={`btn btn-primary ${styles.btnSm}`}
                    disabled={cutBusy}
                  >
                    {cutBusy ? "Adding..." : "Save cut"}
                  </button>
                </div>
              </form>
            ) : null}

            <div className={styles.dailiesLayout}>
              <div>
                {selectedAsset ? (
                  selectedMedia?.mode === "embed" ? (
                    <div className={styles.playerRoot}>
                      <div className={styles.playerFrame}>
                        <iframe
                          src={selectedMedia.embedUrl}
                          title={selectedAsset.name}
                          className={styles.embedFrame}
                          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                          allow="autoplay; fullscreen; picture-in-picture"
                          allowFullScreen
                          loading="lazy"
                        />
                      </div>
                      <div className={styles.playerBar}>
                        <span className={styles.badge}>
                          {selectedMedia.label}
                        </span>
                        <span className={styles.faint} style={{ flex: 1 }}>
                          {selectedAsset.name} · {selectedAsset.version_label}
                        </span>
                        {safeSelectedAssetUrl ? (
                          <a
                            href={safeSelectedAssetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`btn btn-ghost ${styles.btnSm}`}
                          >
                            Open on {selectedMedia.label}
                          </a>
                        ) : null}
                      </div>
                      {selectedAsset.notes ? (
                        <p className={styles.muted} style={{ marginTop: 10 }}>
                          {selectedAsset.notes}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                  <div className={styles.playerRoot}>
                    <div className={styles.playerFrame}>
                      {isAudioAsset(selectedAsset) ? (
                        <>
                          <div className={styles.audioStage}>
                            <p className="kicker">Audio track review</p>
                            <h3>
                              {selectedAsset.name} ·{" "}
                              {selectedAsset.version_label}
                            </h3>
                            <div
                              className={styles.waveform}
                              aria-hidden="true"
                            >
                              {WAVEFORM_BARS.map((height, idx) => {
                                const barPct =
                                  (idx / WAVEFORM_BARS.length) * 100;
                                return (
                                  <span
                                    key={idx}
                                    className={styles.waveBar}
                                    style={{ height }}
                                    data-passed={
                                      barPct <= pct ? "true" : undefined
                                    }
                                  />
                                );
                              })}
                            </div>
                            <audio
                              ref={audioRef}
                              src={safeSelectedAssetUrl ?? undefined}
                              preload="metadata"
                              onPlay={() => setPlaying(true)}
                              onPause={() => setPlaying(false)}
                              onTimeUpdate={(e) =>
                                setCurrentTime(e.currentTarget.currentTime)
                              }
                              onLoadedMetadata={(e) => {
                                if (Number.isFinite(e.currentTarget.duration)) {
                                  setDuration(e.currentTarget.duration);
                                }
                              }}
                              onError={() =>
                                setMediaError(
                                  "Could not play this audio URL directly.",
                                )
                              }
                            />
                          </div>
                        </>
                      ) : (
                        <video
                          ref={videoRef}
                          src={safeSelectedAssetUrl ?? undefined}
                          preload="metadata"
                          playsInline
                          className={styles.playerVideo}
                          onClick={togglePlay}
                          onPlay={() => setPlaying(true)}
                          onPause={() => setPlaying(false)}
                          onTimeUpdate={(e) =>
                            setCurrentTime(e.currentTarget.currentTime)
                          }
                          onLoadedMetadata={(e) => {
                            if (Number.isFinite(e.currentTarget.duration)) {
                              setDuration(e.currentTarget.duration);
                            }
                          }}
                          onError={() =>
                            setMediaError(
                              "Could not play this video URL directly.",
                            )
                          }
                        />
                      )}
                    </div>

                    <div className={styles.playerBar}>
                      <button
                        type="button"
                        className={styles.barPlay}
                        onClick={togglePlay}
                        aria-label={playing ? "Pause" : "Play"}
                      >
                        {playing ? (
                          <IconPause size={18} />
                        ) : (
                          <IconPlay size={18} />
                        )}
                      </button>

                      <span className={styles.clockSmall}>
                        {formatClock(currentTime)}{" "}
                        <span>/ {formatClock(duration)}</span>
                      </span>

                      <div className={styles.seek}>
                        <span className={styles.track}>
                          <span
                            className={styles.fill}
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={duration || 1}
                          step={0.1}
                          value={Math.min(currentTime, duration || 1)}
                          aria-label="Seek timecode"
                          className={styles.range}
                          onChange={(e) => seekTo(Number(e.target.value))}
                        />
                        {duration > 0
                          ? filteredTimecodeNotes.map((note) => {
                              const leftPct = Math.min(
                                100,
                                Math.max(
                                  0,
                                  (note.timecode_seconds / duration) * 100,
                                ),
                              );
                              return (
                                <button
                                  key={note.id}
                                  type="button"
                                  className={styles.pinMarker}
                                  style={{ left: `${leftPct}%` }}
                                  data-active={
                                    activeNoteId === note.id
                                      ? "true"
                                      : undefined
                                  }
                                  aria-label={`Jump to ${formatClock(note.timecode_seconds)}: ${note.body}`}
                                  title={`${formatClock(note.timecode_seconds)} · ${note.body}`}
                                  onClick={() => {
                                    setActiveNoteId(note.id);
                                    seekTo(note.timecode_seconds);
                                  }}
                                />
                              );
                            })
                          : null}
                      </div>

                      <button
                        type="button"
                        className="pill"
                        onClick={toggleMute}
                        aria-label={muted ? "Unmute" : "Mute"}
                      >
                        <IconVolume size={16} muted={muted} />
                      </button>
                    </div>

                    {mediaError ? (
                      <p
                        className={styles.errorText}
                        role="alert"
                        style={{ marginTop: 10 }}
                      >
                        {mediaError}{" "}
                        {safeSelectedAssetUrl ? (
                          <a
                            href={safeSelectedAssetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: "underline" }}
                          >
                            Open media link
                          </a>
                        ) : null}
                      </p>
                    ) : selectedAsset.notes ? (
                      <p className={styles.muted} style={{ marginTop: 10 }}>
                        {selectedAsset.notes}
                      </p>
                    ) : null}
                  </div>
                  )
                ) : (
                  <div className={styles.plumPanel}>
                    <h3>No cuts or audio tracks yet</h3>
                    <p className={styles.muted}>
                      Add an https:// cut or audio link to review together with
                      timestamp notes.
                    </p>
                  </div>
                )}
              </div>

              <aside className={styles.card} aria-label="Timestamp notes">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionHeading}>Timestamp notes</h2>
                  <span className={styles.tcBadge}>
                    {selectedMedia?.mode === "embed"
                      ? tcManual || "00:15"
                      : formatClock(currentTime)}
                  </span>
                </div>

                <form
                  onSubmit={addTimecodeNote}
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  {selectedMedia?.mode === "embed" ? (
                    <label className={styles.fieldCol}>
                      Timecode (MM:SS)
                      <input
                        className={styles.inlineInput}
                        value={tcManual}
                        onChange={(e) => setTcManual(e.target.value)}
                        placeholder="00:15"
                        maxLength={12}
                      />
                    </label>
                  ) : null}
                  <label className={styles.fieldCol}>
                    Note at{" "}
                    {selectedMedia?.mode === "embed"
                      ? tcManual || "00:15"
                      : formatClock(currentTime)}
                    <textarea
                      className={styles.inlineTextarea}
                      value={tcBody}
                      onChange={(e) => setTcBody(e.target.value)}
                      maxLength={1000}
                      placeholder="Trim 8 frames before cut, lift mids on track..."
                    />
                  </label>
                  {tcError ? (
                    <p className={styles.errorText} role="alert">
                      {tcError}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    className={`btn btn-accent ${styles.btnSm}`}
                    disabled={tcBusy}
                  >
                    {tcBusy
                      ? "Saving..."
                      : `Add note at ${
                          selectedMedia?.mode === "embed"
                            ? tcManual || "00:15"
                            : formatClock(currentTime)
                        }`}
                  </button>
                </form>

                <ul className={styles.notesList}>
                  {filteredTimecodeNotes.length ? (
                    filteredTimecodeNotes.map((note) => (
                      <li key={note.id}>
                        <button
                          type="button"
                          className={styles.tcNoteBtn}
                          data-active={
                            activeNoteId === note.id ? "true" : undefined
                          }
                          onClick={() => {
                            setActiveNoteId(note.id);
                            seekTo(note.timecode_seconds);
                          }}
                        >
                          <div className={styles.noteHead}>
                            <span className={styles.tcBadge}>
                              {formatClock(note.timecode_seconds)}
                            </span>
                            <span className={styles.faint}>
                              {displayMember(note.author_id)}
                            </span>
                          </div>
                          <span className={styles.noteBody}>{note.body}</span>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className={styles.muted}>
                      No timestamp notes on this cut yet.
                    </li>
                  )}
                </ul>
              </aside>
            </div>
          </>
        ) : null}

        {activeTab === "chat" ? (
          <div className={styles.chatShell}>
            <aside className={styles.channelRail} aria-label="Room channels">
              <p className="kicker">Channels</p>
              {CHANNELS.map((ch) => {
                const count = messages.filter((m) => m.channel === ch.id).length;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={styles.channelBtn}
                    aria-current={activeChannel === ch.id ? "true" : undefined}
                    onClick={() => setActiveChannel(ch.id)}
                  >
                    <span>#{ch.label}</span>
                    <span className={styles.faint}>{count}</span>
                  </button>
                );
              })}
              <p className={styles.faint} style={{ marginTop: "auto" }}>
                Realtime:{" "}
                {realtimeState === "live"
                  ? "Connected"
                  : realtimeState === "connecting"
                    ? "Connecting..."
                    : "Reconnecting"}
              </p>
            </aside>

            <div className={styles.chatPane}>
              <header className={styles.chatHead}>
                <div>
                  <h2 className={styles.sectionHeading}>
                    #
                    {CHANNELS.find((c) => c.id === activeChannel)?.label ??
                      activeChannel}
                  </h2>
                  <p className={styles.faint}>
                    {CHANNELS.find((c) => c.id === activeChannel)?.hint}
                  </p>
                </div>
                <span className={styles.badge}>{realtimeState}</span>
              </header>

              <div
                ref={chatScrollRef}
                className={styles.chatMessages}
                aria-live="polite"
              >
                {channelMessages.length ? (
                  channelMessages.map((msg, idx) => {
                    const prev = idx > 0 ? channelMessages[idx - 1] : undefined;
                    const showDate =
                      !prev ||
                      !isSameCalendarDay(prev.created_at, msg.created_at);

                    if (msg.is_system) {
                      return (
                        <div key={msg.id}>
                          {showDate ? (
                            <div className={styles.dateDivider}>
                              <span>{formatDateDivider(msg.created_at)}</span>
                            </div>
                          ) : null}
                          <div className={styles.systemMsg}>{msg.body}</div>
                        </div>
                      );
                    }

                    const mine = msg.sender_id === viewerId;
                    const deleted = Boolean(msg.deleted_at);
                    const grouped = shouldGroupWithPrevious(prev, msg);
                    const senderMember = memberById.get(msg.sender_id);
                    const quoted = msg.reply_to_id
                      ? roomMessageById.get(msg.reply_to_id)
                      : undefined;
                    const msgReactions = roomReactionsByMsg.get(msg.id) ?? [];
                    const segments = deleted
                      ? []
                      : parseMessageSegments(msg.body);

                    return (
                      <div key={msg.id}>
                        {showDate ? (
                          <div className={styles.dateDivider}>
                            <span>{formatDateDivider(msg.created_at)}</span>
                          </div>
                        ) : null}
                        <div
                          id={`room-msg-${msg.id}`}
                          className={styles.msgWrap}
                          data-mine={mine ? "true" : undefined}
                          data-grouped={grouped ? "true" : undefined}
                        >
                          {!grouped && !mine ? (
                            <div className={styles.msgSenderRow}>
                              <Avatar
                                picKey={senderMember?.profile?.profile_pic_key}
                                name={displayMember(msg.sender_id)}
                                size={22}
                              />
                              <span className={styles.msgSender}>
                                {displayMember(msg.sender_id)}
                              </span>
                            </div>
                          ) : null}

                          <div
                            className={styles.roomBubbleRow}
                            data-mine={mine ? "true" : undefined}
                          >
                            {!deleted ? (
                              <div
                                className={styles.roomActions}
                                data-mine={mine ? "true" : undefined}
                              >
                                {CHAT_QUICK_REACTIONS.slice(0, 4).map(
                                  (emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      className={styles.roomActionBtn}
                                      aria-label={`React with ${emoji}`}
                                      onClick={() =>
                                        void toggleRoomReaction(msg.id, emoji)
                                      }
                                    >
                                      {emoji}
                                    </button>
                                  ),
                                )}
                                <button
                                  type="button"
                                  className={styles.roomActionBtn}
                                  aria-label="More reactions"
                                  onClick={() =>
                                    setRoomReactionPickerId((curr) =>
                                      curr === msg.id ? null : msg.id,
                                    )
                                  }
                                >
                                  <IconSmile size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={styles.roomActionBtn}
                                  aria-label="Reply"
                                  onClick={() => {
                                    setEditingRoomMsg(null);
                                    setReplyToMsg(msg);
                                    chatInputRef.current?.focus();
                                  }}
                                >
                                  <IconReply size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={styles.roomActionBtn}
                                  aria-label="Copy"
                                  onClick={() => {
                                    void navigator.clipboard
                                      ?.writeText(msg.body)
                                      .then(() => {
                                        setCopiedRoomId(msg.id);
                                        setTimeout(
                                          () =>
                                            setCopiedRoomId((c) =>
                                              c === msg.id ? null : c,
                                            ),
                                          1400,
                                        );
                                      });
                                  }}
                                >
                                  {copiedRoomId === msg.id ? (
                                    <IconCheck size={14} />
                                  ) : (
                                    <IconCopy size={14} />
                                  )}
                                </button>
                                {mine ? (
                                  <>
                                    {!msg.media_kind ? (
                                      <button
                                        type="button"
                                        className={styles.roomActionBtn}
                                        aria-label="Edit message"
                                        onClick={() => {
                                          setReplyToMsg(null);
                                          setEditingRoomMsg(msg);
                                          setChatDraft(msg.body);
                                          chatInputRef.current?.focus();
                                        }}
                                      >
                                        <IconEdit size={14} />
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      className={styles.roomActionBtn}
                                      aria-label="Unsend message"
                                      onClick={() =>
                                        setConfirmDeleteRoomId(msg.id)
                                      }
                                    >
                                      <IconTrash size={14} />
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            ) : null}

                            {roomReactionPickerId === msg.id ? (
                              <div style={{ position: "relative" }}>
                                <EmojiPicker
                                  onSelect={(emoji) =>
                                    void toggleRoomReaction(msg.id, emoji)
                                  }
                                  onClose={() => setRoomReactionPickerId(null)}
                                />
                              </div>
                            ) : null}

                            {(() => {
                              const jumboCount =
                                !deleted && !msg.media_kind && !quoted
                                  ? countStandaloneEmojis(msg.body)
                                  : 0;
                              const isGif =
                                !deleted &&
                                msg.media_kind === "gif" &&
                                isAllowedExpressiveMediaUrl(msg.media_url);
                              const builtInSticker =
                                !deleted && msg.media_kind === "sticker"
                                  ? getArcenraySticker(msg.sticker_id)
                                  : null;
                              const isRemoteSticker =
                                !deleted &&
                                msg.media_kind === "sticker" &&
                                !builtInSticker &&
                                isAllowedExpressiveMediaUrl(msg.media_url);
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
                              data-expressive={
                                isExpressiveBubble ? "true" : undefined
                              }
                            >
                              {quoted && !deleted ? (
                                <button
                                  type="button"
                                  className={styles.quoteBlock}
                                  data-mine={mine ? "true" : undefined}
                                  onClick={() =>
                                    document
                                      .getElementById(`room-msg-${quoted.id}`)
                                      ?.scrollIntoView({
                                        behavior: "smooth",
                                        block: "center",
                                      })
                                  }
                                >
                                  <span className={styles.quoteAuthor}>
                                    {quoted.sender_id === viewerId
                                      ? "You"
                                      : displayMember(quoted.sender_id)}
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
                              ) : isGif && msg.media_url ? (
                                <button
                                  type="button"
                                  className={styles.gifBtn}
                                  aria-label="View GIF"
                                  onClick={() =>
                                    setRoomGifLightbox({
                                      url: msg.media_url!,
                                      title: msg.body || "GIF",
                                    })
                                  }
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={msg.media_url}
                                    alt={msg.body || "GIF"}
                                    className={styles.gifImg}
                                  />
                                  <span className={styles.gifCornerBadge}>
                                    GIF
                                  </span>
                                </button>
                              ) : builtInSticker ? (
                                <ArcenraySticker
                                  id={builtInSticker.id}
                                  size={132}
                                />
                              ) : isRemoteSticker && msg.media_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={msg.media_url}
                                  alt={msg.body || "Sticker"}
                                  className={styles.animatedStickerImg}
                                />
                              ) : jumboCount > 0 ? (
                                <div
                                  className={styles.jumboEmoji}
                                  style={{
                                    fontSize: jumboCount === 1 ? 42 : 34,
                                  }}
                                >
                                  {msg.body.trim()}
                                </div>
                              ) : (
                                <div>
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

                              <span
                                className={styles.msgMeta}
                                data-mine={mine ? "true" : undefined}
                              >
                                {formatMessageTime(msg.created_at)}
                                {msg.edited_at && !deleted ? " · edited" : ""}
                              </span>
                            </div>
                              );
                            })()}
                          </div>

                          {confirmDeleteRoomId === msg.id ? (
                            <div className={styles.confirmRow}>
                              <span>Unsend this message?</span>
                              <button
                                type="button"
                                className={styles.confirmDanger}
                                onClick={() =>
                                  void confirmDeleteRoomMsg(msg.id)
                                }
                              >
                                Unsend
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRoomId(null)}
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
                                  onClick={() =>
                                    void toggleRoomReaction(msg.id, r.emoji)
                                  }
                                >
                                  <span>{r.emoji}</span>
                                  {r.count > 1 ? <span>{r.count}</span> : null}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className={styles.systemMsg}>
                    No messages in this channel yet. Start the thread below.
                  </div>
                )}
                {typingByChannel[activeChannel] ? (
                  <p className={styles.typingNote}>
                    {typingByChannel[activeChannel]} is typing…
                  </p>
                ) : null}
              </div>

              {chatError ? (
                <p
                  className={styles.errorText}
                  role="alert"
                  style={{ padding: "0 16px" }}
                >
                  {chatError}
                </p>
              ) : null}

              {replyToMsg ? (
                <div className={styles.roomContextStrip}>
                  <div className={styles.contextBar} />
                  <div className={styles.contextBody}>
                    <span className={styles.contextLabel}>
                      Replying to{" "}
                      {replyToMsg.sender_id === viewerId
                        ? "yourself"
                        : displayMember(replyToMsg.sender_id)}
                    </span>
                    <span className={styles.contextText}>
                      {replyToMsg.body}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.contextClose}
                    onClick={() => setReplyToMsg(null)}
                    aria-label="Cancel reply"
                  >
                    <IconClose size={14} />
                  </button>
                </div>
              ) : null}

              {editingRoomMsg ? (
                <div className={styles.roomContextStrip}>
                  <div className={styles.contextBar} />
                  <div className={styles.contextBody}>
                    <span className={styles.contextLabel}>Editing message</span>
                    <span className={styles.contextText}>
                      {editingRoomMsg.body}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.contextClose}
                    onClick={() => {
                      setEditingRoomMsg(null);
                      setChatDraft("");
                    }}
                    aria-label="Cancel edit"
                  >
                    <IconClose size={14} />
                  </button>
                </div>
              ) : null}

              <form className={styles.composer} onSubmit={sendRoomMessage}>
                <label htmlFor="room-chat-draft" className="visually-hidden">
                  Message #{activeChannel}
                </label>
                <div className={styles.roomInputBox}>
                  <textarea
                    ref={chatInputRef}
                    id="room-chat-draft"
                    rows={1}
                    className={styles.draft}
                    value={chatDraft}
                    onChange={(e) => {
                      setChatDraft(e.target.value);
                      if (!editingRoomMsg && e.target.value.trim()) {
                        emitRoomTyping();
                      }
                    }}
                    onKeyDown={onChatKeyDown}
                    placeholder={
                      editingRoomMsg
                        ? "Edit message…"
                        : `Message #${activeChannel}`
                    }
                    maxLength={4000}
                  />
                  <div style={{ position: "relative" }}>
                    <button
                      type="button"
                      className={styles.roomEmojiBtn}
                      onClick={() => setRoomEmojiOpen((v) => !v)}
                      aria-label="Insert emoji"
                    >
                      <IconSmile size={18} />
                    </button>
                    {roomEmojiOpen ? (
                      <ExpressivePicker
                        mode="composer"
                        onSelectEmoji={(emoji) =>
                          setChatDraft((t) => (t + emoji).slice(0, 4000))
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
                    ) : null}
                  </div>
                </div>
                <button
                  type="submit"
                  className={styles.sendBtn}
                  data-ready={chatDraft.trim() ? "true" : undefined}
                  disabled={chatBusy || !chatDraft.trim()}
                  aria-label={editingRoomMsg ? "Save edit" : "Send"}
                >
                  {editingRoomMsg ? (
                    <IconCheck size={17} />
                  ) : (
                    <IconSend size={16} />
                  )}
                </button>
              </form>
            </div>
          </div>
        ) : null}

        {activeTab === "tasks" ? (
          <>
            <form className={styles.card} onSubmit={addTask}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionHeading}>Add to-do</h2>
              </div>
              <div className={styles.formGrid}>
                <label className={styles.fieldCol}>
                  To-do
                  <input
                    className={styles.inlineInput}
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Lock foley pass for Scene 3"
                    maxLength={200}
                    required
                  />
                </label>
                <label className={styles.fieldCol}>
                  Area
                  <input
                    className={styles.inlineInput}
                    value={taskDept}
                    onChange={(e) => setTaskDept(e.target.value)}
                    placeholder="Sound"
                    maxLength={60}
                  />
                </label>
                <label className={styles.fieldCol}>
                  Status
                  <select
                    className={styles.inlineSelect}
                    value={taskStatus}
                    onChange={(e) =>
                      setTaskStatus(e.target.value as TaskStatus)
                    }
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="locked">Done</option>
                  </select>
                </label>
              </div>
              {taskError ? (
                <p className={styles.errorText} role="alert">
                  {taskError}
                </p>
              ) : null}
              <div className={styles.formActions}>
                <button
                  type="submit"
                  className={`btn btn-primary ${styles.btnSm}`}
                  disabled={taskBusy}
                >
                  {taskBusy ? "Adding..." : "Add to-do"}
                </button>
              </div>
            </form>

            <div className={styles.kanban}>
              {(
                [
                  { id: "todo", label: "To do" },
                  { id: "in_progress", label: "In progress" },
                  { id: "locked", label: "Done" },
                ] as { id: TaskStatus; label: string }[]
              ).map((col) => {
                const colTasks = tasks.filter((t) => t.status === col.id);
                return (
                  <section
                    key={col.id}
                    className={styles.kanbanCol}
                    aria-label={col.label}
                  >
                    <div className={styles.kanbanHead}>
                      <h3 className={styles.sectionHeading}>{col.label}</h3>
                      <span className={styles.badge}>{colTasks.length}</span>
                    </div>
                    {colTasks.length ? (
                      colTasks.map((task) => {
                        const next = nextTaskStatus(task.status);
                        return (
                          <article key={task.id} className={styles.taskCard}>
                            <span className={styles.taskTitle}>
                              {task.title}
                            </span>
                            <div className={styles.taskFoot}>
                              <span className={styles.badge}>
                                {task.department}
                              </span>
                              <div className={styles.formActions}>
                                <button
                                  type="button"
                                  className={`btn btn-ghost ${styles.btnSm}`}
                                  onClick={() => void advanceTask(task)}
                                >
                                  {next === "in_progress"
                                    ? "Start"
                                    : next === "locked"
                                      ? "Mark done"
                                      : "Reopen"}
                                </button>
                                <button
                                  type="button"
                                  className={`btn btn-ghost ${styles.btnSm}`}
                                  onClick={() => void removeTask(task.id)}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    ) : (
                      <p className={styles.faint}>Nothing in {col.label}.</p>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        ) : null}

        {activeTab === "vault" ? (
          <>
            <div className={styles.card}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionHeading}>Quick create (free)</h2>
                <span className={styles.faint}>
                  Open a cloud doc, sheet, Drive folder, or Excalidraw board, then paste its share link below.
                </span>
              </div>
              <div className={styles.quickTemplateRow}>
                {ROOM_QUICK_TEMPLATES.map((tpl) => (
                  <a
                    key={tpl.id}
                    href={tpl.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.quickTemplateBtn}
                  >
                    <strong>{tpl.label}</strong>
                    <span className={styles.faint}>{tpl.hint}</span>
                  </a>
                ))}
              </div>
            </div>

            <form className={styles.card} onSubmit={addVaultAsset}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionHeading}>Add a link</h2>
              </div>
              <div className={styles.formGrid}>
                <label className={styles.fieldCol}>
                  File name
                  <input
                    className={styles.inlineInput}
                    value={vaultName}
                    onChange={(e) => setVaultName(e.target.value)}
                    placeholder="Camera Report Day 2"
                    maxLength={180}
                    required
                  />
                </label>
                <label className={styles.fieldCol}>
                  Category
                  <select
                    className={styles.inlineSelect}
                    value={vaultCategory}
                    onChange={(e) =>
                      setVaultCategory(e.target.value as AssetCategory)
                    }
                  >
                    <option value="script">Script</option>
                    <option value="audio">Audio</option>
                    <option value="camera">Camera</option>
                    <option value="dailies">Cuts</option>
                    <option value="docs">Docs</option>
                  </select>
                </label>
                <label className={styles.fieldCol}>
                  Version
                  <input
                    className={styles.inlineInput}
                    value={vaultVersion}
                    onChange={(e) => setVaultVersion(e.target.value)}
                    placeholder="v1.0"
                    maxLength={40}
                  />
                </label>
                <label className={styles.fieldCol}>
                  Link (https://)
                  <input
                    className={styles.inlineInput}
                    type="url"
                    value={vaultUrl}
                    onChange={(e) => setVaultUrl(e.target.value)}
                    placeholder="https://drive.example.com/file"
                    maxLength={1000}
                    required
                  />
                </label>
              </div>
              <label className={styles.fieldCol}>
                Notes
                <input
                  className={styles.inlineInput}
                  value={vaultNotes}
                  onChange={(e) => setVaultNotes(e.target.value)}
                  placeholder="Optional context"
                  maxLength={1000}
                />
              </label>
              {vaultError ? (
                <p className={styles.errorText} role="alert">
                  {vaultError}
                </p>
              ) : null}
              <div className={styles.formActions}>
                <button
                  type="submit"
                  className={`btn btn-primary ${styles.btnSm}`}
                  disabled={vaultBusy}
                >
                  {vaultBusy ? "Saving..." : "Save link"}
                </button>
              </div>
            </form>

            <div className={styles.card}>
              <div className={styles.sectionHead}>
                <div
                  className={styles.dailiesSelector}
                  role="group"
                  aria-label="Filter files"
                >
                  {ASSET_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className="pill"
                      aria-pressed={vaultFilter === cat.id}
                      onClick={() => setVaultFilter(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <span className={styles.faint}>
                  {filteredVaultAssets.length} items
                </span>
              </div>

              {filteredVaultAssets.length ? (
                <div className={styles.vaultList}>
                  {filteredVaultAssets.map((asset) => {
                    const safeUrl = safeHttpsUrl(asset.asset_url, 1000);
                    const parsedMedia = parseRoomMediaUrl(
                      asset.asset_url,
                      asset.category,
                    );
                    const canPreviewDoc =
                      parsedMedia?.mode === "embed" &&
                      (parsedMedia.provider === "google_docs" ||
                        parsedMedia.provider === "google_sheets" ||
                        parsedMedia.provider === "google_slides" ||
                        parsedMedia.provider === "google_drive");
                    const isPreviewOpen = previewDocId === asset.id;
                    return (
                      <article key={asset.id} className={styles.assetCard}>
                        <div className={styles.shotTop}>
                          <div className={styles.formActions}>
                            <span className={styles.badge}>
                              {asset.category === "dailies"
                                ? "cuts"
                                : asset.category}
                            </span>
                            {parsedMedia ? (
                              <span className={styles.badge}>
                                {parsedMedia.label}
                              </span>
                            ) : null}
                          </div>
                          <span className={styles.faint}>
                            {asset.version_label}
                          </span>
                        </div>
                        <h3 className={styles.assetName}>{asset.name}</h3>
                        {asset.notes ? (
                          <p className={styles.muted}>{asset.notes}</p>
                        ) : null}
                        <span className={styles.faint}>
                          Shared by {displayMember(asset.uploaded_by)}
                        </span>
                        <div className={styles.formActions}>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`btn btn-ghost ${styles.btnSm}`}
                            >
                              Open link
                            </a>
                          ) : null}
                          {canPreviewDoc ? (
                            <button
                              type="button"
                              className={`btn btn-ghost ${styles.btnSm}`}
                              onClick={() =>
                                setPreviewDocId((prev) =>
                                  prev === asset.id ? null : asset.id,
                                )
                              }
                            >
                              {isPreviewOpen ? "Hide preview" : "Preview"}
                            </button>
                          ) : null}
                          {asset.category === "dailies" ||
                          asset.category === "audio" ? (
                            <button
                              type="button"
                              className={`btn btn-primary ${styles.btnSm}`}
                              onClick={() => {
                                setSelectedAssetId(asset.id);
                                setActiveTab("dailies");
                              }}
                            >
                              Open in Cuts &amp; audio
                            </button>
                          ) : null}
                        </div>
                        {canPreviewDoc &&
                        isPreviewOpen &&
                        parsedMedia?.mode === "embed" ? (
                          <iframe
                            src={parsedMedia.embedUrl}
                            title={asset.name}
                            className={styles.docPreviewFrame}
                            sandbox="allow-scripts allow-same-origin allow-popups"
                            loading="lazy"
                          />
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.plumPanel}>
                  <h3>No files here yet</h3>
                  <p className={styles.muted}>
                    Add script drafts, camera notes, audio tracks, or rough cut
                    links above.
                  </p>
                </div>
              )}
            </div>
          </>
        ) : null}
        {roomGifLightbox ? (
          <div
            role="dialog"
            aria-label="GIF preview"
            className={styles.gifLightboxBackdrop}
            onClick={() => setRoomGifLightbox(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={roomGifLightbox.url}
              alt={roomGifLightbox.title}
              className={styles.gifLightboxImg}
              onClick={(e) => e.stopPropagation()}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setRoomGifLightbox(null)}
            >
              Close
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
