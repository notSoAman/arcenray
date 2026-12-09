import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { uuidSchema } from "@repo/shared";
import { getViewer } from "../../../../lib/session";
import {
  RoomWorkspaceClient,
  type RoomMemberView,
} from "./room-workspace-client";

export const metadata: Metadata = { title: "Project room" };
export const dynamic = "force-dynamic";

function UnavailableRoom() {
  return (
    <main className="app-main">
      <div className="state-panel">
        <p className="kicker">Project room</p>
        <h2>Project room unavailable</h2>
        <p>
          You don&apos;t have access to this project room or it doesn&apos;t
          exist.
        </p>
        <Link href="/board" className="btn btn-primary">
          Back to projects
        </Link>
      </div>
    </main>
  );
}

export default async function RoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user, profile } = await getViewer();
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/rooms/${id}`)}`);
  }

  if (!uuidSchema.safeParse(id).success) {
    return <UnavailableRoom />;
  }

  const { data: room, error: roomError } = await supabase
    .from("project_rooms")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (roomError) {
    throw new Error("Could not load this project room. Please retry.");
  }

  if (!room) {
    return <UnavailableRoom />;
  }

  let locationCity: string | null = null;
  if (room.notice_id) {
    const { data: linkedNotice } = await supabase
      .from("project_notices")
      .select("location_city")
      .eq("id", room.notice_id)
      .maybeSingle();
    locationCity = linkedNotice?.location_city ?? null;
  }

  const [
    membersRes,
    messagesRes,
    tasksRes,
    shotsRes,
    assetsRes,
    timecodeNotesRes,
    scriptNotesRes,
  ] = await Promise.all([
    supabase
      .from("room_members")
      .select(
        "room_id,profile_id,role,is_owner,joined_at,profiles(id,full_name,handle,roles,location_city,profile_pic_key)",
      )
      .eq("room_id", id)
      .order("joined_at", { ascending: true }),
    supabase
      .from("room_messages")
      .select("*")
      .eq("room_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("room_tasks")
      .select("*")
      .eq("room_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("room_storyboard_shots")
      .select("*")
      .eq("room_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("room_assets")
      .select("*")
      .eq("room_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("room_timecode_notes")
      .select("*")
      .eq("room_id", id)
      .order("timecode_seconds", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("room_script_notes")
      .select("*")
      .eq("room_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (
    membersRes.error ||
    messagesRes.error ||
    tasksRes.error ||
    shotsRes.error ||
    assetsRes.error ||
    timecodeNotesRes.error ||
    scriptNotesRes.error
  ) {
    throw new Error("Could not load room workspace data. Please retry.");
  }

  const initialMembers: RoomMemberView[] = (membersRes.data ?? []).map((m) => {
    const joined = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return {
      room_id: m.room_id,
      profile_id: m.profile_id,
      role: m.role,
      is_owner: m.is_owner,
      joined_at: m.joined_at,
      profile: joined
        ? {
            id: joined.id,
            full_name: joined.full_name,
            handle: joined.handle,
            roles: joined.roles,
            location_city: joined.location_city,
            profile_pic_key: joined.profile_pic_key,
          }
        : null,
    };
  });

  const msgIds = (messagesRes.data ?? []).map((m) => m.id);
  const reactionsRes = msgIds.length
    ? await supabase
        .from("room_message_reactions")
        .select("*")
        .in("message_id", msgIds)
    : { data: [], error: null };
  const initialReactions =
    reactionsRes.error || !reactionsRes.data ? [] : reactionsRes.data;

  return (
    <RoomWorkspaceClient
      room={room}
      locationCity={locationCity}
      viewerId={user.id}
      viewerName={profile?.full_name || (profile ? `@${profile.handle}` : "Crew")}
      initialMembers={initialMembers}
      initialMessages={messagesRes.data ?? []}
      initialReactions={initialReactions}
      initialTasks={tasksRes.data ?? []}
      initialShots={shotsRes.data ?? []}
      initialAssets={assetsRes.data ?? []}
      initialTimecodeNotes={timecodeNotesRes.data ?? []}
      initialScriptNotes={scriptNotesRes.data ?? []}
    />
  );
}
