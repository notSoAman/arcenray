import { safeHttpsUrl } from "./contracts.ts";

export const GOOGLE_MEET_NEW_URL = "https://meet.google.com/new";

export type MeetingProvider = {
  id: "google_meet" | "jitsi" | "zoom" | "teams" | "custom";
  label: string;
};

export function detectMeetingProvider(
  url: string | null | undefined,
): MeetingProvider | null {
  const safe = safeHttpsUrl(url, 500);
  if (!safe) return null;
  const host = new URL(safe).hostname.toLowerCase();
  if (host === "meet.google.com") {
    return { id: "google_meet", label: "Google Meet" };
  }
  if (host === "meet.ffmuc.net" || host === "meet.jit.si") {
    return { id: "jitsi", label: "Jitsi Meet" };
  }
  if (host === "zoom.us" || host.endsWith(".zoom.us")) {
    return { id: "zoom", label: "Zoom" };
  }
  if (host === "teams.microsoft.com" || host === "teams.live.com") {
    return { id: "teams", label: "Microsoft Teams" };
  }
  return { id: "custom", label: host.replace(/^www\./, "") };
}

export function buildJitsiRoomUrl(roomId: string, title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const fragment = roomId.replace(/[^a-f0-9]/gi, "").slice(0, 8) || "room";
  const roomName = `Arcenray-${slug || "project"}-${fragment}`;
  const candidate = `https://meet.ffmuc.net/${roomName}`;
  return safeHttpsUrl(candidate, 500) ?? "https://meet.ffmuc.net/Arcenray-room";
}

function formatUtcIcsDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    "T" +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    "Z"
  );
}

