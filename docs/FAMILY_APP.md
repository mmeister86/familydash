# Family app interface

Contract between familydash (wall, Unraid) and the family app's Convex backend (Coolify).
All requests go **from familydash to Convex** (HTTP actions on the "site" URL, e.g.
`https://familybackend-http.matthias.lol`). Unraid never has to be reachable from the internet.

| | Direction | Auth (`Authorization: Bearer …`) | familydash env | Convex env |
|---|---|---|---|---|
| `POST /ingest/child` | wall → app | ingest token | `FAMILY_APP_INGEST_TOKEN` | `INGEST_TOKEN` |
| `POST /ingest/briefing` | wall → app | ingest token | `FAMILY_APP_INGEST_TOKEN` | `INGEST_TOKEN` |
| `GET /todos?days=2` | app → wall | dashboard token | `FAMILY_APP_DASHBOARD_TOKEN` | `DASHBOARD_TOKEN` |
| `GET /dashboard/calendars` | app → wall | calendar token | `FAMILY_APP_CALENDAR_TOKEN` | `CALENDAR_DASHBOARD_TOKEN` |
| `GET /dashboard/scenes` | app → wall | scenes token | `FAMILY_APP_SCENES_TOKEN` | `SCENES_DASHBOARD_TOKEN` |

The calendar token authorizes only `GET /dashboard/calendars` (never ingest or parent functions); the ingest/dashboard
tokens never authorize it. The scenes token authorizes only `GET /dashboard/scenes` — no other token authorizes
it, and it authorizes nothing else. Calendar rollout, comparison and rollback: [docs/CONVEX_CALENDAR_ROLLOUT.md](CONVEX_CALENDAR_ROLLOUT.md).

Answers: `2xx` = ok (body ignored for POSTs), `400` invalid payload (message in the body), `401` wrong token.
Optional fields are **omitted, never `null`** (fits `v.optional(...)`). Dates are `YYYY-MM-DD` in Europe/Berlin,
timestamps are milliseconds.

## `POST /ingest/child`

One document per child; the app **replaces** it (upsert by `childSlug`). Sent when anything changed and at least
every `FAMILY_APP_HEARTBEAT` (default 15 min). Children are matched by first name: `Lukas Meister` → `lukas`,
umlauts spelled out (`ü` → `ue`). The slug must exist as a user in the app.

```ts
const change = v.object({
  type: v.union(v.literal("cancelled"), v.literal("substitution"), v.literal("roomChange"), v.literal("other")),
  note: v.optional(v.string()),
});

const lesson = v.object({
  period: v.number(),              // 0 = outside the numbered lessons (afternoon club)
  start: v.optional(v.string()),   // "07:30"
  end: v.optional(v.string()),
  subject: v.string(),
  room: v.optional(v.string()),
  teacher: v.optional(v.string()),
  tag: v.optional(v.string()),     // e.g. "GTA"
  change: v.optional(change),
});

const event = v.object({
  title: v.string(),
  start: v.string(),               // RFC 3339 ("2026-10-02T16:00:00+02:00"), or "YYYY-MM-DD" when allDay
  end: v.optional(v.string()),     // RFC 3339, or exclusive "YYYY-MM-DD" when allDay
  allDay: v.boolean(),
  calendar: v.optional(v.string()),
  location: v.optional(v.string()),
});

const meal = v.object({            // only on delivery days
  ordered: v.boolean(),            // false = nothing ordered
  title: v.optional(v.string()),   // "Nudeln / Suppe"
  description: v.optional(v.string()), // side dishes
});

const childDay = v.object({
  date: v.string(),
  notices: v.optional(v.array(v.string())),  // e.g. "Herbstferien bis 24.10."
  timetable: v.array(lesson),      // [] on weekends/holidays
  events: v.array(event),
  meal: v.optional(meal),
});

export const childSnapshotPayload = v.object({
  childSlug: v.string(),
  days: v.array(childDay),         // today … today+6, always 7
  homework: v.array(v.object({ subject: v.string(), text: v.string(), dueDate: v.string() })),
  exams: v.array(v.object({ subject: v.string(), date: v.string(), text: v.optional(v.string()) })),
  sourceUpdatedAt: v.number(),     // oldest fetch time of the sources behind it
});
```

