"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { openCollaboratorConversation, type ShootWeather } from "@repo/shared";
import { noticeInquirySchema, workModes } from "@repo/shared/contracts";
import {
  IconArrowRight,
  IconBack,
  IconChat,
  IconCheck,
  IconClose,
  IconFilm,
  IconSend,
  IconSpark,
} from "../../../../components/icons";
import { Avatar } from "../../../../components/media";
import { browserApi } from "../../../../lib/client-api";
import { formatDuration, type FeedCreator } from "../../../../lib/feed";
import type { BoardNotice } from "../board-client";
import styles from "../board.module.css";

export type DetailFilmSummary = {
  id: string;
  title: string;
  poster_key: string | null;
  duration_seconds: number | null;
  genres: string[];
};

export type DetailComment = {
  id: string;
  notice_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  author: FeedCreator | null;
};

export type DetailInquiry = {
  id: string;
  notice_id: string;
  applicant_id: string;
  role: string;
  work_mode: string;
  attached_film_ids: string[];
  note: string;
  status: string;
  created_at: string;
  updated_at: string;
  applicant: FeedCreator | null;
  attachedFilms: DetailFilmSummary[];
};

const STAGE_LABELS: Record<string, string> = {
  development: "Development",
  pre_production: "Prep",
  casting_crew: "Casting & crew",
  production: "Shooting",
  post: "Editing & sound",
};

const WORK_MODE_LABELS: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  on_set: "On set",
};

const INQUIRY_STATUS_LABELS: Record<string, string> = {
  waiting: "Pending",
  shortlisted: "Saved",
  admitted: "On the crew",
  passed: "Not this time",
};

