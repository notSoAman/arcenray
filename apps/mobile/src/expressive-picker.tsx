import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line, Path } from "react-native-svg";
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
import { ArcenraySticker } from "./arcenray-sticker";
import { IconClose, IconSearch } from "./icons";
import type { Api } from "./session";
import { colors, fonts } from "./theme";
import { haptic } from "./ui";

const RECENT_KEY = "arcenray_recent_emojis";
const TONE_KEY = "arcenray_emoji_tone";

function CategoryGlyph({
  id,
  color,
}: {
  id: EmojiCategoryId;
  color: string;
}) {
  switch (id) {
    case "recent":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 7v5l3 2" />
        </Svg>
      );
    case "smileys":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={12} cy={12} r={9} />
          <Path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <Line x1={9} y1={9} x2={9.01} y2={9} />
          <Line x1={15} y1={9} x2={15.01} y2={9} />
        </Svg>
      );
    case "animals":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={7} cy={9} r={2} />
          <Circle cx={12} cy={6.5} r={2} />
          <Circle cx={17} cy={9} r={2} />
          <Path d="M12 12c-3 0-5.5 2.5-5.5 5 0 1.5 1.5 2.5 5.5 2.5s5.5-1 5.5-2.5c0-2.5-2.5-5-5.5-5Z" />
        </Svg>
      );
    case "food":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M17 8h1a4 4 0 1 1 0 8h-1" />
          <Path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
        </Svg>
      );
    case "activity":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={12} cy={12} r={9} />
          <Path d="M4.5 9.5h15M4.5 14.5h15" />
        </Svg>
      );
    case "travel":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M5 17h14v-5l-2-5H7l-2 5Z" />
          <Circle cx={7.5} cy={17.5} r={1.5} />
          <Circle cx={16.5} cy={17.5} r={1.5} />
        </Svg>
      );
    case "objects":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
        </Svg>
      );
    case "symbols":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3Z" />
        </Svg>
      );
    case "flags":
      return (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <Line x1={4} y1={22} x2={4} y2={15} />
        </Svg>
      );
  }
}

export type ExpressiveStickerSelectionMobile = {
  stickerId?: string;
  mediaUrl?: string;
  label: string;
};

