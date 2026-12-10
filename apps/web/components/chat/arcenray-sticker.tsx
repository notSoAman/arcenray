"use client";

import { getArcenraySticker, type ArcenraySticker as StickerData } from "@repo/shared";

function StickerMotif({ sticker }: { sticker: StickerData }) {
  const { motif, accent, secondary } = sticker;
  switch (motif) {
    case "slate":
      return (
        <g>
          <rect
            x="38"
            y="34"
            width="64"
            height="46"
            rx="8"
            fill="#1D1D22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <path
            d="M38 46 L102 46"
            stroke={accent}
            strokeWidth="2.5"
          />
          <path
            d="M46 34 L54 46 M62 34 L70 46 M78 34 L86 46 M94 34 L100 43"
            stroke={secondary}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="70" cy="64" r="9" fill={accent} opacity="0.22" />
          <polygon points="67,59 67,69 76,64" fill={accent} />
        </g>
      );
    case "filmstrip":
      return (
        <g>
          <rect
            x="34"
            y="36"
            width="72"
            height="44"
            rx="8"
            fill="#1D1D22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <rect x="40" y="42" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="40" y="55" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="40" y="68" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="93" y="42" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="93" y="55" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="93" y="68" width="7" height="6" rx="1.5" fill={secondary} />
          <rect x="53" y="44" width="34" height="28" rx="4" fill={accent} opacity="0.2" />
          <polygon points="66,51 66,65 78,58" fill={accent} />
        </g>
      );
    case "waveform":
      return (
        <g>
          <rect x="40" y="54" width="6" height="16" rx="3" fill={secondary} />
          <rect x="51" y="42" width="6" height="40" rx="3" fill={accent} />
          <rect x="62" y="34" width="6" height="56" rx="3" fill={secondary} />
          <rect x="73" y="40" width="6" height="44" rx="3" fill={accent} />
          <rect x="84" y="48" width="6" height="28" rx="3" fill={secondary} />
          <rect x="95" y="55" width="6" height="14" rx="3" fill={accent} />
        </g>
      );
    case "spotlight":
      return (
        <g>
          <circle
            cx="70"
            cy="58"
            r="22"
            fill={accent}
            opacity="0.16"
            stroke={accent}
            strokeWidth="2.5"
          />
          <circle cx="70" cy="58" r="12" fill={secondary} opacity="0.3" />
          <circle cx="70" cy="58" r="5" fill="#F3EFE9" />
          <path
            d="M70 30 V36 M70 80 V86 M42 58 H48 M92 58 H98"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
    case "trophy":
      return (
        <g>
          <path
            d="M52 36 H88 V52 C88 64 80 72 70 72 C60 72 52 64 52 52 Z"
            fill={accent}
            opacity="0.25"
            stroke={accent}
            strokeWidth="2.5"
          />
          <path
            d="M52 42 H43 C43 52 46 57 52 58 M88 42 H97 C97 52 94 57 88 58"
            fill="none"
            stroke={secondary}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path d="M70 72 V83 M58 84 H82" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "ticket":
      return (
        <g>
          <path
            d="M36 42 H104 V53 C100 53 100 63 104 63 V74 H36 V63 C40 63 40 53 36 53 Z"
            fill="#1D1D22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <line
            x1="56"
            y1="44"
            x2="56"
            y2="72"
            stroke={secondary}
            strokeWidth="2"
            strokeDasharray="3 3"
          />
          <polygon points="75,51 75,65 88,58" fill={accent} />
        </g>
      );
    case "sunburst":
      return (
        <g>
          <circle cx="70" cy="58" r="18" fill={accent} opacity="0.28" stroke={accent} strokeWidth="2.5" />
          <circle cx="70" cy="58" r="9" fill={secondary} />
          <path
            d="M70 30 V36 M70 80 V86 M42 58 H48 M92 58 H98 M50 38 L55 43 M85 73 L90 78 M90 38 L85 43 M55 73 L50 78"
            stroke={secondary}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
    case "coffee":
      return (
        <g>
          <path
            d="M48 48 H86 V67 C86 76 78 82 67 82 C56 82 48 76 48 67 Z"
            fill="#1D1D22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <path
            d="M86 52 H93 C97 52 98 63 92 65 H86"
            fill="none"
            stroke={secondary}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M58 35 C56 39 60 41 58 44 M68 33 C66 37 70 39 68 43 M78 35 C76 39 80 41 78 44"
            fill="none"
            stroke={accent}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );
    case "flame":
      return (
        <g>
          <path
            d="M70 32 C82 44 90 55 86 68 C83 78 76 83 70 83 C62 83 54 76 54 65 C54 55 61 48 64 44 C64 51 68 53 71 49 C74 44 72 37 70 32 Z"
            fill={accent}
            opacity="0.3"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M70 55 C75 61 77 67 74 73 C72 76 68 76 66 72 C64 67 66 61 70 55 Z"
            fill={secondary}
          />
        </g>
      );
    case "heart":
      return (
        <path
          d="M70 80 C70 80 42 64 42 47 C42 39 48 34 55 34 C61 34 66 38 70 43 C74 38 79 34 85 34 C92 34 98 39 98 47 C98 64 70 80 70 80 Z"
          fill={accent}
          opacity="0.28"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      );
    case "lock":
      return (
        <g>
          <path
            d="M56 52 V44 C56 36 62 31 70 31 C78 31 84 36 84 44 V52"
            fill="none"
            stroke={secondary}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect
            x="48"
            y="52"
            width="44"
            height="32"
            rx="8"
            fill="#1D1D22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <circle cx="70" cy="68" r="4.5" fill={accent} />
        </g>
      );
    case "star":
    default:
      return (
        <polygon
          points="70,32 78,49 97,52 83,65 86,83 70,74 54,83 57,65 43,52 62,49"
          fill={accent}
          opacity="0.28"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      );
  }
}

export function ArcenraySticker({
  id,
  size = 132,
  className,
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const sticker = getArcenraySticker(id);
  if (!sticker) return null;
  const gradId = `arc-grad-${sticker.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      role="img"
      aria-label={sticker.label}
      className={className}
      style={{ display: "block", flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={sticker.accent} />
          <stop offset="100%" stopColor={sticker.secondary} />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="132"
        height="132"
        rx="28"
        fill={sticker.bg}
        stroke={`url(#${gradId})`}
        strokeWidth="3"
      />
      <rect
        x="10"
        y="10"
        width="120"
        height="120"
        rx="22"
        fill="none"
        stroke="rgba(243, 239, 233, 0.08)"
        strokeWidth="1"
      />
      <text
        x="70"
        y="25"
        textAnchor="middle"
        fill={sticker.secondary}
        fontSize="8.5"
        fontWeight="700"
        letterSpacing="1.6"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {sticker.topText}
      </text>
      <StickerMotif sticker={sticker} />
      <rect
        x="14"
        y="96"
        width="112"
        height="26"
        rx="13"
        fill={sticker.accent}
        opacity="0.16"
      />
      <text
        x="70"
        y="113"
        textAnchor="middle"
        fill="#F3EFE9"
        fontSize={sticker.bottomText.length > 11 ? "9.5" : "11"}
        fontWeight="800"
        letterSpacing="0.8"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {sticker.bottomText}
      </text>
    </svg>
  );
}
