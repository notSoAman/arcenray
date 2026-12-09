import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  noticeStages,
  projectNoticeSchema,
  workModes,
  type Database,
} from "@repo/shared";
import { useSession } from "../../src/session";
import { Avatar } from "../../src/visuals";
import { IconClose, IconPin, IconPlus, IconSpark } from "../../src/icons";
import { personRole, roleOptions } from "../../src/data";
import {
  Busy,
  Button,
  Field,
  IconButton,
  Kicker,
  Muted,
  Notice,
  PageTitle,
  Pill,
  Screen,
  SectionTitle,
  StatePanel,
  haptic,
  useResource,
} from "../../src/ui";
import { colors, fonts, radius, typography } from "../../src/theme";

type NoticeRow = Database["public"]["Tables"]["project_notices"]["Row"];
type RoomRow = Database["public"]["Tables"]["project_rooms"]["Row"];
type Stage = (typeof noticeStages)[number];
type WorkMode = (typeof workModes)[number];
type Tray = "board" | "rooms";
type Filter = "all" | "seeking" | "remote";

type OwnerProfile = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
  roles: string[];
};

const stageLabels: Record<Stage, string> = {
  development: "Development",
  pre_production: "Prep",
  casting_crew: "Casting & crew",
  production: "Shooting",
  post: "Editing & sound",
};

const workModeLabels: Record<WorkMode, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  on_set: "On set",
};

const phaseLabels: Record<string, string> = {
  pre_prod: "Prep",
  shoot: "Shoot",
  post: "Edit",
  wrap: "Wrap",
};

function labelForStage(value: string) {
  return (stageLabels as Record<string, string>)[value] ?? value.replace(/_/g, " ");
}

function labelForWorkMode(value: string) {
  return (workModeLabels as Record<string, string>)[value] ?? value.replace(/_/g, " ");
}

function OutlinedChip({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "open" | "filled";
}) {
  const borderColor =
    tone === "open"
      ? "rgba(232,82,122,0.40)"
      : tone === "filled"
        ? "rgba(198,215,155,0.30)"
        : colors.line;
  const color =
    tone === "open" ? colors.pink : tone === "filled" ? colors.lime : colors.chead;
  return (
    <View
      style={{
        minHeight: 28,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radius.tag,
        borderWidth: 1,
        borderColor,
        justifyContent: "center",
      }}
    >
      <Text style={{ color, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 }}>
        {label}
      </Text>
    </View>
  );
}

