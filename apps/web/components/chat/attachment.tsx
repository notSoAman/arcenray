"use client";

import { useEffect, useRef, useState } from "react";
import { formatAudioDuration, formatFileSize } from "@repo/shared";
import { browserApi } from "../../lib/client-api";
import {
  IconClose,
  IconDownload,
  IconPause,
  IconPlay,
  IconStop,
  IconTrash,
} from "../icons";
import styles from "./attachment.module.css";

export const CHAT_FILE_LIMIT = 20 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
  "application/pdf",
  "application/zip",
  "text/plain",
]);

const WAVE_HEIGHTS = [
  32, 56, 44, 78, 62, 92, 52, 68, 84, 40, 74, 96, 60, 48, 86, 66, 38, 72, 54,
  82, 46, 64, 34, 50,
];

function safeUrl(value: string) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    !u.hostname.endsWith(".r2.cloudflarestorage.com") ||
    u.username ||
    u.password ||
    u.port
  ) {
    throw Error("File link unavailable");
  }
  return u.href;
}

export type ReadyAttachment = {
  id: string;
  name: string;
  contentType: string;
  bytes: number;
  previewUrl?: string;
};

export async function uploadChatFileWeb(
  conversationId: string,
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<ReadyAttachment> {
  if (file.size < 1 || file.size > CHAT_FILE_LIMIT) {
    throw Error("Choose a file up to 20 MB.");
  }
  const rawType = file.type.split(";")[0] ?? "";
  const contentType = ALLOWED_TYPES.has(rawType)
    ? rawType
    : "application/octet-stream";
  const api = browserApi().chat.attachment;
  const created = await api.create({
    conversation_id: conversationId,
    name: file.name.slice(0, 180),
    content_type: contentType,
    bytes: file.size,
  });
  if (created.error || !created.data) {
    throw Error("Couldn’t start sending this file. Please try again.");
  }
  const uploadUrl = safeUrl(created.data.upload_url);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    for (const [k, v] of Object.entries(created.data!.headers)) {
      xhr.setRequestHeader(k, v);
    }
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(Error("The file didn’t finish uploading. Please try again."));
    };
    xhr.onerror = () =>
      reject(Error("The file didn’t finish uploading. Please try again."));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.send(file);
  });

  const complete = await api.complete(created.data.asset_id);
  if (complete.error || !complete.data) {
    throw Error("Couldn’t confirm the file. Please try again.");
  }
  onProgress?.(100);
  return {
    id: complete.data.asset_id,
    name: file.name,
    contentType,
    bytes: file.size,
  };
}

