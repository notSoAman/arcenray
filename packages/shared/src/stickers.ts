export type ArcenrayStickerPackId = "onset" | "vibes" | "craft";

export type ArcenrayStickerMotif =
  | "slate"
  | "filmstrip"
  | "waveform"
  | "spotlight"
  | "trophy"
  | "ticket"
  | "sunburst"
  | "coffee"
  | "flame"
  | "heart"
  | "star"
  | "lock";

export type ArcenraySticker = {
  id: string;
  pack: ArcenrayStickerPackId;
  label: string;
  topText: string;
  bottomText: string;
  emojiFallback: string;
  accent: string;
  secondary: string;
  bg: string;
  motif: ArcenrayStickerMotif;
  keywords: string;
};

export const ARCENRAY_STICKER_PACKS: readonly {
  id: ArcenrayStickerPackId;
  label: string;
}[] = [
  { id: "onset", label: "On Set" },
  { id: "vibes", label: "Crew Vibes" },
  { id: "craft", label: "Sound & Craft" },
] as const;

export const ARCENRAY_STICKERS: readonly ArcenraySticker[] = [
  // On Set
  {
    id: "arc_action",
    pack: "onset",
    label: "ACTION!",
    topText: "SCENE 01",
    bottomText: "ACTION!",
    emojiFallback: "🎬",
    accent: "#FF3366",
    secondary: "#FF7A00",
    bg: "#121215",
    motif: "slate",
    keywords: "action slate clapperboard start shoot",
  },
  {
    id: "arc_wrap",
    pack: "onset",
    label: "THAT'S A WRAP",
    topText: "ROLL COMPLETE",
    bottomText: "THAT'S A WRAP",
    emojiFallback: "🎞️",
    accent: "#C8FF47",
    secondary: "#FF3366",
    bg: "#141614",
    motif: "filmstrip",
    keywords: "wrap finish done shoot",
  },
  {
    id: "arc_rolling",
    pack: "onset",
    label: "ROLLING",
    topText: "CAMERA",
    bottomText: "ROLLING",
    emojiFallback: "🎥",
    accent: "#E11D48",
    secondary: "#FF7A00",
    bg: "#171113",
    motif: "spotlight",
    keywords: "rolling record camera live",
  },
  {
    id: "arc_cut",
    pack: "onset",
    label: "CUT!",
    topText: "DIRECTOR",
    bottomText: "CUT!",
    emojiFallback: "✂️",
    accent: "#FF7A00",
    secondary: "#F3EFE9",
    bg: "#161311",
    motif: "slate",
    keywords: "cut stop take",
  },
  {
    id: "arc_golden_hour",
    pack: "onset",
    label: "GOLDEN HOUR",
    topText: "MAGIC LIGHT",
    bottomText: "GOLDEN HOUR",
    emojiFallback: "🌅",
    accent: "#FF9F1C",
    secondary: "#FF3366",
    bg: "#19130E",
    motif: "sunburst",
    keywords: "golden hour sun sunset light",
  },
  {
    id: "arc_silence",
    pack: "onset",
    label: "QUIET ON SET",
    topText: "SOUND SPEEDING",
    bottomText: "QUIET ON SET",
    emojiFallback: "🤫",
    accent: "#A78BFA",
    secondary: "#F3EFE9",
    bg: "#14121A",
    motif: "waveform",
    keywords: "quiet silence set sound",
  },
  {
    id: "arc_take_two",
    pack: "onset",
    label: "TAKE TWO",
    topText: "RESET",
    bottomText: "TAKE TWO",
    emojiFallback: "🔁",
    accent: "#38BDF8",
    secondary: "#C8FF47",
    bg: "#10151A",
    motif: "slate",
    keywords: "take two again reset",
  },
  {
    id: "arc_locked",
    pack: "onset",
    label: "PICTURE LOCK",
    topText: "FINAL CUT",
    bottomText: "PICTURE LOCK",
    emojiFallback: "🔒",
    accent: "#C8FF47",
    secondary: "#38BDF8",
    bg: "#111613",
    motif: "lock",
    keywords: "picture lock final edit",
  },

  // Crew Vibes
  {
    id: "arc_cinema",
    pack: "vibes",
    label: "ABSOLUTE CINEMA",
    topText: "10 / 10",
    bottomText: "ABSOLUTE CINEMA",
    emojiFallback: "🙌",
    accent: "#FF3366",
    secondary: "#C8FF47",
    bg: "#151118",
    motif: "star",
    keywords: "absolute cinema masterpiece peak",
  },
  {
    id: "arc_fire_shot",
    pack: "vibes",
    label: "FIRE SHOT",
    topText: "FRAME OF THE DAY",
    bottomText: "FIRE SHOT",
    emojiFallback: "🔥",
    accent: "#FF5E1A",
    secondary: "#FFD166",
    bg: "#19110E",
    motif: "flame",
    keywords: "fire shot frame lit",
  },
  {
    id: "arc_chefs_kiss",
    pack: "vibes",
    label: "CHEF'S KISS",
    topText: "PURE TASTE",
    bottomText: "CHEF'S KISS",
    emojiFallback: "🤌",
    accent: "#FF3366",
    secondary: "#F3EFE9",
    bg: "#171115",
    motif: "heart",
    keywords: "chefs kiss perfect love",
  },
  {
    id: "arc_mind_blown",
    pack: "vibes",
    label: "MIND BLOWN",
    topText: "WHOA",
    bottomText: "MIND BLOWN",
    emojiFallback: "🤯",
    accent: "#A855F7",
    secondary: "#FF3366",
    bg: "#16111B",
    motif: "sunburst",
    keywords: "mind blown crazy wow",
  },
  {
    id: "arc_oscar",
    pack: "vibes",
    label: "FESTIVAL READY",
    topText: "OFFICIAL",
    bottomText: "FESTIVAL READY",
    emojiFallback: "🏆",
    accent: "#FBBF24",
    secondary: "#FF7A00",
    bg: "#18150E",
    motif: "trophy",
    keywords: "festival award trophy premiere",
  },
  {
    id: "arc_send_cut",
    pack: "vibes",
    label: "SEND THE CUT",
    topText: "WAITING FOR",
    bottomText: "SEND THE CUT",
    emojiFallback: "🎞️",
    accent: "#38BDF8",
    secondary: "#FF3366",
    bg: "#11151B",
    motif: "ticket",
    keywords: "send cut link export",
  },
  {
    id: "arc_coffee",
    pack: "vibes",
    label: "NEED COFFEE",
    topText: "CALL TIME 5AM",
    bottomText: "NEED COFFEE",
    emojiFallback: "☕",
    accent: "#F59E0B",
    secondary: "#F3EFE9",
    bg: "#171411",
    motif: "coffee",
    keywords: "coffee chai tired morning",
  },
  {
    id: "arc_late_edit",
    pack: "vibes",
    label: "3AM EDIT",
    topText: "TIMELINE MODE",
    bottomText: "3AM EDIT",
    emojiFallback: "💻",
    accent: "#818CF8",
    secondary: "#C8FF47",
    bg: "#11121A",
    motif: "filmstrip",
    keywords: "3am edit night timeline",
  },

  // Sound & Craft
  {
    id: "arc_sound_check",
    pack: "craft",
    label: "SOUND CHECK",
    topText: "BOOM + MIX",
    bottomText: "SOUND CHECK",
    emojiFallback: "🎙️",
    accent: "#22D3EE",
    secondary: "#A78BFA",
    bg: "#10171A",
    motif: "waveform",
    keywords: "sound check mic audio boom",
  },
  {
    id: "arc_drop_score",
    pack: "craft",
    label: "DROP THE SCORE",
    topText: "MUSIC CUE",
    bottomText: "DROP THE SCORE",
    emojiFallback: "🎼",
    accent: "#FF3366",
    secondary: "#818CF8",
    bg: "#161119",
    motif: "waveform",
    keywords: "score music soundtrack composer",
  },
  {
    id: "arc_graded",
    pack: "craft",
    label: "COLOR GRADED",
    topText: "LOOK DEV",
    bottomText: "COLOR GRADED",
    emojiFallback: "🎨",
    accent: "#FF7A00",
    secondary: "#22D3EE",
    bg: "#141418",
    motif: "spotlight",
    keywords: "color grade lut look",
  },
  {
    id: "arc_no_notes",
    pack: "craft",
    label: "NO NOTES",
    topText: "APPROVED",
    bottomText: "NO NOTES",
    emojiFallback: "✅",
    accent: "#C8FF47",
    secondary: "#F3EFE9",
    bg: "#121712",
    motif: "star",
    keywords: "no notes approved clean",
  },
  {
    id: "arc_respect",
    pack: "craft",
    label: "RESPECT",
    topText: "CRAFT",
    bottomText: "RESPECT",
    emojiFallback: "🫡",
    accent: "#F3EFE9",
    secondary: "#FF3366",
    bg: "#141416",
    motif: "heart",
    keywords: "respect salute craft",
  },
  {
    id: "arc_collab",
    pack: "craft",
    label: "LET'S COLLAB",
    topText: "ARCENRAY",
    bottomText: "LET'S COLLAB",
    emojiFallback: "🤝",
    accent: "#FF3366",
    secondary: "#FF7A00",
    bg: "#161215",
    motif: "ticket",
    keywords: "collab crew team project",
  },
  {
    id: "arc_pitch",
    pack: "craft",
    label: "PITCH ME",
    topText: "STORY ROOM",
    bottomText: "PITCH ME",
    emojiFallback: "💡",
    accent: "#FBBF24",
    secondary: "#38BDF8",
    bg: "#171510",
    motif: "spotlight",
    keywords: "pitch idea story script",
  },
  {
    id: "arc_ship_it",
    pack: "craft",
    label: "SHIP IT",
    topText: "PREMIERE",
    bottomText: "SHIP IT",
    emojiFallback: "🚀",
    accent: "#C8FF47",
    secondary: "#FF7A00",
    bg: "#121713",
    motif: "flame",
    keywords: "ship publish release launch",
  },
] as const;

const STICKER_MAP = new Map(ARCENRAY_STICKERS.map((s) => [s.id, s]));

export function getArcenraySticker(
  id: string | null | undefined,
): ArcenraySticker | null {
  if (!id) return null;
  return STICKER_MAP.get(id) ?? null;
}

export function searchArcenrayStickers(
  query: string,
  pack: ArcenrayStickerPackId | "all" = "all",
): ArcenraySticker[] {
  const q = query.trim().toLowerCase();
  return ARCENRAY_STICKERS.filter((s) => {
    if (pack !== "all" && s.pack !== pack) return false;
    if (!q) return true;
    const hay = `${s.label} ${s.topText} ${s.keywords}`.toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}