Appointments: the child's school calendar (`CALENDAR_n_PANEL=school` with the child's name, or the fixed
timetable's `calendar`) plus `FAMILY_APP_<SLUG>_CALENDARS`. In `CALENDAR_SOURCE=convex` mode the same appointments
resolve through explicit central person bindings instead of names (see below).

## `POST /ingest/briefing`

Upsert by `kind` + `date`. Sent whenever the card changes (rule-based first, the AI version a moment later).

```ts
export const briefingPayload = v.object({
  kind: v.union(v.literal("morning"), v.literal("evening")),
  date: v.string(),                // the day it is about: today (morning) / tomorrow (evening)
  text: v.string(),                // Markdown, ready to render
  headline: v.optional(v.string()),
  items: v.array(v.object({
    section: v.union(v.literal("tonight"), v.literal("day")),
    icon: v.string(),              // schule, frei, ausfall, test, hausaufgabe, termin, fahrt, essen, brotbox,
                                   // muell, regen, kalt, warm, schnee, sport, todo, geburtstag, hinweis
    who: v.optional(v.string()),   // child's first name, calendar name or "Familie"
    color: v.optional(v.string()),
    text: v.string(),
  })),
  ai: v.boolean(),                 // false = rule-based fallback
  generatedAt: v.number(),
});
```

## `GET /todos?days=2`

Read-only. `days` = 1…7, the window starts today. familydash asks for 2 (today + tomorrow for the evening outlook).

```jsonc
{
  "date": "2026-10-02",                       // today, Europe/Berlin
  "people": [
    { "slug": "lukas", "name": "Lukas", "role": "child", "color": "#16a34a", "points": 120 }
    // … all four, parents included (points 0)
  ],
  "tasks": [
    {
      "id": "k17…",                           // task instance id
      "title": "Zimmer aufräumen",
      "assignee": "lukas",                    // omitted = whole family
      "date": "2026-10-02",                   // omitted = undated ("anytime")
      "status": "open",                       // open | pending | done | missed
      "points": 10,                           // omitted/0 = no points
      "recurring": true                       // false/omitted = one-off
    }
  ]
}
```

Which tasks to return: every instance with `date` in the window, **plus** open/pending one-offs with
`date < today` (overdue), plus instances done today. Undated ("anytime") tasks should be included
while open or pending: the wall shows them every day (no due tag) until they're done; done undated tasks
are ignored.

What the wall does with it: today's tasks of a child go into that child's card (⭐ points, ⏳ for `pending`);
one-offs get a due tag ("heute fällig" / "überfällig"); `missed` is ignored. The briefing gets every person's
open tasks, the number of `pending` ones (parents should confirm) and the children's points.

## `GET /dashboard/calendars`

Read-only central calendar feed (`CalendarFeedV1`, `version: 1`, `scope: "family-calendars"`, `timezone: "Europe/Berlin"`).
Used only with `CALENDAR_SOURCE=convex`; `Cache-Control: no-store`. Answers `401` on a wrong token, `503` while
unconfigured (503 while unconfigured — never a seemingly-successful empty document; an explicitly empty setup returns full v1 with empty arrays)
or when the response would exceed 4 MiB (the Go cache is kept then).

```jsonc
{
  "version": 1,
  "scope": "family-calendars",
  "timezone": "Europe/Berlin",
  "configurationRevision": 7,       // bumped on every source/mode change; revokes old commit permission
  "generatedAt": 1728123456789,     // feed build time — NOT source freshness
  "window": { "fromDate": "2026-10-03", "toDate": "2026-11-14", "fromMs": 0, "toMs": 0 }, // 42 Berlin days, end exclusive
  "people": [{ "id": "…", "slug": "lukas", "name": "Lukas", "role": "child", "color": "#16a34a" }],  // color optional #RRGGBB; anything else is dropped (the person stays)
  "bindings": [{ "personId": "…", "kind": "besteschule|timetable", "externalId": "…" }],
  "calendars": [{
    "id": "…", "sourceKey": "family", "name": "Familie", "color": "#4F8EF7",
    "panel": "column|school", "order": 0, "intoCalendarId": "…", // optional
    "personIds": ["…"],                 // [] = family stand; all-child = personal stand
    "lastAttemptAt": 0, "lastSuccessAt": 0,
    "freshness": "neverLoaded|fresh|stale|disabled",
    "lastAttemptStatus": "success|error", "error": "…", "coverage": { /* window */ },
  }],
  "events": [{ "calendarId": "…", "key": "…", "uid": "…", "identityQuality": "provider|fallback", /* … */ }],
}
```

