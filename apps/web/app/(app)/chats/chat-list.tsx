"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  chatMessagePreview,
  formatChatListTime,
  openCollaboratorConversation,
} from "@repo/shared";
import { IconClose, IconPlus, IconSearch } from "../../../components/icons";
import { Avatar } from "../../../components/media";
import { browserApi } from "../../../lib/client-api";
import { personRole } from "../../../lib/roles";
import type { ChatRow } from "./data";
import styles from "./chats.module.css";

type CreatorSearchItem = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
  roles: string[];
  location_city: string | null;
};

export function ChatList({
  chats: initialChats,
  me,
}: {
  chats: ChatRow[] | null;
  me: string;
}) {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const [chats, setChats] = useState<ChatRow[] | null>(initialChats);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set());

  // New conversation modal
  const [newOpen, setNewOpen] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState("");
  const [peopleResults, setPeopleResults] = useState<CreatorSearchItem[]>([]);
  const [peopleBusy, setPeopleBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [newError, setNewError] = useState("");

  // Sync server refreshes
  useEffect(() => {
    setChats(initialChats);
  }, [initialChats]);

  // Clear unread locally when navigating into a conversation
  useEffect(() => {
    if (!params.id) return;
    setChats((prev) =>
      prev
        ? prev.map((c) =>
            c.id === params.id ? { ...c, unread: false, unreadCount: 0 } : c,
          )
        : prev,
    );
  }, [params.id]);

  // Listen for local thread send/read events + Realtime updates + global presence
  useEffect(() => {
    const supabase = browserApi().supabase;

    const onLocalActivity = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          conversationId: string;
          body?: string;
          createdAt?: string;
          fromMe?: boolean;
          attachmentId?: string | null;
          filmId?: string | null;
          deleted?: boolean;
          markRead?: boolean;
        }>
      ).detail;
      if (!detail) return;
      setChats((prev) => {
        if (!prev) return prev;
        const next = prev.map((c) => {
          if (c.id !== detail.conversationId) return c;
          if (detail.markRead) {
            return { ...c, unread: false, unreadCount: 0 };
          }
          return {
            ...c,
            lastBody: detail.body ?? c.lastBody,
            lastAt: detail.createdAt ?? c.lastAt,
            lastFromMe: detail.fromMe ?? c.lastFromMe,
            lastAttachmentId:
              detail.attachmentId !== undefined
                ? detail.attachmentId
                : c.lastAttachmentId,
            lastFilmId:
              detail.filmId !== undefined ? detail.filmId : c.lastFilmId,
            lastDeleted: detail.deleted ?? c.lastDeleted,
          };
        });
        return next.sort((a, b) =>
          (b.lastAt ?? "").localeCompare(a.lastAt ?? ""),
        );
      });
    };

    window.addEventListener("arcenray:chat-activity", onLocalActivity);

    const msgChannel = supabase
      .channel(`chat-list:${me}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as {
            conversation_id: string;
            sender_id: string;
            body: string;
            created_at: string;
            attachment_id?: string | null;
            film_id?: string | null;
            deleted_at?: string | null;
          };
          setChats((prev) => {
            if (!prev) return prev;
            const exists = prev.some((c) => c.id === row.conversation_id);
            if (!exists) {
              router.refresh();
              return prev;
            }
            const isCurrent = params.id === row.conversation_id;
            const fromMe = row.sender_id === me;
            return prev
              .map((c) => {
                if (c.id !== row.conversation_id) return c;
                const nextCount =
                  fromMe || isCurrent ? 0 : c.unreadCount + 1;
                return {
                  ...c,
                  lastBody: row.body,
                  lastAt: row.created_at,
                  lastFromMe: fromMe,
                  lastAttachmentId: row.attachment_id ?? null,
                  lastFilmId: row.film_id ?? null,
                  lastDeleted: Boolean(row.deleted_at),
                  unread: nextCount > 0,
                  unreadCount: nextCount,
                };
              })
              .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as {
            conversation_id: string;
            body: string;
            created_at: string;
            deleted_at?: string | null;
          };
          setChats((prev) =>
            prev
              ? prev.map((c) => {
                  if (c.id !== row.conversation_id) return c;
                  if (c.lastAt && row.created_at < c.lastAt) return c;
                  return {
                    ...c,
                    lastBody: row.body,
                    lastDeleted: Boolean(row.deleted_at),
                  };
                })
              : prev,
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_participants",
          filter: `user_id=eq.${me}`,
        },
        (payload) => {
          const row = payload.new as {
            conversation_id: string;
            last_read_at: string;
          };
          setChats((prev) =>
            prev
              ? prev.map((c) =>
                  c.id === row.conversation_id &&
                  (!c.lastAt || row.last_read_at >= c.lastAt)
                    ? { ...c, unread: false, unreadCount: 0 }
                    : c,
                )
              : prev,
          );
        },
      )
      .subscribe();

    const presenceChannel = supabase
      .channel("presence:arcenray-chat", {
        config: { presence: { key: me } },
      })
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState();
        setOnlineIds(new Set(Object.keys(state)));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void presenceChannel.track({ online_at: new Date().toISOString() });
        }
      });

    return () => {
      window.removeEventListener("arcenray:chat-activity", onLocalActivity);
      void supabase.removeChannel(msgChannel);
      void supabase.removeChannel(presenceChannel);
    };
  }, [me, params.id, router]);

  // Search people for New Chat modal
  useEffect(() => {
    if (!newOpen) return;
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setPeopleBusy(true);
        setNewError("");
        try {
          const api = browserApi();
          const trimmed = peopleQuery.trim();
          if (trimmed) {
            const search = await api.search({
              query: trimmed,
              kind: "profile",
              limit: 12,
            });
            if (!active) return;
            const ids = (search.data?.results ?? [])
              .map((r) => r.id)
              .filter((id) => id !== me);
            if (!ids.length) {
              setPeopleResults([]);
              setPeopleBusy(false);
              return;
            }
            const { data, error } = await api.supabase
              .from("profiles")
              .select("id,full_name,handle,profile_pic_key,roles,location_city")
              .in("id", ids)
              .eq("onboarding_completed", true);
            if (!active) return;
            if (error) throw error;
            setPeopleResults(data ?? []);
          } else {
            const { data, error } = await api.supabase
              .from("profiles")
              .select("id,full_name,handle,profile_pic_key,roles,location_city")
              .neq("id", me)
              .eq("onboarding_completed", true)
              .order("created_at", { ascending: false })
              .limit(12);
            if (!active) return;
            if (error) throw error;
            setPeopleResults(data ?? []);
          }
        } catch {
          if (active) setNewError("Couldn’t load creators right now.");
        } finally {
          if (active) setPeopleBusy(false);
        }
      })();
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [newOpen, peopleQuery, me]);

  async function startChatWith(userId: string) {
    if (openingId) return;
    setOpeningId(userId);
    setNewError("");
    try {
      const result = await openCollaboratorConversation(browserApi(), userId);
      if (result.status === "opened") {
        setNewOpen(false);
        router.push(`/chats/${result.conversationId}`);
        router.refresh();
      } else {
        setNewError("Sign in to start a conversation.");
      }
    } catch {
      setNewError("Couldn’t open conversation with this person.");
    } finally {
      setOpeningId(null);
    }
  }

  const totalUnread = useMemo(
    () =>
      (chats ?? []).reduce(
        (sum, c) => sum + (params.id === c.id ? 0 : c.unreadCount),
        0,
      ),
    [chats, params.id],
  );

  const q = filter.trim().toLowerCase();
  const rows = (chats ?? []).filter((c) => {
    if (tab === "unread" && (!c.unread || params.id === c.id)) return false;
    if (!q) return true;
    return (
      c.other?.full_name.toLowerCase().includes(q) ||
      c.other?.handle.toLowerCase().includes(q) ||
      (c.lastBody ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <aside aria-label="Conversations" className={styles.list}>
      <div className={styles.listHead}>
        <div className={styles.listTopBar}>
          <h1 className={styles.listTitle}>Chats</h1>
          <button
            type="button"
            className={styles.newChatBtn}
            onClick={() => setNewOpen(true)}
            aria-label="New conversation"
            title="New conversation"
          >
            <IconPlus size={18} />
          </button>
        </div>

        <label className={styles.filter}>
          <IconSearch size={18} />
          <span className="visually-hidden">Search chats</span>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search people or messages"
          />
        </label>

        <div className={styles.filterTabs} role="tablist" aria-label="Filter conversations">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            className="pill"
            onClick={() => setTab("all")}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "unread"}
            className="pill"
            onClick={() => setTab("unread")}
          >
            Unread{totalUnread > 0 ? ` (${totalUnread > 99 ? "99+" : totalUnread})` : ""}
          </button>
        </div>
      </div>

      <div className={styles.rows}>
        {chats === null ? (
          <div className="state-panel" role="alert">
            <h2>Chats didn&apos;t load.</h2>
            <p>Check your connection and reload.</p>
          </div>
        ) : chats.length === 0 ? (
          <div className={`state-panel ${styles.emptyList}`}>
            <h2>No conversations yet</h2>
            <p>
              Start a conversation with a filmmaker, composer, or crew member.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setNewOpen(true)}
            >
              Start a chat
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className={styles.noMatch}>
            {tab === "unread" && !q
              ? "You’re all caught up."
              : `No conversations match “${filter}”.`}
          </p>
        ) : (
          rows.map((c) => {
            const name = c.other?.full_name ?? "Someone on arcenray";
            const current = params.id === c.id;
            const showUnread = c.unread && !current;
            const online = c.other ? onlineIds.has(c.other.id) : false;
            const preview = c.lastAt
              ? chatMessagePreview(
                  {
                    body: c.lastBody ?? "",
                    sender_id: c.lastFromMe ? me : (c.other?.id ?? ""),
                    attachment_id: c.lastAttachmentId,
                    film_id: c.lastFilmId,
                    deleted_at: c.lastDeleted ? c.lastAt : null,
                  },
                  me,
                )
              : "Say hello";

            return (
              <Link
                key={c.id}
                href={`/chats/${c.id}`}
                className={styles.row}
                aria-current={current ? "page" : undefined}
                data-unread={showUnread ? "true" : undefined}
              >
                <span className={styles.avatarWrap}>
                  <Avatar
                    picKey={c.other?.profile_pic_key}
                    name={name}
                    size={48}
                  />
                  {online ? (
                    <span className={styles.onlineDot} title="Online" />
                  ) : null}
                </span>
                <span className={styles.rowBody}>
                  <span className={styles.rowTop}>
                    <span className={styles.rowName}>{name}</span>
                    <span className={styles.rowTime}>
                      {formatChatListTime(c.lastAt)}
                    </span>
                  </span>
                  <span className={styles.rowBottom}>
                    <span className={styles.preview}>{preview}</span>
                    {showUnread ? (
                      <span className={styles.unreadBadge}>
                        {c.unreadCount > 9 ? "9+" : c.unreadCount}
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>
            );
          })
        )}
      </div>

      {newOpen ? (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="New conversation"
          onClick={() => setNewOpen(false)}
        >
          <div
            className={styles.modalCard}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2>New conversation</h2>
              <button
                type="button"
                className={styles.iconCircle}
                onClick={() => setNewOpen(false)}
                aria-label="Close"
              >
                <IconClose size={16} />
              </button>
            </div>
            <div className={styles.modalSearchWrap}>
              <label className={styles.filter}>
                <IconSearch size={16} />
                <span className="visually-hidden">Find a creator</span>
                <input
                  type="search"
                  autoFocus
                  value={peopleQuery}
                  onChange={(e) => setPeopleQuery(e.target.value)}
                  placeholder="Search by name, role, or city"
                />
              </label>
            </div>
            {newError ? (
              <p className="field-error" role="alert" style={{ padding: "0 18px" }}>
                {newError}
              </p>
            ) : null}
            <div className={styles.modalList}>
              {peopleBusy ? (
                <p className={styles.modalEmpty}>Searching creators…</p>
              ) : peopleResults.length === 0 ? (
                <p className={styles.modalEmpty}>No creators found.</p>
              ) : (
                peopleResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={openingId === p.id}
                    className={styles.modalPerson}
                    onClick={() => void startChatWith(p.id)}
                  >
                    <Avatar
                      picKey={p.profile_pic_key}
                      name={p.full_name}
                      size={42}
                    />
                    <span className={styles.modalPersonInfo}>
                      <span className={styles.modalPersonName}>
                        {p.full_name || `@${p.handle}`}
                      </span>
                      <span className={styles.modalPersonMeta}>
                        {[
                          p.roles.map(personRole).filter(Boolean)[0],
                          p.location_city,
                        ]
                          .filter(Boolean)
                          .join(" · ") || `@${p.handle}`}
                      </span>
                    </span>
                    <span className={styles.modalAction}>
                      {openingId === p.id ? "Opening…" : "Chat"}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
