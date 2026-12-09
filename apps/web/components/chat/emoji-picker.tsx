"use client";

import { useEffect, useRef, useState } from "react";
import { CHAT_EMOJI_GROUPS } from "@repo/shared";

export function EmojiPicker({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState(CHAT_EMOJI_GROUPS[0]!.id);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [onClose]);

  const group =
    CHAT_EMOJI_GROUPS.find((g) => g.id === tab) ?? CHAT_EMOJI_GROUPS[0]!;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Emoji picker"
      style={{
        position: "absolute",
        bottom: "calc(100% + 10px)",
        right: 0,
        zIndex: 40,
        width: "min(308px, 86vw)",
        borderRadius: 20,
        background: "#1c1c1e",
        border: "1px solid rgba(243, 239, 233, 0.14)",
        boxShadow: "0 18px 42px rgba(0, 0, 0, 0.55)",
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 4,
          overflowX: "auto",
          scrollbarWidth: "none",
        }}
      >
        {CHAT_EMOJI_GROUPS.map((g) => {
          const active = g.id === group.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setTab(g.id)}
              style={{
                border: "none",
                borderRadius: 999,
                padding: "5px 10px",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
                background: active
                  ? "var(--bone)"
                  : "rgba(243, 239, 233, 0.06)",
                color: active ? "var(--void)" : "var(--text-muted)",
              }}
            >
              {g.label}
            </button>
          );
        })}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(8, minmax(0, 1fr))",
          gap: 4,
        }}
      >
        {group.emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={`Insert ${emoji}`}
            onClick={() => onSelect(emoji)}
            style={{
              height: 34,
              borderRadius: 10,
              border: "none",
              background: "transparent",
              fontSize: 20,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
