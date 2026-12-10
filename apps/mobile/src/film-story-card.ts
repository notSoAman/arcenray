export const STORY_THEMES = ["screening", "poster", "archive"] as const;
export type StoryTheme = (typeof STORY_THEMES)[number];

export const STORY_THEME_META: Record<StoryTheme, { label: string }> = {
  screening: { label: "Screening" },
  poster: { label: "Poster" },
  archive: { label: "Archive" },
};

export const STORY_EXPORT_WIDTH = 1080;
export const STORY_EXPORT_HEIGHT = 1920;

export interface StoryFilmInput {
  id: string;
  title: string;
  genres: string[];
  durationSeconds: number | null;
  language: string | null;
  locationCity: string | null;
  publishedAt: string | null;
  posterKey: string | null;
  creatorName: string | null;
  creatorHandle: string | null;
  creatorPicKey: string | null;
}

export interface StoryCardModel {
  kicker: string;
  title: string;
  titleSize: number;
  titleLineHeight: number;
  specs: string[];
  metaLine: string;
  creatorName: string | null;
  creatorHandle: string | null;
  filmUrl: string;
  shareMessage: string;
}

export function titleFontSize(title: string): {
  fontSize: number;
  lineHeight: number;
} {
  const len = title.trim().length;
  const fontSize = len <= 16 ? 30 : len <= 28 ? 25 : 21;
  return {
    fontSize,
    lineHeight: Math.round(fontSize * 1.06),
  };
}

function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.round(seconds / 60);
  return m < 1 ? `${seconds}s` : `${m} min`;
}

function formatPublished(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
}

export function buildStoryCardModel(input: StoryFilmInput): StoryCardModel {
  const title = input.title.trim() || "Untitled Film";
  const firstGenre = input.genres[0]?.trim();
  const kicker = firstGenre
    ? `SHORT FILM · ${firstGenre.toUpperCase()}`
    : "SHORT FILM";

  const { fontSize: titleSize, lineHeight: titleLineHeight } =
    titleFontSize(title);

  const specs = [
    formatDuration(input.durationSeconds),
    input.language?.trim() || null,
    input.locationCity?.trim() || null,
    formatPublished(input.publishedAt),
  ].filter((item): item is string => Boolean(item));

  const metaLine = specs.join(" · ");

  const creatorName = input.creatorName?.trim() || null;
  const rawHandle = input.creatorHandle?.trim() || null;
  const creatorHandle = rawHandle
    ? rawHandle.startsWith("@")
      ? rawHandle
      : `@${rawHandle}`
    : null;

  const filmUrl = `https://arcenray.com/films/${input.id}`;
  const shareMessage = `${title}${creatorName ? ` by ${creatorName}` : ""} — Watch on Arcenray\n${filmUrl}`;

  return {
    kicker,
    title,
    titleSize,
    titleLineHeight,
    specs,
    metaLine,
    creatorName,
    creatorHandle,
    filmUrl,
    shareMessage,
  };
}
