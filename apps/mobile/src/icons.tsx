import Svg, { Path, Circle, Rect, type SvgProps } from "react-native-svg";

/** Exact stroke paths from the accepted web icons (apps/web/components/icons.tsx). */
export function TabIcon({
  name,
  color,
  size,
}: {
  name: "home" | "loop" | "board" | "search" | "chats" | "account";
  color: SvgProps["stroke"];
  size: number;
}) {
  return (
    <Svg
      accessible={false}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "home" ? (
        <Path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />
      ) : name === "loop" ? (
        <Path d="M12 12c-2-3-3.5-4.5-5.5-4.5a4.5 4.5 0 0 0 0 9c2 0 3.5-1.5 5.5-4.5s3.5-4.5 5.5-4.5a4.5 4.5 0 0 1 0 9c-2 0-3.5-1.5-5.5-4.5Z" />
      ) : name === "board" ? (
        <>
          <Path d="M9 4h6v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V4z" />
          <Path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3" />
          <Path d="M8 12h8M8 16h5" />
        </>
      ) : name === "search" ? (
        <>
          <Circle cx={11} cy={11} r={7} />
          <Path d="m20 20-3.5-3.5" />
        </>
      ) : name === "chats" ? (
        <Path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" />
      ) : (
        <>
          <Circle cx={12} cy={8} r={4} />
          <Path d="M4 21a8 8 0 0 1 16 0" />
        </>
      )}
    </Svg>
  );
}

type IconProps = {
  size?: number;
  color?: string;
};

function Base({
  size = 20,
  color = "currentColor",
  children,
  fill = "none",
  strokeWidth = 1.7,
}: IconProps & {
  children: React.ReactNode;
  fill?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      accessible={false}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export const IconPlay = ({ size = 16, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color} fill={color} strokeWidth={0}>
    <Path d="M8 5v14l11-7z" />
  </Base>
);

export const IconHeart = ({
  size = 18,
  color = "currentColor",
  filled = false,
}: IconProps & { filled?: boolean }) => (
  <Base size={size} color={color} fill={filled ? "currentColor" : "none"}>
    <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </Base>
);

export const IconBookmark = ({
  size = 18,
  color = "currentColor",
  filled = false,
}: IconProps & { filled?: boolean }) => (
  <Base size={size} color={color} fill={filled ? "currentColor" : "none"}>
    <Path d="M6 4h12v17l-6-4-6 4z" />
  </Base>
);

export const IconShare = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />
  </Base>
);

export const IconFlag = ({ size = 16, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </Base>
);

export const IconPin = ({ size = 16, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z" />
    <Circle cx={12} cy={10} r={2.2} />
  </Base>
);

export const IconCheck = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M5 12.5 10 17l9-10" />
  </Base>
);

export const IconCheckDouble = ({
  size = 18,
  color = "currentColor",
}: IconProps) => (
  <Base size={size} color={color} strokeWidth={2}>
    <Path d="M2.5 13 7 17.5 15.5 7" />
    <Path d="M9 13l4.5 4.5L22 7" />
  </Base>
);

export const IconClock = ({
  size = 18,
  color = "currentColor",
}: IconProps) => (
  <Base size={size} color={color}>
    <Circle cx={12} cy={12} r={8.25} />
    <Path d="M12 7.5V12l3 2" />
  </Base>
);

export const IconSend = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M4 12 20 4l-6 16-3-7z" />
  </Base>
);

export const IconSearch = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Circle cx={11} cy={11} r={7} />
    <Path d="m20 20-3.5-3.5" />
  </Base>
);

export const IconChevron = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M9 5l7 7-7 7" />
  </Base>
);

export const IconChevronLeft = ({ size = 20, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M15 5l-7 7 7 7" />
  </Base>
);

export const IconChevronDown = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M5 9l7 7 7-7" />
  </Base>
);

export const IconChevronUp = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M5 15l7-7 7 7" />
  </Base>
);

export const IconPause = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color} fill={color} strokeWidth={0}>
    <Path d="M6 4h4v16H6zM14 4h4v16h-4z" />
  </Base>
);

