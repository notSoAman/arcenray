# Collaboration discovery — 15 November 2026

Owner: OpenCode lead integration engineer. Approved scope: people discovery →
public work/credits → existing private one-to-one messaging, on web and Android.
Branch: `feat/mobile-web-parity`. Preserve existing uncommitted mobile/web work.

## Implemented boundary

- Search offers **Find collaborators**, backed by the existing `search` SDK and
  `hybrid_search` RPC, not a client-side project feed. Browse public people without
  signing in; narrow by existing exact role/city filters.
- Profile films, filmmaker-listed credits, skills and “Made with” connections are
  the existing proof-of-work surfaces. Credits are attribution, not verification,
  open roles, invitations or evidence that someone is available for work.
- Profile guidance explains how to introduce a project through Message. Contact
  resolves the current viewer through the existing identity RPC and opens/reuses
  `open_conversation(p_other_user)`. It does not automatically send a message.
  Conversation navigation occurs only after a successful UUID response.
- Guests are directed to existing sign-in. Web retains its content return URL;
  Android retains its existing sign-in navigation (currently returns Home).
- The recipient reviews the introduction in existing private Chats and can reply
  there or open the sender's profile. There is no separate interest inbox.
- Search errors are distinct from zero matches; retry is explicit. Android uses
  the existing resource lifecycle to ignore superseded/unmounted search results.
  Profile work/credit query failures are not presented as an empty portfolio.
- Scope changes share a pure helper which preserves query/city and removes
  incompatible role/genre filters. No ranking or discovery SQL changes.

No dependency, API payload, database type, schema, RLS, auth configuration, cloud
resource or deployment change. Client checks supplement rather than replace RLS.
Tests use local fixtures at the API boundary; no fixtures are shipped as results.

## Missing project-brief contract — proposal only, NOT approved or implemented

Current migrations and generated types contain no persisted project/opportunity
or interest contract. The old credit-invitation functions introduced on 20 October
were dropped by `20261029230827_list_film_credits_without_confirmation.sql`.
Do not resurrect that workflow or represent a private film draft as a public brief.

A future, separately approved migration could add the following minimum contract:

1. `collaboration_briefs`: UUID `id`, UUID `owner_id`, bounded `title` and `brief`,
   canonical `roles_needed text[]`, optional `location_city`, `status`
   (`draft`/`open`/`closed`), UTC `created_at`/`updated_at`. A brief is distinct from
   a published film; no mandatory media, compensation, hiring or payment fields.
2. `collaboration_interests`: UUID `id`, `brief_id`, `profile_id`, bounded
   introduction `message`, `status` (`active`/`withdrawn`), UTC timestamps and a
   unique `(brief_id, profile_id)` constraint. No acceptance/hiring pipeline.
3. RLS: public reads only for open briefs from available, completed, unblocked
   owners; owners manage their own briefs. Interests are private to their author
   and the brief owner, never public. No user may submit interest for another
   profile, submit to their own brief, or bypass closed/blocked/unavailable checks.
4. Authenticated transactional `express_collaboration_interest(p_brief_id,
p_message)` and `withdraw_collaboration_interest(p_brief_id)` derive the actor
   from `private.current_profile_id()`; serialize against brief closure, enforce
   uniqueness/rate limits and never accept an authoritative caller-supplied user ID.
   Owner review uses RLS-backed reads, then the existing conversation RPC.
5. Migration/RLS negative tests, regenerated shared types and typed validators must
   precede clients. Test guests, cross-user writes/reads, guessed interest IDs,
   blocked pairs, closure races and repeated submissions.

Founder decisions still required: whether this minimal brief/interest model is
desired; brief visibility after closure; field limits/abuse controls; edit/delete
and retention semantics; whether interest needs a message or simply contact.
Names above are proposed, not new supported APIs. No migration has been authored
or applied. Founder approval is required before any such database work, merge or
deployment.

## Verification checklist

- Shared unit tests: scope transitions; guest/self contact; correct recipient;
  successful existing conversation; denied/empty/malformed responses; retry.
- Existing web and mobile tests and type checks; root lint/types/tests/build.
- Browser: guest Find collaborators, role/city scope switching, profile/credits,
  sign-in handoff; empty/error/loading states as reproducible.
- Authenticated send/receive and Android runtime require actual execution and are
  not established by passing unit tests or an Android export. See session handoff
  for actual results; no production data mutations are needed for static checks.

## Session evidence

- Shared: 14 tests pass (six new collaboration cases). Existing web: 53 tests;
  mobile: 13 tests; media inspection: 10 tests. Root total: 90 passing tests.
  Existing Node module-type warnings remain; no dependency/config churn to hide them.
- Root lint, type checks and build pass. The mobile build is an Android JavaScript
  bundle export, not an APK/device test. Focused web/mobile/shared types/tests pass.
- Playwright at 390px: real public people results → public profile → two listed
  film credits; exact role/city zero-match guidance; switching People with a role
  filter to Films removes the role and retains the city. Search failure/retry UI
  was also observed before the local DNS workaround.
- Local public reads succeeded after starting the server with the repository's
  documented process-only `RES_OPTIONS='attempts:1 timeout:1'` workaround. No OS
  resolver or cloud setting changed. Screenshots are ignored local artifacts:
  `.playwright-mcp/collaboration-web-search-390.png` and
  `.playwright-mcp/collaboration-web-credits-390.png`.
- Web authenticated contact/sign-in runtime: **not verified**. Existing production
  Clerk configuration rejects localhost with “Production Keys are only allowed for
  domain arcenray.com”. No auth configuration was changed or credentials handled.
- Android runtime: **not run**; the installed SDK's `adb devices -l` lists no devices.
  Authenticated send/receive, owner reply and native repeated-entry navigation still
  need device/browser testing with approved authentication. The single read-only
  review identified mounted-tab state retention; explicit Find people navigation
  now supplies a fresh entry marker so it resets to People rather than old Films.
- All 32 pre-existing changed/untracked files outside the three edited mobile files
  remain byte-identical to the intake snapshot. The three mobile files were patched
  against backed-up working copies, preserving the pre-existing design work.
