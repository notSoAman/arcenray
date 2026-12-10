"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ARCENRAY_STICKER_PACKS,
  DEFAULT_RECENT_EMOJIS,
  EMOJI_CATEGORIES,
  EMOJI_SKIN_TONES,
  GIF_QUICK_CATEGORIES,
  applySkinTone,
  recordRecentEmoji,
  searchArcenrayStickers,
  searchEmojis,
  type ArcenrayStickerPackId,
  type EmojiCategoryId,
  type GifSearchItem,
} from "@repo/shared";
import { browserApi } from "../../lib/client-api";
import { ArcenraySticker } from "./arcenray-sticker";
import styles from "./expressive-picker.module.css";

const RECENT_STORAGE_KEY = "arcenray:chat:recent-emojis";
const TONE_STORAGE_KEY = "arcenray:chat:skin-tone";

function CategoryIcon({ id }: { id: EmojiCategoryId }) {
  switch (id) {
    case "recent":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "smileys":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <line x1="9" y1="9" x2="9.01" y2="9" />
          <line x1="15" y1="9" x2="15.01" y2="9" />
        </svg>
      );
    case "animals":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7" cy="9" r="2" />
          <circle cx="12" cy="6.5" r="2" />
          <circle cx="17" cy="9" r="2" />
          <path d="M12 12c-3 0-5.5 2.5-5.5 5 0 1.5 1.5 2.5 5.5 2.5s5.5-1 5.5-2.5c0-2.5-2.5-5-5.5-5Z" />
        </svg>
      );
    case "food":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
          <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
          <line x1="6" y1="2" x2="6" y2="4" />
          <line x1="10" y1="2" x2="10" y2="4" />
          <line x1="14" y1="2" x2="14" y2="4" />
        </svg>
      );
    case "activity":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M4.5 9.5h15M4.5 14.5h15M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
        </svg>
      );
    case "travel":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 17h14v-5l-2-5H7l-2 5Z" />
          <circle cx="7.5" cy="17.5" r="1.5" />
          <circle cx="16.5" cy="17.5" r="1.5" />
        </svg>
      );
    case "objects":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
        </svg>
      );
    case "symbols":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3Z" />
        </svg>
      );
    case "flags":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
      );
  }
}

export type ExpressiveStickerSelection = {
  stickerId?: string;
  mediaUrl?: string;
  label: string;
};

