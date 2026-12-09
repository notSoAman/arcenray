# Free 3rd-Party Integrations in Projects & Rooms

Arcenray's `/board` and project rooms (`/rooms/[id]` on web, `/room/[id]` on mobile) integrate free, zero-cost 3rd-party services for meetings, scheduling, shoot weather/golden hour, media embeds, and collaborative documents.

## Included Free Integrations

| Capability | Provider | Cost / Account Requirement |
| --- | --- | --- |
| Instant video calls | **Google Meet** (`meet.google.com/new` + optional Calendar API) & **Jitsi Meet** (`meet.ffmuc.net`) | Free; Jitsi requires zero accounts |
| Calendar scheduling | **Google Calendar** (`calendar.google.com/calendar/render`) & **RFC-5545 `.ics`** | Free |
| Shoot weather & Golden Hour | **Open-Meteo** (`geocoding-api.open-meteo.com` & `api.open-meteo.com`) | Free, no API key required |
| Video & audio embeds (Cuts & Audio) | **YouTube** (`youtube-nocookie.com`), **Vimeo** (`player.vimeo.com`), **Google Drive**, **SoundCloud**, **Loom** | Free |
| Collaborative docs & storyboards | **Google Docs**, **Google Sheets**, **Google Drive**, **Excalidraw** (`excalidraw.com`) | Free |

## Optional: Enable 1-Click Automated Google Meet Creation (`office.arcenray@gmail.com`)

Google's dedicated Meet REST API (`meet.googleapis.com/v2/spaces`) requires a paid Google Workspace plan, but the **Google Calendar API** generates Google Meet links for free on a personal `@gmail.com` account (`office.arcenray@gmail.com`).

Until OAuth credentials are added, clicking **Create Google Meet** in a project room opens `https://meet.google.com/new` and focuses the call-link input so the creator can paste and save the link in two clicks.

To enable 1-click automated Google Meet creation on `apps/web`:

1. Open [Google Cloud Console](https://console.cloud.google.com/) signed in as `office.arcenray@gmail.com` and select (or create) the Arcenray project.
2. Enable the **Google Calendar API** under **APIs & Services -> Library**.
3. Configure the **OAuth consent screen** (External, add `office.arcenray@gmail.com` as a Test User, scope `https://www.googleapis.com/auth/calendar.events`) and create a **Web application** OAuth 2.0 Client ID (add `https://developers.google.com/oauthplayground` as an authorized redirect URI if obtaining a refresh token via OAuth Playground).
4. Obtain a refresh token for `office.arcenray@gmail.com` with scope `https://www.googleapis.com/auth/calendar.events` and set these server-only environment variables in `apps/web/.env.local` (and production hosting env):
   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_CALENDAR_REFRESH_TOKEN`
