import { getArcenraySticker } from "./stickers.ts";

export const CHAT_QUICK_REACTIONS = [
  "❤️",
  "🔥",
  "👏",
  "🎬",
  "😂",
  "🙏",
] as const;

export type ChatEmojiGroup = {
  id: string;
  label: string;
  emojis: readonly string[];
};

export const CHAT_EMOJI_GROUPS: readonly ChatEmojiGroup[] = [
  {
    id: "cinema",
    label: "Cinema",
    emojis: [
      "🎬",
      "🎥",
      "📽️",
      "🎞️",
      "🎭",
      "🍿",
      "🎙️",
      "🎧",
      "🎛️",
      "🎼",
      "🎹",
      "🎸",
      "📸",
      "💡",
      "✨",
      "🏆",
    ],
  },
  {
    id: "reactions",
    label: "Reactions",
    emojis: [
      "❤️",
      "🔥",
      "👏",
      "🙌",
      "💯",
      "🙏",
      "👍",
      "👀",
      "🤯",
      "🥹",
      "🫶",
      "⚡",
      "💥",
      "🌟",
      "🚀",
      "💎",
    ],
  },
  {
    id: "expressions",
    label: "Faces",
    emojis: [
      "😀",
      "😄",
      "😁",
      "😂",
      "🤣",
      "😊",
      "😉",
      "😍",
      "🤩",
      "😎",
      "🤔",
      "😮",
      "😭",
      "😅",
      "🥳",
      "🫡",
    ],
  },
  {
    id: "gestures",
    label: "Gestures",
    emojis: [
      "👋",
      "🤝",
      "👌",
      "✌️",
      "🤞",
      "🤙",
      "💪",
      "✍️",
      "👆",
      "👇",
      "👉",
      "👈",
      "🫶",
      "✊",
      "🫂",
      "🎉",
    ],
  },
] as const;

export type ChatReactionRow = {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at?: string;
};

export type GroupedReaction = {
  emoji: string;
  count: number;
  mine: boolean;
  userIds: string[];
};

export function groupReactions(
  rows: readonly ChatReactionRow[],
  viewerId: string,
): Map<string, GroupedReaction[]> {
  const byMessage = new Map<string, Map<string, Set<string>>>();
  for (const row of rows) {
    let emojiMap = byMessage.get(row.message_id);
    if (!emojiMap) {
      emojiMap = new Map();
      byMessage.set(row.message_id, emojiMap);
    }
    let users = emojiMap.get(row.emoji);
    if (!users) {
      users = new Set();
      emojiMap.set(row.emoji, users);
    }
    users.add(row.user_id);
  }
  const result = new Map<string, GroupedReaction[]>();
  for (const [messageId, emojiMap] of byMessage.entries()) {
    const grouped: GroupedReaction[] = [];
    for (const [emoji, users] of emojiMap.entries()) {
      const userIds = [...users];
      grouped.push({
        emoji,
        count: userIds.length,
        mine: users.has(viewerId),
        userIds,
      });
    }
    grouped.sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));
    result.set(messageId, grouped);
  }
  return result;
}

/** Merge incoming server or optimistic messages without duplicating or losing edits/deletes. */
export function mergeChatMessages<
  T extends {
    id: string;
    sender_id: string;
    client_id?: string | null;
    created_at: string;
  },
>(current: readonly T[], incoming: readonly T[]): T[] {
  const merged = [...current];
  for (const message of incoming) {
    const at = merged.findIndex(
      (existing) =>
        existing.id === message.id ||
        (Boolean(message.client_id) &&
          Boolean(existing.client_id) &&
          existing.sender_id === message.sender_id &&
          existing.client_id === message.client_id),
    );
    if (at < 0) merged.push(message);
    else merged[at] = message;
  }
  return merged.sort(
    (a, b) =>
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

export function isSameCalendarDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function shouldGroupWithPrevious(
  prev:
    | {
        sender_id: string;
        created_at: string;
        is_system?: boolean;
        deleted_at?: string | null;
      }
    | undefined
    | null,
  curr: {
    sender_id: string;
    created_at: string;
    is_system?: boolean;
    deleted_at?: string | null;
  },
): boolean {
  if (!prev) return false;
  if (prev.is_system || curr.is_system) return false;
  if (prev.deleted_at || curr.deleted_at) return false;
  if (prev.sender_id !== curr.sender_id) return false;
  if (!isSameCalendarDay(prev.created_at, curr.created_at)) return false;
  const diff =
    new Date(curr.created_at).getTime() - new Date(prev.created_at).getTime();
  return diff >= 0 && diff <= 180_000;
}

export function formatDateDivider(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (isSameCalendarDay(iso, now.toISOString())) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return "Yesterday";
  }
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatChatListTime(
  iso: string | null | undefined,
  now = new Date(),
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days >= 0 && days < 7) {
    return d.toLocaleDateString([], { weekday: "short" });
  }
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type MessageSegment =
  | { type: "text"; value: string }
  | { type: "link"; value: string; href: string };

const URL_PATTERN = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const TRAILING_PUNCTUATION = /[.,!?;:)\]]+$/;

