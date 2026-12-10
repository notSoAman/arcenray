import { z } from "zod";
import { isAllowedExpressiveMediaUrl } from "./chat.ts";

export const creativeRoles = [
  "director",
  "writer",
  "producer",
  "actor",
  "cinematographer",
  "editor",
  "colorist",
  "composer",
  "musician",
  "sound_designer",
  "other",
] as const;
export const uuidSchema = z.uuid();
const labels = z.array(z.string().trim().min(1).max(80)).max(30);
export const profileInputSchema = z
  .object({
    handle: z.string().regex(/^[a-z0-9_]{3,32}$/),
    full_name: z.string().trim().min(1).max(100),
    bio: z.string().max(2000),
    roles: labels.min(1).max(12),
    onboarding_completed: z.boolean().optional(),
    location_city: z.string().trim().max(100).nullable(),
    skills_gear: labels,
  })
  .strict();
export const filmDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    synopsis: z.string().max(5000),
    genres: labels.max(8),
    mood_tags: labels.max(12),
    location_city: z.string().max(100).nullable(),
    language: z.string().max(80).nullable(),
    source: z.enum(["r2_native", "vimeo_embed", "youtube_embed"]),
    provider_id: z.string().max(100).nullable(),
    film_asset_id: uuidSchema.nullable(),
    hook_asset_id: uuidSchema.nullable(),
    poster_asset_id: uuidSchema.nullable(),
  })
  .strict()
  .superRefine((film, ctx) => {
    if (film.source === "r2_native" && film.provider_id !== null)
      ctx.addIssue({
        code: "custom",
        path: ["provider_id"],
        message: "Native films do not use a provider ID",
      });
    if (
      film.source !== "r2_native" &&
      (!film.provider_id || film.film_asset_id !== null)
    )
      ctx.addIssue({
        code: "custom",
        path: ["provider_id"],
        message:
          "External films require a provider ID and no native film asset",
      });
    if (
      film.source === "youtube_embed" &&
      !/^[A-Za-z0-9_-]{11}$/.test(film.provider_id ?? "")
    )
      ctx.addIssue({
        code: "custom",
        path: ["provider_id"],
        message: "Invalid YouTube video ID",
      });
    if (film.source === "vimeo_embed" && !/^\d+$/.test(film.provider_id ?? ""))
      ctx.addIssue({
        code: "custom",
        path: ["provider_id"],
        message: "Invalid Vimeo video ID",
      });
  });
