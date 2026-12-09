import { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  noticeCommentSchema,
  noticeInquirySchema,
  openCollaboratorConversation,
  uuidSchema,
  workModes,
  type Database,
} from "@repo/shared";
import { useSession } from "../../src/session";
import { Avatar } from "../../src/visuals";
import { personRole } from "../../src/data";
import {
  IconCheck,
  IconClose,
  IconMessage,
  IconPin,
  IconSend,
  IconSpark,
} from "../../src/icons";
import {
  Busy,
  Button,
  DetailScreen,
  Field,
  IconButton,
  Kicker,
  Muted,
  Notice,
  PageTitle,
  Pill,
  SectionTitle,
  StatePanel,
  haptic,
  useResource,
} from "../../src/ui";
import { colors, fonts, radius, typography } from "../../src/theme";

type NoticeRow = Database["public"]["Tables"]["project_notices"]["Row"];
type CommentRow = Database["public"]["Tables"]["notice_comments"]["Row"];
type InquiryRow = Database["public"]["Tables"]["notice_inquiries"]["Row"];
type WorkMode = (typeof workModes)[number];

type ProfileStub = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
  roles: string[];
  location_city: string | null;
};

type FilmStub = {
  id: string;
  title: string;
  genres: string[];
};

const stageLabels: Record<string, string> = {
  development: "Development",
  pre_production: "Prep",
  casting_crew: "Casting & crew",
  production: "Shooting",
  post: "Editing & sound",
};

const workModeLabels: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  on_set: "On set",
};

const inquiryStatusLabels: Record<string, string> = {
  waiting: "Pending",
  shortlisted: "Saved",
  admitted: "On the crew",
  passed: "Not this time",
};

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

