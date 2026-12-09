import { NextResponse, type NextRequest } from "next/server";
import {
  GOOGLE_MEET_NEW_URL,
  safeHttpsUrl,
  uuidSchema,
} from "@repo/shared";
import { getViewer } from "../../../../lib/session";

function hasGoogleCalendarOAuth() {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN,
  );
}

export async function GET() {
  const configured = hasGoogleCalendarOAuth();
  return NextResponse.json({
    configured,
    mode: configured ? "calendar_api" : "instant_launcher",
    launch_url: GOOGLE_MEET_NEW_URL,
  });
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getViewer();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: { room_id?: unknown; title?: unknown };
  try {
    body = (await request.json()) as { room_id?: unknown; title?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const roomIdParsed = uuidSchema.safeParse(body.room_id);
  if (!roomIdParsed.success) {
    return NextResponse.json({ error: "Invalid room_id" }, { status: 400 });
  }

  const { data: room, error: roomError } = await supabase
    .from("project_rooms")
    .select("id,owner_id,title")
    .eq("id", roomIdParsed.data)
    .maybeSingle();

  if (roomError || !room) {
    return NextResponse.json(
      { error: "Project room not found" },
      { status: 404 },
    );
  }
  if (room.owner_id !== user.id) {
    return NextResponse.json(
      { error: "Only the room creator can generate a call link" },
      { status: 403 },
    );
  }

  if (!hasGoogleCalendarOAuth()) {
    return NextResponse.json({
      configured: false,
      mode: "instant_launcher",
      launch_url: GOOGLE_MEET_NEW_URL,
    });
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
        refresh_token: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN!,
        grant_type: "refresh_token",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.json(
        {
          configured: false,
          mode: "instant_launcher",
          launch_url: GOOGLE_MEET_NEW_URL,
          warning: "Could not refresh Google Calendar token; falling back to Meet launcher.",
        },
        { status: 200 },
      );
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.json({
        configured: false,
        mode: "instant_launcher",
        launch_url: GOOGLE_MEET_NEW_URL,
      });
    }

    const start = new Date(Date.now() + 5 * 60 * 1000);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const eventTitle =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : `Arcenray · ${room.title}`;

    const eventRes = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: eventTitle,
          description: "Created from Arcenray Project Room",
          start: { dateTime: start.toISOString(), timeZone: "UTC" },
          end: { dateTime: end.toISOString(), timeZone: "UTC" },
          conferenceData: {
            createRequest: {
              requestId: `arcenray-${room.id}-${Date.now()}`,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      },
    );

    if (!eventRes.ok) {
      return NextResponse.json({
        configured: false,
        mode: "instant_launcher",
        launch_url: GOOGLE_MEET_NEW_URL,
      });
    }

    const eventJson = (await eventRes.json()) as {
      htmlLink?: string;
      conferenceData?: {
        entryPoints?: { entryPointType?: string; uri?: string }[];
      };
    };

    const rawMeetUri =
      eventJson.conferenceData?.entryPoints?.find(
        (ep) => ep.entryPointType === "video" && ep.uri,
      )?.uri ?? eventJson.conferenceData?.entryPoints?.[0]?.uri;

    const safeMeetUrl = safeHttpsUrl(rawMeetUri, 500);
    if (!safeMeetUrl) {
      return NextResponse.json({
        configured: false,
        mode: "instant_launcher",
        launch_url: GOOGLE_MEET_NEW_URL,
      });
    }

    const { error: updateError } = await supabase
      .from("project_rooms")
      .update({
        huddle_url: safeMeetUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", room.id);

    if (updateError) {
      return NextResponse.json(
        { error: "Generated Google Meet link but could not save to room." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      configured: true,
      mode: "calendar_api",
      huddle_url: safeMeetUrl,
      event_url: safeHttpsUrl(eventJson.htmlLink, 1000),
    });
  } catch {
    return NextResponse.json({
      configured: false,
      mode: "instant_launcher",
      launch_url: GOOGLE_MEET_NEW_URL,
    });
  }
}
