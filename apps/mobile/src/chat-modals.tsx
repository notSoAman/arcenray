import { useEffect, useState } from "react";
import {
  FlatList,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CHAT_EMOJI_GROUPS,
  CHAT_QUICK_REACTIONS,
  openCollaboratorConversation,
} from "@repo/shared";
import type { Api } from "./session";
import { Avatar, Poster } from "./visuals";
import {
  IconClose,
  IconCopy,
  IconDownload,
  IconEdit,
  IconFlag,
  IconReply,
  IconSearch,
  IconTrash,
} from "./icons";
import { haptic } from "./ui";
import { colors, fonts, radius } from "./theme";

export type PickedFilmMobile = {
  id: string;
  title: string;
  poster_key: string | null;
  duration_seconds: number | null;
  genres: string[];
};

type CreatorItem = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
  roles: string[];
  location_city: string | null;
};

export function NewChatModal({
  visible,
  api,
  meId,
  onOpenConversation,
  onClose,
}: {
  visible: boolean;
  api: Api;
  meId: string;
  onOpenConversation: (conversationId: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CreatorItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setBusy(true);
        setError("");
        try {
          const trimmed = query.trim();
          if (trimmed) {
            const res = await api.search({
              query: trimmed,
              kind: "profile",
              limit: 12,
            });
            if (!active) return;
            const ids = (res.data?.results ?? [])
              .map((r) => r.id)
              .filter((id) => id !== meId);
            if (!ids.length) {
              setItems([]);
              setBusy(false);
              return;
            }
            const { data, error: err } = await api.supabase
              .from("profiles")
              .select("id,full_name,handle,profile_pic_key,roles,location_city")
              .in("id", ids)
              .eq("onboarding_completed", true);
            if (!active) return;
            if (err) throw err;
            setItems(data ?? []);
          } else {
            const { data, error: err } = await api.supabase
              .from("profiles")
              .select("id,full_name,handle,profile_pic_key,roles,location_city")
              .neq("id", meId)
              .eq("onboarding_completed", true)
              .order("created_at", { ascending: false })
              .limit(12);
            if (!active) return;
            if (err) throw err;
            setItems(data ?? []);
          }
        } catch {
          if (active) setError("Couldn’t load creators right now.");
        } finally {
          if (active) setBusy(false);
        }
      })();
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, query, api, meId]);

  async function openWith(userId: string) {
    if (openingId) return;
    setOpeningId(userId);
    setError("");
    try {
      const result = await openCollaboratorConversation(api, userId);
      if (result.status === "opened") {
        onClose();
        onOpenConversation(result.conversationId);
      } else {
        setError("Sign in to start a conversation.");
      }
    } catch {
      setError("Couldn’t open conversation.");
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={s.backdrop}>
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>New conversation</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={s.closeBtn}
            >
              <IconClose size={18} color={colors.bone} />
            </Pressable>
          </View>

          <View style={s.searchBox}>
            <IconSearch size={16} color={colors.faint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search creators by name, role, or city"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              style={s.searchInput}
            />
          </View>

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 4, paddingBottom: 12 }}
            ListEmptyComponent={
              <Text style={s.emptyText}>
                {busy ? "Searching creators…" : "No creators found."}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                disabled={openingId === item.id}
                onPress={() => {
                  haptic();
                  void openWith(item.id);
                }}
                style={({ pressed }) => [
                  s.personRow,
                  pressed && { backgroundColor: colors.graphiteRaised },
                ]}
              >
                <Avatar
                  picKey={item.profile_pic_key}
                  name={item.full_name}
                  size={42}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={1} style={s.personName}>
                    {item.full_name || `@${item.handle}`}
                  </Text>
                  <Text numberOfLines={1} style={s.personMeta}>
                    {[item.roles[0], item.location_city]
                      .filter(Boolean)
                      .join(" · ") || `@${item.handle}`}
                  </Text>
                </View>
                <View style={s.chatBadge}>
                  <Text style={s.chatBadgeText}>
                    {openingId === item.id ? "Opening…" : "Chat"}
                  </Text>
                </View>
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

export function FilmPickerModal({
  visible,
  api,
  onSelect,
  onClose,
}: {
  visible: boolean;
  api: Api;
  onSelect: (film: PickedFilmMobile) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [films, setFilms] = useState<PickedFilmMobile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setBusy(true);
        setError("");
        try {
          const trimmed = query.trim();
          if (trimmed) {
            const res = await api.search({
              query: trimmed,
              kind: "film",
              limit: 12,
            });
            if (!active) return;
            const ids = (res.data?.results ?? []).map((r) => r.id);
            if (!ids.length) {
              setFilms([]);
              setBusy(false);
              return;
            }
            const { data, error: err } = await api.supabase
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .in("id", ids)
              .eq("status", "published");
            if (!active) return;
            if (err) throw err;
            setFilms(data ?? []);
          } else {
            const { data, error: err } = await api.supabase
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .eq("status", "published")
              .order("published_at", { ascending: false })
              .limit(12);
            if (!active) return;
            if (err) throw err;
            setFilms(data ?? []);
          }
        } catch {
          if (active) setError("Couldn’t load films right now.");
        } finally {
          if (active) setBusy(false);
        }
      })();
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, query, api]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={s.backdrop}>
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Share a film</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={s.closeBtn}
            >
              <IconClose size={18} color={colors.bone} />
            </Pressable>
          </View>

          <View style={s.searchBox}>
            <IconSearch size={16} color={colors.faint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search published films"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              style={s.searchInput}
            />
          </View>

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <FlatList
            data={films}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 6, paddingBottom: 12 }}
            ListEmptyComponent={
              <Text style={s.emptyText}>
                {busy ? "Loading films…" : "No published films found."}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  haptic();
                  onSelect(item);
                }}
                style={({ pressed }) => [
                  s.personRow,
                  pressed && { backgroundColor: colors.graphiteRaised },
                ]}
              >
                <View style={{ width: 68 }}>
                  <Poster
                    posterKey={item.poster_key}
                    title={item.title}
                    aspect={16 / 9}
                    rounded
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={1} style={s.personName}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={s.personMeta}>
                    {item.genres[0] || "Short film"}
                  </Text>
                </View>
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

