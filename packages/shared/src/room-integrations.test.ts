import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGoogleCalendarEventUrl,
  buildIcsInvite,
  buildJitsiRoomUrl,
  computeGoldenHours,
  describeWeatherCode,
  detectMeetingProvider,
  fetchShootWeather,
  parseRoomMediaUrl,
} from "./room-integrations.ts";

test("detectMeetingProvider identifies Meet, Jitsi, Zoom, Teams, and rejects non-https", () => {
  assert.deepEqual(detectMeetingProvider("https://meet.google.com/abc-defg-hij"), {
    id: "google_meet",
    label: "Google Meet",
  });
  assert.deepEqual(detectMeetingProvider("https://meet.ffmuc.net/Arcenray-demo"), {
    id: "jitsi",
    label: "Jitsi Meet",
  });
  assert.deepEqual(detectMeetingProvider("https://us02web.zoom.us/j/123"), {
    id: "zoom",
    label: "Zoom",
  });
  assert.equal(detectMeetingProvider("http://meet.google.com/abc"), null);
  assert.equal(detectMeetingProvider("javascript:alert(1)"), null);
});

test("buildJitsiRoomUrl produces a deterministic safe https room URL", () => {
  const url = buildJitsiRoomUrl(
    "2676c642-6f87-4913-9040-ecc1c97aafdb",
    "Monsoon Static (Cut 2)!",
  );
  assert.equal(url, "https://meet.ffmuc.net/Arcenray-monsoon-static-cut-2-2676c642");
});

test("buildGoogleCalendarEventUrl and buildIcsInvite format valid calendar payloads", () => {
  const start = new Date("2026-12-10T10:00:00Z");
  const gcal = buildGoogleCalendarEventUrl({
    title: "Table Read",
    details: "Join https://meet.google.com/abc-defg-hij",
    location: "Mumbai",
    startDate: start,
    durationMinutes: 45,
  });
  assert.ok(gcal.startsWith("https://calendar.google.com/calendar/render?"));
  assert.ok(gcal.includes("20261210T100000Z%2F20261210T104500Z"));

  const ics = buildIcsInvite({
    uid: "room-123",
    title: "Table Read, Day 1",
    description: "Line 1\nLine 2; test",
    location: "Mumbai, IN",
    url: "https://meet.google.com/abc-defg-hij",
    startDate: start,
    durationMinutes: 60,
  });
  assert.ok(ics.includes("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("SUMMARY:Table Read\\, Day 1\r\n"));
  assert.ok(ics.includes("DESCRIPTION:Line 1\\nLine 2\\; test\r\n"));
  assert.ok(ics.includes("URL:https://meet.google.com/abc-defg-hij\r\n"));
});

test("parseRoomMediaUrl recognizes YouTube, Vimeo, Drive, Docs, SoundCloud, Loom, and direct media", () => {
  const yt = parseRoomMediaUrl("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
  assert.equal(yt?.provider, "youtube");
  assert.equal(
    yt?.mode === "embed" ? yt.embedUrl : null,
    "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?rel=0&modestbranding=1",
  );

  const vimeo = parseRoomMediaUrl("https://vimeo.com/76979871");
  assert.equal(vimeo?.provider, "vimeo");
  assert.equal(
    vimeo?.mode === "embed" ? vimeo.embedUrl : null,
    "https://player.vimeo.com/video/76979871?dnt=1",
  );

  const drive = parseRoomMediaUrl(
    "https://drive.google.com/file/d/1AbCdEfGhIjK/view?usp=sharing",
  );
  assert.equal(drive?.provider, "google_drive");
  assert.equal(
    drive?.mode === "embed" ? drive.embedUrl : null,
    "https://drive.google.com/file/d/1AbCdEfGhIjK/preview",
  );

  const gdoc = parseRoomMediaUrl("https://docs.google.com/document/d/doc123/edit");
  assert.equal(gdoc?.provider, "google_docs");
  assert.equal(
    gdoc?.mode === "embed" ? gdoc.embedUrl : null,
    "https://docs.google.com/document/d/doc123/preview",
  );

  const sc = parseRoomMediaUrl("https://soundcloud.com/artist/track-name");
  assert.equal(sc?.provider, "soundcloud");
  assert.equal(sc?.kind, "audio");

  const loom = parseRoomMediaUrl("https://www.loom.com/share/abc123def456");
  assert.equal(loom?.provider, "loom");

  const mp4 = parseRoomMediaUrl("https://cdn.arcenray.com/cuts/cut1.mp4");
  assert.equal(mp4?.provider, "direct_video");

  assert.equal(parseRoomMediaUrl("http://youtube.com/watch?v=aqz-KE-bpKQ"), null);
});

test("computeGoldenHours, describeWeatherCode, and fetchShootWeather handle Open-Meteo payloads", async () => {
  assert.equal(describeWeatherCode(0), "Clear sky");
  assert.equal(describeWeatherCode(95), "Thunderstorm");
  assert.deepEqual(
    computeGoldenHours("2026-12-10T06:45", "2026-12-10T18:05"),
    {
      sunrise: "06:45",
      sunset: "18:05",
      morningGoldenHour: "06:45 – 07:45",
      eveningGoldenHour: "17:05 – 18:05",
    },
  );

  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("geocoding-api")) {
      return new Response(
        JSON.stringify({
          results: [{ name: "Mumbai", country: "India", latitude: 19.07, longitude: 72.87 }],
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        daily: {
          time: ["2026-12-10"],
          weather_code: [1],
          temperature_2m_min: [22.4],
          temperature_2m_max: [31.6],
          sunrise: ["2026-12-10T07:01"],
          sunset: ["2026-12-10T18:03"],
          precipitation_probability_max: [10],
        },
      }),
      { status: 200 },
    );
  };

  const weather = await fetchShootWeather("Mumbai", mockFetch);
  assert.deepEqual(weather, {
    city: "Mumbai",
    country: "India",
    date: "2026-12-10",
    condition: "Partly cloudy",
    tempMinC: 22,
    tempMaxC: 32,
    precipitationProbability: 10,
    sunrise: "07:01",
    sunset: "18:03",
    morningGoldenHour: "07:01 – 08:01",
    eveningGoldenHour: "17:03 – 18:03",
  });
});