function AudioPlayer({
  url,
  mine,
  playerId,
}: {
  url: string;
  mine?: boolean;
  playerId: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener("arcenray:audio-play", onOtherPlay);
    return () => {
      window.removeEventListener("arcenray:audio-play", onOtherPlay);
    };
  }, [playerId]);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      window.dispatchEvent(
        new CustomEvent("arcenray:audio-play", { detail: playerId }),
      );
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  function cycleSpeed() {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  function seek(ratio: number) {
    const el = audioRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = Math.max(0, Math.min(1, ratio)) * el.duration;
  }

  const pct = duration > 0 ? current / duration : 0;

  return (
    <div className={styles.audioCard} data-mine={mine ? "true" : undefined}>
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
        }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
      />
      <button
        type="button"
        className={styles.playBtn}
        onClick={toggle}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
      >
        {playing ? <IconPause size={15} /> : <IconPlay size={15} />}
      </button>
      <div className={styles.audioBody}>
        <div
          className={styles.waveTrack}
          role="slider"
          tabIndex={0}
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            seek((e.clientX - rect.left) / rect.width);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              seek(pct + 0.1);
            } else if (e.key === "ArrowLeft") {
              seek(pct - 0.1);
            }
          }}
        >
          {WAVE_HEIGHTS.map((h, idx) => {
            const active = idx / WAVE_HEIGHTS.length <= pct;
            return (
              <span
                key={idx}
                className={styles.waveBar}
                data-active={active ? "true" : undefined}
                style={{ height: `${h}%` }}
              />
            );
          })}
        </div>
        <div className={styles.audioMeta}>
          <span>
            {formatAudioDuration(current)} / {formatAudioDuration(duration)}
          </span>
          <button
            type="button"
            className={styles.speedBtn}
            onClick={cycleSpeed}
            aria-label={`Playback speed ${speed}x`}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChatAttachment({
  id,
  mine,
}: {
  id: string;
  mine?: boolean;
}) {
  const [file, setFile] = useState<{
    url: string;
    name: string;
    content_type: string;
    bytes: number;
  } | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void browserApi()
      .chat.attachment.download(id)
      .then((r) => {
        if (!active) return;
        if (r.error || !r.data) throw Error();
        setError(false);
        setFile({ ...r.data, url: safeUrl(r.data.url) });
      })
      .catch(() => {
        if (active) setError(true);
      });
    const timer = setTimeout(() => setRetry((x) => x + 1), 240_000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, retry]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen]);

  if (error) {
    return (
      <div className={styles.mediaWrap}>
        <button
          type="button"
          className={styles.retryBtn}
          onClick={() => {
            setError(false);
            setRetry((x) => x + 1);
          }}
        >
          Retry loading file
        </button>
      </div>
    );
  }

  if (!file) {
    return <div className={styles.skeleton}>Loading attachment…</div>;
  }

  if (file.content_type.startsWith("image/")) {
    return (
      <div className={styles.mediaWrap}>
        <button
          type="button"
          className={styles.imageBtn}
          onClick={() => setLightboxOpen(true)}
          aria-label={`View image ${file.name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={file.url}
            alt={file.name}
            loading="lazy"
            onError={() => setError(true)}
          />
        </button>
        {lightboxOpen ? (
          <div
            className={styles.lightbox}
            role="dialog"
            aria-modal="true"
            aria-label={file.name}
            onClick={() => setLightboxOpen(false)}
          >
            <div
              className={styles.lightboxBar}
              onClick={(e) => e.stopPropagation()}
            >
              <span className={styles.lightboxTitle}>{file.name}</span>
              <div className={styles.lightboxActions}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.lightboxBtn}
                >
                  <IconDownload size={15} />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  className={styles.lightboxBtn}
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close image preview"
                >
                  <IconClose size={16} />
                </button>
              </div>
            </div>
            <div
              className={styles.lightboxStage}
              onClick={() => setLightboxOpen(false)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={file.url}
                alt={file.name}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (file.content_type.startsWith("audio/")) {
    return (
      <div className={styles.mediaWrap}>
        <AudioPlayer url={file.url} mine={mine} playerId={id} />
      </div>
    );
  }

  const ext = file.name.split(".").pop()?.slice(0, 5) || "FILE";
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.fileCard}
      data-mine={mine ? "true" : undefined}
    >
      <span className={styles.fileBadge}>{ext}</span>
      <span className={styles.fileInfo}>
        <span className={styles.fileName}>{file.name}</span>
        <span className={styles.fileSize}>{formatFileSize(file.bytes)}</span>
      </span>
      <span className={styles.downloadIcon} aria-hidden="true">
        <IconDownload size={15} />
      </span>
    </a>
  );
}

export function VoiceRecorderBar({
  onCaptured,
  onCancel,
  onError,
}: {
  onCaptured: (file: File, previewUrl: string) => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(20).fill(24));
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    let alive = true;
    let tickId: ReturnType<typeof setInterval> | null = null;
    let rafId = 0;

    async function start() {
      try {
        if (
          !navigator.mediaDevices?.getUserMedia ||
          typeof MediaRecorder === "undefined"
        ) {
          throw Error(
            "Voice recording is unavailable in this browser. Attach an audio file instead.",
          );
        }
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!alive) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = mic;

        try {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(mic);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const sample = () => {
            if (!alive) return;
            analyser.getByteFrequencyData(data);
            const next: number[] = [];
            for (let i = 0; i < 20; i++) {
              const v = data[i % data.length] ?? 0;
              next.push(
                Math.max(16, Math.min(100, Math.round((v / 255) * 100))),
              );
            }
            setBars(next);
            rafId = requestAnimationFrame(sample);
          };
          rafId = requestAnimationFrame(sample);
        } catch {
          // Graceful static waveform fallback if Web Audio is restricted
        }

        const mime = [
          "audio/webm;codecs=opus",
          "audio/ogg;codecs=opus",
          "audio/mp4",
        ].find((t) => MediaRecorder.isTypeSupported(t));
        const rec = new MediaRecorder(
          mic,
          mime ? { mimeType: mime } : undefined,
        );
        const chunks: BlobPart[] = [];
        recorderRef.current = rec;
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.onstop = () => {
          mic.getTracks().forEach((t) => t.stop());
          if (!alive || cancelledRef.current) return;
          const type = rec.mimeType.split(";")[0] || "audio/webm";
          const ext =
            type === "audio/mp4"
              ? "m4a"
              : type === "audio/ogg"
                ? "ogg"
                : "webm";
          const file = new File(chunks, `Voice note.${ext}`, { type });
          const previewUrl = URL.createObjectURL(file);
          onCaptured(file, previewUrl);
        };
        rec.onerror = () => {
          mic.getTracks().forEach((t) => t.stop());
          if (alive) onError("Recording stopped. Please try again.");
        };
        rec.start();

        const startedAt = Date.now();
        tickId = setInterval(() => {
          const secs = Math.floor((Date.now() - startedAt) / 1000);
          setElapsed(secs);
          if (secs >= 120 && rec.state === "recording") {
            rec.stop();
          }
        }, 250);
      } catch (err) {
        if (alive) {
          onError(
            err instanceof Error
              ? err.message
              : "Microphone access was not granted.",
          );
          onCancel();
        }
      }
    }

    void start();

    return () => {
      alive = false;
      if (tickId) clearInterval(tickId);
      if (rafId) cancelAnimationFrame(rafId);
      void audioCtxRef.current?.close().catch(() => {});
      if (recorderRef.current?.state === "recording") {
        cancelledRef.current = true;
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={styles.recBar} role="region" aria-label="Voice recording">
      <span className={styles.recDot} aria-hidden="true" />
      <span className={styles.recTimer}>
        {formatAudioDuration(elapsed)} / 2:00
      </span>
      <div className={styles.recWaves} aria-hidden="true">
        {bars.map((h, i) => (
          <span
            key={i}
            className={styles.recWaveBar}
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
      <button
        type="button"
        className={`${styles.recAction} ${styles.recCancel}`}
        onClick={() => {
          cancelledRef.current = true;
          if (recorderRef.current?.state === "recording") {
            recorderRef.current.stop();
          }
          onCancel();
        }}
        aria-label="Discard voice note"
      >
        <IconTrash size={15} />
      </button>
      <button
        type="button"
        className={`${styles.recAction} ${styles.recStop}`}
        onClick={() => {
          if (recorderRef.current?.state === "recording") {
            recorderRef.current.stop();
          }
        }}
        aria-label="Finish voice note"
      >
        <IconStop size={14} />
      </button>
    </div>
  );
}