export const searchSchema = z
  .object({
    query: z.string().trim().max(500),
    kind: z.enum(["all", "film", "profile"]).default("all"),
    city: z.string().max(100).optional(),
    role: z.string().max(80).optional(),
    genre: z.string().max(80).optional(),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();
export const uploadSchema = z
  .object({
    kind: z.enum(["film", "hook", "poster", "profile_picture"]),
    bytes: z
      .number()
      .int()
      .positive()
      .max(2 * 1024 ** 3),
    content_type: z.enum(["video/mp4", "image/webp"]),
  })
  .strict()
  .superRefine((upload, ctx) => {
    if (
      (upload.kind === "film" || upload.kind === "hook") !==
      (upload.content_type === "video/mp4")
    )
      ctx.addIssue({
        code: "custom",
        path: ["content_type"],
        message: "Asset kind and MIME type disagree",
      });
  });
const stickerIdSchema = z.string().regex(/^[a-z0-9_-]{2,48}$/);
const expressiveUrlSchema = z
  .string()
  .max(500)
  .refine(
    (v) => isAllowedExpressiveMediaUrl(v),
    "Unsupported expressive media URL",
  );

function validateExpressiveMedia(
  val: {
    media_kind?: "gif" | "sticker" | null;
    media_url?: string | null;
    sticker_id?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  const kind = val.media_kind ?? null;
  const url = val.media_url ?? null;
  const sticker = val.sticker_id ?? null;
  if (kind === null && (url !== null || sticker !== null)) {
    ctx.addIssue({
      code: "custom",
      path: ["media_kind"],
      message: "media_kind is required when attaching GIF or sticker media",
    });
  } else if (kind === "gif" && (!url || sticker !== null)) {
    ctx.addIssue({
      code: "custom",
      path: ["media_url"],
      message: "GIF messages require media_url and no sticker_id",
    });
  } else if (kind === "sticker" && Boolean(url) === Boolean(sticker)) {
    ctx.addIssue({
      code: "custom",
      path: ["sticker_id"],
      message: "Sticker messages require either sticker_id or media_url",
    });
  }
}

export const gifSearchSchema = z
  .object({
    kind: z.enum(["gif", "sticker"]).default("gif"),
    query: z.string().trim().max(100).optional(),
    page: z.number().int().min(1).max(10).default(1),
    limit: z.number().int().min(1).max(30).default(24),
  })
  .strict();

export const messageSchema = z
  .object({
    conversation_id: uuidSchema,
    body: z.string().trim().min(1).max(5000),
    client_id: uuidSchema.optional(),
    attachment_id: uuidSchema.nullable().optional(),
    film_id: uuidSchema.nullable().optional(),
    reply_to_id: uuidSchema.nullable().optional(),
    media_kind: z.enum(["gif", "sticker"]).nullable().optional(),
    media_url: expressiveUrlSchema.nullable().optional(),
    sticker_id: stickerIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine(validateExpressiveMedia);
export const messageEditSchema = z
  .object({
    message_id: uuidSchema,
    body: z.string().trim().min(1).max(5000),
  })
  .strict();
export const messageReactionSchema = z
  .object({
    message_id: uuidSchema,
    emoji: z.string().trim().min(1).max(16),
  })
  .strict();
export const eventSchema = z
  .object({
    film_id: uuidSchema,
    kind: z.enum(["hook_watch", "film_complete", "like", "bookmark", "skip"]),
    idempotency_key: uuidSchema,
    watch_seconds: z.number().min(0).max(86400).default(0),
  })
  .strict();
export type ProfileInput = z.infer<typeof profileInputSchema>;
export type FilmDraft = z.infer<typeof filmDraftSchema>;
export type SearchInput = z.input<typeof searchSchema>;
export type UploadInput = z.infer<typeof uploadSchema>;

/** Only local app paths; rejects protocol-relative, escaped slashes and control characters. */
export function safeNextPath(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u0020\u007f]/.test(value)
  )
    return "/";
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(decoded))
      return "/";
    const url = new URL(value, "https://arcenray.invalid");
    return url.origin === "https://arcenray.invalid"
      ? url.pathname + url.search + url.hash
      : "/";
  } catch {
    return "/";
  }
}

export const multipartCreateSchema = z
  .object({
    draft_id: uuidSchema,
    request_id: uuidSchema,
    bytes: z
      .number()
      .int()
      .positive()
      .max(5 * 1024 ** 4),
    content_type: z.literal("video/mp4"),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export const multipartSignSchema = z
  .object({
    asset_id: uuidSchema,
    part_numbers: z
      .array(z.number().int().min(1).max(10000))
      .min(1)
      .max(2)
      .refine(
        (parts) => new Set(parts).size === parts.length,
        "Duplicate part numbers",
      ),
  })
  .strict();
export type MultipartCreateInput = z.infer<typeof multipartCreateSchema>;
export type MultipartSignInput = z.infer<typeof multipartSignSchema>;

export const noticeStages = [
  "development",
  "pre_production",
  "casting_crew",
  "production",
  "post",
] as const;
export const workModes = ["remote", "hybrid", "on_set"] as const;
export const roomPhases = ["pre_prod", "shoot", "post", "wrap"] as const;
export const roomChannels = [
  "general",
  "camera-lighting",
  "sound-score",
  "post-edit",
] as const;
export const assetCategories = [
  "script",
  "audio",
  "camera",
  "dailies",
  "docs",
] as const;

export const projectNoticeSchema = z
  .object({
    title: z.string().trim().min(2).max(140),
    logline: z.string().trim().min(4).max(400),
    synopsis: z.string().max(4000).default(""),
    stage: z.enum(noticeStages).default("development"),
    work_mode: z.enum(workModes).default("remote"),
    location_city: z.string().trim().max(100).nullable().optional(),
    roles_needed: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
    teaser_script: z.string().max(6000).default(""),
  })
  .strict();

export const noticeCommentSchema = z
  .object({
    notice_id: uuidSchema,
    parent_id: uuidSchema.nullable().optional(),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

export const noticeInquirySchema = z
  .object({
    notice_id: uuidSchema,
    role: z.string().trim().min(1).max(80),
    work_mode: z.enum(workModes).default("remote"),
    attached_film_ids: z.array(uuidSchema).max(6).default([]),
    note: z.string().trim().min(2).max(2000),
  })
  .strict();

export const roomPhaseSchema = z.enum(roomPhases);

export const roomTaskSchema = z
  .object({
    room_id: uuidSchema,
    title: z.string().trim().min(1).max(200),
    department: z.string().trim().min(1).max(60).default("Production"),
    status: z.enum(["todo", "in_progress", "locked"]).default("todo"),
  })
  .strict();

export const roomStoryboardShotSchema = z
  .object({
    room_id: uuidSchema,
    shot_code: z.string().trim().min(1).max(40),
    lens: z.string().max(80).default(""),
    movement: z.string().max(80).default(""),
    audio_cue: z.string().max(160).default(""),
    status: z.enum(["planned", "shot", "approved"]).default("planned"),
  })
  .strict();

export function safeHttpsUrl(
  raw: string | null | undefined,
  maxLength = 1000,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      !parsed.hostname ||
      parsed.username !== "" ||
      parsed.password !== ""
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const huddleUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => safeHttpsUrl(v, 500) !== null,
    "Huddle URL must be a valid https:// link without credentials",
  );

export const roomAssetSchema = z
  .object({
    room_id: uuidSchema,
    name: z.string().trim().min(1).max(180),
    category: z.enum(assetCategories).default("docs"),
    version_label: z.string().trim().min(1).max(40).default("v1.0"),
    asset_url: z
      .string()
      .trim()
      .max(1000)
      .refine(
        (v) => safeHttpsUrl(v, 1000) !== null,
        "URL must be a valid https:// link without credentials",
      ),
    notes: z.string().max(1000).default(""),
  })
  .strict();

export const roomTimecodeNoteSchema = z
  .object({
    room_id: uuidSchema,
    asset_id: uuidSchema.nullable().optional(),
    timecode_seconds: z.number().int().min(0).max(86400),
    body: z.string().trim().min(1).max(1000),
  })
  .strict();

export const roomScriptNoteSchema = z
  .object({
    room_id: uuidSchema,
    scene_heading: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(1000),
  })
  .strict();

export const roomMessageSchema = z
  .object({
    room_id: uuidSchema,
    channel: z.enum(roomChannels).default("general"),
    body: z.string().trim().min(1).max(4000),
    reply_to_id: uuidSchema.nullable().optional(),
    media_kind: z.enum(["gif", "sticker"]).nullable().optional(),
    media_url: expressiveUrlSchema.nullable().optional(),
    sticker_id: stickerIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine(validateExpressiveMedia);
export const roomMessageEditSchema = z
  .object({
    message_id: uuidSchema,
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export type ProjectNoticeInput = z.input<typeof projectNoticeSchema>;
export type NoticeCommentInput = z.input<typeof noticeCommentSchema>;
export type NoticeInquiryInput = z.input<typeof noticeInquirySchema>;
export type RoomTaskInput = z.input<typeof roomTaskSchema>;
export type RoomStoryboardShotInput = z.input<typeof roomStoryboardShotSchema>;
export type RoomAssetInput = z.input<typeof roomAssetSchema>;
export type RoomTimecodeNoteInput = z.input<typeof roomTimecodeNoteSchema>;
export type RoomScriptNoteInput = z.input<typeof roomScriptNoteSchema>;
export type RoomMessageInput = z.input<typeof roomMessageSchema>;
