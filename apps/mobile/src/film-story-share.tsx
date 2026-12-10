import { type ComponentRef, useMemo, useRef, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  Share,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import { LogoMark } from "./brand";
import { config, publicMediaUrl } from "./config";
import {
  STORY_EXPORT_HEIGHT,
  STORY_EXPORT_WIDTH,
  STORY_THEMES,
  STORY_THEME_META,
  buildStoryCardModel,
  type StoryFilmInput,
  type StoryTheme,
} from "./film-story-card";
import { IconClose, IconShare } from "./icons";
import { colors, fonts, radius } from "./theme";
import { Button, IconButton, Notice, haptic } from "./ui";
import { Avatar } from "./visuals";

const spectrumHero = require("../assets/spectrum-hero.webp");
const spectrumStrip = require("../assets/spectrum-strip.webp");

const CARD_WIDTH = 320;
const CARD_HEIGHT = Math.round(CARD_WIDTH * (16 / 9)); // 569px (9:16)

export function FilmStoryCard({
  film,
  theme,
  onImageReady,
}: {
  film: StoryFilmInput;
  theme: StoryTheme;
  onImageReady?: () => void;
}) {
  const model = useMemo(() => buildStoryCardModel(film), [film]);
  const posterUrl = useMemo(
    () => publicMediaUrl(config.mediaOrigin, film.posterKey),
    [film.posterKey],
  );

  if (theme === "poster") {
    return (
      <View
        style={{
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          backgroundColor: colors.void,
          overflow: "hidden",
          justifyContent: "space-between",
        }}
      >
        <Image
          source={posterUrl ? { uri: posterUrl } : spectrumHero}
          resizeMode="cover"
          onLoadEnd={onImageReady}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            width: CARD_WIDTH,
            height: CARD_HEIGHT,
          }}
        />
        <LinearGradient
          colors={["rgba(14,15,14,0.78)", "rgba(14,15,14,0)"]}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            height: 140,
          }}
        />
        <LinearGradient
          colors={[
            "rgba(14,15,14,0)",
            "rgba(14,15,14,0.88)",
            "#0E0F0E",
          ]}
          locations={[0, 0.38, 0.78]}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 310,
          }}
        />

        {/* Top Bar */}
        <View
          style={{
            paddingHorizontal: 22,
            paddingTop: 22,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <LogoMark size={17} />
            <Text
              style={{
                color: colors.bone,
                fontFamily: fonts.extraBold,
                fontSize: 16,
                letterSpacing: -0.5,
                lineHeight: 18,
              }}
              allowFontScaling={false}
            >
              arcenray.
            </Text>
          </View>
        </View>

        {/* Lower Third */}
        <View style={{ paddingHorizontal: 22, paddingBottom: 22, gap: 10 }}>
          <Text
            style={{
              color: colors.orange,
              fontFamily: fonts.monoBold,
              fontSize: 10,
              letterSpacing: 2.0,
              lineHeight: 14,
            }}
            numberOfLines={1}
            allowFontScaling={false}
          >
            {model.kicker}
          </Text>
          <Text
            style={{
              color: colors.bone,
              fontFamily: fonts.extraBold,
              fontSize: model.titleSize,
              lineHeight: model.titleLineHeight,
              letterSpacing: -0.8,
            }}
            numberOfLines={2}
            allowFontScaling={false}
          >
            {model.title}
          </Text>

          {model.creatorName ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginTop: 2,
              }}
            >
              <Avatar
                picKey={film.creatorPicKey}
                name={model.creatorName}
                size={22}
              />
              <Text
                style={{
                  color: colors.textSoft,
                  fontFamily: fonts.semibold,
                  fontSize: 12,
                  lineHeight: 16,
                }}
                numberOfLines={1}
                allowFontScaling={false}
              >
                A film by {model.creatorName}
              </Text>
            </View>
          ) : null}

          {model.metaLine ? (
            <Text
              style={{
                color: colors.muted,
                fontFamily: fonts.mono,
                fontSize: 10,
                letterSpacing: 0.6,
                lineHeight: 14,
              }}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {model.metaLine}
            </Text>
          ) : null}

          <Image
            source={spectrumStrip}
            resizeMode="cover"
            style={{ width: "100%", height: 2, marginTop: 4, borderRadius: 2 }}
          />

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: 4,
            }}
          >
            <Text
              style={{
                color: colors.bone,
                fontFamily: fonts.extraBold,
                fontSize: 13,
                letterSpacing: -0.2,
                lineHeight: 16,
              }}
              allowFontScaling={false}
            >
              Watch on arcenray.com
            </Text>
            <Text
              style={{
                color: colors.muted,
                fontFamily: fonts.bold,
                fontSize: 14,
                lineHeight: 16,
              }}
              allowFontScaling={false}
            >
              ↗
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (theme === "archive") {
    return (
      <View
        style={{
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          backgroundColor: colors.bone,
          overflow: "hidden",
          justifyContent: "space-between",
        }}
      >
        <Image
          source={spectrumStrip}
          resizeMode="cover"
          style={{ width: CARD_WIDTH, height: 4 }}
        />

        <View
          style={{
            flex: 1,
            paddingHorizontal: 22,
            paddingTop: 18,
            paddingBottom: 20,
            justifyContent: "space-between",
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text
              style={{
                color: colors.void,
                fontFamily: fonts.monoBold,
                fontSize: 10,
                letterSpacing: 1.8,
                lineHeight: 14,
              }}
              allowFontScaling={false}
            >
              ARCENRAY ARCHIVE
            </Text>
            <Text
              style={{
                color: colors.void,
                fontFamily: fonts.extraBold,
                fontSize: 16,
                letterSpacing: -0.5,
                lineHeight: 18,
              }}
              allowFontScaling={false}
            >
              arcenray.
            </Text>
          </View>

          {/* Framed Poster */}
          <View
            style={{
              alignItems: "center",
              justifyContent: "center",
              marginVertical: 10,
            }}
          >
            <View
              style={{
                width: 184,
                aspectRatio: 2 / 3,
                borderRadius: 6,
                overflow: "hidden",
                backgroundColor: colors.graphite,
                borderWidth: 1,
                borderColor: "rgba(14,15,14,0.14)",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.16,
                shadowRadius: 16,
                elevation: 8,
              }}
            >
              <Image
                source={posterUrl ? { uri: posterUrl } : spectrumHero}
                resizeMode="cover"
                onLoadEnd={onImageReady}
                style={{ width: "100%", height: "100%" }}
              />
            </View>
          </View>

          {/* Editorial Metadata */}
          <View style={{ gap: 10 }}>
            <View style={{ gap: 5 }}>
              <Text
                style={{
                  color: colors.ember,
                  fontFamily: fonts.monoBold,
                  fontSize: 9.5,
                  letterSpacing: 1.9,
                  lineHeight: 13,
                }}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {model.kicker}
              </Text>
              <Text
                style={{
                  color: colors.void,
                  fontFamily: fonts.extraBold,
                  fontSize: model.titleSize,
                  lineHeight: model.titleLineHeight,
                  letterSpacing: -0.8,
                }}
                numberOfLines={2}
                allowFontScaling={false}
              >
                {model.title}
              </Text>
            </View>

            <View
              style={{
                height: 1,
                backgroundColor: "rgba(14,15,14,0.14)",
              }}
            />

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: 10,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    color: "rgba(14,15,14,0.55)",
                    fontFamily: fonts.monoBold,
                    fontSize: 8.5,
                    letterSpacing: 1.4,
                    lineHeight: 12,
                  }}
                  allowFontScaling={false}
                >
                  DIRECTED BY
                </Text>
                <Text
                  style={{
                    color: colors.void,
                    fontFamily: fonts.bold,
                    fontSize: 13,
                    lineHeight: 17,
                  }}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {model.creatorName ?? "Arcenray Creator"}
                </Text>
              </View>
              {model.specs.length > 0 ? (
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  <Text
                    style={{
                      color: "rgba(14,15,14,0.65)",
                      fontFamily: fonts.mono,
                      fontSize: 9.5,
                      lineHeight: 13,
                      textAlign: "right",
                    }}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {model.specs.slice(0, 2).join(" · ")}
                  </Text>
                  {model.specs.length > 2 ? (
                    <Text
                      style={{
                        color: "rgba(14,15,14,0.65)",
                        fontFamily: fonts.mono,
                        fontSize: 9.5,
                        lineHeight: 13,
                        textAlign: "right",
                      }}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      {model.specs.slice(2).join(" · ")}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* Footer CTA */}
            <View
              style={{
                marginTop: 4,
                backgroundColor: colors.void,
                borderRadius: radius.pill,
                paddingHorizontal: 16,
                paddingVertical: 11,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <LogoMark size={15} />
                <Text
                  style={{
                    color: colors.bone,
                    fontFamily: fonts.bold,
                    fontSize: 12.5,
                    lineHeight: 16,
                  }}
                  allowFontScaling={false}
                >
                  Watch on arcenray.com
                </Text>
              </View>
              <Text
                style={{
                  color: colors.bone,
                  fontFamily: fonts.bold,
                  fontSize: 13,
                  lineHeight: 16,
                }}
                allowFontScaling={false}
              >
                ↗
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // Default: "screening" (A24 Void Editorial)
  return (
    <View
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        backgroundColor: colors.void,
        overflow: "hidden",
        justifyContent: "space-between",
      }}
    >
      <Image
        source={spectrumStrip}
        resizeMode="cover"
        style={{ width: CARD_WIDTH, height: 3 }}
      />

      <View
        style={{
          flex: 1,
          paddingHorizontal: 22,
          paddingTop: 18,
          paddingBottom: 20,
          justifyContent: "space-between",
        }}
      >
        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <LogoMark size={17} />
            <Text
              style={{
                color: colors.bone,
                fontFamily: fonts.extraBold,
                fontSize: 16,
                letterSpacing: -0.5,
                lineHeight: 18,
              }}
              allowFontScaling={false}
            >
              arcenray.
            </Text>
          </View>
          <Text
            style={{
              color: colors.muted,
              fontFamily: fonts.monoBold,
              fontSize: 9.5,
              letterSpacing: 1.6,
              lineHeight: 13,
            }}
            allowFontScaling={false}
          >
            NOW STREAMING
          </Text>
        </View>

        {/* Centered 2:3 Framed Poster */}
        <View
          style={{
            alignItems: "center",
            justifyContent: "center",
            marginVertical: 10,
          }}
        >
          <View
            style={{
              width: 184,
              aspectRatio: 2 / 3,
              borderRadius: 12,
              overflow: "hidden",
              backgroundColor: colors.graphite,
              borderWidth: 1,
              borderColor: "rgba(243,239,233,0.16)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 14 },
              shadowOpacity: 0.5,
              shadowRadius: 24,
              elevation: 14,
            }}
          >
            <Image
              source={posterUrl ? { uri: posterUrl } : spectrumHero}
              resizeMode="cover"
              onLoadEnd={onImageReady}
              style={{ width: "100%", height: "100%" }}
            />
          </View>
        </View>

        {/* Editorial Block */}
        <View style={{ gap: 10 }}>
          <View style={{ gap: 5 }}>
            <Text
              style={{
                color: colors.orange,
                fontFamily: fonts.monoBold,
                fontSize: 9.5,
                letterSpacing: 1.9,
                lineHeight: 13,
              }}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {model.kicker}
            </Text>
            <Text
              style={{
                color: colors.bone,
                fontFamily: fonts.extraBold,
                fontSize: model.titleSize,
                lineHeight: model.titleLineHeight,
                letterSpacing: -0.8,
              }}
              numberOfLines={2}
              allowFontScaling={false}
            >
              {model.title}
            </Text>
          </View>

          <View
            style={{
              height: 1,
              backgroundColor: "rgba(243,239,233,0.12)",
            }}
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 10,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  color: colors.faint,
                  fontFamily: fonts.monoBold,
                  fontSize: 8.5,
                  letterSpacing: 1.4,
                  lineHeight: 12,
                }}
                allowFontScaling={false}
              >
                A FILM BY
              </Text>
              <Text
                style={{
                  color: colors.bone,
                  fontFamily: fonts.bold,
                  fontSize: 13,
                  lineHeight: 17,
                }}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {model.creatorName ?? "Arcenray Creator"}
              </Text>
            </View>
            {model.specs.length > 0 ? (
              <View style={{ alignItems: "flex-end", gap: 2 }}>
                <Text
                  style={{
                    color: colors.muted,
                    fontFamily: fonts.mono,
                    fontSize: 9.5,
                    lineHeight: 13,
                    textAlign: "right",
                  }}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {model.specs.slice(0, 2).join(" · ")}
                </Text>
                {model.specs.length > 2 ? (
                  <Text
                    style={{
                      color: colors.muted,
                      fontFamily: fonts.mono,
                      fontSize: 9.5,
                      lineHeight: 13,
                      textAlign: "right",
                    }}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {model.specs.slice(2).join(" · ")}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Footer CTA Pill */}
          <View
            style={{
              marginTop: 4,
              backgroundColor: colors.graphiteRaised,
              borderWidth: 1,
              borderColor: "rgba(243,239,233,0.14)",
              borderRadius: radius.pill,
              paddingHorizontal: 16,
              paddingVertical: 11,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 99,
                  backgroundColor: colors.ember,
                }}
              />
              <Text
                style={{
                  color: colors.bone,
                  fontFamily: fonts.bold,
                  fontSize: 12.5,
                  lineHeight: 16,
                }}
                allowFontScaling={false}
              >
                Watch on arcenray.com
              </Text>
            </View>
            <Text
              style={{
                color: colors.muted,
                fontFamily: fonts.bold,
                fontSize: 13,
                lineHeight: 16,
              }}
              allowFontScaling={false}
            >
              ↗
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

export function FilmStoryShareModal({
  visible,
  onClose,
  film,
}: {
  visible: boolean;
  onClose: () => void;
  film: StoryFilmInput;
}) {
  const insets = useSafeAreaInsets();
  const { height: winHeight, width: winWidth } = useWindowDimensions();
  const [theme, setTheme] = useState<StoryTheme>("screening");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const model = useMemo(() => buildStoryCardModel(film), [film]);

  function handleClose() {
    setError(null);
    setBusy(false);
    onClose();
  }

  const availableHeight = Math.max(
    260,
    winHeight - insets.top - insets.bottom - 270,
  );
  const availableWidth = Math.max(220, winWidth - 40);
  const scale = Math.min(
    1,
    availableHeight / CARD_HEIGHT,
    availableWidth / CARD_WIDTH,
  );
  const previewW = Math.round(CARD_WIDTH * scale);
  const previewH = Math.round(CARD_HEIGHT * scale);

  async function handleShareCard() {
    if (busy || !cardRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const uri = await captureRef(
        cardRef as Parameters<typeof captureRef>[0],
        {
          format: "png",
          quality: 1,
          result: "tmpfile",
          width: STORY_EXPORT_WIDTH,
          height: STORY_EXPORT_HEIGHT,
        },
      );
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setError(
          "Image sharing is unavailable on this device. Use Share film link below.",
        );
        return;
      }
      await Clipboard.setStringAsync(model.filmUrl).catch(() => {});
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: `Share ${model.title}`,
        UTI: "public.png",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate story card. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleShareLink() {
    setError(null);
    try {
      await Share.share({
        message: model.shareMessage,
        url: model.filmUrl,
      });
    } catch {
      // User dismissed or share cancelled
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.void,
          paddingTop: insets.top + 8,
          paddingBottom: Math.max(insets.bottom, 16),
          paddingHorizontal: 20,
          justifyContent: "space-between",
        }}
      >
        {/* Top Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 44,
          }}
        >
          <View>
            <Text
              style={{
                color: colors.bone,
                fontFamily: fonts.extraBold,
                fontSize: 20,
                letterSpacing: -0.4,
              }}
            >
              Share story
            </Text>
          </View>
          <IconButton
            label="Close share studio"
            onPress={handleClose}
            icon={<IconClose size={18} color={colors.bone} />}
          />
        </View>

        {/* Live 9:16 Card Preview */}
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingVertical: 8,
          }}
        >
          <View
            style={{
              width: previewW,
              height: previewH,
              borderRadius: 18,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: colors.lineStrong,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 14 },
              shadowOpacity: 0.55,
              shadowRadius: 28,
              elevation: 16,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
                transform: [{ scale }],
              }}
            >
              <View
                ref={cardRef}
                collapsable={false}
                style={{
                  width: CARD_WIDTH,
                  height: CARD_HEIGHT,
                  backgroundColor:
                    theme === "archive" ? colors.bone : colors.void,
                }}
              >
                <FilmStoryCard film={film} theme={theme} />
              </View>
            </View>
          </View>
        </View>

        {/* Controls & Actions */}
        <View style={{ gap: 12 }}>
          <Notice message={error} />

          {/* Theme Switcher */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              gap: 8,
            }}
          >
            {STORY_THEMES.map((t) => {
              const active = theme === t;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptic("light");
                    setTheme(t);
                  }}
                  style={({ pressed }) => ({
                    minHeight: 38,
                    paddingHorizontal: 16,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: active ? colors.bone : colors.lineStrong,
                    backgroundColor: active ? colors.bone : colors.graphite,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.82 : 1,
                  })}
                >
                  <Text
                    style={{
                      color: active ? colors.void : colors.bone,
                      fontFamily: fonts.bold,
                      fontSize: 13,
                    }}
                  >
                    {STORY_THEME_META[t].label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            title="Share Story Card"
            variant="accent"
            block
            busy={busy}
            disabled={busy}
            icon={<IconShare size={17} color={colors.white} />}
            onPress={() => void handleShareCard()}
          />
          <Button
            title="Share film link"
            variant="ghost"
            size="md"
            block
            onPress={() => void handleShareLink()}
          />
          <Text
            style={{
              color: colors.faint,
              fontFamily: fonts.regular,
              fontSize: 11.5,
              lineHeight: 16,
              textAlign: "center",
            }}
          >
            Film link copies automatically — paste it into a Story Link Sticker.
          </Text>
        </View>
      </View>
    </Modal>
  );
}