export function parseMessageSegments(text: string): MessageSegment[] {
  if (!text) return [];
  const segments: MessageSegment[] = [];
  let cursor = 0;
  URL_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_PATTERN.exec(text)) !== null) {
    const start = match.index;
    let raw = match[0];
    let trimmed = raw.replace(TRAILING_PUNCTUATION, "");
    // Keep balanced closing parens if there is an opening paren inside the URL
    while (
      raw.length > trimmed.length &&
      raw[trimmed.length] === ")" &&
      (trimmed.match(/\(/g)?.length ?? 0) > (trimmed.match(/\)/g)?.length ?? 0)
    ) {
      trimmed += ")";
    }
    let safeHref: string | null = null;
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.hostname &&
        !parsed.username &&
        !parsed.password
      ) {
        safeHref = parsed.toString();
      }
    } catch {
      safeHref = null;
    }
    if (!safeHref) continue;
    if (start > cursor) {
      segments.push({ type: "text", value: text.slice(cursor, start) });
    }
    segments.push({ type: "link", value: trimmed, href: safeHref });
    cursor = start + trimmed.length;
    URL_PATTERN.lastIndex = cursor;
  }
  if (cursor < text.length) {
    segments.push({ type: "text", value: text.slice(cursor) });
  }
  return segments;
}

export function isReadByPeer(
  msg: {
    sender_id: string;
    created_at: string;
    status?: string;
    delivery?: string;
  },
  peerLastReadAt: string | null | undefined,
  meId: string,
): boolean {
  if (msg.sender_id !== meId) return false;
  if (msg.status || msg.delivery) return false;
  if (!peerLastReadAt) return false;
  return peerLastReadAt >= msg.created_at;
}

export const EXPRESSIVE_MEDIA_URL_REGEX =
  /^https:\/\/(static\.klipy\.com|(media[0-4]?|i)\.giphy\.com)\/[^\s<>"]+$/;

export function isAllowedExpressiveMediaUrl(
  raw: string | null | undefined,
): raw is string {
  if (!raw || raw.length > 500) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    return EXPRESSIVE_MEDIA_URL_REGEX.test(raw);
  } catch {
    return false;
  }
}

export const GIF_QUICK_CATEGORIES = [
  "Trending",
  "Cinema",
  "Laugh",
  "Applause",
  "Mind Blown",
  "Love",
  "Vibes",
  "Celebrate",
] as const;

export type GifSearchItem = {
  id: string;
  title: string;
  url: string;
  preview_url: string;
  width: number;
  height: number;
  provider: "klipy" | "giphy";
};

export type GifSearchResponse = {
  provider: "klipy" | "giphy" | null;
  configured: boolean;
  items: GifSearchItem[];
  has_next: boolean;
};

export function chatMessagePreview(
  msg:
    | {
        body: string;
        sender_id: string;
        attachment_id?: string | null;
        film_id?: string | null;
        media_kind?: string | null;
        sticker_id?: string | null;
        deleted_at?: string | null;
      }
    | null
    | undefined,
  meId: string,
): string {
  if (!msg) return "Say hello";
  const prefix = msg.sender_id === meId ? "You: " : "";
  if (msg.deleted_at) return `${prefix}Message deleted`;
  if (msg.media_kind === "gif") return `${prefix}🎞️ GIF`;
  if (msg.media_kind === "sticker") {
    const label = getArcenraySticker(msg.sticker_id)?.label;
    return `${prefix}✨ ${label || "Sticker"}`;
  }
  const trimmed = msg.body.trim();
  if (msg.film_id && (!trimmed || trimmed === "Shared a film")) {
    return `${prefix}🎬 Shared a film`;
  }
  if (msg.attachment_id && !trimmed) {
    return `${prefix}📎 Sent an attachment`;
  }
  return `${prefix}${trimmed || "Say hello"}`;
}

export function chatChannelName(conversationId: string): string {
  return `chat:${conversationId}`;
}

export function roomChannelName(roomId: string): string {
  return `room:${roomId}`;
}