export const IconVolume = ({
  size = 20,
  color = "currentColor",
  muted = false,
}: IconProps & { muted?: boolean }) => (
  <Base size={size} color={color}>
    <Path d="M4 9v6h4l5 4V5L8 9z" />
    {muted ? (
      <Path d="m16 9 5 6M21 9l-5 6" />
    ) : (
      <>
        <Path d="M16 9.5a4 4 0 0 1 0 5" />
        <Path d="M18.5 7a7.5 7.5 0 0 1 0 10" />
      </>
    )}
  </Base>
);

export const IconExpand = ({ size = 20, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </Base>
);

export const IconRewind = ({ size = 22, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M4 9a8 8 0 1 1-1 6" />
    <Path d="M4 4v5h5" />
  </Base>
);

export const IconForward = ({ size = 22, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M20 9a8 8 0 1 0 1 6" />
    <Path d="M20 4v5h-5" />
  </Base>
);

export const IconClose = ({ size = 20, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Base>
);

export const IconMessage = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" />
  </Base>
);

export const IconPlus = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 5v14M5 12h14" />
  </Base>
);

export const IconSettings = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Circle cx={12} cy={12} r={3} />
    <Path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1L14.5 3h-5L9 5.9a7 7 0 0 0-1.7 1L5 6l-2 3.4 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.7 1L9.5 21h5l.5-2.9a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5a7 7 0 0 0 .1-1z" />
  </Base>
);

export const IconSpark = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color} fill="currentColor" strokeWidth={0}>
    <Path d="M12 2l1.9 5.6L20 9.5l-5.4 2.7L12 18l-2.6-5.8L4 9.5l6.1-1.9z" />
  </Base>
);

/** Google "G" mark for the OAuth button (brand colours). */
export const IconGoogle = ({ size = 18 }: { size?: number }) => (
  <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <Path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
    />
    <Path
      fill="#FBBC05"
      d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09z"
    />
    <Path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
    />
  </Svg>
);

export const IconMic = (props: IconProps) => (
  <Base {...props}>
    <Path d="M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6" />
  </Base>
);

export const IconStop = ({ size, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color} fill={color} strokeWidth={0}>
    <Path d="M6 6h12v12H6z" />
  </Base>
);

export const IconSmile = (props: IconProps) => (
  <Base {...props}>
    <Circle cx={12} cy={12} r={9} />
    <Path d="M8 14a4.5 4.5 0 0 0 8 0M9 9h.01M15 9h.01" />
  </Base>
);

export const IconReply = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M9 14 4 9l5-5" />
    <Path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5V20" />
  </Base>
);

export const IconPaperclip = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="m21.4 11.1-8.8 8.8a5.5 5.5 0 0 1-7.8-7.8l9.2-9.2a3.7 3.7 0 0 1 5.2 5.2l-9.2 9.2a1.8 1.8 0 0 1-2.6-2.6l8.5-8.5" />
  </Base>
);

export const IconImage = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Rect x={3.5} y={4.5} width={17} height={15} rx={2.5} />
    <Circle cx={9} cy={9.5} r={1.5} />
    <Path d="m20.5 15.5-5-5L5 20" />
  </Base>
);

export const IconFile = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
    <Path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h4.5" />
  </Base>
);

export const IconTrash = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M4 7h16M9.5 4h5M10 11v6M14 11v6M6 7l1 13a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 20l1-13" />
  </Base>
);

export const IconEdit = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </Base>
);

export const IconCopy = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Rect x={9} y={9} width={11} height={11} rx={2} />
    <Path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5V4.5A1.5 1.5 0 0 1 4 3h9a1.5 1.5 0 0 1 1.5 1.5V6" />
  </Base>
);

export const IconMore = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color} fill={color} strokeWidth={0}>
    <Circle cx={5.5} cy={12} r={1.6} />
    <Circle cx={12} cy={12} r={1.6} />
    <Circle cx={18.5} cy={12} r={1.6} />
  </Base>
);

export const IconArrowDown = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 5v14M6 13l6 6 6-6" />
  </Base>
);

export const IconDownload = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
  </Base>
);

export const IconFilm = ({ size = 18, color = "currentColor" }: IconProps) => (
  <Base size={size} color={color}>
    <Rect x={3.5} y={5} width={17} height={14} rx={2} />
    <Path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4" />
  </Base>
);