function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function NoticeDetailClient({
  viewer,
  initialNotice,
  initialSparked,
  initialComments,
  initialMyInquiry,
  initialInquiries,
  viewerFilms,
  initialRoomId,
}: {
  viewer: FeedCreator | null;
  initialNotice: BoardNotice;
  initialSparked: boolean;
  initialComments: DetailComment[];
  initialMyInquiry: DetailInquiry | null;
  initialInquiries: DetailInquiry[];
  viewerFilms: DetailFilmSummary[];
  initialRoomId: string | null;
}) {
  const router = useRouter();
  const isOwner = viewer?.id === initialNotice.owner_id;

  const [notice, setNotice] = useState<BoardNotice>(initialNotice);
  const [sparked, setSparked] = useState(initialSparked);
  const [sparkBusy, setSparkBusy] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(initialRoomId);
  const [statusBusy, setStatusBusy] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [shootWeather, setShootWeather] = useState<ShootWeather | null>(null);

  // Public Q&A state
  const [comments, setComments] = useState<DetailComment[]>(initialComments);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  // Visitor inquiry state
  const [myInquiry, setMyInquiry] = useState<DetailInquiry | null>(
    initialMyInquiry,
  );
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);
  const [inqRole, setInqRole] = useState(
    initialMyInquiry?.role ?? initialNotice.roles_needed[0] ?? "",
  );
  const [inqWorkMode, setInqWorkMode] = useState<(typeof workModes)[number]>(
    (initialMyInquiry?.work_mode as (typeof workModes)[number]) ??
      (initialNotice.work_mode as (typeof workModes)[number]) ??
      "remote",
  );
  const [inqFilmIds, setInqFilmIds] = useState<string[]>(
    initialMyInquiry?.attached_film_ids ?? [],
  );
  const [inqNote, setInqNote] = useState(initialMyInquiry?.note ?? "");
  const [inqBusy, setInqBusy] = useState(false);
  const [inqError, setInqError] = useState("");

  // Owner desk state
  const [inquiries, setInquiries] = useState<DetailInquiry[]>(initialInquiries);
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [msgBusyId, setMsgBusyId] = useState<string | null>(null);
  const [deskError, setDeskError] = useState("");

  const roleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!inquiryModalOpen) return;
    roleInputRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !inqBusy) {
        setInquiryModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inquiryModalOpen, inqBusy]);

  useEffect(() => {
    const city = notice.location_city?.trim();
    if (!city) return;
    let cancelled = false;
    void fetch(`/api/integrations/shoot-weather?city=${encodeURIComponent(city)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { weather?: ShootWeather | null } | null) => {
        if (!cancelled && payload?.weather) {
          setShootWeather(payload.weather);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [notice.location_city]);

  const { topComments, repliesByParent } = useMemo(() => {
    const top: DetailComment[] = [];
    const map = new Map<string, DetailComment[]>();
    for (const c of comments) {
      if (!c.parent_id) {
        top.push(c);
      } else {
        const list = map.get(c.parent_id) ?? [];
        list.push(c);
        map.set(c.parent_id, list);
      }
    }
    return { topComments: top, repliesByParent: map };
  }, [comments]);

  async function handleToggleSpark() {
    if (!viewer) {
      router.push(`/sign-in?next=${encodeURIComponent(`/board/${notice.id}`)}`);
      return;
    }
    if (sparkBusy) return;
    setSparkBusy(true);
    const prevSparked = sparked;
    const prevCount = notice.spark_count;
    setSparked(!prevSparked);
    setNotice((n) => ({
      ...n,
      spark_count: Math.max(0, n.spark_count + (prevSparked ? -1 : 1)),
    }));
    try {
      const { data, error } = await browserApi().board.toggleSpark(notice.id);
      if (error) throw error;
      const payload = data as {
        sparked?: boolean;
        spark_count?: number;
      } | null;
      if (payload && typeof payload.sparked === "boolean") {
        setSparked(payload.sparked);
      }
      if (payload && typeof payload.spark_count === "number") {
        setNotice((n) => ({ ...n, spark_count: payload.spark_count! }));
      }
    } catch {
      setSparked(prevSparked);
      setNotice((n) => ({ ...n, spark_count: prevCount }));
    } finally {
      setSparkBusy(false);
    }
  }

  async function handleToggleNoticeStatus() {
    if (!isOwner || statusBusy) return;
    setStatusBusy(true);
    setDeskError("");
    const nextStatus = notice.status === "open" ? "closed" : "open";
    try {
      const { data, error } = await browserApi().board.update(notice.id, {
        status: nextStatus,
      });
      if (error || !data) throw new Error("Could not update project status.");
      setNotice((prev) => ({ ...prev, status: data.status }));
    } catch (err) {
      setDeskError(
        err instanceof Error
          ? err.message
          : "Could not update project status.",
      );
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleEnsureRoom() {
    if (!isOwner || roomBusy) return;
    setRoomBusy(true);
    setDeskError("");
    try {
      const { data, error } = await browserApi().board.ensureRoom(notice.id);
      if (error || typeof data !== "string") {
        throw new Error("Could not open project room.");
      }
      setRoomId(data);
      router.push(`/rooms/${data}`);
    } catch (err) {
      setDeskError(
        err instanceof Error ? err.message : "Could not open project room.",
      );
    } finally {
      setRoomBusy(false);
    }
  }

  async function handlePostComment(
    e: React.FormEvent,
    parentId: string | null = null,
  ) {
    e.preventDefault();
    if (!viewer) {
      router.push(`/sign-in?next=${encodeURIComponent(`/board/${notice.id}`)}`);
      return;
    }
    const text = (parentId ? replyBody : commentBody).trim();
    if (!text) return;

    if (parentId) {
      if (replyBusy) return;
      setReplyBusy(true);
    } else {
      if (commentBusy) return;
      setCommentBusy(true);
    }
    setCommentError("");

    try {
      const { data, error } = await browserApi().board.comments.create({
        notice_id: notice.id,
        parent_id: parentId,
        body: text,
      });
      if (error || !data) {
        throw new Error(error?.message || "Could not post comment.");
      }
      setComments((prev) => [...prev, { ...data, author: viewer }]);
      if (parentId) {
        setReplyBody("");
        setReplyTargetId(null);
      } else {
        setCommentBody("");
      }
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : "Could not post comment.",
      );
    } finally {
      if (parentId) setReplyBusy(false);
      else setCommentBusy(false);
    }
  }

  function openKnockModal() {
    if (!viewer) {
      router.push(`/sign-in?next=${encodeURIComponent(`/board/${notice.id}`)}`);
      return;
    }
    setInqError("");
    setInquiryModalOpen(true);
  }

  function toggleFilmAttachment(filmId: string) {
    setInqFilmIds((prev) =>
      prev.includes(filmId)
        ? prev.filter((id) => id !== filmId)
        : prev.length < 6
          ? [...prev, filmId]
          : prev,
    );
  }

  async function handleSubmitInquiry(e: React.FormEvent) {
    e.preventDefault();
    if (inqBusy || !viewer || isOwner) return;
    setInqError("");

    const parsed = noticeInquirySchema.safeParse({
      notice_id: notice.id,
      role: inqRole.trim(),
      work_mode: inqWorkMode,
      attached_film_ids: inqFilmIds,
      note: inqNote.trim(),
    });
    if (!parsed.success) {
      setInqError(
        parsed.error.issues[0]?.message ??
          "Add your role and a short introduction note.",
      );
      return;
    }

    setInqBusy(true);
    try {
      const { data, error } = await browserApi().board.inquiries.submit(
        parsed.data,
      );
      if (error || !data) {
        throw new Error(
          error?.message || "Could not send your intro right now.",
        );
      }
      const attachedFilms = viewerFilms.filter((f) =>
        parsed.data.attached_film_ids.includes(f.id),
      );
      setMyInquiry({
        id: data,
        notice_id: notice.id,
        applicant_id: viewer.id,
        role: parsed.data.role,
        work_mode: parsed.data.work_mode,
        attached_film_ids: parsed.data.attached_film_ids,
        note: parsed.data.note,
        status: myInquiry?.status ?? "waiting",
        created_at: myInquiry?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
        applicant: viewer,
        attachedFilms,
      });
      setInquiryModalOpen(false);
      router.refresh();
    } catch (err) {
      setInqError(
        err instanceof Error
          ? err.message
          : "Could not send your intro right now.",
      );
    } finally {
      setInqBusy(false);
    }
  }

  async function handleReviewInquiry(
    inquiryId: string,
    decision: "shortlisted" | "admitted" | "passed",
  ) {
    if (!isOwner || reviewBusyId) return;
    setReviewBusyId(inquiryId);
    setDeskError("");

    try {
      const res = await browserApi().board.inquiries.review(
        inquiryId,
        decision,
      );
      if (res.error) {
        throw new Error(res.error.message || "Could not update request.");
      }
      const payload = res.data as {
        status?: string;
        room_id?: string | null;
      } | null;
      const nextRoomId =
        typeof payload?.room_id === "string" ? payload.room_id : null;
      if (nextRoomId) {
        setRoomId(nextRoomId);
      }
      setInquiries((prev) =>
        prev.map((inq) =>
          inq.id === inquiryId ? { ...inq, status: decision } : inq,
        ),
      );
      router.refresh();
    } catch (err) {
      setDeskError(
        err instanceof Error ? err.message : "Could not update request.",
      );
    } finally {
      setReviewBusyId(null);
    }
  }

  async function handleMessageApplicant(applicantId: string, inquiryId: string) {
    if (msgBusyId) return;
    setMsgBusyId(inquiryId);
    setDeskError("");
    try {
      const res = await openCollaboratorConversation(
        browserApi(),
        applicantId,
      );
      if (res.status === "sign-in") {
        router.push(
          `/sign-in?next=${encodeURIComponent(`/board/${notice.id}`)}`,
        );
        return;
      }
      router.push(`/chats/${res.conversationId}`);
    } catch (err) {
      setDeskError(
        err instanceof Error
          ? err.message
          : "Could not open conversation right now.",
      );
    } finally {
      setMsgBusyId(null);
    }
  }

  const activeSide = isOwner ? "desk" : "visitor";

  return (
    <main className="app-main">
      <div className={styles.breadcrumbBar}>
        <Link href="/board" className={styles.backLink}>
          <IconBack size={16} />
          <span>Projects</span>
        </Link>
      </div>

      <div className={styles.detailGrid}>
        {/* Left: Pitch Card + Public Q&A */}
        <div className={styles.mainCol}>
          <article className={styles.pitchCard}>
            <div className={`${styles.pitchBanner} spectrum-strip`}>
              <span className={styles.pitchBannerShade} aria-hidden="true" />
            </div>

            <div className={styles.pitchBody}>
              <ul className={styles.chipRow}>
                <li className={styles.chipNeutral}>
                  {STAGE_LABELS[notice.stage] ?? notice.stage}
                </li>
                <li className={styles.chipNeutral}>
                  {WORK_MODE_LABELS[notice.work_mode] ?? notice.work_mode}
                </li>
                {notice.location_city ? (
                  <li className={styles.chipNeutral}>{notice.location_city}</li>
                ) : null}
                <li
                  className={
                    notice.status === "open"
                      ? styles.chipFilled
                      : styles.chipNeutral
                  }
                >
                  {notice.status === "open" ? "Open" : "Closed"}
                </li>
              </ul>

              <h1 className={styles.pitchTitle}>{notice.title}</h1>
              <p className={styles.pitchLogline}>{notice.logline}</p>

              {notice.owner ? (
                <Link
                  href={`/u/${notice.owner.handle}`}
                  className={styles.ownerLink}
                >
                  <Avatar
                    picKey={notice.owner.profile_pic_key}
                    name={notice.owner.full_name || notice.owner.handle}
                    size={40}
                  />
                  <span className={styles.ownerText}>
                    <span className={styles.ownerName}>
                      {notice.owner.full_name || `@${notice.owner.handle}`}
                    </span>
                    <span className={styles.ownerSub}>
                      @{notice.owner.handle} · Posted{" "}
                      {formatDateTime(notice.created_at)}
                    </span>
                  </span>
                </Link>
              ) : null}

              {notice.synopsis.trim() ? (
                <p className={styles.pitchSynopsis}>{notice.synopsis}</p>
              ) : null}

              {shootWeather ? (
                <div className={styles.inkPane}>
                  <span className="kicker">
                    Location light · {shootWeather.city}
                  </span>
                  <p className={styles.ownerSub} style={{ marginTop: 4 }}>
                    {shootWeather.condition}, {shootWeather.tempMinC}°–
                    {shootWeather.tempMaxC}°C · Morning golden hour{" "}
                    {shootWeather.morningGoldenHour} · Evening{" "}
                    {shootWeather.eveningGoldenHour}
                  </p>
                </div>
              ) : null}

              {notice.roles_needed.length > 0 ||
              notice.roles_filled.length > 0 ? (
                <div className={styles.mainCol} style={{ gap: 10 }}>
                  <h2 className={styles.sectionSubhead}>Crew &amp; roles</h2>
                  <ul className={styles.chipRow}>
                    {notice.roles_needed.map((role) => (
                      <li key={`need-${role}`} className={styles.chipOpen}>
                        Seeking: {role}
                      </li>
                    ))}
                    {notice.roles_filled.map((role) => (
                      <li key={`fill-${role}`} className={styles.chipFilled}>
                        Filled: {role}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {notice.teaser_script.trim() ? (
                <div className={styles.mainCol} style={{ gap: 10 }}>
                  <h2 className={styles.sectionSubhead}>
                    Sample scene or lyrics
                  </h2>
                  <div className={styles.inkPane}>
                    <pre className={styles.scriptExcerpt}>
                      {notice.teaser_script}
                    </pre>
                  </div>
                </div>
              ) : null}

              <div className={styles.cardFooter}>
                <button
                  type="button"
                  className={styles.sparkBtn}
                  aria-pressed={sparked}
                  disabled={sparkBusy}
                  onClick={() => void handleToggleSpark()}
                >
                  <IconSpark size={16} filled={sparked} />
                  <span>
                    {notice.spark_count}{" "}
                    {notice.spark_count === 1 ? "spark" : "sparks"}
                  </span>
                </button>

                {isOwner ? (
                  <div className={styles.dossierActions}>
                    <button
                      type="button"
                      className={`btn btn-ghost ${styles.btnCompact}`}
                      disabled={statusBusy}
                      onClick={() => void handleToggleNoticeStatus()}
                    >
                      {statusBusy
                        ? "Updating..."
                        : notice.status === "open"
                          ? "Close project"
                          : "Reopen project"}
                    </button>
                    {roomId ? (
                      <Link
                        href={`/rooms/${roomId}`}
                        className={`btn btn-primary ${styles.btnCompact}`}
                      >
                        <span>Open project room</span>
                        <IconArrowRight size={15} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className={`btn btn-primary ${styles.btnCompact}`}
                        disabled={roomBusy}
                        onClick={() => void handleEnsureRoom()}
                      >
                        {roomBusy ? "Opening..." : "Open project room"}
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </article>

          {/* Public Questions */}
          <section className={styles.qaCard} aria-labelledby="qa-heading">
            <div className={styles.cardTop}>
              <div>
                <span className="kicker">Open thread</span>
                <h2 id="qa-heading" className="section-title">
                  Questions
                </h2>
              </div>
              <span className={styles.streamMeta}>
                {comments.length}{" "}
                {comments.length === 1 ? "note" : "notes"}
              </span>
            </div>

            {viewer ? (
              <form
                className={styles.qaForm}
                onSubmit={(e) => void handlePostComment(e, null)}
              >
                <label htmlFor="qa-input" className="visually-hidden">
                  Ask a public question about this project
                </label>
                <textarea
                  id="qa-input"
                  className="input"
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Ask about dates, gear, music, or the idea..."
                  maxLength={2000}
                />
                {commentError ? (
                  <p className="notice notice-error" role="alert">
                    {commentError}
                  </p>
                ) : null}
                <div className={styles.cardFooter}>
                  <span className={styles.ownerSub}>
                    Visible to anyone reading this project.
                  </span>
                  <button
                    type="submit"
                    className={`btn btn-primary ${styles.btnCompact}`}
                    disabled={commentBusy || !commentBody.trim()}
                  >
                    <IconSend size={15} />
                    <span>{commentBusy ? "Posting..." : "Post question"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className={styles.inkPane}>
                <p className={styles.ownerSub}>
                  Sign in to ask a question about this project.
                </p>
                <Link
                  href={`/sign-in?next=${encodeURIComponent(`/board/${notice.id}`)}`}
                  className={`btn btn-ghost ${styles.btnCompact}`}
                  style={{ marginTop: 10 }}
                >
                  Sign in to comment
                </Link>
              </div>
            )}

            {topComments.length > 0 ? (
              <div className={styles.qaList}>
                {topComments.map((comment) => {
                  const replies = repliesByParent.get(comment.id) ?? [];
                  return (
                    <div key={comment.id} className={styles.commentCard}>
                      <div className={styles.commentHead}>
                        {comment.author ? (
                          <Link
                            href={`/u/${comment.author.handle}`}
                            className={styles.ownerLink}
                          >
                            <Avatar
                              picKey={comment.author.profile_pic_key}
                              name={
                                comment.author.full_name ||
                                comment.author.handle
                              }
                              size={28}
                            />
                            <span className={styles.ownerName}>
                              {comment.author.full_name ||
                                `@${comment.author.handle}`}
                            </span>
                            {comment.author_id === notice.owner_id ? (
                              <span className={styles.chipNeutral}>Creator</span>
                            ) : null}
                          </Link>
                        ) : (
                          <span className={styles.ownerName}>Collaborator</span>
                        )}
                        <span className={styles.ownerSub}>
                          {formatDateTime(comment.created_at)}
                        </span>
                      </div>

                      <p className={styles.commentBody}>{comment.body}</p>

                      {viewer ? (
                        <button
                          type="button"
                          className={styles.replyBtn}
                          onClick={() => {
                            setReplyTargetId((prev) =>
                              prev === comment.id ? null : comment.id,
                            );
                            setReplyBody("");
                          }}
                        >
                          {replyTargetId === comment.id ? "Cancel" : "Reply"}
                        </button>
                      ) : null}

                      {replyTargetId === comment.id ? (
                        <form
                          className={styles.qaForm}
                          onSubmit={(e) => void handlePostComment(e, comment.id)}
                        >
                          <textarea
                            className="input"
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder="Write a reply..."
                            maxLength={2000}
                          />
                          <div className={styles.dossierActions}>
                            <button
                              type="submit"
                              className={`btn btn-primary ${styles.btnCompact}`}
                              disabled={replyBusy || !replyBody.trim()}
                            >
                              {replyBusy ? "Sending..." : "Post reply"}
                            </button>
                          </div>
                        </form>
                      ) : null}

                      {replies.length > 0 ? (
                        <div className={styles.replyList}>
                          {replies.map((reply) => (
                            <div key={reply.id} className={styles.mainCol} style={{ gap: 4 }}>
                              <div className={styles.commentHead}>
                                {reply.author ? (
                                  <Link
                                    href={`/u/${reply.author.handle}`}
                                    className={styles.ownerLink}
                                  >
                                    <Avatar
                                      picKey={reply.author.profile_pic_key}
                                      name={
                                        reply.author.full_name ||
                                        reply.author.handle
                                      }
                                      size={24}
                                    />
                                    <span className={styles.ownerName}>
                                      {reply.author.full_name ||
                                        `@${reply.author.handle}`}
                                    </span>
                                    {reply.author_id === notice.owner_id ? (
                                      <span className={styles.chipNeutral}>
                                        Creator
                                      </span>
                                    ) : null}
                                  </Link>
                                ) : null}
                                <span className={styles.ownerSub}>
                                  {formatDateTime(reply.created_at)}
                                </span>
                              </div>
                              <p className={styles.commentBody}>{reply.body}</p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.ownerSub}>
                No questions yet. Start the thread if you want to clarify
                anything before asking to join.
              </p>
            )}
          </section>
        </div>

        {/* Right: Visitor Join Callout OR Creator People Interested */}
        <aside className={styles.rail} aria-label="Join this project">
          {activeSide === "visitor" ? (
            <section className={styles.plumCallout}>
              <span className="kicker">Join this project</span>
              {myInquiry ? (
                <>
                  <h2 className="section-title">Intro sent</h2>
                  <div className={styles.inkPane}>
                    <div className={styles.mainCol} style={{ gap: 10 }}>
                      <div className={styles.cardTop}>
                        <span
                          className={
                            myInquiry.status === "admitted"
                              ? styles.chipFilled
                              : myInquiry.status === "shortlisted"
                                ? styles.chipOpen
                                : styles.chipNeutral
                          }
                        >
                          {INQUIRY_STATUS_LABELS[myInquiry.status] ??
                            myInquiry.status}
                        </span>
                        <span className={styles.ownerSub}>
                          {WORK_MODE_LABELS[myInquiry.work_mode] ??
                            myInquiry.work_mode}
                        </span>
                      </div>
                      <p className={styles.ownerName}>Role: {myInquiry.role}</p>
                      <p className={styles.commentBody}>{myInquiry.note}</p>

                      {myInquiry.attachedFilms.length > 0 ? (
                        <div className={styles.filmAttachList}>
                          {myInquiry.attachedFilms.map((film) => (
                            <Link
                              key={film.id}
                              href={`/films/${film.id}`}
                              className={styles.filmAttachItem}
                            >
                              <span>{film.title}</span>
                              <span className={styles.ownerSub}>
                                {formatDuration(film.duration_seconds) ?? "Film"}
                              </span>
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {myInquiry.status === "admitted" && roomId ? (
                    <Link href={`/rooms/${roomId}`} className="btn btn-primary">
                      <span>Open project room</span>
                      <IconArrowRight size={17} />
                    </Link>
                  ) : myInquiry.status === "waiting" ||
                    myInquiry.status === "shortlisted" ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={openKnockModal}
                    >
                      Edit intro
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <h2 className="section-title">Ask to join</h2>
                  <p className={styles.cardLogline}>
                    Say hello to the creator, pick how you&apos;d like to help,
                    and optionally share up to 6 films from your profile.
                  </p>
                  {notice.status !== "open" ? (
                    <p className={styles.ownerSub}>
                      This project is currently closed to new requests.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={openKnockModal}
                    >
                      <IconSend size={17} />
                      <span>Ask to join</span>
                    </button>
                  )}
                </>
              )}
            </section>
          ) : (
            <section className={styles.deskPanel}>
              <div className={styles.cardTop}>
                <div>
                  <span className="kicker page-kicker">Creator only</span>
                  <h2 className="section-title">People interested</h2>
                </div>
                <span className={styles.chipNeutral}>
                  {inquiries.length}{" "}
                  {inquiries.length === 1 ? "person" : "people"}
                </span>
              </div>

              <p className={styles.ownerSub}>
                Private intros from creatives who want to join. Adding someone
                brings them into your project room.
              </p>

              {roomId ? (
                <Link href={`/rooms/${roomId}`} className="btn btn-primary">
                  <span>Open project room</span>
                  <IconArrowRight size={17} />
                </Link>
              ) : null}

              {deskError ? (
                <p className="notice notice-error" role="alert">
                  {deskError}
                </p>
              ) : null}

              {inquiries.length === 0 ? (
                <div className={styles.inkPane}>
                  <p className={styles.ownerSub}>
                    No one has reached out yet. When creatives ask to join,
                    their intros and films will appear here privately.
                  </p>
                </div>
              ) : (
                <div className={styles.dossierList}>
                  {inquiries.map((inq) => {
                    const busy = reviewBusyId === inq.id;
                    const msgBusy = msgBusyId === inq.id;
                    return (
                      <article key={inq.id} className={styles.dossierCard}>
                        <div className={styles.cardTop}>
                          {inq.applicant ? (
                            <Link
                              href={`/u/${inq.applicant.handle}`}
                              className={styles.ownerLink}
                            >
                              <Avatar
                                picKey={inq.applicant.profile_pic_key}
                                name={
                                  inq.applicant.full_name ||
                                  inq.applicant.handle
                                }
                                size={36}
                              />
                              <span className={styles.ownerText}>
                                <span className={styles.ownerName}>
                                  {inq.applicant.full_name ||
                                    `@${inq.applicant.handle}`}
                                </span>
                                <span className={styles.ownerSub}>
                                  @{inq.applicant.handle}
                                  {inq.applicant.location_city
                                    ? ` · ${inq.applicant.location_city}`
                                    : ""}
                                </span>
                              </span>
                            </Link>
                          ) : (
                            <span className={styles.ownerName}>Creative</span>
                          )}

                          <span
                            className={
                              inq.status === "admitted"
                                ? styles.chipFilled
                                : inq.status === "shortlisted"
                                  ? styles.chipOpen
                                  : styles.chipNeutral
                            }
                          >
                            {INQUIRY_STATUS_LABELS[inq.status] ?? inq.status}
                          </span>
                        </div>

                        <ul className={styles.chipRow}>
                          <li className={styles.chipOpen}>{inq.role}</li>
                          <li className={styles.chipNeutral}>
                            {WORK_MODE_LABELS[inq.work_mode] ?? inq.work_mode}
                          </li>
                        </ul>

                        <p className={styles.commentBody}>{inq.note}</p>

                        {inq.attachedFilms.length > 0 ? (
                          <div className={styles.filmAttachList}>
                            {inq.attachedFilms.map((film) => (
                              <Link
                                key={film.id}
                                href={`/films/${film.id}`}
                                className={styles.filmAttachItem}
                              >
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 7,
                                  }}
                                >
                                  <IconFilm size={14} />
                                  <span>{film.title}</span>
                                </span>
                                <span className={styles.ownerSub}>
                                  {formatDuration(film.duration_seconds) ??
                                    "Watch"}
                                </span>
                              </Link>
                            ))}
                          </div>
                        ) : null}

                        <div className={styles.dossierActions}>
                          {inq.status === "admitted" && roomId ? (
                            <Link
                              href={`/rooms/${roomId}`}
                              className={`btn btn-primary ${styles.btnCompact}`}
                            >
                              <span>Open room</span>
                              <IconArrowRight size={14} />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              className={`btn btn-primary ${styles.btnCompact}`}
                              disabled={busy}
                              onClick={() =>
                                void handleReviewInquiry(inq.id, "admitted")
                              }
                            >
                              <IconCheck size={14} />
                              <span>
                                {busy ? "Adding..." : "Add to crew"}
                              </span>
                            </button>
                          )}

                          {inq.status !== "admitted" ? (
                            <button
                              type="button"
                              className={`btn btn-ghost ${styles.btnCompact}`}
                              disabled={busy || inq.status === "passed"}
                              onClick={() =>
                                void handleReviewInquiry(inq.id, "passed")
                              }
                            >
                              Not now
                            </button>
                          ) : null}

                          <button
                            type="button"
                            className={`btn btn-ghost ${styles.btnCompact}`}
                            disabled={msgBusy}
                            onClick={() =>
                              void handleMessageApplicant(
                                inq.applicant_id,
                                inq.id,
                              )
                            }
                          >
                            <IconChat size={14} />
                            <span>{msgBusy ? "Opening..." : "Message"}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </aside>
      </div>

      {/* Ask to join modal */}
      {inquiryModalOpen ? (
        <div
          className={styles.modalBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget && !inqBusy) {
              setInquiryModalOpen(false);
            }
          }}
        >
          <div
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="knock-desk-title"
          >
            <div className={styles.modalHead}>
              <div className={styles.intro}>
                <span className="kicker page-kicker">Join the crew</span>
                <h2 id="knock-desk-title" className="section-title">
                  Ask to join
                </h2>
              </div>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close modal"
                disabled={inqBusy}
                onClick={() => setInquiryModalOpen(false)}
              >
                <IconClose size={18} />
              </button>
            </div>

            <form className={styles.qaForm} onSubmit={handleSubmitInquiry}>
              <div className="field">
                <label htmlFor="inq-role" className="field-label">
                  How would you like to help?
                </label>
                {notice.roles_needed.length > 0 ? (
                  <div className={styles.filterPills}>
                    {notice.roles_needed.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className="pill"
                        aria-pressed={inqRole === r}
                        onClick={() => setInqRole(r)}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                ) : null}
                <input
                  ref={roleInputRef}
                  id="inq-role"
                  className="input"
                  value={inqRole}
                  onChange={(e) => setInqRole(e.target.value)}
                  placeholder="e.g. Sound designer, Cinematographer"
                  maxLength={80}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="inq-work-mode" className="field-label">
                  How you can work
                </label>
                <select
                  id="inq-work-mode"
                  className="input"
                  value={inqWorkMode}
                  onChange={(e) =>
                    setInqWorkMode(e.target.value as (typeof workModes)[number])
                  }
                >
                  {workModes.map((m) => (
                    <option key={m} value={m}>
                      {WORK_MODE_LABELS[m] ?? m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <span className="field-label">
                  Share your films (optional, up to 6)
                </span>
                {viewerFilms.length > 0 ? (
                  <div className={styles.filmPickGrid}>
                    {viewerFilms.map((film) => {
                      const picked = inqFilmIds.includes(film.id);
                      return (
                        <button
                          key={film.id}
                          type="button"
                          className={styles.filmPickBtn}
                          aria-pressed={picked}
                          onClick={() => toggleFilmAttachment(film.id)}
                        >
                          <span className={styles.ownerName}>{film.title}</span>
                          <span className={styles.ownerSub}>
                            {formatDuration(film.duration_seconds) ?? "Film"} ·{" "}
                            {picked ? "Attached" : "Attach"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="field-hint">
                    You don&apos;t have published films on your profile yet —
                    your note and profile credits will still be shared.
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="inq-note" className="field-label">
                  Say hello
                </label>
                <textarea
                  id="inq-note"
                  className="input"
                  value={inqNote}
                  onChange={(e) => setInqNote(e.target.value)}
                  placeholder="Share why this film resonates, relevant gear/workflow, and your availability."
                  maxLength={2000}
                  required
                />
              </div>

              {inqError ? (
                <p className="notice notice-error" role="alert">
                  {inqError}
                </p>
              ) : null}

              <div className={styles.cardFooter}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={inqBusy}
                  onClick={() => setInquiryModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={inqBusy}
                >
                  {inqBusy
                    ? "Sending..."
                    : myInquiry
                      ? "Update intro"
                      : "Send intro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
