import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { uuidSchema } from "@repo/shared/contracts";
import { loadProfiles } from "../../../../lib/feed";
import { getViewer } from "../../../../lib/session";
import {
  NoticeDetailClient,
  type DetailComment,
  type DetailFilmSummary,
  type DetailInquiry,
} from "./notice-detail-client";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return { title: "Project not found" };
  }
  const { supabase } = await getViewer();
  const { data } = await supabase
    .from("project_notices")
    .select("title,logline")
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    return { title: "Project not found" };
  }
  return {
    title: data.title,
    description: data.logline,
  };
}

export default async function BoardNoticePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const { supabase, user, profile } = await getViewer();

  const { data: notice } = await supabase
    .from("project_notices")
    .select(
      "id,owner_id,title,logline,synopsis,stage,work_mode,location_city,roles_needed,roles_filled,teaser_script,status,spark_count,created_at,updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (!notice) {
    notFound();
  }

  const isOwner = user?.id === notice.owner_id;

  const [
    { data: rawComments },
    sparkRow,
    myInquiryRow,
    viewerFilmsRows,
    ownerInquiriesRows,
    existingRoomRow,
  ] = await Promise.all([
    supabase
      .from("notice_comments")
      .select("id,notice_id,author_id,parent_id,body,created_at")
      .eq("notice_id", id)
      .order("created_at", { ascending: true }),
    user
      ? supabase
          .from("notice_sparks")
          .select("notice_id")
          .eq("notice_id", id)
          .eq("profile_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user && !isOwner
      ? supabase
          .from("notice_inquiries")
          .select(
            "id,notice_id,applicant_id,role,work_mode,attached_film_ids,note,status,created_at,updated_at",
          )
          .eq("notice_id", id)
          .eq("applicant_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase
          .from("films")
          .select("id,title,poster_key,duration_seconds,genres")
          .eq("owner_id", user.id)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
    isOwner
      ? supabase
          .from("notice_inquiries")
          .select(
            "id,notice_id,applicant_id,role,work_mode,attached_film_ids,note,status,created_at,updated_at",
          )
          .eq("notice_id", id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    user
      ? supabase
          .from("project_rooms")
          .select("id")
          .eq("notice_id", id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const commentList = rawComments ?? [];
  const inquiryList = ownerInquiriesRows.data ?? [];
  const myInquiryRaw = myInquiryRow.data ?? null;

  const profileIds = [
    notice.owner_id,
    ...commentList.map((c) => c.author_id),
    ...inquiryList.map((i) => i.applicant_id),
  ];

  const allAttachedFilmIds = Array.from(
    new Set([
      ...inquiryList.flatMap((i) => i.attached_film_ids ?? []),
      ...(myInquiryRaw?.attached_film_ids ?? []),
    ]),
  );

  const [profilesMap, attachedFilmsResult] = await Promise.all([
    loadProfiles(supabase, profileIds),
    allAttachedFilmIds.length > 0
      ? supabase
          .from("films")
          .select("id,title,poster_key,duration_seconds,genres")
          .in("id", allAttachedFilmIds)
      : Promise.resolve({ data: [] }),
  ]);

  const attachedFilmsMap = new Map<string, DetailFilmSummary>();
  for (const f of attachedFilmsResult.data ?? []) {
    attachedFilmsMap.set(f.id, f);
  }
  for (const f of viewerFilmsRows.data ?? []) {
    attachedFilmsMap.set(f.id, f);
  }

  const comments: DetailComment[] = commentList.map((c) => ({
    ...c,
    author: profilesMap.get(c.author_id) ?? null,
  }));

  const inquiries: DetailInquiry[] = inquiryList.map((inq) => ({
    ...inq,
    applicant: profilesMap.get(inq.applicant_id) ?? null,
    attachedFilms: (inq.attached_film_ids ?? [])
      .map((fid) => attachedFilmsMap.get(fid))
      .filter((f): f is DetailFilmSummary => Boolean(f)),
  }));

  const myInquiry: DetailInquiry | null = myInquiryRaw
    ? {
        ...myInquiryRaw,
        applicant:
          user && profile
            ? {
                id: user.id,
                full_name: profile.full_name,
                handle: profile.handle,
                roles: profile.roles,
                location_city: profile.location_city,
                profile_pic_key: profile.profile_pic_key,
              }
            : null,
        attachedFilms: (myInquiryRaw.attached_film_ids ?? [])
          .map((fid) => attachedFilmsMap.get(fid))
          .filter((f): f is DetailFilmSummary => Boolean(f)),
      }
    : null;

  return (
    <NoticeDetailClient
      viewer={
        user && profile
          ? {
              id: user.id,
              full_name: profile.full_name,
              handle: profile.handle,
              roles: profile.roles,
              location_city: profile.location_city,
              profile_pic_key: profile.profile_pic_key,
            }
          : null
      }
      initialNotice={{
        ...notice,
        owner: profilesMap.get(notice.owner_id) ?? null,
      }}
      initialSparked={Boolean(sparkRow.data)}
      initialComments={comments}
      initialMyInquiry={myInquiry}
      initialInquiries={inquiries}
      viewerFilms={viewerFilmsRows.data ?? []}
      initialRoomId={existingRoomRow.data?.id ?? null}
    />
  );
}