export function buildGoogleCalendarEventUrl(input: {
  title: string;
  details?: string;
  location?: string | null;
  startDate?: Date;
  durationMinutes?: number;
}): string {
  const start = input.startDate ?? new Date(Date.now() + 60 * 60 * 1000);
  const durationMs = Math.max(15, input.durationMinutes ?? 60) * 60 * 1000;
  const end = new Date(start.getTime() + durationMs);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${formatUtcIcsDate(start)}/${formatUtcIcsDate(end)}`,
  });
  if (input.details?.trim()) {
    params.set("details", input.details.trim());
  }
  if (input.location?.trim()) {
    params.set("location", input.location.trim());
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function buildIcsInvite(input: {
  uid: string;
  title: string;
  description?: string;
  location?: string | null;
  url?: string | null;
  startDate?: Date;
  durationMinutes?: number;
}): string {
  const start = input.startDate ?? new Date(Date.now() + 60 * 60 * 1000);
  const durationMs = Math.max(15, input.durationMinutes ?? 60) * 60 * 1000;
  const end = new Date(start.getTime() + durationMs);
  const safeUrl = safeHttpsUrl(input.url, 500);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arcenray//Project Room//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(input.uid)}@arcenray.com`,
    `DTSTAMP:${formatUtcIcsDate(new Date())}`,
    `DTSTART:${formatUtcIcsDate(start)}`,
    `DTEND:${formatUtcIcsDate(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
  ];
  if (input.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(input.description.trim())}`);
  }
  if (input.location?.trim()) {
    lines.push(`LOCATION:${escapeIcsText(input.location.trim())}`);
  }
  if (safeUrl) {
    lines.push(`URL:${safeUrl}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR", "");
  return lines.join("\r\n");
}

export type ParsedRoomMedia =
  | {
      provider: "youtube";
      mode: "embed";
      kind: "video";
      label: "YouTube";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "vimeo";
      mode: "embed";
      kind: "video";
      label: "Vimeo";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "google_drive";
      mode: "embed";
      kind: "video" | "doc";
      label: "Google Drive";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "google_docs" | "google_sheets" | "google_slides";
      mode: "embed";
      kind: "doc";
      label: "Google Docs" | "Google Sheets" | "Google Slides";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "soundcloud";
      mode: "embed";
      kind: "audio";
      label: "SoundCloud";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "loom";
      mode: "embed";
      kind: "video";
      label: "Loom";
      embedUrl: string;
      url: string;
    }
  | {
      provider: "excalidraw";
      mode: "link";
      kind: "doc";
      label: "Excalidraw";
      url: string;
    }
  | {
      provider: "direct_audio";
      mode: "direct";
      kind: "audio";
      label: "Audio";
      url: string;
    }
  | {
      provider: "direct_video";
      mode: "direct";
      kind: "video";
      label: "Video";
      url: string;
    }
  | {
      provider: "link";
      mode: "link";
      kind: "link";
      label: string;
      url: string;
    };

export function parseRoomMediaUrl(
  raw: string | null | undefined,
  categoryHint?: string,
  mediaOrigin?: string | null,
): ParsedRoomMedia | null {
  const safe = safeHttpsUrl(raw, 1000);
  if (!safe) return null;
  const parsed = new URL(safe);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  // YouTube
  if (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com") {
    let id: string | null = null;
    if (host === "youtu.be") {
      id = parsed.pathname.slice(1).split("/")[0] ?? null;
    } else if (parsed.pathname === "/watch") {
      id = parsed.searchParams.get("v");
    } else {
      const m = /^\/(embed|shorts|live)\/([\w-]+)\/?/.exec(parsed.pathname);
      id = m?.[2] ?? null;
    }
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
      return {
        provider: "youtube",
        mode: "embed",
        kind: "video",
        label: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
        url: safe,
      };
    }
  }

  // Vimeo
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /^\/(?:video\/)?(\d+)\/?/.exec(parsed.pathname);
    if (m?.[1]) {
      return {
        provider: "vimeo",
        mode: "embed",
        kind: "video",
        label: "Vimeo",
        embedUrl: `https://player.vimeo.com/video/${m[1]}?dnt=1`,
        url: safe,
      };
    }
  }

  // Google Drive
  if (host === "drive.google.com") {
    const fileMatch = /^\/file\/d\/([A-Za-z0-9_-]+)/.exec(parsed.pathname);
    const id = fileMatch?.[1] ?? parsed.searchParams.get("id");
    if (id && /^[A-Za-z0-9_-]+$/.test(id)) {
      return {
        provider: "google_drive",
        mode: "embed",
        kind: categoryHint === "docs" || categoryHint === "script" ? "doc" : "video",
        label: "Google Drive",
        embedUrl: `https://drive.google.com/file/d/${id}/preview`,
        url: safe,
      };
    }
  }

  // Google Docs / Sheets / Slides
  if (host === "docs.google.com") {
    const docMatch =
      /^\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/.exec(
        parsed.pathname,
      );
    if (docMatch?.[1] && docMatch?.[2]) {
      const type = docMatch[1] as "document" | "spreadsheets" | "presentation";
      const id = docMatch[2];
      const provider =
        type === "document"
          ? "google_docs"
          : type === "spreadsheets"
            ? "google_sheets"
            : "google_slides";
      const label =
        type === "document"
          ? "Google Docs"
          : type === "spreadsheets"
            ? "Google Sheets"
            : "Google Slides";
      return {
        provider,
        mode: "embed",
        kind: "doc",
        label,
        embedUrl: `https://docs.google.com/${type}/d/${id}/preview`,
        url: safe,
      };
    }
  }

  // SoundCloud
  if (host === "soundcloud.com" || host === "m.soundcloud.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return {
        provider: "soundcloud",
        mode: "embed",
        kind: "audio",
        label: "SoundCloud",
        embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(safe)}&color=%23c2234b&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`,
        url: safe,
      };
    }
  }

  // Loom
  if (host === "loom.com") {
    const m = /^\/(share|embed)\/([A-Za-z0-9]+)\/?/.exec(parsed.pathname);
    if (m?.[2]) {
      return {
        provider: "loom",
        mode: "embed",
        kind: "video",
        label: "Loom",
        embedUrl: `https://www.loom.com/embed/${m[2]}`,
        url: safe,
      };
    }
  }

  // Excalidraw
  if (host === "excalidraw.com" || host.endsWith(".excalidraw.com")) {
    return {
      provider: "excalidraw",
      mode: "link",
      kind: "doc",
      label: "Excalidraw",
      url: safe,
    };
  }

  // Direct audio
  if (
    categoryHint === "audio" ||
    /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(parsed.pathname)
  ) {
    return {
      provider: "direct_audio",
      mode: "direct",
      kind: "audio",
      label: "Audio",
      url: safe,
    };
  }

  // Direct video
  const cleanMediaHost = mediaOrigin
    ? (() => {
        try {
          return new URL(mediaOrigin).hostname.toLowerCase();
        } catch {
          return null;
        }
      })()
    : null;
  if (
    /\.(mp4|webm|mov|m4v)(\?|$)/i.test(parsed.pathname) ||
    (cleanMediaHost && parsed.hostname.toLowerCase() === cleanMediaHost)
  ) {
    return {
      provider: "direct_video",
      mode: "direct",
      kind: "video",
      label: "Video",
      url: safe,
    };
  }

  return {
    provider: "link",
    mode: "link",
    kind: "link",
    label: host || "Link",
    url: safe,
  };
}

