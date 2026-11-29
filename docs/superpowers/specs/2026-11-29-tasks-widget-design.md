# Tasks widget (`tasks`)

## Intent

Children's tasks only show inside the school widget's child cards (max 4
open, family-wide tasks nowhere). On weekends there is no school, so tasks
have no place of their own on the wall. A dedicated widget lets tasks be a
tile in any scene, especially the weekend ones.

## Goals

- New widget type `tasks`: one column/section per child, plus one for
  family-wide tasks ("Alle"). Reuses the existing `/todos` data and the
  `todoRow` look (checkbox, title, "5 ★").
- Works in three shapes, chosen by tile size (like `data-narrow`/`data-flat`):
  - square (about 6x6): children side by side, a strip "Alle" below, titles and points only
  - portrait (about 4x9): sections stacked, room for several family tasks
  - landscape (about 8x5): one column per child plus a family column; header
    shows progress ("3 von 8 erledigt"), name plates show points; "Morgen"
    section only when room is left
- Sort per section: open (overdue first), waiting for confirmation, done.
- Palette, plates, type and tile look follow the wall redesign spec.

## Status display (decided)

Status is shown by colour and a mark, not by words:
- overdue: title red plus "(!)" (the mark keeps it readable without colour)
- due today: bold, no colour
- waiting for parent confirmation: muted title, half-filled check box
- done: struck through, faint, green check

This deliberately departs from the wall redesign rule "status is a word,
not a badge": the owner allows badges project-wide now. The school widget's
`todoRow` keeps its words unless changed separately.

## Non-goals

- No touch interaction, no ticking off tasks on the wall.
- No change to task data, the Convex `/todos` contract or the school
  widget's embedded tasks (they stay).
- No new data source.

## Constraints

- Go stdlib only, plain HTML/CSS/JS embedded; animate only opacity/transform.
- German UI strings, English code/comments.
- Empty widget (no tasks at all) hands its tile to its fallback, as today.
- Widget catalog lives in two repos and must stay in sync:
  `familydash/internal/layout/widgets.go`, `web/static/layout.js` (`EL`),
  `index.html`, `app.js`, `style.css`; `familienapp/convex/lib/dashboardWidgets.ts`,
  `widget-icons.ts`, builder tests.

## Approaches

1. **New widget reusing existing rows (chosen).** Extract the task row and
   grouping from `app.js`, add a renderer for the new tile. Smallest change,
   same behaviour in both places.
2. Rework the school widget to make its task section sizeable. Rejected: it
   keeps tasks welded to school, which is the problem.
3. A separate page/route. Rejected: scenes and the builder are how the wall
   is composed.

## Calls made by me (please check)

- Show done tasks, but open ones always take priority for space.
- Show only today's tasks; "Morgen" only in the landscape shape with spare room.
- Minimum tile size 4x4; wide shapes switch layout at 8 columns.
- Default scenes: add the widget to the weekend variants only after you
  confirm which scene/position; none is changed by default.

## Left to the builder

Exact breakpoints, truncation ("+ n weitere"), CSS details, the builder
icon, test fixtures.
