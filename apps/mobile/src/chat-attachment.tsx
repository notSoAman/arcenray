import { useCallback, useEffect, useState } from "react";
import { AppState, Image, Linking, Pressable, Text, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { File, UploadType } from "expo-file-system";
import { formatAudioDuration, formatFileSize } from "@repo/shared";
import type { Api } from "./session";
import { Muted, Notice } from "./ui";
import { chatFileLimit } from "./chat-state";
import { IconDownload, IconPause, IconPlay } from "./icons";
import { ImageLightboxModal } from "./chat-modals";
import { colors, fonts } from "./theme";

export type SelectedChatFile = {
  uri: string;
  name: string;
  contentType: string;
  size: number;
  assetId?: string;
  uploaded?: boolean;
};

export function privateMediaUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".r2.cloudflarestorage.com") ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  ) {
    throw new Error("The file link is unavailable. Please try again.");
  }
  return url.toString();
}

export async function uploadChatFile(
  api: Api,
  conversation: string,
  selected: SelectedChatFile,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const file = new File(selected.uri);
  if (
    !file.exists ||
    file.size < 1 ||
    file.size > chatFileLimit ||
    file.size !== selected.size
  ) {
    throw new Error(
      "Choose a file up to 20 MB that is still available on this device.",
    );
  }
  if (!selected.uploaded) {
    const create = await api.chat.attachment.create({
      conversation_id: conversation,
      name: selected.name,
      content_type: selected.contentType,
      bytes: file.size,
    });
    if (create.error || !create.data) {
      throw new Error("Couldn’t start sending this file. Try again.");
    }
    selected.assetId = create.data.asset_id;
    const response = await file.upload(
      privateMediaUrl(create.data.upload_url),
      {
        httpMethod: "PUT",
        uploadType: UploadType.BINARY_CONTENT,
        headers: create.data.headers,
        signal,
        onProgress: ({ bytesSent }) =>
          progress(Math.min(99, Math.round((100 * bytesSent) / file.size))),
      },
    );
    if (response.status < 200 || response.status >= 300) {
      throw new Error("The file didn’t finish uploading. Try again.");
    }
    selected.uploaded = true;
  }
  signal.throwIfAborted();
  const complete = await api.chat.attachment.complete(selected.assetId!);
  if (complete.error || !complete.data) {
    throw new Error(
      "Your file uploaded, but couldn’t be confirmed yet. Try again.",
    );
  }
  progress(100);
  return complete.data.asset_id;
}

function AudioClip({
  url,
  active,
  activate,
  mine,
}: {
  url: string;
  active: boolean;
  activate: () => void;
  mine?: boolean;
}) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    if (!active) player.pause();
  }, [active, player]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => sub.remove();
  }, [player]);

  const duration = status.duration ?? 0;
  const current = status.currentTime ?? 0;
  const pct = duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minWidth: 210,
        paddingVertical: 6,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: mine ? "rgba(14,15,14,0.1)" : "rgba(14,15,14,0.4)",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause voice note" : "Play voice note"}
        onPress={() => {
          if (status.playing) player.pause();
          else {
            activate();
            if (status.didJustFinish) void player.seekTo(0);
            player.play();
          }
        }}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: colors.ember,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {status.playing ? (
          <IconPause size={14} color="#fff" />
        ) : (
          <IconPlay size={14} color="#fff" />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 5 }}>
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: mine ? "rgba(14,15,14,0.18)" : "rgba(243,239,233,0.18)",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${pct}%`,
              height: "100%",
              backgroundColor: mine ? colors.ember : colors.pink,
            }}
          />
        </View>
        <Text
          style={{
            fontFamily: fonts.mono,
            fontSize: 10.5,
            color: mine ? "rgba(14,15,14,0.65)" : colors.muted,
          }}
        >
          {formatAudioDuration(current)} / {formatAudioDuration(duration)}
        </Text>
      </View>
    </View>
  );
}

export function ChatAttachment({
  id,
  api,
  activeAudio,
  onAudio,
  mine,
}: {
  id: string;
  api: Api;
  activeAudio: string | null;
  onAudio: (id: string) => void;
  mine?: boolean;
}) {
  const [value, setValue] = useState<{
    url: string;
    name: string;
    content_type: string;
    bytes: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void api.chat.attachment
      .download(id)
      .then((reply) => {
        if (!active) return;
        if (reply.error || !reply.data) {
          setError("Couldn’t load this attachment.");
          return;
        }
        try {
          setError(null);
          setValue({ ...reply.data, url: privateMediaUrl(reply.data.url) });
        } catch {
          setError("This attachment is unavailable.");
        }
      })
      .catch(() => {
        if (active) setError("Couldn’t load this attachment.");
      });
    return () => {
      active = false;
    };
  }, [api, id, retry]);

  const refresh = useCallback(() => {
    setError(null);
    setRetry((x) => x + 1);
  }, []);

  useEffect(() => {
    const timer = setInterval(refresh, 240_000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (error) {
    return <Notice message={error} retry={refresh} />;
  }

  if (!value) {
    return <Muted>Loading attachment…</Muted>;
  }

  if (value.content_type.startsWith("image/")) {
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View image ${value.name}`}
          onPress={() => setLightboxOpen(true)}
        >
          <Image
            source={{ uri: value.url }}
            accessibilityLabel={value.name}
            style={{
              width: 240,
              maxWidth: "100%",
              height: 210,
              borderRadius: 12,
              backgroundColor: colors.void,
            }}
            resizeMode="cover"
            onError={() => setError("Image didn’t load. Try again.")}
          />
        </Pressable>
        <ImageLightboxModal
          visible={lightboxOpen}
          url={value.url}
          name={value.name}
          onClose={() => setLightboxOpen(false)}
        />
      </View>
    );
  }

  if (value.content_type.startsWith("audio/")) {
    return (
      <AudioClip
        key={value.url}
        url={value.url}
        active={activeAudio === id}
        activate={() => onAudio(id)}
        mine={mine}
      />
    );
  }

  const ext = value.name.split(".").pop()?.slice(0, 5).toUpperCase() || "FILE";
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        void Linking.openURL(value.url).catch(() =>
          setError("This device couldn’t open the file."),
        )
      }
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 10,
        borderRadius: 14,
        backgroundColor: mine ? "rgba(14,15,14,0.08)" : "rgba(14,15,14,0.45)",
      }}
    >
      <View
        style={{
          paddingHorizontal: 8,
          paddingVertical: 6,
          borderRadius: 8,
          backgroundColor: mine ? "rgba(194,35,75,0.14)" : "rgba(232,82,122,0.16)",
        }}
      >
        <Text
          style={{
            fontFamily: fonts.monoBold,
            fontSize: 10,
            color: mine ? colors.ember : colors.pink,
          }}
        >
          {ext}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: fonts.semibold,
            fontSize: 13,
            color: mine ? colors.void : colors.bone,
          }}
        >
          {value.name}
        </Text>
        <Text
          style={{
            fontFamily: fonts.mono,
            fontSize: 11,
            color: mine ? "rgba(14,15,14,0.65)" : colors.muted,
          }}
        >
          {formatFileSize(value.bytes)}
        </Text>
      </View>
      <IconDownload size={16} color={mine ? colors.void : colors.bone} />
    </Pressable>
  );
}
