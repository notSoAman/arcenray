import type { Metadata } from "next";
import { loadProfiles } from "../../../lib/feed";
import { getViewer } from "../../../lib/session";
import {
  BoardClient,
  type BoardNotice,
  type BoardRoom,
} from "./board-client";

export const metadata: Metadata = {
  title: "Projects & Collaboration",
  description:
    "Find a project to join, post what you're making, and collaborate in a private room on Arcenray.",
  alternates: { canonical: "/board" },
};

export const dynamic = "force-dynamic";

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ tab }, { supabase, user, profile }] = await Promise.all([
    searchParams,
    getViewer(),
  ]);

  const { data: rawNotices } = await supabase
    .from("project_notices")
    .select(
      "id,owner_id,title,logline,synopsis,stage,work_mode,location_city,roles_needed,roles_filled,teaser_script,status,spark_count,created_at,updated_at",
    )
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(50);

  const noticesList = rawNotices ?? [];
  const ownerMap = await loadProfiles(
    supabase,
    noticesList.map((n) => n.owner_id),
  );

  const notices: BoardNotice[] = noticesList.map((n) => ({
    ...n,
    owner: ownerMap.get(n.owner_id) ?? null,
  }));

  let sparkedIds: string[] = [];
  let rooms: BoardRoom[] = [];

  if (user) {
    const [{ data: sparks }, { data: myMemberships }] = await Promise.all([
      supabase
        .from("notice_sparks")
        .select("notice_id")
        .eq("profile_id", user.id),
      supabase
        .from("room_members")
        .select("room_id,role,is_owner")
        .eq("profile_id", user.id),
    ]);

    sparkedIds = (sparks ?? []).map((s) => s.notice_id);

    const memberships = myMemberships ?? [];
    const roomIds = memberships.map((m) => m.room_id);

    if (roomIds.length > 0) {
      const [{ data: roomRows }, { data: allMembers }] = await Promise.all([
        supabase
          .from("project_rooms")
          .select(
            "id,notice_id,owner_id,title,synopsis,phase,script_version,updated_at",
          )
          .in("id", roomIds)
          .order("updated_at", { ascending: false }),
        supabase
          .from("room_members")
          .select("room_id")
          .in("room_id", roomIds),
      ]);

      const myRoleByRoom = new Map(
        memberships.map((m) => [
          m.room_id,
          { role: m.role, isOwner: m.is_owner },
        ]),
      );
      const countByRoom = new Map<string, number>();
      for (const m of allMembers ?? []) {
        countByRoom.set(m.room_id, (countByRoom.get(m.room_id) ?? 0) + 1);
      }

      rooms = (roomRows ?? []).map((r) => {
        const mine = myRoleByRoom.get(r.id);
        return {
          ...r,
          myRole: mine?.role ?? "Creative",
          isOwner: mine?.isOwner ?? false,
          memberCount: countByRoom.get(r.id) ?? 1,
        };
      });
    }
  }

  return (
    <BoardClient
      viewer={
        user && profile
          ? {
              id: user.id,
              full_name: profile.full_name,
              handle: profile.handle,
              profile_pic_key: profile.profile_pic_key,
              location_city: profile.location_city,
            }
          : null
      }
      initialNotices={notices}
      initialSparkedIds={sparkedIds}
      initialRooms={rooms}
      initialTab={tab === "rooms" ? "rooms" : "board"}
    />
  );
}