export function ExpressivePicker({
  mode = "composer",
  initialTab = "emoji",
  onSelectEmoji,
  onSelectGif,
  onSelectSticker,
  onClose,
}: {
  mode?: "composer" | "reaction";
  initialTab?: "emoji" | "gif" | "stickers";
  onSelectEmoji: (emoji: string) => void;
  onSelectGif?: (gif: GifSearchItem) => void;
  onSelectSticker?: (payload: ExpressiveStickerSelection) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"emoji" | "gif" | "stickers">(
    mode === "reaction" ? "emoji" : initialTab,
  );
  const [activeCat, setActiveCat] = useState<EmojiCategoryId>("recent");
  const [emojiQuery, setEmojiQuery] = useState("");
  const [recents, setRecents] = useState<string[]>(() => [...DEFAULT_RECENT_EMOJIS]);
  const [skinTone, setSkinTone] = useState("");
  const [toneOpen, setToneOpen] = useState(false);

  const [gifQuery, setGifQuery] = useState("");
  const [gifCategory, setGifCategory] = useState<string>("Trending");
  const [gifItems, setGifItems] = useState<GifSearchItem[]>([]);
  const [gifPage, setGifPage] = useState(1);
  const [gifHasNext, setGifHasNext] = useState(false);
  const [gifConfigured, setGifConfigured] = useState(true);
  const [gifProvider, setGifProvider] = useState<"klipy" | "giphy" | null>(null);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState("");

  const [stickerPack, setStickerPack] = useState<
    ArcenrayStickerPackId | "all" | "animated"
  >("all");
  const [stickerQuery, setStickerQuery] = useState("");
  const [animStickers, setAnimStickers] = useState<GifSearchItem[]>([]);
  const [animLoading, setAnimLoading] = useState(false);
  const [animConfigured, setAnimConfigured] = useState(true);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Partial<Record<EmojiCategoryId, HTMLDivElement | null>>>({});

  useEffect(() => {
    try {
      const savedRecents = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (savedRecents) {
        const parsed = JSON.parse(savedRecents);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecents(parsed.filter((x): x is string => typeof x === "string").slice(0, 24));
        }
      }
      const savedTone = window.localStorage.getItem(TONE_STORAGE_KEY);
      if (typeof savedTone === "string") setSkinTone(savedTone);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [onClose]);

  const pickEmoji = useCallback(
    (emoji: string) => {
      const next = recordRecentEmoji(recents, emoji, 24);
      setRecents(next);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      onSelectEmoji(emoji);
    },
    [onSelectEmoji, recents],
  );

  const chooseTone = (modifier: string) => {
    setSkinTone(modifier);
    setToneOpen(false);
    try {
      window.localStorage.setItem(TONE_STORAGE_KEY, modifier);
    } catch {
      // Ignore storage errors.
    }
  };

  const scrollToCategory = (id: EmojiCategoryId) => {
    setActiveCat(id);
    setEmojiQuery("");
    const el = sectionRefs.current[id];
    if (el && scrollRef.current) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const loadGifs = useCallback(
    async (pageToLoad: number, append: boolean) => {
      setGifLoading(true);
      setGifError("");
      try {
        const effectiveQuery =
          gifQuery.trim() ||
          (gifCategory !== "Trending" ? gifCategory : "");
        const res = await browserApi().chat.gifs.search({
          kind: "gif",
          query: effectiveQuery || undefined,
          page: pageToLoad,
          limit: 24,
        });
        if (res.error || !res.data) {
          throw new Error(res.error?.message || "Could not load GIFs");
        }
        setGifConfigured(res.data.configured);
        setGifProvider(res.data.provider);
        setGifHasNext(res.data.has_next);
        setGifPage(pageToLoad);
        setGifItems((prev) =>
          append ? [...prev, ...res.data!.items] : res.data!.items,
        );
      } catch {
        setGifError("Couldn’t load GIFs right now.");
      } finally {
        setGifLoading(false);
      }
    },
    [gifCategory, gifQuery],
  );

  useEffect(() => {
    if (tab !== "gif" || mode === "reaction") return;
    const timer = setTimeout(() => {
      void loadGifs(1, false);
    }, 260);
    return () => clearTimeout(timer);
  }, [tab, mode, gifQuery, gifCategory, loadGifs]);

  useEffect(() => {
    if (tab !== "stickers" || stickerPack !== "animated" || mode === "reaction") {
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setAnimLoading(true);
        try {
          const res = await browserApi().chat.gifs.search({
            kind: "sticker",
            query: stickerQuery.trim() || undefined,
            page: 1,
            limit: 24,
          });
          if (!active) return;
          if (res.data) {
            setAnimConfigured(res.data.configured);
            setAnimStickers(res.data.items);
          }
        } catch {
          if (active) setAnimStickers([]);
        } finally {
          if (active) setAnimLoading(false);
        }
      })();
    }, 260);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, stickerPack, stickerQuery, mode]);

  const emojiMatches = useMemo(
    () => searchEmojis(emojiQuery, skinTone),
    [emojiQuery, skinTone],
  );

  const builtInStickers = useMemo(() => {
    const pack = stickerPack === "animated" ? "all" : stickerPack;
    return searchArcenrayStickers(stickerQuery, pack);
  }, [stickerPack, stickerQuery]);

  const activeToneSwatch =
    EMOJI_SKIN_TONES.find((t) => t.modifier === skinTone)?.swatch ?? "#F7C948";

  const categoryIds: EmojiCategoryId[] = [
    "recent",
    "smileys",
    "animals",
    "food",
    "activity",
    "travel",
    "objects",
    "symbols",
    "flags",
  ];

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Expressive chat picker"
      className={styles.picker}
    >
      {tab === "emoji" ? (
        <>
          <div className={styles.topRail}>
            <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
              {categoryIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Jump to ${id}`}
                  data-active={activeCat === id && !emojiQuery ? "true" : undefined}
                  className={styles.catBtn}
                  onClick={() => scrollToCategory(id)}
                >
                  <CategoryIcon id={id} />
                </button>
              ))}
            </div>
            <div className={styles.toneWrap}>
              <button
                type="button"
                className={styles.toneDotBtn}
                aria-label="Skin tone preference"
                aria-expanded={toneOpen}
                onClick={() => setToneOpen((v) => !v)}
              >
                <span
                  className={styles.toneDot}
                  style={{ background: activeToneSwatch }}
                />
              </button>
              {toneOpen ? (
                <div className={styles.tonePopover}>
                  {EMOJI_SKIN_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      aria-label={tone.label}
                      data-selected={skinTone === tone.modifier ? "true" : undefined}
                      className={styles.toneOption}
                      style={{ background: tone.swatch }}
                      onClick={() => chooseTone(tone.modifier)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className={styles.searchBar}>
            <div className={styles.searchInner}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgba(243,239,233,0.48)" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
                placeholder="Search emoji"
                aria-label="Search emoji"
                className={styles.searchInput}
              />
              {emojiQuery ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  className={styles.clearBtn}
                  onClick={() => setEmojiQuery("")}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>

          <div ref={scrollRef} className={styles.scrollArea}>
            {emojiQuery.trim() ? (
              emojiMatches.length ? (
                <div className={styles.emojiGrid}>
                  {emojiMatches.map((m, idx) => (
                    <button
                      key={`${m.category}-${m.name}-${idx}`}
                      type="button"
                      title={m.name}
                      aria-label={`Insert ${m.name}`}
                      className={styles.emojiBtn}
                      onClick={() => pickEmoji(m.emoji)}
                    >
                      {m.emoji}
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.stateBox}>No matching emoji found.</div>
              )
            ) : (
              <>
                <div
                  ref={(el) => {
                    sectionRefs.current.recent = el;
                  }}
                >
                  <div className={styles.sectionTitle}>Recent</div>
                  <div className={styles.emojiGrid}>
                    {recents.map((emoji) => (
                      <button
                        key={`recent-${emoji}`}
                        type="button"
                        aria-label={`Insert ${emoji}`}
                        className={styles.emojiBtn}
                        onClick={() => pickEmoji(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {EMOJI_CATEGORIES.map((cat) => (
                  <div
                    key={cat.id}
                    ref={(el) => {
                      sectionRefs.current[cat.id] = el;
                    }}
                  >
                    <div className={styles.sectionTitle}>{cat.label}</div>
                    <div className={styles.emojiGrid}>
                      {cat.entries.map((entry) => {
                        const rendered = entry.t
                          ? applySkinTone(entry.e, skinTone)
                          : entry.e;
                        return (
                          <button
                            key={`${cat.id}-${entry.n}`}
                            type="button"
                            title={entry.n}
                            aria-label={`Insert ${entry.n}`}
                            className={styles.emojiBtn}
                            onClick={() => pickEmoji(rendered)}
                          >
                            {rendered}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </>
      ) : null}

      {tab === "gif" ? (
        <>
          <div className={styles.searchBar}>
            <div className={styles.searchInner}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgba(243,239,233,0.48)" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Search GIFs"
                aria-label="Search GIFs"
                className={styles.searchInput}
              />
              {gifQuery ? (
                <button
                  type="button"
                  aria-label="Clear GIF search"
                  className={styles.clearBtn}
                  onClick={() => setGifQuery("")}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.chipRail}>
            {GIF_QUICK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                data-active={gifCategory === cat && !gifQuery.trim() ? "true" : undefined}
                className={styles.chip}
                onClick={() => {
                  setGifQuery("");
                  setGifCategory(cat);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className={styles.scrollArea}>
            {!gifConfigured ? (
              <div className={styles.stateBox}>
                <span>
                  GIF search activates as soon as a free KLIPY or GIPHY key is
                  configured on Supabase. Use Stickers or Emoji anytime!
                </span>
                <button
                  type="button"
                  className={styles.stateBtn}
                  onClick={() => setTab("stickers")}
                >
                  Browse Arcenray Stickers
                </button>
              </div>
            ) : gifError ? (
              <div className={styles.stateBox}>
                <span>{gifError}</span>
                <button
                  type="button"
                  className={styles.stateBtn}
                  onClick={() => void loadGifs(1, false)}
                >
                  Retry
                </button>
              </div>
            ) : gifLoading && gifItems.length === 0 ? (
              <div className={styles.stateBox}>Loading GIFs…</div>
            ) : gifItems.length === 0 ? (
              <div className={styles.stateBox}>No GIFs found for that search.</div>
            ) : (
              <>
                <div className={styles.gifGrid}>
                  {gifItems.map((item) => (
                    <button
                      key={`${item.provider}-${item.id}`}
                      type="button"
                      aria-label={item.title || "Send GIF"}
                      className={styles.gifTile}
                      onClick={() => onSelectGif?.(item)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.preview_url}
                        alt={item.title || "GIF"}
                        loading="lazy"
                        className={styles.gifImg}
                      />
                    </button>
                  ))}
                </div>
                {gifHasNext ? (
                  <button
                    type="button"
                    disabled={gifLoading}
                    className={styles.loadMoreBtn}
                    onClick={() => void loadGifs(gifPage + 1, true)}
                  >
                    {gifLoading ? "Loading…" : "Load more"}
                  </button>
                ) : null}
                {gifProvider ? (
                  <div className={styles.providerNote}>
                    Powered by {gifProvider === "klipy" ? "KLIPY" : "GIPHY"}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </>
      ) : null}

      {tab === "stickers" ? (
        <>
          <div className={styles.searchBar}>
            <div className={styles.searchInner}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgba(243,239,233,0.48)" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={stickerQuery}
                onChange={(e) => setStickerQuery(e.target.value)}
                placeholder="Search stickers"
                aria-label="Search stickers"
                className={styles.searchInput}
              />
              {stickerQuery ? (
                <button
                  type="button"
                  aria-label="Clear sticker search"
                  className={styles.clearBtn}
                  onClick={() => setStickerQuery("")}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.chipRail}>
            <button
              type="button"
              data-active={stickerPack === "all" ? "true" : undefined}
              className={styles.chip}
              onClick={() => setStickerPack("all")}
            >
              All
            </button>
            {ARCENRAY_STICKER_PACKS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-active={stickerPack === p.id ? "true" : undefined}
                className={styles.chip}
                onClick={() => setStickerPack(p.id)}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              data-active={stickerPack === "animated" ? "true" : undefined}
              className={styles.chip}
              onClick={() => setStickerPack("animated")}
            >
              Animated
            </button>
          </div>

          <div className={styles.scrollArea}>
            {stickerPack === "animated" ? (
              !animConfigured ? (
                <div className={styles.stateBox}>
                  Animated stickers activate when KLIPY or GIPHY is configured.
                  Arcenray Cinema stickers are ready right now!
                </div>
              ) : animLoading ? (
                <div className={styles.stateBox}>Loading animated stickers…</div>
              ) : animStickers.length === 0 ? (
                <div className={styles.stateBox}>No animated stickers found.</div>
              ) : (
                <div className={styles.stickerGrid}>
                  {animStickers.map((item) => (
                    <button
                      key={`anim-${item.id}`}
                      type="button"
                      aria-label={item.title || "Send sticker"}
                      className={styles.stickerTile}
                      onClick={() =>
                        onSelectSticker?.({
                          mediaUrl: item.url,
                          label: item.title || "Sticker",
                        })
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.preview_url}
                        alt={item.title || "Sticker"}
                        loading="lazy"
                        className={styles.animatedStickerImg}
                      />
                    </button>
                  ))}
                </div>
              )
            ) : builtInStickers.length === 0 ? (
              <div className={styles.stateBox}>No matching stickers.</div>
            ) : (
              <div className={styles.stickerGrid}>
                {builtInStickers.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Send ${s.label} sticker`}
                    className={styles.stickerTile}
                    onClick={() =>
                      onSelectSticker?.({
                        stickerId: s.id,
                        label: s.label,
                      })
                    }
                  >
                    <ArcenraySticker id={s.id} size={86} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}

      {mode !== "reaction" ? (
        <div className={styles.bottomBar}>
          <div className={styles.bottomPill} role="tablist" aria-label="Picker mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "emoji"}
              aria-label="Emoji"
              data-active={tab === "emoji" ? "true" : undefined}
              className={styles.modeBtn}
              onClick={() => setTab("emoji")}
            >
              <CategoryIcon id="smileys" />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "gif"}
              aria-label="GIF"
              data-active={tab === "gif" ? "true" : undefined}
              className={styles.modeBtn}
              onClick={() => setTab("gif")}
            >
              <span className={styles.gifBadge}>GIF</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "stickers"}
              aria-label="Stickers"
              data-active={tab === "stickers" ? "true" : undefined}
              className={styles.modeBtn}
              onClick={() => setTab("stickers")}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
                <path d="M15 3v6h6" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