function formatWhen(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString())
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function NoticeDetailScreen() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const noticeId = useMemo(() => {
    const parsed = uuidSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }, [raw]);
  const { api, me, signedIn } = useSession();
  const insets = useSafeAreaInsets();

  const [sparkOverride, setSparkOverride] = useState<{
    sparked: boolean;
    count: number;
  } | null>(null);
  const [sparkBusy, setSparkBusy] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentRow | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);

  const [knockOpen, setKnockOpen] = useState(false);
  const [knockRole, setKnockRole] = useState("");
  const [knockWorkMode, setKnockWorkMode] = useState<WorkMode>("remote");
  const [knockNote, setKnockNote] = useState("");
  const [knockFilms, setKnockFilms] = useState<string[]>([]);
  const [knockBusy, setKnockBusy] = useState(false);
  const [knockError, setKnockError] = useState<string | null>(null);

  const [deskBusyId, setDeskBusyId] = useState<string | null>(null);
  const [roomBusy, setRoomBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api || !noticeId) return null;
    const noticeRes = await api.board.get(noticeId);
    if (noticeRes.error) throw noticeRes.error;
    const notice = noticeRes.data as NoticeRow | null;
    if (!notice) return null;

    const isOwner = me?.id === notice.owner_id;

    const [commentsRes, sparkRes, inquiriesRes, myInquiryRes, roomRes, myFilmsRes] =
      await Promise.all([
        api.board.comments.list(noticeId),
        me
          ? api.supabase
              .from("notice_sparks")
              .select("notice_id")
              .eq("notice_id", noticeId)
              .eq("profile_id", me.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        isOwner
          ? api.board.inquiries.listForNotice(noticeId)
          : Promise.resolve({ data: [], error: null }),
        me && !isOwner
          ? api.board.inquiries.mine(noticeId)
          : Promise.resolve({ data: null, error: null }),
        me
          ? api.supabase
              .from("project_rooms")
              .select("id")
              .eq("notice_id", noticeId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        me && !isOwner
          ? api.supabase
              .from("films")
              .select("id,title,genres")
              .eq("owner_id", me.id)
              .eq("status", "published")
              .order("published_at", { ascending: false })
              .limit(12)
          : Promise.resolve({ data: [], error: null }),
      ]);

    if (commentsRes.error) throw commentsRes.error;
    if (inquiriesRes.error) throw inquiriesRes.error;

    const comments = (commentsRes.data ?? []) as CommentRow[];
    const inquiries = (inquiriesRes.data ?? []) as InquiryRow[];
    const myInquiry = (myInquiryRes.data ?? null) as InquiryRow | null;

    const profileIds = [
      ...new Set([
        notice.owner_id,
        ...comments.map((c) => c.author_id),
        ...inquiries.map((i) => i.applicant_id),
      ]),
    ];
    const attachedFilmIds = [
      ...new Set(inquiries.flatMap((i) => i.attached_film_ids)),
    ];

    const [profilesRes, attachedFilmsRes] = await Promise.all([
      profileIds.length
        ? api.supabase
            .from("profiles")
            .select("id,full_name,handle,profile_pic_key,roles,location_city")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      attachedFilmIds.length
        ? api.supabase
            .from("films")
            .select("id,title,genres")
            .in("id", attachedFilmIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesRes.error) throw profilesRes.error;

    return {
      notice,
      isOwner,
      sparked: !!sparkRes.data,
      comments,
      inquiries,
      myInquiry,
      roomId: roomRes.data?.id ?? null,
      myFilms: (myFilmsRes.data ?? []) as FilmStub[],
      profiles: new Map<string, ProfileStub>(
        ((profilesRes.data ?? []) as ProfileStub[]).map((p) => [p.id, p]),
      ),
      attachedFilms: new Map<string, FilmStub>(
        ((attachedFilmsRes.data ?? []) as FilmStub[]).map((f) => [f.id, f]),
      ),
    };
  }, [api, me, noticeId]);

  const r = useResource(load);
  const d = r.data;

  async function toggleSpark() {
    if (!d) return;
    if (!signedIn || !me) {
      router.push("/sign-in");
      return;
    }
    if (!api || sparkBusy) return;
    setActionError(null);
    setSparkBusy(true);
    try {
      const res = await api.board.toggleSpark(d.notice.id);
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
        setSparkOverride({
          sparked: payload.sparked,
          count: payload.spark_count,
        });
      }
      haptic("light");
    } catch {
      setActionError("Could not update Spark. Check your connection and retry.");
    } finally {
      setSparkBusy(false);
    }
  }

  async function submitComment() {
    if (!d || commentBusy) return;
    if (!signedIn || !me) {
      router.push("/sign-in");
      return;
    }
    if (!me.onboarding_completed) {
      router.push("/onboarding");
      return;
    }
    setActionError(null);
    const parsed = noticeCommentSchema.safeParse({
      notice_id: d.notice.id,
      parent_id: replyTo?.id ?? null,
      body: commentText,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Write a question or note first.");
      return;
    }
    setCommentBusy(true);
    try {
      const res = await api!.board.comments.create(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setCommentText("");
      setReplyTo(null);
      r.reload();
    } catch {
      setActionError("Could not post comment. Check your connection and retry.");
    } finally {
      setCommentBusy(false);
    }
  }

  function openKnockModal() {
    if (!d) return;
    if (!signedIn || !me) {
      router.push("/sign-in");
      return;
    }
    if (!me.onboarding_completed) {
      router.push("/onboarding");
      return;
    }
    setKnockError(null);
    if (d.myInquiry) {
      setKnockRole(d.myInquiry.role);
      setKnockWorkMode((d.myInquiry.work_mode as WorkMode) ?? "remote");
      setKnockNote(d.myInquiry.note);
      setKnockFilms(d.myInquiry.attached_film_ids);
    } else {
      const firstOpen = d.notice.roles_needed.find(
        (role) => !d.notice.roles_filled.includes(role),
      );
      setKnockRole(firstOpen ? (personRole(firstOpen) ?? firstOpen) : "");
      setKnockWorkMode((d.notice.work_mode as WorkMode) ?? "remote");
      setKnockNote("");
      setKnockFilms([]);
    }
    setKnockOpen(true);
  }

  async function submitKnock() {
    if (!d || !api || knockBusy) return;
    setKnockError(null);
    const parsed = noticeInquirySchema.safeParse({
      notice_id: d.notice.id,
      role: knockRole,
      work_mode: knockWorkMode,
      attached_film_ids: knockFilms,
      note: knockNote,
    });
    if (!parsed.success) {
      setKnockError(
        parsed.error.issues[0]?.message ?? "Add your role and a short introduction.",
      );
      return;
    }
    setKnockBusy(true);
    try {
      const res = await api.board.inquiries.submit(parsed.data);
      if (res.error) throw res.error;
      haptic("success");
      setKnockOpen(false);
      r.reload();
    } catch {
      setKnockError("Could not send your intro. Check your connection and retry.");
    } finally {
      setKnockBusy(false);
    }
  }

  async function reviewInquiry(
    inquiry: InquiryRow,
    decision: "shortlisted" | "admitted" | "passed",
  ) {
    if (!api || deskBusyId) return;
    setActionError(null);
    setDeskBusyId(inquiry.id);
    try {
      const res = await api.board.inquiries.review(inquiry.id, decision);
      if (res.error) throw res.error;
      haptic(decision === "admitted" ? "success" : "light");
      const payload =
        res.data && typeof res.data === "object" && !Array.isArray(res.data)
          ? (res.data as { room_id?: unknown })
          : null;
      const targetRoomId =
        typeof payload?.room_id === "string" ? payload.room_id : d?.roomId;
      r.reload();
      if (decision === "admitted" && targetRoomId) {
        router.push({ pathname: "/room/[id]", params: { id: targetRoomId } });
      }
    } catch {
      setActionError("Could not update request. Check your connection and retry.");
    } finally {
      setDeskBusyId(null);
    }
  }

  async function messageApplicant(applicantId: string, inquiryId: string) {
    if (!api || deskBusyId) return;
    setActionError(null);
    setDeskBusyId(inquiryId);
    try {
      const result = await openCollaboratorConversation(api, applicantId);
      if (result.status === "sign-in") {
        router.push("/sign-in");
        return;
      }
      router.push({ pathname: "/chat/[id]", params: { id: result.conversationId } });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Could not open conversation. Check your connection and retry.",
      );
    } finally {
      setDeskBusyId(null);
    }
  }

  async function openOrCreateRoom() {
    if (!d || !api || roomBusy) return;
    if (d.roomId) {
      router.push({ pathname: "/room/[id]", params: { id: d.roomId } });
      return;
    }
    setActionError(null);
    setRoomBusy(true);
    try {
      const res = await api.board.ensureRoom(d.notice.id);
      if (res.error || !res.data) throw res.error ?? new Error("Unavailable");
      haptic("success");
      r.reload();
      router.push({ pathname: "/room/[id]", params: { id: res.data } });
    } catch {
      setActionError("Could not open project room. Check your connection and retry.");
    } finally {
      setRoomBusy(false);
    }
  }

  async function toggleNoticeStatus() {
    if (!d || !api || roomBusy) return;
    setActionError(null);
    setRoomBusy(true);
    try {
      const next = d.notice.status === "open" ? "closed" : "open";
      const res = await api.board.update(d.notice.id, { status: next });
      if (res.error) throw res.error;
      haptic("light");
      r.reload();
    } catch {
      setActionError("Could not update project status.");
    } finally {
      setRoomBusy(false);
    }
  }

  const owner = d ? d.profiles.get(d.notice.owner_id) : undefined;
  const sparked = sparkOverride?.sparked ?? d?.sparked ?? false;
  const sparkCount = sparkOverride?.count ?? d?.notice.spark_count ?? 0;
  const commentById = new Map((d?.comments ?? []).map((c) => [c.id, c]));

  return (
    <DetailScreen
      title={d ? d.notice.title : "Project"}
      kicker={d ? (stageLabels[d.notice.stage] ?? d.notice.stage) : "Projects"}
    >
      {!noticeId ? (
        <StatePanel
          error
          title="Project unavailable"
          body="This project link is invalid or incomplete."
        >
          <Button title="Back to projects" onPress={() => router.replace("/board")} />
        </StatePanel>
      ) : r.loading ? (
        <Busy label="Loading project…" />
      ) : null}

      <Notice message={r.error} retry={r.reload} />
      <Notice message={actionError} />

      {!r.loading && !r.error && noticeId && !d ? (
        <StatePanel
          title="Project unavailable"
          body="This project may have been closed or removed."
        >
          <Button title="Back to projects" onPress={() => router.replace("/board")} />
        </StatePanel>
      ) : null}

      {d ? (
        <>
          {/* Hero notice card */}
          <View
            style={{
              padding: 20,
              borderRadius: radius.card,
              backgroundColor: colors.graphite,
              gap: 16,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <Kicker color={colors.orange} style={{ flex: 1 }}>
                {stageLabels[d.notice.stage] ?? d.notice.stage} ·{" "}
                {workModeLabels[d.notice.work_mode] ?? d.notice.work_mode}
              </Kicker>
              {d.notice.status === "closed" ? (
                <OutlinedChip label="Closed" tone="neutral" />
              ) : null}
            </View>

            <View style={{ gap: 8 }}>
              <PageTitle size={30}>{d.notice.title}</PageTitle>
              <Text style={[typography.body, { color: colors.textSoft }]}>
                {d.notice.logline}
              </Text>
              {d.notice.synopsis ? (
                <Text style={[typography.bodySoft, { color: colors.muted }]}>
                  {d.notice.synopsis}
                </Text>
              ) : null}
            </View>

            {d.notice.location_city ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <IconPin size={14} color={colors.muted} />
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13 }}>
                  {d.notice.location_city}
                </Text>
              </View>
            ) : null}

            {d.notice.roles_needed.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Kicker>Roles</Kicker>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {d.notice.roles_needed.map((role) => {
                    const filled = d.notice.roles_filled.includes(role);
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
              </View>
            ) : null}

            {/* Owner row */}
            {owner ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  haptic();
                  router.push({ pathname: "/u/[handle]", params: { handle: owner.handle } });
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 12,
                  borderRadius: radius.input,
                  backgroundColor: colors.ink,
                  borderWidth: 1,
                  borderColor: colors.lineFaint,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Avatar
                  picKey={owner.profile_pic_key}
                  name={owner.full_name || owner.handle}
                  size={40}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={1} style={{ color: colors.bone, fontFamily: fonts.bold, fontSize: 15 }}>
                    {owner.full_name || `@${owner.handle}`}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>
                    @{owner.handle}
                    {owner.roles[0] ? ` · ${personRole(owner.roles[0]) ?? owner.roles[0]}` : ""}
                  </Text>
                </View>
                <Text style={{ color: colors.faint, fontFamily: fonts.semibold, fontSize: 12 }}>
                  Profile
                </Text>
              </Pressable>
            ) : null}

            {/* Actions */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: sparked }}
                disabled={sparkBusy}
                onPress={() => void toggleSpark()}
                style={({ pressed }) => ({
                  minHeight: 46,
                  paddingHorizontal: 16,
                  borderRadius: radius.pill,
                  borderWidth: 1,
                  borderColor: sparked ? "rgba(232,82,122,0.40)" : colors.lineStrong,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  opacity: pressed || sparkBusy ? 0.7 : 1,
                })}
              >
                <IconSpark size={15} color={sparked ? colors.pink : colors.bone} />
                <Text
                  style={{
                    color: sparked ? colors.pink : colors.bone,
                    fontFamily: fonts.semibold,
                    fontSize: 13,
                  }}
                >
                  {sparkCount} {sparkCount === 1 ? "Spark" : "Sparks"}
                </Text>
              </Pressable>

              {d.isOwner ? (
                <>
                  <Button
                    title={d.roomId ? "Open project room" : "Create project room"}
                    variant="accent"
                    size="md"
                    busy={roomBusy}
                    onPress={() => void openOrCreateRoom()}
                  />
                  <Button
                    title={d.notice.status === "open" ? "Close project" : "Reopen project"}
                    variant="ghost"
                    size="md"
                    disabled={roomBusy}
                    onPress={() => void toggleNoticeStatus()}
                  />
                </>
              ) : d.myInquiry?.status === "admitted" && d.roomId ? (
                <Button
                  title="Open project room"
                  variant="accent"
                  size="md"
                  onPress={() =>
                    router.push({ pathname: "/room/[id]", params: { id: d.roomId! } })
                  }
                />
              ) : d.notice.status === "open" ? (
                <Button
                  title={
                    !signedIn
                      ? "Sign in to ask to join"
                      : d.myInquiry
                        ? d.myInquiry.status === "passed"
                          ? "Not this time"
                          : "Edit intro"
                        : "Ask to join"
                  }
                  variant="accent"
                  size="md"
                  disabled={d.myInquiry?.status === "passed"}
                  onPress={openKnockModal}
                />
              ) : null}
            </View>

            {!d.isOwner && d.myInquiry ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: 12,
                  borderRadius: radius.input,
                  backgroundColor: colors.ink,
                  borderWidth: 1,
                  borderColor: colors.lineFaint,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Kicker color={colors.pink}>Your intro</Kicker>
                  <Text style={{ color: colors.textSoft, fontFamily: fonts.medium, fontSize: 13 }}>
                    {d.myInquiry.role} · {workModeLabels[d.myInquiry.work_mode] ?? d.myInquiry.work_mode}
                  </Text>
                </View>
                <OutlinedChip
                  label={inquiryStatusLabels[d.myInquiry.status] ?? d.myInquiry.status}
                  tone={
                    d.myInquiry.status === "admitted"
                      ? "filled"
                      : d.myInquiry.status === "shortlisted"
                        ? "open"
                        : "neutral"
                  }
                />
              </View>
            ) : null}
          </View>

          {/* Teaser script excerpt */}
          {d.notice.teaser_script.trim().length > 0 ? (
            <View
              style={{
                padding: 20,
                borderRadius: radius.card,
                backgroundColor: colors.graphite,
                gap: 12,
              }}
            >
              <Kicker color={colors.orange}>Sample scene or lyrics</Kicker>
              <View
                style={{
                  padding: 16,
                  borderRadius: radius.input,
                  backgroundColor: colors.ink,
                  borderWidth: 1,
                  borderColor: colors.lineFaint,
                }}
              >
                <Text
                  selectable
                  style={{
                    color: colors.textSoft,
                    fontFamily: fonts.mono,
                    fontSize: 13,
                    lineHeight: 20,
                  }}
                >
                  {d.notice.teaser_script}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Creator People Interested */}
          {d.isOwner ? (
            <View
              style={{
                padding: 20,
                borderRadius: radius.card,
                backgroundColor: colors.graphite,
                gap: 14,
              }}
            >
              <View style={{ gap: 4 }}>
                <Kicker color={colors.pink}>Creator only</Kicker>
                <SectionTitle size={22}>
                  People interested ({d.inquiries.length})
                </SectionTitle>
              </View>

              {d.inquiries.length === 0 ? (
                <View
                  style={{
                    padding: 16,
                    borderRadius: radius.input,
                    backgroundColor: colors.ink,
                    borderWidth: 1,
                    borderColor: colors.lineFaint,
                  }}
                >
                  <Muted>
                    No one has reached out yet. Intros from creatives stay private between the two of you.
                  </Muted>
                </View>
              ) : null}

              {d.inquiries.map((inq) => {
                const applicant = d.profiles.get(inq.applicant_id);
                const statusTone =
                  inq.status === "admitted"
                    ? "filled"
                    : inq.status === "shortlisted"
                      ? "open"
                      : "neutral";
                const busyThis = deskBusyId === inq.id;
                return (
                  <View
                    key={inq.id}
                    style={{
                      padding: 16,
                      borderRadius: radius.cardSm,
                      backgroundColor: colors.ink,
                      borderWidth: 1,
                      borderColor: colors.lineFaint,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Pressable
                        accessibilityRole="link"
                        disabled={!applicant}
                        onPress={() =>
                          applicant &&
                          router.push({
                            pathname: "/u/[handle]",
                            params: { handle: applicant.handle },
                          })
                        }
                        style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}
                      >
                        <Avatar
                          picKey={applicant?.profile_pic_key}
                          name={applicant?.full_name || applicant?.handle || "Creative"}
                          size={40}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ color: colors.bone, fontFamily: fonts.bold, fontSize: 15 }}>
                            {applicant?.full_name || (applicant ? `@${applicant.handle}` : "Creative")}
                          </Text>
                          <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>
                            {applicant ? `@${applicant.handle}` : ""}
                            {applicant?.location_city ? ` · ${applicant.location_city}` : ""}
                          </Text>
                        </View>
                      </Pressable>
                      <OutlinedChip
                        label={inquiryStatusLabels[inq.status] ?? inq.status}
                        tone={statusTone}
                      />
                    </View>

                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                      <OutlinedChip label={inq.role} tone="open" />
                      <OutlinedChip
                        label={workModeLabels[inq.work_mode] ?? inq.work_mode}
                        tone="neutral"
                      />
                    </View>

                    <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                      {inq.note}
                    </Text>

                    {inq.attached_film_ids.length > 0 ? (
                      <View style={{ gap: 6 }}>
                        <Kicker>Attached work</Kicker>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                          {inq.attached_film_ids.map((fid) => {
                            const film = d.attachedFilms.get(fid);
                            return (
                              <Pressable
                                key={fid}
                                accessibilityRole="link"
                                onPress={() =>
                                  router.push({ pathname: "/film/[id]", params: { id: fid } })
                                }
                                style={({ pressed }) => ({
                                  minHeight: 30,
                                  paddingHorizontal: 10,
                                  borderRadius: radius.tag,
                                  borderWidth: 1,
                                  borderColor: colors.lineStrong,
                                  justifyContent: "center",
                                  opacity: pressed ? 0.7 : 1,
                                })}
                              >
                                <Text style={{ color: colors.bone, fontFamily: fonts.medium, fontSize: 12 }}>
                                  {film?.title ?? "Attached film"}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}

                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
                      {inq.status !== "admitted" ? (
                        <Button
                          title="Add to crew"
                          variant="accent"
                          size="sm"
                          busy={busyThis}
                          disabled={!!deskBusyId}
                          icon={<IconCheck size={14} color={colors.white} />}
                          onPress={() => void reviewInquiry(inq, "admitted")}
                        />
                      ) : d.roomId ? (
                        <Button
                          title="Open room"
                          variant="primary"
                          size="sm"
                          onPress={() =>
                            router.push({ pathname: "/room/[id]", params: { id: d.roomId! } })
                          }
                        />
                      ) : null}

                      <Button
                        title="Message"
                        variant="ghost"
                        size="sm"
                        disabled={!!deskBusyId}
                        icon={<IconMessage size={14} color={colors.white} />}
                        onPress={() => void messageApplicant(inq.applicant_id, inq.id)}
                      />

                      {inq.status === "waiting" || inq.status === "shortlisted" ? (
                        <Button
                          title="Not now"
                          variant="ghost"
                          size="sm"
                          disabled={!!deskBusyId}
                          onPress={() => void reviewInquiry(inq, "passed")}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Public Q&A */}
          <View
            style={{
              padding: 20,
              borderRadius: radius.card,
              backgroundColor: colors.graphite,
              gap: 16,
            }}
          >
            <View style={{ gap: 4 }}>
              <Kicker>Open thread</Kicker>
              <SectionTitle size={22}>
                Questions ({d.comments.length})
              </SectionTitle>
            </View>

            {d.comments.length === 0 ? (
              <Muted>No public questions yet. Ask about schedule, gear, or script scope.</Muted>
            ) : (
              <View style={{ gap: 10 }}>
                {d.comments.map((comment) => {
                  const author = d.profiles.get(comment.author_id);
                  const parent = comment.parent_id ? commentById.get(comment.parent_id) : null;
                  const parentAuthor = parent ? d.profiles.get(parent.author_id) : null;
                  return (
                    <View
                      key={comment.id}
                      style={{
                        padding: 14,
                        borderRadius: radius.cardSm,
                        backgroundColor: colors.ink,
                        borderWidth: 1,
                        borderColor: colors.lineFaint,
                        gap: 8,
                      }}
                    >
                      {parent ? (
                        <Text numberOfLines={1} style={{ color: colors.faint, fontFamily: fonts.mono, fontSize: 11 }}>
                          Replying to {parentAuthor?.full_name ?? "comment"}: {parent.body}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <Avatar
                          picKey={author?.profile_pic_key}
                          name={author?.full_name || author?.handle || "Creative"}
                          size={30}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ color: colors.bone, fontFamily: fonts.semibold, fontSize: 13 }}>
                            {author?.full_name || (author ? `@${author.handle}` : "Creative")}
                          </Text>
                        </View>
                        <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 11 }}>
                          {formatWhen(comment.created_at)}
                        </Text>
                      </View>
                      <Text style={[typography.bodySoft, { color: colors.textSoft }]}>
                        {comment.body}
                      </Text>
                      {signedIn ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            haptic();
                            setReplyTo(comment);
                          }}
                          style={{ alignSelf: "flex-start", paddingVertical: 2 }}
                        >
                          <Text style={{ color: colors.pink, fontFamily: fonts.semibold, fontSize: 12 }}>
                            Reply
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}

            {signedIn ? (
              <View style={{ gap: 8 }}>
                {replyTo ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: radius.input,
                      backgroundColor: colors.plum,
                    }}
                  >
                    <Text numberOfLines={1} style={{ flex: 1, color: colors.bone, fontFamily: fonts.regular, fontSize: 12 }}>
                      Replying to {d.profiles.get(replyTo.author_id)?.full_name ?? "comment"}
                    </Text>
                    <Pressable accessibilityRole="button" onPress={() => setReplyTo(null)}>
                      <Text style={{ color: colors.pink, fontFamily: fonts.bold, fontSize: 12 }}>
                        Cancel
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                  <TextInput
                    accessibilityLabel="Ask a public question"
                    value={commentText}
                    onChangeText={setCommentText}
                    multiline
                    maxLength={2000}
                    placeholder="Ask a public question about this project"
                    placeholderTextColor={colors.faint}
                    style={{
                      flex: 1,
                      minHeight: 46,
                      maxHeight: 120,
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      borderRadius: radius.input,
                      backgroundColor: colors.ink,
                      borderWidth: 1,
                      borderColor: colors.line,
                      color: colors.text,
                      fontFamily: fonts.regular,
                      fontSize: 15,
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Post question"
                    disabled={commentBusy || !commentText.trim()}
                    onPress={() => void submitComment()}
                    style={({ pressed }) => ({
                      width: 46,
                      height: 46,
                      borderRadius: 23,
                      backgroundColor: commentText.trim() ? colors.ember : colors.ink,
                      borderWidth: 1,
                      borderColor: commentText.trim() ? colors.ember : colors.line,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: pressed || commentBusy ? 0.7 : 1,
                    })}
                  >
                    <IconSend size={17} color={colors.white} />
                  </Pressable>
                </View>
              </View>
            ) : (
              <Button
                title="Sign in to ask a question"
                variant="ghost"
                size="md"
                onPress={() => router.push("/sign-in")}
              />
            )}
          </View>
        </>
      ) : null}

      {/* Knock at the desk modal */}
      <Modal
        visible={knockOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setKnockOpen(false)}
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
              <Kicker color={colors.pink}>Join the crew</Kicker>
              <SectionTitle size={22}>Ask to join</SectionTitle>
            </View>
            <IconButton
              label="Close modal"
              glass={false}
              onPress={() => setKnockOpen(false)}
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
            <Notice message={knockError} />

            {d && d.notice.roles_needed.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Kicker>Quick-pick role</Kicker>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {d.notice.roles_needed.map((role) => {
                    const label = personRole(role) ?? role;
                    return (
                      <Pill
                        key={role}
                        label={label}
                        on={knockRole.toLowerCase() === label.toLowerCase()}
                        onPress={() => setKnockRole(label)}
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Field
              label="How would you like to help?"
              value={knockRole}
              onChangeText={setKnockRole}
              maxLength={80}
              placeholder="e.g. Sound designer, Cinematographer"
            />

            <View style={{ gap: 8 }}>
              <Kicker>How you can work</Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {workModes.map((mode) => (
                  <Pill
                    key={mode}
                    label={workModeLabels[mode] ?? mode}
                    on={knockWorkMode === mode}
                    onPress={() => setKnockWorkMode(mode)}
                  />
                ))}
              </View>
            </View>

            <Field
              label="Say hello"
              value={knockNote}
              onChangeText={setKnockNote}
              maxLength={2000}
              multiline
              placeholder="Share how you work, what draws you to this project, and when you're free."
            />

            {d && d.myFilms.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Kicker>Share your films (optional, up to 6)</Kicker>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {d.myFilms.map((film) => {
                    const selected = knockFilms.includes(film.id);
                    return (
                      <Pill
                        key={film.id}
                        label={film.title}
                        on={selected}
                        onPress={() =>
                          setKnockFilms((prev) =>
                            prev.includes(film.id)
                              ? prev.filter((id) => id !== film.id)
                              : prev.length >= 6
                                ? prev
                                : [...prev, film.id],
                          )
                        }
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Button
              title={d?.myInquiry ? "Update intro" : "Send intro"}
              variant="accent"
              block
              busy={knockBusy}
              disabled={knockBusy}
              onPress={() => void submitKnock()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </DetailScreen>
  );
}