export function EmojiPickerSheet({
  visible,
  onSelect,
  onClose,
}: {
  visible: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [groupId, setGroupId] = useState(CHAT_EMOJI_GROUPS[0]!.id);
  const group =
    CHAT_EMOJI_GROUPS.find((g) => g.id === groupId) ?? CHAT_EMOJI_GROUPS[0]!;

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
            { maxHeight: "55%", paddingBottom: Math.max(insets.bottom, 18) },
          ]}
        >
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Emoji</Text>
            <Pressable onPress={onClose} style={s.closeBtn}>
              <IconClose size={18} color={colors.bone} />
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingBottom: 10 }}
          >
            {CHAT_EMOJI_GROUPS.map((g) => {
              const active = g.id === group.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setGroupId(g.id)}
                  style={[
                    s.tabPill,
                    active && { backgroundColor: colors.bone },
                  ]}
                >
                  <Text
                    style={[
                      s.tabPillText,
                      active && { color: colors.void },
                    ]}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={s.emojiGrid}>
            {group.emojis.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityLabel={`Insert ${emoji}`}
                onPress={() => {
                  haptic();
                  onSelect(emoji);
                }}
                style={({ pressed }) => [
                  s.emojiCell,
                  pressed && { backgroundColor: colors.graphiteRaised },
                ]}
              >
                <Text style={{ fontSize: 26 }}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function MessageActionSheet({
  visible,
  isMine,
  isDeleted,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  onReport,
  onClose,
}: {
  visible: boolean;
  isMine: boolean;
  isDeleted: boolean;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onReport?: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            s.actionSheet,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          {!isDeleted ? (
            <View style={s.quickReactRow}>
              {CHAT_QUICK_REACTIONS.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    haptic();
                    onReact(emoji);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    s.quickReactBtn,
                    pressed && { backgroundColor: colors.graphiteRaised },
                  ]}
                >
                  <Text style={{ fontSize: 24 }}>{emoji}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {!isDeleted ? (
            <Pressable
              style={s.actionRow}
              onPress={() => {
                onClose();
                onReply();
              }}
            >
              <IconReply size={18} color={colors.bone} />
              <Text style={s.actionLabel}>Reply</Text>
            </Pressable>
          ) : null}

          {!isDeleted ? (
            <Pressable
              style={s.actionRow}
              onPress={() => {
                onClose();
                onCopy();
              }}
            >
              <IconCopy size={18} color={colors.bone} />
              <Text style={s.actionLabel}>Share / Copy text</Text>
            </Pressable>
          ) : null}

          {isMine && !isDeleted && onEdit ? (
            <Pressable
              style={s.actionRow}
              onPress={() => {
                onClose();
                onEdit();
              }}
            >
              <IconEdit size={18} color={colors.bone} />
              <Text style={s.actionLabel}>Edit message</Text>
            </Pressable>
          ) : null}

          {isMine && !isDeleted && onDelete ? (
            <Pressable
              style={s.actionRow}
              onPress={() => {
                onClose();
                onDelete();
              }}
            >
              <IconTrash size={18} color={colors.pink} />
              <Text style={[s.actionLabel, { color: colors.pink }]}>
                Unsend message
              </Text>
            </Pressable>
          ) : null}

          {!isMine && !isDeleted && onReport ? (
            <Pressable
              style={s.actionRow}
              onPress={() => {
                onClose();
                onReport();
              }}
            >
              <IconFlag size={18} color={colors.pink} />
              <Text style={[s.actionLabel, { color: colors.pink }]}>
                Report message
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ImageLightboxModal({
  visible,
  url,
  name,
  onClose,
}: {
  visible: boolean;
  url: string | null;
  name: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (!visible || !url) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View
        style={[
          s.lightbox,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 },
        ]}
      >
        <View style={s.lightboxBar}>
          <Text numberOfLines={1} style={s.lightboxTitle}>
            {name}
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              accessibilityLabel="Open image externally"
              onPress={() => void Linking.openURL(url).catch(() => {})}
              style={s.closeBtn}
            >
              <IconDownload size={18} color={colors.bone} />
            </Pressable>
            <Pressable
              accessibilityLabel="Close image preview"
              onPress={onClose}
              style={s.closeBtn}
            >
              <IconClose size={18} color={colors.bone} />
            </Pressable>
          </View>
        </View>
        <Pressable style={s.lightboxStage} onPress={onClose}>
          <Image
            source={{ uri: url }}
            resizeMode="contain"
            style={{ width: "100%", height: "100%" }}
          />
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(10,11,10,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#161618",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 18,
    paddingTop: 16,
    maxHeight: "82%",
    gap: 12,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: {
    color: colors.bone,
    fontFamily: fonts.extraBold,
    fontSize: 18,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.graphite,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.void,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: colors.bone,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  errorText: {
    color: colors.pink,
    fontFamily: fonts.medium,
    fontSize: 13,
  },
  emptyText: {
    color: colors.faint,
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 24,
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radius.cardSm,
  },
  personName: {
    color: colors.bone,
    fontFamily: fonts.bold,
    fontSize: 15,
  },
  personMeta: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  chatBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.graphite,
  },
  chatBadgeText: {
    color: colors.bone,
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.graphite,
  },
  tabPillText: {
    color: colors.muted,
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  emojiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    justifyContent: "space-between",
  },
  emojiCell: {
    width: "12%",
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionSheet: {
    backgroundColor: "#18181a",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 6,
  },
  quickReactRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineFaint,
  },
  quickReactBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  actionLabel: {
    color: colors.bone,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  lightbox: {
    flex: 1,
    backgroundColor: "rgba(10,11,10,0.95)",
    paddingHorizontal: 16,
  },
  lightboxBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  lightboxTitle: {
    flex: 1,
    color: colors.bone,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  lightboxStage: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