export const ROOM_QUICK_TEMPLATES = [
  {
    id: "google_docs",
    label: "New Google Doc",
    hint: "Script, call sheet, or treatment",
    category: "script" as const,
    url: "https://docs.google.com/document/create",
  },
  {
    id: "google_sheets",
    label: "New Google Sheet",
    hint: "Shot schedule, cast list, or budget",
    category: "docs" as const,
    url: "https://docs.google.com/spreadsheets/create",
  },
  {
    id: "google_drive",
    label: "Open Google Drive",
    hint: "Upload dailies or stems & copy share link",
    category: "dailies" as const,
    url: "https://drive.google.com/drive/my-drive",
  },
  {
    id: "excalidraw",
    label: "Excalidraw Board",
    hint: "Storyboard frames & lighting diagram",
    category: "camera" as const,
    url: "https://excalidraw.com/",
  },
] as const;

export type ShootWeather = {
  city: string;
  country: string | null;
  date: string;
  condition: string;
  tempMinC: number;
  tempMaxC: number;
  precipitationProbability: number | null;
  sunrise: string;
  sunset: string;
  morningGoldenHour: string;
  eveningGoldenHour: string;
};

export function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1 || code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Variable";
}

function formatHm(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseLocalIsoMinutes(iso: string): { hhmm: string; minutes: number } | null {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  if (!m?.[1] || !m?.[2]) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return { hhmm: `${m[1]}:${m[2]}`, minutes: h * 60 + min };
}

export function computeGoldenHours(sunriseIso: string, sunsetIso: string): {
  sunrise: string;
  sunset: string;
  morningGoldenHour: string;
  eveningGoldenHour: string;
} {
  const sr = parseLocalIsoMinutes(sunriseIso);
  const ss = parseLocalIsoMinutes(sunsetIso);
  if (!sr || !ss) {
    return {
      sunrise: "--:--",
      sunset: "--:--",
      morningGoldenHour: "--:-- – --:--",
      eveningGoldenHour: "--:-- – --:--",
    };
  }
  return {
    sunrise: sr.hhmm,
    sunset: ss.hhmm,
    morningGoldenHour: `${sr.hhmm} – ${formatHm(sr.minutes + 60)}`,
    eveningGoldenHour: `${formatHm(ss.minutes - 60)} – ${ss.hhmm}`,
  };
}

export async function fetchShootWeather(
  city: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ShootWeather | null> {
  const trimmed = city.trim();
  if (!trimmed || trimmed.length > 100) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en&format=json`;
    const geoRes = await fetchImpl(geoUrl, { signal: controller.signal });
    if (!geoRes.ok) return null;
    const geoJson = (await geoRes.json()) as {
      results?: {
        name?: string;
        country?: string;
        latitude?: number;
        longitude?: number;
      }[];
    };
    const place = geoJson.results?.[0];
    if (
      !place ||
      typeof place.latitude !== "number" ||
      typeof place.longitude !== "number"
    ) {
      return null;
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&timezone=auto&forecast_days=1`;
    const fcRes = await fetchImpl(forecastUrl, { signal: controller.signal });
    if (!fcRes.ok) return null;
    const fcJson = (await fcRes.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        sunrise?: string[];
        sunset?: string[];
        precipitation_probability_max?: (number | null)[];
      };
    };

    const daily = fcJson.daily;
    if (!daily?.time?.[0] || !daily.sunrise?.[0] || !daily.sunset?.[0]) {
      return null;
    }
    const golden = computeGoldenHours(daily.sunrise[0], daily.sunset[0]);
    return {
      city: place.name ?? trimmed,
      country: place.country ?? null,
      date: daily.time[0],
      condition: describeWeatherCode(daily.weather_code?.[0] ?? 0),
      tempMinC: Math.round(daily.temperature_2m_min?.[0] ?? 0),
      tempMaxC: Math.round(daily.temperature_2m_max?.[0] ?? 0),
      precipitationProbability:
        typeof daily.precipitation_probability_max?.[0] === "number"
          ? Math.round(daily.precipitation_probability_max[0])
          : null,
      sunrise: golden.sunrise,
      sunset: golden.sunset,
      morningGoldenHour: golden.morningGoldenHour,
      eveningGoldenHour: golden.eveningGoldenHour,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
