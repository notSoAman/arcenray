import { z } from "npm:zod@^3.24.2";
import { serve, auth, jsonBody, rateLimit } from "../_shared/http.ts";

const input = z
  .object({
    kind: z.enum(["gif", "sticker"]).default("gif"),
    query: z.string().trim().max(100).optional(),
    page: z.number().int().min(1).max(10).default(1),
    limit: z.number().int().min(1).max(30).default(24),
  })
  .strict();

export type NormalizedGifItem = {
  id: string;
  title: string;
  url: string;
  preview_url: string;
  width: number;
  height: number;
  provider: "klipy" | "giphy";
};

function isSafeProviderUrl(
  raw: unknown,
  provider: "klipy" | "giphy",
): raw is string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 500) {
    return false;
  }
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    if (provider === "klipy") return u.hostname === "static.klipy.com";
    return /^(media[0-4]?|i)\.giphy\.com$/.test(u.hostname);
  } catch {
    return false;
  }
}

function readKlipyGifVariant(
  variant: unknown,
): { url: string; width: number; height: number } | null {
  if (!variant || typeof variant !== "object") return null;
  const v = variant as Record<string, unknown>;
  const gif = v.gif;
  if (typeof gif === "string") {
    return {
      url: gif,
      width: typeof v.width === "number" ? v.width : 240,
      height: typeof v.height === "number" ? v.height : 180,
    };
  }
  if (gif && typeof gif === "object") {
    const g = gif as Record<string, unknown>;
    if (typeof g.url === "string") {
      return {
        url: g.url,
        width: typeof g.width === "number" ? g.width : 240,
        height: typeof g.height === "number" ? g.height : 180,
      };
    }
  }
  return null;
}

async function fetchKlipy(
  apiKey: string,
  userId: string,
  params: z.infer<typeof input>,
) {
  const resource = params.kind === "sticker" ? "stickers" : "gifs";
  const query = params.query?.trim() ?? "";
  const action = query ? "search" : "trending";
  const qs = new URLSearchParams({
    page: String(params.page),
    per_page: String(params.limit),
    customer_id: userId,
  });
  if (query) qs.set("q", query);

  const res = await fetch(
    `https://api.klipy.com/api/v1/${encodeURIComponent(apiKey)}/${resource}/${action}?${qs.toString()}`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) {
    throw new Error(`KLIPY request failed (${res.status})`);
  }
  const json = (await res.json()) as {
    data?: {
      has_next?: boolean;
      data?: Array<Record<string, unknown>>;
    };
  };
  const rawList = Array.isArray(json.data?.data) ? json.data.data : [];
  const items: NormalizedGifItem[] = [];
  for (const row of rawList) {
    const file = (row.file ?? {}) as Record<string, unknown>;
    const files = (row.files ?? {}) as Record<string, unknown>;
    const full =
      readKlipyGifVariant(file.md) ??
      readKlipyGifVariant(file.hd) ??
      readKlipyGifVariant(file.sm) ??
      readKlipyGifVariant(files);
    const preview =
      readKlipyGifVariant(file.sm) ??
      readKlipyGifVariant(file.xs) ??
      readKlipyGifVariant(file.md) ??
      full;
    if (
      !full ||
      !preview ||
      !isSafeProviderUrl(full.url, "klipy") ||
      !isSafeProviderUrl(preview.url, "klipy")
    ) {
      continue;
    }
    items.push({
      id: String(row.id ?? row.slug ?? items.length),
      title: typeof row.title === "string" ? row.title : "GIF",
      url: full.url,
      preview_url: preview.url,
      width: Math.max(1, Math.round(full.width || 240)),
      height: Math.max(1, Math.round(full.height || 180)),
      provider: "klipy",
    });
  }
  return {
    provider: "klipy" as const,
    configured: true,
    items,
    has_next: Boolean(json.data?.has_next),
  };
}

async function fetchGiphy(
  apiKey: string,
  params: z.infer<typeof input>,
) {
  const resource = params.kind === "sticker" ? "stickers" : "gifs";
  const query = params.query?.trim() ?? "";
  const action = query ? "search" : "trending";
  const offset = (params.page - 1) * params.limit;
  const qs = new URLSearchParams({
    api_key: apiKey,
    limit: String(params.limit),
    offset: String(offset),
    rating: "pg-13",
  });
  if (query) qs.set("q", query);

  const res = await fetch(
    `https://api.giphy.com/v1/${resource}/${action}?${qs.toString()}`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) {
    throw new Error(`GIPHY request failed (${res.status})`);
  }
  const json = (await res.json()) as {
    data?: Array<Record<string, unknown>>;
    pagination?: { count?: number; offset?: number; total_count?: number };
  };
  const rawList = Array.isArray(json.data) ? json.data : [];
  const items: NormalizedGifItem[] = [];
  for (const row of rawList) {
    const images = (row.images ?? {}) as Record<
      string,
      { url?: string; width?: string; height?: string } | undefined
    >;
    const full = images.fixed_width ?? images.downsized ?? images.original;
    const preview =
      images.fixed_width_small ?? images.preview_gif ?? full;
    const fullUrl = full?.url;
    const previewUrl = preview?.url ?? fullUrl;
    if (
      !isSafeProviderUrl(fullUrl, "giphy") ||
      !isSafeProviderUrl(previewUrl, "giphy")
    ) {
      continue;
    }
    items.push({
      id: String(row.id ?? items.length),
      title: typeof row.title === "string" ? row.title : "GIF",
      url: fullUrl,
      preview_url: previewUrl,
      width: Math.max(1, Number(full?.width) || 240),
      height: Math.max(1, Number(full?.height) || 180),
      provider: "giphy",
    });
  }
  const pag = json.pagination;
  const hasNext =
    typeof pag?.total_count === "number" &&
    typeof pag?.offset === "number" &&
    typeof pag?.count === "number"
      ? pag.offset + pag.count < pag.total_count
      : items.length >= params.limit;
  return {
    provider: "giphy" as const,
    configured: true,
    items,
    has_next: hasNext,
  };
}

serve(async (req) => {
  const { user } = await auth(req);
  const body = input.parse(await jsonBody(req));
  await rateLimit(user.id, "chat_gif_search", 180);

  const klipyKey = Deno.env.get("KLIPY_API_KEY")?.trim();
  if (klipyKey) {
    return await fetchKlipy(klipyKey, user.id, body);
  }
  const giphyKey = Deno.env.get("GIPHY_API_KEY")?.trim();
  if (giphyKey) {
    return await fetchGiphy(giphyKey, body);
  }
  return {
    provider: null,
    configured: false,
    items: [],
    has_next: false,
  };
});
