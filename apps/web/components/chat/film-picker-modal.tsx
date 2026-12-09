"use client";

import { useEffect, useState } from "react";
import { browserApi } from "../../lib/client-api";
import { formatDuration } from "../../lib/feed";
import { IconClose, IconSearch } from "../icons";
import { Poster } from "../media";

export type PickedFilm = {
  id: string;
  title: string;
  poster_key: string | null;
  duration_seconds: number | null;
  genres: string[];
};

export function FilmPickerModal({
  onSelect,
  onClose,
}: {
  onSelect: (film: PickedFilm) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [films, setFilms] = useState<PickedFilm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        setLoading(true);
        setError("");
        try {
          const api = browserApi();
          const trimmed = query.trim();
          if (trimmed) {
            const search = await api.search({
              query: trimmed,
              kind: "film",
              limit: 12,
            });
            if (!active) return;
            const ids = (search.data?.results ?? []).map((r) => r.id);
            if (!ids.length) {
              setFilms([]);
              setLoading(false);
              return;
            }
            const { data, error: filmErr } = await api.supabase
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .in("id", ids)
              .eq("status", "published");
            if (!active) return;
            if (filmErr) throw filmErr;
            setFilms(data ?? []);
          } else {
            const { data, error: listErr } = await api.supabase
              .from("films")
              .select("id,title,poster_key,duration_seconds,genres")
              .eq("status", "published")
              .order("published_at", { ascending: false })
              .limit(12);
            if (!active) return;
            if (listErr) throw listErr;
            setFilms(data ?? []);
          }
        } catch {
          if (active) setError("Couldn’t load films right now.");
        } finally {
          if (active) setLoading(false);
        }
      })();
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share a film"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10, 11, 10, 0.78)",
        backdropFilter: "blur(14px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(480px, 100%)",
          maxHeight: "82vh",
          borderRadius: 24,
          background: "#161618",
          border: "1px solid rgba(243, 239, 233, 0.12)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "16px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid rgba(243, 239, 233, 0.08)",
          }}
        >
          <h2 style={{ fontSize: 17, fontWeight: 800 }}>Share a film</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close film picker"
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "none",
              background: "rgba(243, 239, 233, 0.08)",
              color: "var(--bone)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <IconClose size={16} />
          </button>
        </div>

        <div style={{ padding: "12px 18px 8px" }}>
          <label
            style={{
              height: 42,
              borderRadius: 21,
              background: "var(--void)",
              border: "1px solid var(--line)",
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "0 14px",
              color: "var(--text-faint)",
            }}
          >
            <IconSearch size={16} />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search published films"
              style={{
                flex: 1,
                border: "none",
                outline: "none",
                background: "transparent",
                color: "var(--bone)",
                fontSize: 14,
              }}
            />
          </label>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "6px 12px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {loading ? (
            <p
              style={{
                padding: 18,
                color: "var(--text-faint)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              Loading films…
            </p>
          ) : error ? (
            <p
              role="alert"
              style={{
                padding: 18,
                color: "var(--signal-pink)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {error}
            </p>
          ) : films.length === 0 ? (
            <p
              style={{
                padding: 18,
                color: "var(--text-faint)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              No matching published films found.
            </p>
          ) : (
            films.map((film) => (
              <button
                key={film.id}
                type="button"
                onClick={() => onSelect(film)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: 8,
                  borderRadius: 16,
                  border: "none",
                  background: "transparent",
                  textAlign: "left",
                  cursor: "pointer",
                  width: "100%",
                }}
              >
                <span
                  style={{
                    width: 64,
                    aspectRatio: "16 / 9",
                    borderRadius: 10,
                    overflow: "hidden",
                    flex: "none",
                    position: "relative",
                    background: "var(--graphite)",
                  }}
                >
                  <Poster
                    posterKey={film.poster_key}
                    title={film.title}
                    sizes="96px"
                  />
                </span>
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: "var(--bone)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {film.title}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {[film.genres[0], formatDuration(film.duration_seconds)]
                      .filter(Boolean)
                      .join(" · ") || "Short film"}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