Only `mode: "convex"` calendars with their last published stand are included; `shadow` stands and secrets
(env names, URLs, PINs, tokens, raw responses) never appear. Go validates strictly (presence-aware: `{}` is
invalid, arrays must be present), converts stable ids to display indexes after sorting by `order`/`sourceKey`,
and atomically replaces its persistent last-good snapshot only on full success. A byte-identical fixture of this
contract lives in `testdata/calendar-feed-v1.json` (mirrors the Companion's `tests/fixtures/calendar-feed-v1.json`).

## `GET /dashboard/scenes`

Read-only wall scenes feed (`version: 1`): the published schedule and 12 cols × 24 rows tile layouts, sorted by
start time; drafts never reach the wall. `Cache-Control: no-store`. Answers `401` on a wrong token, `503` while
unconfigured (seed with `npx convex run dashboardScenes:seedDefaultScenes`); without a token or feed the wall runs
on `SCENE_*` and built-in layouts.

```jsonc
{
  "version": 1,
  "revision": 12, // bumped on every publish, night-time change and delete
  "grid": { "cols": 12, "rows": 24 },
  "scenes": [{
    "id": "morning", // stable; seeded ids or "s-" + 6 chars
    "name": "Morgen",
    "kind": "layout|night", // night carries no widgets
    "start": { "schoolDay": "06:45", "weekend": "07:30" }, // "HH:MM" or null = off
    "palette": "paper", // optional "paper|board" (layout scenes only; ignored on night)
    "widgets": [{
      "id": "w1", "type": "clock|shopping|briefing|news|photos|school|calendars|dayband|week|tasks",
      "x": 0, "y": 0, "w": 12, "h": 4,
      "props": { "wide": true, "hints": true }, // per type; omitted when empty
      "fallback": "shopping", // optional: shown when the widget is empty
    }],
  }],
  "preview": { "sceneId": "…", "until": 1791230400000, "widgets": [/* … */] }, // optional: wins until then
}
```

Widget catalog (minimum size in grid columns x rows): clock 4x3, shopping 4x2, briefing 4x4, news 4x3, photos 4x4,
school 6x4, calendars 6x4, dayband 8x4, week 6x5, tasks 4x4. A tile at most two rows tall is `flat` (the shopping tile then
renders as a one-row strip).

The built-in default `afternoon` scene (start 14:00, palette `paper`) is: clock 12x3 at y=0 (`wide: true`,
`hints: false`), dayband 12x4 at y=3, school 12x8 at y=7 (`mode: "full"`, `mealDay: "today"`), week 12x7 at y=15,
shopping 12x2 at y=22; widget ids equal their types. The family app seeds the same values.

The clock setting `photo` is optional and additive: `false` hides the weather picture behind the tile, absent or
`true` shows it (when `WEATHER_BG_DIR` has one). A wall older than this setting rejects a feed that carries it, so
roll out the wall first.

`palette` is optional and additive: an older family app sends none. Without it the wall derives the palette from
the scene's start hour ("board" from 18:00 until 05:59, "paper" otherwise) and reports it as `scene.palette`.

A scene runs from its start until the next start the same day; before the first start the last scene of the
previous day runs on. Go validates strictly, polls every 15 s, replaces its persistent last-good snapshot
(`SCENES_CACHE_FILE`) only on full success, and serves `scene` + `layout` on `/api/dashboard` plus the light
`/api/scene` for the frontend's 10 s poll. A byte-identical fixture of this contract lives in
`testdata/dashboard-scenes-v1.json` (mirrors the Companion's `tests/fixtures/dashboard-scenes-v1.json`).
