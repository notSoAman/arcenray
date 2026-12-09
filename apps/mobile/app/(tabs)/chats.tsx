import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  chatMessagePreview,
  formatChatListTime,
} from "@repo/shared";
import { Gate, useSession } from "../../src/session";
import { useChatActivityActions } from "../../src/chat-activity";
import { Avatar } from "../../src/visuals";
import { IconPlus, IconSearch } from "../../src/icons";
import { NewChatModal } from "../../src/chat-modals";
import {
  Screen,
  PageTitle,
  Kicker,
  Muted,
  Notice,
  Button,
  StatePanel,
  useResource,
  haptic,
} from "../../src/ui";
import { colors, fonts, radius } from "../../src/theme";

type ChatRow = {
  conversation_id: string;
  last_read_at: string;
  profile?: {
    id: string;
    full_name: string;
    handle: string;
    profile_pic_key: string | null;
  };
  last?: {
    body: string;
    sender_id: string;
    created_at: string;
    attachment_id?: string | null;
    film_id?: string | null;
    deleted_at?: string | null;
  } | null;
  unread: boolean;
  unreadCount: number;
};

function Chats() {
  const { api, me } = useSession();
  const { refresh: refreshActivity } = useChatActivityActions();
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  const load = useCallback(async () => {
    const [mine, summaries, unreadRes] = await Promise.all([
      api!.supabase
        .from("conversation_participants")
        .select("conversation_id,last_read_at")
        .eq("user_id", me!.id),
      api!.supabase.rpc("get_chat_summaries"),
      api!.chat.unreadCounts(),
    ]);
    if (mine.error || summaries.error) throw mine.error ?? summaries.error;
    const ids = (mine.data ?? []).map((x) => x.conversation_id);
    if (!ids.length) return [];
    const others = await api!.supabase
      .from("conversation_participants")
      .select("conversation_id,user_id")
      .in("conversation_id", ids)
      .neq("user_id", me!.id);
    if (others.error) throw others.error;
    const profileRows = await api!.supabase
      .from("profiles")
      .select("id,full_name,handle,profile_pic_key")
      .in(
        "id",
        (others.data ?? []).map((x) => x.user_id),
      );
    if (profileRows.error) throw profileRows.error;
    const summaryRows = (summaries.data ?? []) as {
      conversation_id: string;
      body: string;
      sender_id: string;
      created_at: string;
      attachment_id?: string | null;
      film_id?: string | null;
      deleted_at?: string | null;
    }[];
    const unreadBy = new Map<string, number>();
    if (!unreadRes.error && Array.isArray(unreadRes.data)) {
      for (const row of unreadRes.data) {
        unreadBy.set(row.conversation_id, row.unread_count ?? 0);
      }
    }
    return (
      mine.data as { conversation_id: string; last_read_at: string }[]
    )
      .map((c) => {
        const other = others.data?.find(
          (x) => x.conversation_id === c.conversation_id,
        );
        const profile = profileRows.data?.find((p) => p.id === other?.user_id);
        const last =
          summaryRows.find((x) => x.conversation_id === c.conversation_id) ??
          null;
        const fallbackUnread = Boolean(
          last &&
            last.sender_id !== me!.id &&
            !last.deleted_at &&
            last.created_at > c.last_read_at,
        );
        const count = unreadBy.has(c.conversation_id)
          ? (unreadBy.get(c.conversation_id) ?? 0)
          : fallbackUnread
            ? 1
            : 0;
        return {
          ...c,
          profile,
          last,
          unread: count > 0,
          unreadCount: count,
        };
      })
      .sort((a, b) =>
        (b.last?.created_at ?? "").localeCompare(a.last?.created_at ?? ""),
      ) as ChatRow[];
  }, [api, me]);

  const r = useResource(load);

  // Refresh on screen focus + live Realtime updates
  useFocusEffect(
    useCallback(() => {
      r.reload();
      refreshActivity();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  useEffect(() => {
    if (!api || !me) return;
    const ch = api.supabase
      .channel(`mobile-chat-list:${me.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        () => r.reload(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        () => r.reload(),
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_participants",
          filter: `user_id=eq.${me.id}`,
        },
        () => r.reload(),
      )
      .subscribe();
    return () => {
      void api.supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, me?.id]);

  const totalUnread = useMemo(
    () => (r.data ?? []).reduce((sum, c) => sum + c.unreadCount, 0),
    [r.data],
  );

  const filtered = (r.data ?? []).filter((c) => {
    if (tab === "unread" && !c.unread) return false;
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.profile?.full_name ?? "").toLowerCase().includes(q) ||
      (c.profile?.handle ?? "").toLowerCase().includes(q) ||
      (c.last?.body ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            r.reload();
            setTimeout(() => setRefreshing(false), 900);
          }}
          tintColor={colors.bone}
          colors={[colors.ember]}
          progressBackgroundColor={colors.graphite}
        />
      }
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ gap: 6 }}>
          <PageTitle size={38}>Chats</PageTitle>
          <Kicker color={colors.pink}>Private · one to one</Kicker>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New conversation"
          onPress={() => {
            haptic();
            setNewOpen(true);
          }}
          style={({ pressed }) => ({
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: pressed ? colors.graphiteRaised : colors.graphite,
            borderWidth: 1,
            borderColor: colors.lineStrong,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <IconPlus size={19} color={colors.bone} />
        </Pressable>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          height: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          backgroundColor: colors.void,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <IconSearch size={18} color={colors.faint} />
        <TextInput
          accessibilityLabel="Filter conversations"
          value={filter}
          onChangeText={setFilter}
          placeholder="Search people or messages"
          placeholderTextColor={colors.faint}
          autoCapitalize="none"
          style={{
            flex: 1,
            minWidth: 0,
            color: colors.text,
            fontFamily: fonts.regular,
            fontSize: 14,
          }}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["all", "unread"] as const).map((key) => {
          const active = tab === key;
          const label =
            key === "all"
              ? "All"
              : `Unread${totalUnread > 0 ? ` (${totalUnread > 99 ? "99+" : totalUnread})` : ""}`;
          return (
            <Pressable
              key={key}
              onPress={() => {
                haptic();
                setTab(key);
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: radius.pill,
                backgroundColor: active ? colors.bone : colors.graphite,
                borderWidth: 1,
                borderColor: active ? colors.bone : colors.line,
              }}
            >
              <Text
                style={{
                  color: active ? colors.void : colors.bone,
                  fontFamily: fonts.bold,
                  fontSize: 12.5,
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {r.loading ? (
        <View style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{
                height: 76,
                borderRadius: radius.cardSm,
                backgroundColor: colors.graphite,
              }}
            />
          ))}
        </View>
      ) : null}
      <Notice message={r.error} retry={r.reload} />

      {!r.loading && !r.error && (r.data?.length ?? 0) === 0 ? (
        <StatePanel
          title="No conversations yet"
          body="Find a creative and start a conversation. Messages stay private between the two of you."
        >
          <Button
            title="Start a chat"
            onPress={() => setNewOpen(true)}
          />
        </StatePanel>
      ) : null}

      {!r.loading && filtered.length === 0 && (r.data?.length ?? 0) > 0 ? (
        <Muted>
          {tab === "unread" && !filter.trim()
            ? "You’re all caught up."
            : `No conversation matches “${filter}”.`}
        </Muted>
      ) : null}

      {filtered.map((c) => (
        <Pressable
          key={c.conversation_id}
          accessibilityRole="link"
          onPress={() => {
            haptic();
            router.push({
              pathname: "/chat/[id]",
              params: { id: c.conversation_id },
            });
          }}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            padding: 14,
            borderRadius: radius.cardSm,
            backgroundColor: pressed ? colors.graphiteRaised : colors.graphite,
          })}
        >
          <Avatar
            picKey={c.profile?.profile_pic_key}
            name={c.profile?.full_name ?? "Creative"}
            size={48}
          />
          <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: colors.text,
                  fontFamily: c.unread ? fonts.extraBold : fonts.bold,
                  fontSize: 16,
                }}
              >
                {c.profile?.full_name ?? "Creative"}
              </Text>
              <Text
                style={{
                  color: colors.faint,
                  fontFamily: fonts.regular,
                  fontSize: 11,
                }}
              >
                {formatChatListTime(c.last?.created_at)}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: c.unread ? colors.chead : colors.muted,
                  fontFamily: c.unread ? fonts.medium : fonts.regular,
                  fontSize: 13,
                }}
              >
                {chatMessagePreview(c.last, me!.id)}
              </Text>
              {c.unread ? (
                <View
                  style={{
                    minWidth: 20,
                    height: 20,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    backgroundColor: colors.ember,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#fff",
                      fontFamily: fonts.extraBold,
                      fontSize: 11,
                    }}
                  >
                    {c.unreadCount > 9 ? "9+" : c.unreadCount}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
      ))}

      {api && me ? (
        <NewChatModal
          visible={newOpen}
          api={api}
          meId={me.id}
          onClose={() => setNewOpen(false)}
          onOpenConversation={(conversationId) =>
            router.push({
              pathname: "/chat/[id]",
              params: { id: conversationId },
            })
          }
        />
      ) : null}
    </Screen>
  );
}

export default function Route() {
  return (
    <Gate>
      <Chats />
    </Gate>
  );
}