export function ExpressivePickerSheet({
  visible,
  api,
  mode = "composer",
  initialTab = "emoji",
  onSelectEmoji,
  onSelectGif,
  onSelectSticker,
  onClose,
}: {
  visible: boolean;
  api?: Api | null;
  mode?: "composer" | "reaction";
  initialTab?: "emoji" | "gif" | "stickers";
  onSelectEmoji: (emoji: string) => void;
  onSelectGif?: (gif: GifSearchItem) => void;
  onSelectSticker?: (payload: ExpressiveStickerSelectionMobile) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"emoji" | "gif" | "stickers">(
    mode === "reaction" ? "emoji" : initialTab,
  );
  const [activeCat, setActiveCat] = useState<EmojiCategoryId>("recent");
  const [emojiQuery, setEmojiQuery] = useState("");
  const [recents, setRecents] = useState<string[]>([...DEFAULT_RECENT_EMOJIS]);
  const [skinTone, setSkinTone] = useState("");
  const [toneOpen, setToneOpen] = useState(false);

  const [gifQuery, setGifQuery] = useState("");
  const [gifCategory, setGifCategory] = useState("Trending");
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

  const emojiScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef<Partial<Record<EmojiCategoryId, number>>>({});
  const activeTab = mode === "reaction" ? "emoji" : tab;

  useEffect(() => {
    void (async () => {
      try {
        const [savedRecents, savedTone] = await Promise.all([
          SecureStore.getItemAsync(RECENT_KEY),
          SecureStore.getItemAsync(TONE_KEY),
        ]);
        if (savedRecents) {
          const parsed = JSON.parse(savedRecents);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRecents(
              parsed.filter((x): x is string => typeof x === "string").slice(0, 24),
            );
          }
        }
        if (typeof savedTone === "string") setSkinTone(savedTone);
      } catch {
        // Ignore secure-store read errors.
      }
    })();
  }, []);

  const pickEmoji = useCallback(
    (emoji: string) => {
      haptic();
      const next = recordRecentEmoji(recents, emoji, 24);
      setRecents(next);
      void SecureStore.setItemAsync(RECENT_KEY, JSON.stringify(next)).catch(
        () => {},
      );
      onSelectEmoji(emoji);
    },
    [onSelectEmoji, recents],
  );

  const chooseTone = (modifier: string) => {
    haptic();
    setSkinTone(modifier);
    setToneOpen(false);
    void SecureStore.setItemAsync(TONE_KEY, modifier).catch(() => {});
  };

  const loadGifs = useCallback(
    async (pageToLoad: number, append: boolean) => {
      if (!api) return;
      setGifLoading(true);
      setGifError("");
      try {
        const effectiveQuery =
          gifQuery.trim() ||
          (gifCategory !== "Trending" ? gifCategory : "");
        const res = await api.chat.gifs.search({
          kind: "gif",
          query: effectiveQuery || undefined,
          page: pageToLoad,
          limit: 24,
        });
        if (res.error || !res.data) {
          throw new Error(res.error?.message || "Failed");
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
    [api, gifCategory, gifQuery],
  );

  useEffect(() => {
    if (!visible || activeTab !== "gif" || mode === "reaction") return;
    const timer = setTimeout(() => {
      void loadGifs(1, false);
    }, 260);
    return () => clearTimeout(timer);
  }, [visible, activeTab, mode, gifQuery, gifCategory, loadGifs]);

  useEffect(() => {
    if (
      !visible ||
      activeTab !== "stickers" ||
      stickerPack !== "animated" ||
      mode === "reaction" ||
      !api
    ) {
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setAnimLoading(true);
        try {
          const res = await api.chat.gifs.search({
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
  }, [visible, activeTab, stickerPack, stickerQuery, mode, api]);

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

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            s.sheet,
            { paddingBottom: Math.max(insets.bottom, 10) },
          ]}
        >
          {activeTab === "emoji" ? (
            <>
              <View style={s.topRail}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.catRailContent}
                >
                  {categoryIds.map((id) => {
                    const active = activeCat === id && !emojiQuery.trim();
                    return (
                      <Pressable
                        key={id}
                        accessibilityLabel={`Category ${id}`}
                        onPress={() => {
                          setActiveCat(id);
                          setEmojiQuery("");
                          const y = sectionY.current[id] ?? 0;
                          emojiScrollRef.current?.scrollTo({
                            y,
                            animated: true,
                          });
                        }}
                        style={s.catBtn}
                      >
                        <CategoryGlyph
                          id={id}
                          color={active ? colors.pink : colors.faint}
                        />
                        {active ? <View style={s.catIndicator} /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Pressable
                  accessibilityLabel="Skin tone"
                  onPress={() => setToneOpen((v) => !v)}
                  style={s.toneBtn}
                >
                  <View
                    style={[s.toneDot, { backgroundColor: activeToneSwatch }]}
                  />
                </Pressable>
                <Pressable
                  accessibilityLabel="Close picker"
                  onPress={onClose}
                  style={s.closeBtn}
                >
                  <IconClose size={16} color={colors.bone} />
                </Pressable>
              </View>

              {toneOpen ? (
                <View style={s.toneRow}>
                  {EMOJI_SKIN_TONES.map((t) => (
                    <Pressable
                      key={t.id}
                      accessibilityLabel={t.label}
                      onPress={() => chooseTone(t.modifier)}
                      style={[
                        s.toneSwatch,
                        { backgroundColor: t.swatch },
                        skinTone === t.modifier && s.toneSwatchActive,
                      ]}
                    />
                  ))}
                </View>
              ) : null}

              <View style={s.searchBox}>
                <IconSearch size={15} color={colors.faint} />
                <TextInput
                  value={emojiQuery}
                  onChangeText={setEmojiQuery}
                  placeholder="Search emoji"
                  placeholderTextColor={colors.faint}
                  style={s.searchInput}
                />
                {emojiQuery ? (
                  <Pressable onPress={() => setEmojiQuery("")}>
                    <IconClose size={14} color={colors.faint} />
                  </Pressable>
                ) : null}
              </View>

              <ScrollView
                ref={emojiScrollRef}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={s.emojiScrollContent}
              >
                {emojiQuery.trim() ? (
                  emojiMatches.length ? (
                    <View style={s.emojiGrid}>
                      {emojiMatches.map((m, idx) => (
                        <Pressable
                          key={`${m.category}-${m.name}-${idx}`}
                          onPress={() => pickEmoji(m.emoji)}
                          style={({ pressed }) => [
                            s.emojiCell,
                            pressed && s.cellPressed,
                          ]}
                        >
                          <Text style={s.emojiText}>{m.emoji}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={s.emptyText}>No matching emoji found.</Text>
                  )
                ) : (
                  <>
                    <View
                      onLayout={(e) => {
                        sectionY.current.recent = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text style={s.sectionTitle}>Recent</Text>
                      <View style={s.emojiGrid}>
                        {recents.map((emoji) => (
                          <Pressable
                            key={`recent-${emoji}`}
                            onPress={() => pickEmoji(emoji)}
                            style={({ pressed }) => [
                              s.emojiCell,
                              pressed && s.cellPressed,
                            ]}
                          >
                            <Text style={s.emojiText}>{emoji}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>

                    {EMOJI_CATEGORIES.map((cat) => (
                      <View
                        key={cat.id}
                        onLayout={(e) => {
                          sectionY.current[cat.id] = e.nativeEvent.layout.y;
                        }}
                      >
                        <Text style={s.sectionTitle}>{cat.label}</Text>
                        <View style={s.emojiGrid}>
                          {cat.entries.map((entry) => {
                            const rendered = entry.t
                              ? applySkinTone(entry.e, skinTone)
                              : entry.e;
                            return (
                              <Pressable
                                key={`${cat.id}-${entry.n}`}
                                onPress={() => pickEmoji(rendered)}
                                style={({ pressed }) => [
                                  s.emojiCell,
                                  pressed && s.cellPressed,
                                ]}
                              >
                                <Text style={s.emojiText}>{rendered}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </ScrollView>
            </>
          ) : null}

          {activeTab === "gif" ? (
            <>
              <View style={s.headerRow}>
                <View style={[s.searchBox, { flex: 1, marginHorizontal: 0 }]}>
                  <IconSearch size={15} color={colors.faint} />
                  <TextInput
                    value={gifQuery}
                    onChangeText={setGifQuery}
                    placeholder="Search GIFs"
                    placeholderTextColor={colors.faint}
                    style={s.searchInput}
                  />
                  {gifQuery ? (
                    <Pressable onPress={() => setGifQuery("")}>
                      <IconClose size={14} color={colors.faint} />
                    </Pressable>
                  ) : null}
                </View>
                <Pressable onPress={onClose} style={s.closeBtn}>
                  <IconClose size={16} color={colors.bone} />
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ maxHeight: 38 }}
                contentContainerStyle={s.chipRow}
              >
                {GIF_QUICK_CATEGORIES.map((cat) => {
                  const active = gifCategory === cat && !gifQuery.trim();
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        setGifQuery("");
                        setGifCategory(cat);
                      }}
                      style={[s.chip, active && s.chipActive]}
                    >
                      <Text
                        style={[s.chipText, active && s.chipTextActive]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {!gifConfigured ? (
                <View style={s.centerBox}>
                  <Text style={s.emptyText}>
                    GIF search activates once KLIPY_API_KEY or GIPHY_API_KEY is
                    added to Supabase secrets.
                  </Text>
                  <Pressable
                    onPress={() => setTab("stickers")}
                    style={s.actionPill}
                  >
                    <Text style={s.actionPillText}>
                      Browse Arcenray Stickers
                    </Text>
                  </Pressable>
                </View>
              ) : gifError ? (
                <View style={s.centerBox}>
                  <Text style={s.emptyText}>{gifError}</Text>
                  <Pressable
                    onPress={() => void loadGifs(1, false)}
                    style={s.actionPill}
                  >
                    <Text style={s.actionPillText}>Retry</Text>
                  </Pressable>
                </View>
              ) : gifLoading && gifItems.length === 0 ? (
                <View style={s.centerBox}>
                  <ActivityIndicator color={colors.bone} />
                </View>
              ) : (
                <FlatList
                  data={gifItems}
                  keyExtractor={(item) => `${item.provider}-${item.id}`}
                  numColumns={2}
                  keyboardShouldPersistTaps="handled"
                  columnWrapperStyle={{ gap: 8 }}
                  contentContainerStyle={{ padding: 12, gap: 8 }}
                  ListEmptyComponent={
                    <Text style={s.emptyText}>No GIFs found.</Text>
                  }
                  ListFooterComponent={
                    gifHasNext || gifProvider ? (
                      <View style={{ paddingVertical: 8, alignItems: "center", gap: 6 }}>
                        {gifHasNext ? (
                          <Pressable
                            onPress={() => void loadGifs(gifPage + 1, true)}
                            style={s.actionPill}
                          >
                            <Text style={s.actionPillText}>
                              {gifLoading ? "Loading…" : "Load more"}
                            </Text>
                          </Pressable>
                        ) : null}
                        {gifProvider ? (
                          <Text style={s.providerNote}>
                            Powered by {gifProvider === "klipy" ? "KLIPY" : "GIPHY"}
                          </Text>
                        ) : null}
                      </View>
                    ) : undefined
                  }
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => {
                        haptic();
                        onSelectGif?.(item);
                      }}
                      style={s.gifTile}
                    >
                      <Image
                        source={{ uri: item.preview_url }}
                        style={s.gifImg}
                        resizeMode="cover"
                      />
                    </Pressable>
                  )}
                />
              )}
            </>
          ) : null}

          {activeTab === "stickers" ? (
            <>
              <View style={s.headerRow}>
                <View style={[s.searchBox, { flex: 1, marginHorizontal: 0 }]}>
                  <IconSearch size={15} color={colors.faint} />
                  <TextInput
                    value={stickerQuery}
                    onChangeText={setStickerQuery}
                    placeholder="Search stickers"
                    placeholderTextColor={colors.faint}
                    style={s.searchInput}
                  />
                  {stickerQuery ? (
                    <Pressable onPress={() => setStickerQuery("")}>
                      <IconClose size={14} color={colors.faint} />
                    </Pressable>
                  ) : null}
                </View>
                <Pressable onPress={onClose} style={s.closeBtn}>
                  <IconClose size={16} color={colors.bone} />
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ maxHeight: 38 }}
                contentContainerStyle={s.chipRow}
              >
                <Pressable
                  onPress={() => setStickerPack("all")}
                  style={[s.chip, stickerPack === "all" && s.chipActive]}
                >
                  <Text
                    style={[
                      s.chipText,
                      stickerPack === "all" && s.chipTextActive,
                    ]}
                  >
                    All
                  </Text>
                </Pressable>
                {ARCENRAY_STICKER_PACKS.map((p) => {
                  const active = stickerPack === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setStickerPack(p.id)}
                      style={[s.chip, active && s.chipActive]}
                    >
                      <Text
                        style={[s.chipText, active && s.chipTextActive]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => setStickerPack("animated")}
                  style={[s.chip, stickerPack === "animated" && s.chipActive]}
                >
                  <Text
                    style={[
                      s.chipText,
                      stickerPack === "animated" && s.chipTextActive,
                    ]}
                  >
                    Animated
                  </Text>
                </Pressable>
              </ScrollView>

              <ScrollView contentContainerStyle={s.stickerScrollContent}>
                {stickerPack === "animated" ? (
                  !animConfigured ? (
                    <Text style={s.emptyText}>
                      Animated stickers activate when KLIPY or GIPHY is
                      configured. Arcenray Cinema stickers are ready right now!
                    </Text>
                  ) : animLoading ? (
                    <ActivityIndicator color={colors.bone} />
                  ) : animStickers.length === 0 ? (
                    <Text style={s.emptyText}>No animated stickers found.</Text>
                  ) : (
                    <View style={s.stickerGrid}>
                      {animStickers.map((item) => (
                        <Pressable
                          key={`anim-${item.id}`}
                          onPress={() => {
                            haptic();
                            onSelectSticker?.({
                              mediaUrl: item.url,
                              label: item.title || "Sticker",
                            });
                          }}
                          style={s.stickerTile}
                        >
                          <Image
                            source={{ uri: item.preview_url }}
                            style={s.animStickerImg}
                            resizeMode="contain"
                          />
                        </Pressable>
                      ))}
                    </View>
                  )
                ) : builtInStickers.length === 0 ? (
                  <Text style={s.emptyText}>No matching stickers.</Text>
                ) : (
                  <View style={s.stickerGrid}>
                    {builtInStickers.map((st) => (
                      <Pressable
                        key={st.id}
                        onPress={() => {
                          haptic();
                          onSelectSticker?.({
                            stickerId: st.id,
                            label: st.label,
                          });
                        }}
                        style={({ pressed }) => [
                          s.stickerTile,
                          pressed && s.cellPressed,
                        ]}
                      >
                        <ArcenraySticker id={st.id} size={86} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </ScrollView>
            </>
          ) : null}

          {mode !== "reaction" ? (
            <View style={s.bottomBar}>
              <View style={s.bottomPill}>
                <Pressable
                  accessibilityLabel="Emoji tab"
                  onPress={() => setTab("emoji")}
                  style={[s.modeBtn, tab === "emoji" && s.modeBtnActive]}
                >
                  <CategoryGlyph
                    id="smileys"
                    color={tab === "emoji" ? colors.bone : colors.faint}
                  />
                </Pressable>
                <Pressable
                  accessibilityLabel="GIF tab"
                  onPress={() => setTab("gif")}
                  style={[s.modeBtn, tab === "gif" && s.modeBtnActive]}
                >
                  <View
                    style={[
                      s.gifBadge,
                      {
                        borderColor:
                          tab === "gif" ? colors.bone : colors.faint,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        s.gifBadgeText,
                        { color: tab === "gif" ? colors.bone : colors.faint },
                      ]}
                    >
                      GIF
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  accessibilityLabel="Stickers tab"
                  onPress={() => setTab("stickers")}
                  style={[s.modeBtn, tab === "stickers" && s.modeBtnActive]}
                >
                  <Svg
                    width={17}
                    height={17}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={tab === "stickers" ? colors.bone : colors.faint}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <Path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
                    <Path d="M15 3v6h6" />
                  </Svg>
                </Pressable>
              </View>
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.58)",
    justifyContent: "flex-end",
  },
  sheet: {
    height: "74%",
    backgroundColor: "#17171a",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(243, 239, 233, 0.12)",
    overflow: "hidden",
  },
  topRail: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(243, 239, 233, 0.08)",
    gap: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 8,
  },
  catRailContent: {
    alignItems: "center",
    gap: 4,
    paddingRight: 4,
  },
  catBtn: {
    width: 34,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  catIndicator: {
    position: "absolute",
    left: 6,
    right: 6,
    bottom: 0,
    height: 2.5,
    borderRadius: 99,
    backgroundColor: colors.pink,
  },
  toneBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(243, 239, 233, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  toneDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  toneRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 8,
    backgroundColor: "#202025",
  },
  toneSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  toneSwatchActive: {
    borderColor: colors.bone,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(243, 239, 233, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 99,
    backgroundColor: "rgba(243, 239, 233, 0.08)",
  },
  searchInput: {
    flex: 1,
    color: colors.bone,
    fontFamily: fonts.regular,
    fontSize: 14,
    paddingVertical: 0,
  },
  chipRow: {
    paddingHorizontal: 12,
    gap: 6,
    alignItems: "center",
    paddingBottom: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: "rgba(243, 239, 233, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(243, 239, 233, 0.1)",
  },
  chipActive: {
    backgroundColor: colors.bone,
    borderColor: colors.bone,
  },
  chipText: {
    color: colors.muted,
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  chipTextActive: {
    color: colors.void,
  },
  emojiScrollContent: {
    paddingHorizontal: 10,
    paddingBottom: 14,
  },
  sectionTitle: {
    color: colors.faint,
    fontFamily: fonts.semibold,
    fontSize: 12,
    paddingHorizontal: 6,
    paddingTop: 10,
    paddingBottom: 6,
  },
  emojiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  emojiCell: {
    width: "14.28%",
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  emojiText: {
    fontSize: 26,
  },
  cellPressed: {
    backgroundColor: "rgba(243, 239, 233, 0.1)",
  },
  gifTile: {
    flex: 1,
    height: 118,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#232328",
  },
  gifImg: {
    width: "100%",
    height: "100%",
  },
  stickerScrollContent: {
    padding: 12,
  },
  stickerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stickerTile: {
    width: "31.5%",
    aspectRatio: 1,
    borderRadius: 14,
    backgroundColor: "rgba(243, 239, 233, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(243, 239, 233, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  animStickerImg: {
    width: 82,
    height: 82,
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 16,
  },
  actionPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: "rgba(243, 239, 233, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(243, 239, 233, 0.16)",
  },
  actionPillText: {
    color: colors.bone,
    fontFamily: fonts.semibold,
    fontSize: 12.5,
  },
  providerNote: {
    color: colors.faint,
    fontFamily: fonts.regular,
    fontSize: 11,
  },
  bottomBar: {
    paddingVertical: 8,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(243, 239, 233, 0.08)",
    backgroundColor: "#141417",
  },
  bottomPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 3,
    borderRadius: 99,
    backgroundColor: "rgba(243, 239, 233, 0.07)",
  },
  modeBtn: {
    height: 32,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: 99,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnActive: {
    backgroundColor: "rgba(243, 239, 233, 0.16)",
  },
  gifBadge: {
    borderWidth: 1.5,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  gifBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 10,
  },
});