function whenShort(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function BoardScreen() {
  const { api, me, signedIn } = useSession();
  const insets = useSafeAreaInsets();
  const [tray, setTray] = useState<Tray>("board");
  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const [sparkOverrides, setSparkOverrides] = useState<
    Record<string, { sparked: boolean; count: number }>
  >({});
  const [sparkBusyId, setSparkBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [pinOpen, setPinOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [logline, setLogline] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [stage, setStage] = useState<Stage>("development");
  const [workMode, setWorkMode] = useState<WorkMode>("remote");
  const [city, setCity] = useState("");
  const [rolesNeeded, setRolesNeeded] = useState<string[]>([]);
  const [teaserScript, setTeaserScript] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    if (!api) return { notices: [] as NoticeRow[], owners: new Map<string, OwnerProfile>(), sparkedIds: new Set<string>() };
    const res = await api.board.list({
      limit: 50,
    });
    if (res.error) throw res.error;
    const notices = (res.data ?? []) as NoticeRow[];
    const ownerIds = [...new Set(notices.map((n) => n.owner_id))];

    const [profilesRes, sparksRes] = await Promise.all([
      ownerIds.length
        ? api.supabase
            .from("profiles")
            .select("id,full_name,handle,profile_pic_key,roles")
            .in("id", ownerIds)
        : Promise.resolve({ data: [], error: null }),
      me && notices.length
        ? api.supabase
            .from("notice_sparks")
            .select("notice_id")
            .eq("profile_id", me.id)
            .in(
              "notice_id",
              notices.map((n) => n.id),
            )
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesRes.error) throw profilesRes.error;
    const owners = new Map<string, OwnerProfile>(
      ((profilesRes.data ?? []) as OwnerProfile[]).map((p) => [p.id, p]),
    );
    const sparkedIds = new Set<string>(
      ((sparksRes.data ?? []) as { notice_id: string }[]).map((s) => s.notice_id),
    );
    return { notices, owners, sparkedIds };
  }, [api, me]);

  const loadRooms = useCallback(async () => {
    if (!api || !me) return { rooms: [] as RoomRow[], memberCounts: new Map<string, number>() };
    const res = await api.rooms.listMine();
    if (res.error) throw res.error;
    const rooms = (res.data ?? []) as RoomRow[];
    const memberCounts = new Map<string, number>();
    if (rooms.length) {
      const membersRes = await api.supabase
        .from("room_members")
        .select("room_id")
        .in(
          "room_id",
          rooms.map((r) => r.id),
        );
      if (!membersRes.error && membersRes.data) {
        for (const row of membersRes.data as { room_id: string }[]) {
          memberCounts.set(row.room_id, (memberCounts.get(row.room_id) ?? 0) + 1);
        }
      }
    }
    return { rooms, memberCounts };
  }, [api, me]);

  const board = useResource(loadBoard);
  const rooms = useResource(loadRooms);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear spinner when active resource settles.
    if (!board.loading && !rooms.loading) setRefreshing(false);
  }, [board.loading, rooms.loading]);

  const notices = (board.data?.notices ?? []).filter((n) => {
    if (filter === "seeking") {
      return n.roles_needed.some((role) => !n.roles_filled.includes(role));
    }
    if (filter === "remote") {
      return n.work_mode === "remote" || n.work_mode === "hybrid";
    }
    return true;
  });

  function openPinModal() {
    if (!signedIn) {
      router.push("/sign-in");
      return;
    }
    if (me && !me.onboarding_completed) {
      router.push("/onboarding");
      return;
    }
    setPinError(null);
    setPinOpen(true);
  }

  function toggleRole(role: string) {
    setRolesNeeded((prev) => {
      if (prev.includes(role)) return prev.filter((item) => item !== role);
      if (prev.length >= 12) return prev;
      return [...prev, role];
    });
  }

  async function submitNotice() {
    if (pinBusy) return;
    setPinError(null);
    const parsed = projectNoticeSchema.safeParse({
      title,
      logline,
      synopsis,
      stage,
      work_mode: workMode,
      location_city: city.trim() || null,
      roles_needed: rolesNeeded,
      teaser_script: teaserScript,
    });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setPinError(first?.message ?? "Check your project fields and try again.");
      return;
    }
    if (!api) {
      setPinError("Backend connection is unavailable.");
      return;
    }
    setPinBusy(true);
    try {
      const created = await api.board.create(parsed.data);
      if (created.error || !created.data) {
        setPinError("Could not post your project. Check your connection and try again.");
        return;
      }
      haptic("success");
      setPinOpen(false);
      setTitle("");
      setLogline("");
      setSynopsis("");
      setStage("development");
      setWorkMode("remote");
      setCity("");
      setRolesNeeded([]);
      setTeaserScript("");
      board.reload();
      router.push({ pathname: "/board/[id]", params: { id: created.data.id } });
    } catch {
      setPinError("Could not post your project. Check your connection and try again.");
    } finally {
      setPinBusy(false);
    }
  }

  async function handleToggleSpark(notice: NoticeRow) {
    if (!signedIn || !me) {
      router.push("/sign-in");
      return;
    }
    if (!api || sparkBusyId) return;
    setActionError(null);
    setSparkBusyId(notice.id);
    try {
      const res = await api.board.toggleSpark(notice.id);
      if (res.error) throw res.error;
      const payload =
        res.data && typeof res.data === "object" && !Array.isArray(res.data)
          ? (res.data as { sparked?: unknown; spark_count?: unknown })
          : null;
      if (
        payload &&
        typeof payload.sparked === "boolean" &&
        typeof payload.spark_count === "number"
      ) {
        setSparkOverrides((prev) => ({
          ...prev,
          [notice.id]: {
            sparked: payload.sparked as boolean,
            count: payload.spark_count as number,
          },
        }));
      }
      haptic("light");
    } catch {
      setActionError("Could not update Spark. Check your connection and retry.");
    } finally {
      setSparkBusyId(null);
    }
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            if (tray === "board") board.reload();
            else rooms.reload();
          }}
          tintColor={colors.bone}
          colors={[colors.ember]}
          progressBackgroundColor={colors.graphite}
        />
      }
    >
      <View style={{ gap: 12 }}>
        <View style={{ gap: 6 }}>
          <Kicker color={colors.orange}>Collaborate</Kicker>
          <PageTitle size={38}>Projects</PageTitle>
          <Muted>
            Find a project to join, post what you're making, and collaborate in a private room.
          </Muted>
        </View>
        <Button
          title="Post a project"
          variant="accent"
          size="md"
          icon={<IconPlus size={16} color={colors.white} />}
          onPress={openPinModal}
        />
      </View>

      {/* Segmented tray */}
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: "row",
          padding: 4,
          borderRadius: radius.pill,
          backgroundColor: colors.ink,
          borderWidth: 1,
          borderColor: colors.lineFaint,
          gap: 4,
        }}
      >
        {(
          [
            { key: "board", label: "Open projects" },
            { key: "rooms", label: "My rooms" },
          ] as const
        ).map((item) => {
          const active = tray === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptic();
                setTray(item.key);
              }}
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: radius.pill,
                backgroundColor: active ? colors.bone : "transparent",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 12,
              }}
            >
              <Text
                style={{
                  color: active ? colors.void : colors.muted,
                  fontFamily: active ? fonts.bold : fonts.semibold,
                  fontSize: 14,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Notice message={actionError} />

      {tray === "board" ? (
        <View style={{ gap: 16 }}>
          {/* Filter pills */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Pill
              label="All"
              on={filter === "all"}
              onPress={() => setFilter("all")}
            />
            <Pill
              label="Looking for crew"
              on={filter === "seeking"}
              onPress={() => setFilter("seeking")}
            />
            <Pill
              label="Remote"
              on={filter === "remote"}
              onPress={() => setFilter("remote")}
            />
          </View>

          {!api ? (
            <StatePanel
              title="Projects aren't connected yet"
              body="Add the public backend configuration to browse open projects."
            />
          ) : board.loading ? (
            <Busy label="Loading projects…" />
          ) : null}

          <Notice message={board.error} retry={board.reload} />

          {!board.loading && !board.error && notices.length === 0 ? (
            <StatePanel
              title={filter === "all" ? "No open projects yet" : "Nothing matches this filter"}
              body={
                filter === "all"
                  ? "Post the first project to share a logline, roles needed, and sample pages."
                  : "Try switching back to All or post a project looking for remote or crew collaborators."
              }
            >
              {filter === "all" ? (
                <Button title="Post a project" variant="primary" onPress={openPinModal} />
              ) : (
                <Button title="Show all projects" variant="primary" onPress={() => setFilter("all")} />
              )}
            </StatePanel>
          ) : null}

          {notices.map((notice) => {
            const owner = board.data?.owners.get(notice.owner_id);
            const override = sparkOverrides[notice.id];
            const sparked = override?.sparked ?? board.data?.sparkedIds.has(notice.id) ?? false;
            const sparkCount = override?.count ?? notice.spark_count;
            return (
              <Pressable
                key={notice.id}
                accessibilityRole="link"
                accessibilityLabel={`Open notice ${notice.title}`}
                onPress={() => {
                  haptic();
                  router.push({ pathname: "/board/[id]", params: { id: notice.id } });
                }}
                style={({ pressed }) => ({
                  padding: 20,
                  borderRadius: radius.card,
                  backgroundColor: pressed ? colors.graphiteRaised : colors.graphite,
                  gap: 14,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <Kicker color={colors.orange} style={{ flex: 1 }}>
                    {labelForStage(notice.stage)} · {labelForWorkMode(notice.work_mode)}
                  </Kicker>
                  {notice.location_city ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <IconPin size={12} color={colors.faint} />
                      <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 12 }}>
                        {notice.location_city}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={{ gap: 6 }}>
                  <SectionTitle size={22}>{notice.title}</SectionTitle>
                  <Text
                    numberOfLines={3}
                    style={[typography.bodySoft, { color: colors.textSoft }]}
                  >
                    {notice.logline}
                  </Text>
                </View>

                {notice.roles_needed.length > 0 ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                    {notice.roles_needed.map((role) => {
                      const filled = notice.roles_filled.includes(role);
                      const label = personRole(role) ?? role;
                      return (
                        <OutlinedChip
                          key={role}
                          label={filled ? `${label} · Filled` : label}
                          tone={filled ? "filled" : "open"}
                        />
                      );
                    })}
                  </View>
                ) : null}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: 12,
                    borderRadius: radius.input,
                    backgroundColor: colors.ink,
                    borderWidth: 1,
                    borderColor: colors.lineFaint,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                    <Avatar
                      picKey={owner?.profile_pic_key}
                      name={owner?.full_name || owner?.handle || "Creator"}
                      size={32}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={{ color: colors.bone, fontFamily: fonts.semibold, fontSize: 13 }}
                      >
                        {owner?.full_name || (owner ? `@${owner.handle}` : "Filmmaker")}
                      </Text>
                      <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 11 }}>
                        {whenShort(notice.created_at)}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={sparked ? `Remove spark (${sparkCount})` : `Spark notice (${sparkCount})`}
                    accessibilityState={{ selected: sparked }}
                    disabled={sparkBusyId === notice.id}
                    onPress={(e) => {
                      e.stopPropagation();
                      void handleToggleSpark(notice);
                    }}
                    style={({ pressed }) => ({
                      minHeight: 34,
                      paddingHorizontal: 12,
                      borderRadius: radius.pill,
                      borderWidth: 1,
                      borderColor: sparked ? "rgba(232,82,122,0.40)" : colors.line,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      opacity: pressed || sparkBusyId === notice.id ? 0.7 : 1,
                    })}
                  >
                    <IconSpark size={13} color={sparked ? colors.pink : colors.muted} />
                    <Text
                      style={{
                        color: sparked ? colors.pink : colors.chead,
                        fontFamily: fonts.semibold,
                        fontSize: 12,
                      }}
                    >
                      {sparkCount}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {!signedIn ? (
            <StatePanel
              title="Sign in for project rooms"
              body="Private rooms keep your script, cut notes, crew chat, checklist, and files together once you're on a project."
            >
              <Button title="Sign in" onPress={() => router.push("/sign-in")} />
            </StatePanel>
          ) : rooms.loading ? (
            <Busy label="Loading your rooms…" />
          ) : (
            <>
              <Notice message={rooms.error} retry={rooms.reload} />
              {!rooms.error && (rooms.data?.rooms.length ?? 0) === 0 ? (
                <StatePanel
                  title="No project rooms yet"
                  body="Ask to join a project or post your own and add your first collaborator to open a private room."
                >
                  <Button
                    title="Browse projects"
                    onPress={() => setTray("board")}
                  />
                </StatePanel>
              ) : null}
              {(rooms.data?.rooms ?? []).map((room) => {
                const count = rooms.data?.memberCounts.get(room.id) ?? 0;
                const phase = phaseLabels[room.phase] ?? room.phase;
                return (
                  <Pressable
                    key={room.id}
                    accessibilityRole="link"
                    accessibilityLabel={`Open room ${room.title}`}
                    onPress={() => {
                      haptic();
                      router.push({ pathname: "/room/[id]", params: { id: room.id } });
                    }}
                    style={({ pressed }) => ({
                      padding: 20,
                      borderRadius: radius.card,
                      backgroundColor: pressed ? colors.graphiteRaised : colors.graphite,
                      gap: 12,
                    })}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Kicker color={colors.lime}>Project room · {phase}</Kicker>
                      <OutlinedChip label={room.script_version} tone="neutral" />
                    </View>
                    <SectionTitle size={22}>{room.title}</SectionTitle>
                    {room.synopsis ? (
                      <Text numberOfLines={2} style={[typography.muted, { color: colors.textSoft }]}>
                        {room.synopsis}
                      </Text>
                    ) : null}
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: radius.input,
                        backgroundColor: colors.ink,
                        borderWidth: 1,
                        borderColor: colors.lineFaint,
                      }}
                    >
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>
                        {count} {count === 1 ? "member" : "members"} · Updated {whenShort(room.updated_at)}
                      </Text>
                      <Text style={{ color: colors.pink, fontFamily: fonts.bold, fontSize: 13 }}>
                        Enter room
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </>
          )}
        </View>
      )}

      {/* Pin a notice modal */}
      <Modal
        visible={pinOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPinOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.void }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              paddingTop: insets.top + 12,
              paddingHorizontal: 20,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.lineFaint,
            }}
          >
            <View style={{ gap: 2 }}>
              <Kicker color={colors.orange}>New project</Kicker>
              <SectionTitle size={22}>Post a project</SectionTitle>
            </View>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setPinOpen(false)}
              icon={<IconClose size={20} color={colors.bone} />}
            />
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: 20,
              paddingBottom: 40 + insets.bottom,
              gap: 20,
            }}
          >
            <Notice message={pinError} />

            <Field
              label="Project title"
              value={title}
              onChangeText={setTitle}
              maxLength={140}
              placeholder="e.g. Monsoon Static"
            />

            <Field
              label="Logline"
              value={logline}
              onChangeText={setLogline}
              maxLength={400}
              multiline
              placeholder="One sharp sentence on the film and what draws people in."
            />

            <Field
              label="Synopsis (optional)"
              value={synopsis}
              onChangeText={setSynopsis}
              maxLength={4000}
              multiline
              placeholder="Tone, references, shoot window, or length."
            />

            <View style={{ gap: 10 }}>
              <Kicker>Stage</Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {noticeStages.map((item) => (
                  <Pill
                    key={item}
                    label={labelForStage(item)}
                    on={stage === item}
                    onPress={() => setStage(item)}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Kicker>How you&apos;ll work</Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {workModes.map((item) => (
                  <Pill
                    key={item}
                    label={labelForWorkMode(item)}
                    on={workMode === item}
                    onPress={() => setWorkMode(item)}
                  />
                ))}
              </View>
            </View>

            <Field
              label="City (optional)"
              value={city}
              onChangeText={setCity}
              maxLength={100}
              placeholder="e.g. Mumbai, Kochi, Remote"
            />

            <View style={{ gap: 10 }}>
              <Kicker>Roles needed</Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {roleOptions.map((role) => (
                  <Pill
                    key={role}
                    label={personRole(role) ?? role}
                    on={rolesNeeded.includes(role)}
                    onPress={() => toggleRole(role)}
                  />
                ))}
              </View>
            </View>

            <Field
              label="Sample scene or lyrics (optional)"
              value={teaserScript}
              onChangeText={setTeaserScript}
              maxLength={6000}
              multiline
              placeholder="INT. FOLEY BOOTH - NIGHT&#10;Rain batters the glass..."
              style={{ fontFamily: fonts.mono, fontSize: 13, lineHeight: 20 }}
            />

            <Button
              title="Post project"
              variant="accent"
              block
              busy={pinBusy}
              disabled={pinBusy}
              onPress={() => void submitNotice()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}
