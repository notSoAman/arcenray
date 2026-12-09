import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ChatReactionRow } from "@repo/shared";
import { FILM_COLUMNS, loadProfiles } from "../../../../lib/feed";
import { getViewer } from "../../../../lib/session";
import { Thread, type ThreadFilm, type ThreadMessage } from "./thread";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await getViewer();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/chats/${id}`)}`);
  if (!uuid.test(id)) notFound();

  // Membership is enforced by RLS: a non-member sees no participants.
  const { data: participants } = await supabase
    .from("conversation_participants")
    .select("user_id,last_read_at")
    .eq("conversation_id", id);
  if (!participants?.some((p) => p.user_id === user.id)) notFound();
  const peer = participants.find((p) => p.user_id !== user.id) ?? null;
  const otherId = peer?.user_id ?? null;

  const [profiles, messages] = await Promise.all([
    loadProfiles(supabase, otherId ? [otherId] : []),
    supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(51),
  ]);

  const rows: ThreadMessage[] = (messages.data ?? []).slice(0, 50).reverse();
  const loadedIds = new Set(rows.map((r) => r.id));

  // Resolve reply targets that might be older than the initial 50 window
  const missingReplyIds = [
    ...new Set(
      rows
        .map((r) => r.reply_to_id)
        .filter((rid): rid is string => Boolean(rid) && !loadedIds.has(rid!)),
    ),
  ];

  const filmIds = [
    ...new Set(
      rows.map((m) => m.film_id).filter((f): f is string => Boolean(f)),
    ),
  ];

  const [filmsRes, replyTargetsRes, reactionsRes] = await Promise.all([
    filmIds.length
      ? supabase.from("films").select(FILM_COLUMNS).in("id", filmIds)
      : Promise.resolve({ data: [] }),
    missingReplyIds.length
      ? supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", id)
          .in("id", missingReplyIds)
      : Promise.resolve({ data: [] }),
    rows.length
      ? supabase
          .from("message_reactions")
          .select("*")
          .in(
            "message_id",
            rows.map((r) => r.id),
          )
      : Promise.resolve({ data: [], error: null }),
  ]);

  const filmMap: Record<string, ThreadFilm> = {};
  for (const f of filmsRes.data ?? []) {
    filmMap[f.id] = {
      id: f.id,
      title: f.title,
      poster_key: f.poster_key,
      duration_seconds: f.duration_seconds,
      genres: f.genres,
    };
  }

  const replyMap: Record<string, ThreadMessage> = {};
  for (const t of (replyTargetsRes.data ?? []) as ThreadMessage[]) {
    replyMap[t.id] = t;
  }

  const initialReactions: ChatReactionRow[] =
    "error" in reactionsRes && reactionsRes.error
      ? []
      : ((reactionsRes.data ?? []) as ChatReactionRow[]);

  return (
    <Thread
      key={id}
      conversationId={id}
      me={user.id}
      other={otherId ? (profiles.get(otherId) ?? null) : null}
      initialMessages={rows}
      initialHasOlder={(messages.data?.length ?? 0) > 50}
      initialPeerLastReadAt={peer?.last_read_at ?? null}
      initialReplyTargets={replyMap}
      initialReactions={initialReactions}
      films={filmMap}
      loadFailed={Boolean(messages.error)}
    />
  );
}
