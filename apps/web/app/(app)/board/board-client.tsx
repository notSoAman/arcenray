"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  noticeStages,
  projectNoticeSchema,
  workModes,
} from "@repo/shared/contracts";
import {
  IconArrowRight,
  IconBoard,
  IconClose,
  IconFilm,
  IconLock,
  IconPlus,
  IconSpark,
} from "../../../components/icons";
import { Avatar } from "../../../components/media";
import { browserApi } from "../../../lib/client-api";
import type { FeedCreator } from "../../../lib/feed";
import { rolePersonLabels } from "../../../lib/roles";
import styles from "./board.module.css";

export type BoardNotice = {
  id: string;
  owner_id: string;
  title: string;
  logline: string;
  synopsis: string;
  stage: string;
  work_mode: string;
  location_city: string | null;
  roles_needed: string[];
  roles_filled: string[];
  teaser_script: string;
  status: string;
  spark_count: number;
  created_at: string;
  updated_at: string;
  owner: FeedCreator | null;
};

export type BoardRoom = {
  id: string;
  notice_id: string | null;
  owner_id: string;
  title: string;
  synopsis: string;
  phase: string;
  script_version: string;
  updated_at: string;
  myRole: string;
  isOwner: boolean;
  memberCount: number;
};

type ViewerSummary = {
  id: string;
  full_name: string;
  handle: string;
  profile_pic_key: string | null;
  location_city: string | null;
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

const PHASE_LABELS: Record<string, string> = {
  pre_prod: "Pre-prod",
  shoot: "Shoot",
  post: "Post",
  wrap: "Wrap",
};

const SUGGESTED_ROLES = [
  rolePersonLabels.cinematographer,
  rolePersonLabels.editor,
  rolePersonLabels.sound_designer,
  rolePersonLabels.composer,
  rolePersonLabels.colorist,
  rolePersonLabels.producer,
  rolePersonLabels.actor,
  rolePersonLabels.writer,
];

function formatShortDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function stageLabel(stage: string) {
  return STAGE_LABELS[stage] ?? stage;
}

function workModeLabel(mode: string) {
  return WORK_MODE_LABELS[mode] ?? mode;
}

function phaseLabel(phase: string) {
  return PHASE_LABELS[phase] ?? phase;
}

export function BoardClient({
  viewer,
  initialNotices,
  initialSparkedIds,
  initialRooms,
  initialTab = "board",
}: {
  viewer: ViewerSummary | null;
  initialNotices: BoardNotice[];
  initialSparkedIds: string[];
  initialRooms: BoardRoom[];
  initialTab?: "board" | "rooms";
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"board" | "rooms">(initialTab);
  const [filter, setFilter] = useState<"all" | "seeking" | "remote">("all");
  const [notices, setNotices] = useState<BoardNotice[]>(initialNotices);
  const [sparkedIds, setSparkedIds] = useState<Set<string>>(
    () => new Set(initialSparkedIds),
  );
  const [sparkBusyId, setSparkBusyId] = useState<string | null>(null);
  const [sparkError, setSparkError] = useState("");

  // Pin a notice modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [logline, setLogline] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [stage, setStage] =
    useState<(typeof noticeStages)[number]>("development");
  const [workMode, setWorkMode] =
    useState<(typeof workModes)[number]>("remote");
  const [locationCity, setLocationCity] = useState(
    viewer?.location_city ?? "",
  );
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [customRolesText, setCustomRolesText] = useState("");
  const [teaserScript, setTeaserScript] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState("");

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    titleInputRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !createBusy) {
        setModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, createBusy]);

  const featured = notices[0] ?? null;

  const filteredNotices = useMemo(() => {
    const base = notices.filter((n) => {
      if (filter === "seeking") return n.roles_needed.length > 0;
      if (filter === "remote")
        return n.work_mode === "remote" || n.work_mode === "hybrid";
      return true;
    });
    if (filter === "all" && featured) {
      return base.filter((n) => n.id !== featured.id);
    }
    return base;
  }, [notices, filter, featured]);

  async function handleToggleSpark(noticeId: string) {
    if (!viewer) {
      router.push("/sign-in?next=%2Fboard");
      return;
    }
    if (sparkBusyId) return;
    setSparkBusyId(noticeId);
    setSparkError("");

    const wasSparked = sparkedIds.has(noticeId);
    setSparkedIds((prev) => {
      const next = new Set(prev);
      if (wasSparked) next.delete(noticeId);
      else next.add(noticeId);
      return next;
    });
    setNotices((prev) =>
      prev.map((n) =>
        n.id === noticeId
          ? { ...n, spark_count: Math.max(0, n.spark_count + (wasSparked ? -1 : 1)) }
          : n,
      ),
    );

    try {
      const { data, error } = await browserApi().board.toggleSpark(noticeId);
      if (error) throw error;
      const payload = data as {
        sparked?: boolean;
        spark_count?: number;
      } | null;
      if (payload && typeof payload.sparked === "boolean") {
        setSparkedIds((prev) => {
          const next = new Set(prev);
          if (payload.sparked) next.add(noticeId);
          else next.delete(noticeId);
          return next;
        });
      }
      if (payload && typeof payload.spark_count === "number") {
        setNotices((prev) =>
          prev.map((n) =>
            n.id === noticeId ? { ...n, spark_count: payload.spark_count! } : n,
          ),
        );
      }
    } catch {
      // Revert optimistic change
      setSparkedIds((prev) => {
        const next = new Set(prev);
        if (wasSparked) next.add(noticeId);
        else next.delete(noticeId);
        return next;
      });
      setNotices((prev) =>
        prev.map((n) =>
          n.id === noticeId
            ? {
                ...n,
                spark_count: Math.max(0, n.spark_count + (wasSparked ? 1 : -1)),
              }
            : n,
        ),
      );
      setSparkError("Could not update spark right now. Please try again.");
    } finally {
      setSparkBusyId(null);
    }
  }

  function openPinModal() {
    if (!viewer) {
      router.push("/sign-in?next=%2Fboard");
      return;
    }
    setCreateError("");
    setModalOpen(true);
  }

  function toggleSuggestedRole(role: string) {
    setSelectedRoles((prev) =>
      prev.includes(role)
        ? prev.filter((r) => r !== role)
        : prev.length < 12
          ? [...prev, role]
          : prev,
    );
  }

  async function handleCreateNotice(e: React.FormEvent) {
    e.preventDefault();
    if (createBusy) return;
    setCreateError("");

    const customList = customRolesText
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);
    const mergedRoles = Array.from(
      new Set([...selectedRoles, ...customList]),
    ).slice(0, 12);

    const candidate = {
      title: title.trim(),
      logline: logline.trim(),
      synopsis: synopsis.trim(),
      stage,
      work_mode: workMode,
      location_city: locationCity.trim() || null,
      roles_needed: mergedRoles,
      teaser_script: teaserScript.trim(),
    };

    const parsed = projectNoticeSchema.safeParse(candidate);
    if (!parsed.success) {
      setCreateError(
        parsed.error.issues[0]?.message ??
          "Check your project title and logline before posting.",
      );
      return;
    }

    setCreateBusy(true);
    try {
      const { data, error } = await browserApi().board.create(parsed.data);
      if (error || !data) {
        throw new Error(error?.message || "Could not post this project.");
      }

      const ownerSummary: FeedCreator | null = viewer
        ? {
            id: viewer.id,
            full_name: viewer.full_name,
            handle: viewer.handle,
            roles: [],
            location_city: viewer.location_city,
            profile_pic_key: viewer.profile_pic_key,
          }
        : null;

      setNotices((prev) => [{ ...data, owner: ownerSummary }, ...prev]);
      setTitle("");
      setLogline("");
      setSynopsis("");
      setStage("development");
      setWorkMode("remote");
      setSelectedRoles([]);
      setCustomRolesText("");
      setTeaserScript("");
      setTab("board");
      setFilter("all");
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : "Could not post this project. Please try again.",
      );
    } finally {
      setCreateBusy(false);
    }
  }

  return (
    <main className="app-main">
      <div className={styles.headerRow}>
        <div className={styles.intro}>
          <span className="kicker page-kicker">COLLABORATE</span>
          <h1 className="page-title">Projects</h1>
          <p className={styles.lead}>
            Find a project to join, post what you&apos;re making, and
            collaborate in a private room.
          </p>
        </div>

        <div className={styles.headerControls}>
          <div className={styles.tabs} role="tablist" aria-label="Projects view">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "board"}
              className={styles.tab}
              onClick={() => setTab("board")}
            >
              <span>Open projects</span>
              <span className={styles.tabCount}>{notices.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "rooms"}
              className={styles.tab}
              onClick={() => setTab("rooms")}
            >
              <span>My rooms</span>
              {viewer ? (
                <span className={styles.tabCount}>{initialRooms.length}</span>
              ) : null}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={openPinModal}
          >
            <IconPlus size={18} />
            <span>Post a project</span>
          </button>
        </div>
      </div>

      {sparkError ? (
        <p className="notice notice-error" role="alert">
          {sparkError}
        </p>
      ) : null}

      {tab === "board" ? (
        <>
          {featured ? (
            <section
              className={`${styles.featuredHero} spectrum-hero`}
              aria-label="Featured project"
            >
              <span className={styles.featuredShade} aria-hidden="true" />
              <div className={styles.featuredContent}>
                <div className={styles.featuredMetaRow}>
                  <span className={`kicker ${styles.featuredKicker}`}>
                    Featured project
                  </span>
                  <span className={styles.chipNeutral}>
                    {stageLabel(featured.stage)}
                  </span>
                  <span className={styles.chipNeutral}>
                    {workModeLabel(featured.work_mode)}
                  </span>
                  {featured.location_city ? (
                    <span className={styles.chipNeutral}>
                      {featured.location_city}
                    </span>
                  ) : null}
                </div>

                <h2 className={styles.featuredTitle}>{featured.title}</h2>
                <p className={styles.featuredLogline}>{featured.logline}</p>

                {featured.owner ? (
                  <Link
                    href={`/u/${featured.owner.handle}`}
                    className={styles.ownerLink}
                  >
                    <Avatar
                      picKey={featured.owner.profile_pic_key}
                      name={featured.owner.full_name || featured.owner.handle}
                      size={36}
                    />
                    <span className={styles.ownerText}>
                      <span className={styles.ownerName}>
                        {featured.owner.full_name || `@${featured.owner.handle}`}
                      </span>
                      <span className={styles.ownerSub}>
                        @{featured.owner.handle} ·{" "}
                        {formatShortDate(featured.created_at)}
                      </span>
                    </span>
                  </Link>
                ) : null}

                {featured.roles_needed.length > 0 ||
                featured.roles_filled.length > 0 ? (
                  <ul className={styles.chipRow} aria-label="Project roles">
                    {featured.roles_needed.map((role) => (
                      <li key={`need-${role}`} className={styles.chipOpen}>
                        Seeking: {role}
                      </li>
                    ))}
                    {featured.roles_filled.map((role) => (
                      <li key={`fill-${role}`} className={styles.chipFilled}>
                        Filled: {role}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className={styles.featuredActions}>
                  <Link
                    href={`/board/${featured.id}`}
                    className="btn btn-primary"
                  >
                    <span>View project</span>
                    <IconArrowRight size={17} />
                  </Link>
                  <button
                    type="button"
                    className={styles.sparkBtn}
                    aria-pressed={sparkedIds.has(featured.id)}
                    disabled={sparkBusyId === featured.id}
                    onClick={() => void handleToggleSpark(featured.id)}
                  >
                    <IconSpark
                      size={16}
                      filled={sparkedIds.has(featured.id)}
                    />
                    <span>
                      {featured.spark_count}{" "}
                      {featured.spark_count === 1 ? "spark" : "sparks"}
                    </span>
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <section className="state-panel">
              <span className="kicker">Open projects</span>
              <h2>No open projects yet.</h2>
              <p>
                Post the first project to invite cinematographers, editors,
                sound designers, and musicians into a private project room.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={openPinModal}
              >
                <IconPlus size={18} />
                <span>Post a project</span>
              </button>
            </section>
          )}

          <hr className={styles.contourDivider} />

          <div className={styles.workspace}>
            <div className={styles.mainCol}>
              <div className={styles.filterBar}>
                <div
                  className={styles.filterPills}
                  role="group"
                  aria-label="Filter projects"
                >
                  <button
                    type="button"
                    className="pill"
                    aria-pressed={filter === "all"}
                    onClick={() => setFilter("all")}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="pill"
                    aria-pressed={filter === "seeking"}
                    onClick={() => setFilter("seeking")}
                  >
                    Looking for crew
                  </button>
                  <button
                    type="button"
                    className="pill"
                    aria-pressed={filter === "remote"}
                    onClick={() => setFilter("remote")}
                  >
                    Remote
                  </button>
                </div>
                <span className={styles.streamMeta}>
                  {filter === "all" && notices.length <= 1
                    ? notices.length === 1
                      ? "1 open project"
                      : "0 open projects"
                    : `${filteredNotices.length} ${
                        filteredNotices.length === 1 ? "project" : "projects"
                      }`}
                </span>
              </div>

              {filteredNotices.length > 0 ? (
                <div className={styles.stream}>
                  {filteredNotices.map((notice) => {
                    const sparked = sparkedIds.has(notice.id);
                    return (
                      <article key={notice.id} className={styles.noticeCard}>
                        <div className={styles.cardTop}>
                          {notice.owner ? (
                            <Link
                              href={`/u/${notice.owner.handle}`}
                              className={styles.ownerLink}
                            >
                              <Avatar
                                picKey={notice.owner.profile_pic_key}
                                name={
                                  notice.owner.full_name || notice.owner.handle
                                }
                                size={36}
                              />
                              <span className={styles.ownerText}>
                                <span className={styles.ownerName}>
                                  {notice.owner.full_name ||
                                    `@${notice.owner.handle}`}
                                </span>
                                <span className={styles.ownerSub}>
                                  @{notice.owner.handle} ·{" "}
                                  {formatShortDate(notice.created_at)}
                                </span>
                              </span>
                            </Link>
                          ) : (
                            <span className={styles.ownerSub}>
                              {formatShortDate(notice.created_at)}
                            </span>
                          )}

                          <ul className={styles.chipRow}>
                            <li className={styles.chipNeutral}>
                              {stageLabel(notice.stage)}
                            </li>
                            <li className={styles.chipNeutral}>
                              {workModeLabel(notice.work_mode)}
                            </li>
                            {notice.location_city ? (
                              <li className={styles.chipNeutral}>
                                {notice.location_city}
                              </li>
                            ) : null}
                          </ul>
                        </div>

                        <Link
                          href={`/board/${notice.id}`}
                          className={styles.cardTitleLink}
                        >
                          <h3 className={styles.cardTitle}>{notice.title}</h3>
                        </Link>

                        <p className={styles.cardLogline}>{notice.logline}</p>

                        {notice.teaser_script.trim() ? (
                          <div className={styles.inkPane}>
                            <p
                              className={`${styles.scriptExcerpt} ${styles.scriptPreview}`}
                            >
                              {notice.teaser_script}
                            </p>
                          </div>
                        ) : null}

                        {notice.roles_needed.length > 0 ||
                        notice.roles_filled.length > 0 ? (
                          <ul
                            className={styles.chipRow}
                            aria-label="Roles on this notice"
                          >
                            {notice.roles_needed.map((role) => (
                              <li
                                key={`n-${notice.id}-${role}`}
                                className={styles.chipOpen}
                              >
                                {role}
                              </li>
                            ))}
                            {notice.roles_filled.map((role) => (
                              <li
                                key={`f-${notice.id}-${role}`}
                                className={styles.chipFilled}
                              >
                                Filled: {role}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        <div className={styles.cardFooter}>
                          <button
                            type="button"
                            className={styles.sparkBtn}
                            aria-pressed={sparked}
                            disabled={sparkBusyId === notice.id}
                            onClick={() => void handleToggleSpark(notice.id)}
                          >
                            <IconSpark size={15} filled={sparked} />
                            <span>
                              {notice.spark_count}{" "}
                              {notice.spark_count === 1 ? "spark" : "sparks"}
                            </span>
                          </button>

                          <Link
                            href={`/board/${notice.id}`}
                            className={styles.threadLink}
                          >
                            <span>View project</span>
                            <IconArrowRight size={15} />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.inkPane}>
                  <p className={styles.cardLogline}>
                    {notices.length === 0 && filter === "all"
                      ? "No open projects yet — post yours to find collaborators."
                      : notices.length === 1 && filter === "all"
                        ? "One open project so far — post yours to find collaborators."
                        : "No open projects match this filter right now."}
                  </p>
                </div>
              )}
            </div>

            <aside className={styles.rail} aria-label="Rooms and guide">
              <section className={styles.railCard}>
                <div className={styles.roomItemHead}>
                  <h2 className={styles.railTitle}>Your project rooms</h2>
                  {viewer && initialRooms.length > 0 ? (
                    <button
                      type="button"
                      className={styles.replyBtn}
                      onClick={() => setTab("rooms")}
                    >
                      See all
                    </button>
                  ) : null}
                </div>

                {!viewer ? (
                  <div className={styles.inkPane}>
                    <p className={styles.ownerSub}>
                      Sign in to post a project, ask to join a crew, and step
                      into your private project rooms.
                    </p>
                    <Link
                      href="/sign-in?next=%2Fboard"
                      className={`btn btn-ghost ${styles.btnCompact}`}
                      style={{ marginTop: 12 }}
                    >
                      Sign in
                    </Link>
                  </div>
                ) : initialRooms.length === 0 ? (
                  <div className={styles.inkPane}>
                    <p className={styles.ownerSub}>
                      No active project rooms yet. A room opens as soon as a
                      creator adds you to their crew.
                    </p>
                  </div>
                ) : (
                  <div className={styles.roomList}>
                    {initialRooms.slice(0, 4).map((room) => (
                      <Link
                        key={room.id}
                        href={`/rooms/${room.id}`}
                        className={styles.roomItem}
                      >
                        <div className={styles.roomItemHead}>
                          <span className={styles.roomTitle}>{room.title}</span>
                          <span className={styles.chipNeutral}>
                            {phaseLabel(room.phase)}
                          </span>
                        </div>
                        <span className={styles.roomMeta}>
                          {room.myRole} · {room.memberCount}{" "}
                          {room.memberCount === 1 ? "member" : "members"}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section className={styles.plumCard}>
                <span className="kicker">How it works</span>
                <h2 className={styles.railTitle}>How projects work</h2>
                <ul className={styles.stepList}>
                  <li className={styles.stepItem}>
                    <IconBoard size={18} className={styles.stepIcon} />
                    <span>
                      Post what you&apos;re making with a logline, the crew
                      you&apos;re looking for, and an optional sample scene.
                    </span>
                  </li>
                  <li className={styles.stepItem}>
                    <IconFilm size={18} className={styles.stepIcon} />
                    <span>
                      Creatives say hello, share their films, and ask to join
                      your crew.
                    </span>
                  </li>
                  <li className={styles.stepItem}>
                    <IconLock size={18} className={styles.stepIcon} />
                    <span>
                      Adding someone opens a private project room for chat,
                      scripts, cuts, and a shared checklist.
                    </span>
                  </li>
                </ul>
              </section>
            </aside>
          </div>
        </>
      ) : (
        <section aria-label="My project rooms">
          {!viewer ? (
            <div className="state-panel">
              <span className="kicker">Members only</span>
              <h2>Sign in to open your project rooms.</h2>
              <p>
                Private rooms hold your crew chat, script notes, and cut
                reviews once you&apos;re on a project.
              </p>
              <Link
                href="/sign-in?next=%2Fboard%3Ftab%3Drooms"
                className="btn btn-primary"
              >
                Sign in
              </Link>
            </div>
          ) : initialRooms.length === 0 ? (
            <div className="state-panel">
              <span className="kicker">No rooms yet</span>
              <h2>You aren&apos;t in any project rooms yet.</h2>
              <p>
                Ask to join a project on the board or post your own and add your
                first collaborator.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setTab("board")}
              >
                Browse projects
              </button>
            </div>
          ) : (
            <div className={styles.roomsGrid}>
              {initialRooms.map((room) => (
                <article key={room.id} className={styles.roomCard}>
                  <div className={styles.mainCol}>
                    <div className={styles.cardTop}>
                      <span className={styles.chipNeutral}>
                        {phaseLabel(room.phase)}
                      </span>
                      <span className={styles.ownerSub}>
                        {room.script_version} · Updated{" "}
                        {formatShortDate(room.updated_at)}
                      </span>
                    </div>
                    <h2 className={styles.cardTitle}>{room.title}</h2>
                    {room.synopsis ? (
                      <p className={styles.cardLogline}>{room.synopsis}</p>
                    ) : null}
                  </div>

                  <div className={styles.cardFooter}>
                    <ul className={styles.chipRow}>
                      <li className={styles.chipOpen}>{room.myRole}</li>
                      <li className={styles.chipNeutral}>
                        {room.memberCount}{" "}
                        {room.memberCount === 1 ? "member" : "members"}
                      </li>
                    </ul>
                    <Link
                      href={`/rooms/${room.id}`}
                      className={`btn btn-primary ${styles.btnCompact}`}
                    >
                      <span>Open room</span>
                      <IconArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {modalOpen ? (
        <div
          className={styles.modalBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget && !createBusy) {
              setModalOpen(false);
            }
          }}
        >
          <div
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pin-notice-title"
          >
            <div className={styles.modalHead}>
              <div className={styles.intro}>
                <span className="kicker page-kicker">New project</span>
                <h2 id="pin-notice-title" className="section-title">
                  Post a project
                </h2>
              </div>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close modal"
                disabled={createBusy}
                onClick={() => setModalOpen(false)}
              >
                <IconClose size={18} />
              </button>
            </div>

            <form className={styles.qaForm} onSubmit={handleCreateNotice}>
              <div className="field">
                <label htmlFor="notice-title" className="field-label">
                  Project title
                </label>
                <input
                  ref={titleInputRef}
                  id="notice-title"
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Late Shift at Pier 4"
                  maxLength={140}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="notice-logline" className="field-label">
                  Logline
                </label>
                <textarea
                  id="notice-logline"
                  className="input"
                  value={logline}
                  onChange={(e) => setLogline(e.target.value)}
                  placeholder="One or two crisp sentences on the film and what you are building."
                  maxLength={400}
                  required
                />
              </div>

              <div className={styles.formGrid}>
                <div className="field">
                  <label htmlFor="notice-stage" className="field-label">
                    Stage
                  </label>
                  <select
                    id="notice-stage"
                    className="input"
                    value={stage}
                    onChange={(e) =>
                      setStage(e.target.value as (typeof noticeStages)[number])
                    }
                  >
                    {noticeStages.map((s) => (
                      <option key={s} value={s}>
                        {stageLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="notice-work-mode" className="field-label">
                    How you&apos;ll work
                  </label>
                  <select
                    id="notice-work-mode"
                    className="input"
                    value={workMode}
                    onChange={(e) =>
                      setWorkMode(e.target.value as (typeof workModes)[number])
                    }
                  >
                    {workModes.map((m) => (
                      <option key={m} value={m}>
                        {workModeLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="notice-city" className="field-label">
                  City (optional)
                </label>
                <input
                  id="notice-city"
                  className="input"
                  value={locationCity}
                  onChange={(e) => setLocationCity(e.target.value)}
                  placeholder="e.g. Mumbai, Berlin, Toronto"
                  maxLength={100}
                />
              </div>

              <div className="field">
                <span className="field-label">Roles needed</span>
                <div className={styles.filterPills}>
                  {SUGGESTED_ROLES.map((role) => (
                    <button
                      key={role}
                      type="button"
                      className="pill"
                      aria-pressed={selectedRoles.includes(role)}
                      onClick={() => toggleSuggestedRole(role)}
                    >
                      {role}
                    </button>
                  ))}
                </div>
                <input
                  id="notice-custom-roles"
                  className="input"
                  value={customRolesText}
                  onChange={(e) => setCustomRolesText(e.target.value)}
                  placeholder="Or add custom roles separated by commas (e.g. Foley artist, Gaffer)"
                />
              </div>

              <div className="field">
                <label htmlFor="notice-synopsis" className="field-label">
                  Extended pitch / notes (optional)
                </label>
                <textarea
                  id="notice-synopsis"
                  className="input"
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Scope, runtime, shooting window, references, or what kind of collaborators you're hoping to meet."
                  maxLength={4000}
                />
              </div>

              <div className="field">
                <label htmlFor="notice-script" className="field-label">
                  Sample scene or lyrics (optional)
                </label>
                <textarea
                  id="notice-script"
                  className="input"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}
                  value={teaserScript}
                  onChange={(e) => setTeaserScript(e.target.value)}
                  placeholder={"EXT. DOCKYARD - NIGHT\nSodium lamps hum over wet concrete."}
                  maxLength={6000}
                />
              </div>

              {createError ? (
                <p className="notice notice-error" role="alert">
                  {createError}
                </p>
              ) : null}

              <div className={styles.cardFooter}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={createBusy}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createBusy}
                >
                  {createBusy ? "Posting..." : "Post project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
