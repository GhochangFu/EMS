# ADR 0145 — A classic-SCADA drawing style for the mimic builder (`F4.427`)

## Status

**Accepted — 2026-12-23**, by the owner. No
seed uses the style: each site's change to it is a separate step (answer 7). **Amendment 1 — 2026-12-24** (motion, and lines with
more than one source) is at the end.

Amends: ADR 0079 and 0081 (one more optional field on a mimic
layout and on the `mimic-nodes` answer), ADR 0120 and 0121 (a second canvas in
the layout editor) and ADR 0078's role vocabulary (13 more fixed roles).
Backlog row: `F4.427`.

## Context

Customers that come from an older SCADA want mimics that look like the screens
their operators know. A water or sewage treatment plant is the first case. The present builder cannot do that by configuration:

- A unit is always a framed card with a one-colour glyph, a freshness status
  and up to three values.
- A pipe joins two units. It has no route, no colour and no flow.
- An uploaded symbol keeps geometry only; fill, stroke and style are dropped.
  That is a security boundary (ADR 0084) and it **stays**.
- Only a breaker has a live state (ADR 0088). A pump, blower, gate or valve has
  no running, stopped, tripped, open or closed look.

The live 0/1 points for these states already exist in the platform's catalog.

## Options

| | Where the drawing is stored | For | Against |
|---|---|---|---|
| **A** | An optional document on the widget's config | No migration | Two widgets on one layout hold two copies; no version check with the units; no editor |
| **B** | A nullable `classic jsonb` column on `bms.mimic_layouts` | One drawing per layout, under its version check, its row security and its editor | One migration; the layout read, write and resolver contracts grow by one field |
| **C** | New columns on the node and pipe tables | Queryable | Many columns for one style; a migration for each new artwork field |
| **D** | Drawings in code, chosen by name | Smallest | Every customer change is a release; plant drawings in a product repository |

**Recommendation: B, and B is what is built.** The drawing and the
units it reads change together, so they need one version check. Option A was
tried first and dropped: it cannot be edited in the builder.

## Decision

1. **Opt-in per layout.** `classic` absent or `NULL` draws the unit cards. Every
   stored layout is unchanged. A widget selects a classic drawing the way it
   selects any layout: `config: { source: "layout", layoutId }`.
2. **Migration `0166`** adds the nullable column and one CHECK (a JSON object).
   No default, no backfill, no policy change: `bms.mimic_layouts` keeps its
   `FORCE ROW LEVEL SECURITY` and its policy, which cover the column. **Rollback:**
   point the widget back at its old layout; the column can stay, unread.
3. **The units stay the source of data.** An item names a layout unit by key and
   reads the asset that unit's role resolved. Several items may read one unit.
4. **The contract** is `packages/shared/src/contracts/mimic-classic.ts`. Every
   object is `.strict()`. It names an artwork, a pipe medium and a fluid from
   closed lists. It carries no colour, style, path or markup. On a write, an
   absent `classic` **keeps** the stored drawing, `null` clears it, and a save
   cannot remove a unit the drawing reads. The copilot may not propose the field.
   One unit reads at most 40 points and one drawing 400, because every viewer's
   refresh reads them again. A change to this contract needs a data migration of
   the stored drawings: one that fails it is not drawn (the cards are) and a save
   that would keep it unseen is refused.
5. **State is configuration.** The drawing's `bindings` say which point key and
   which value (0 or 1) mean running, tripped, open, closed, opening, closing,
   local and manual. No point key or asset name is in a component.
   **A breaker is the exception:** it reuses ADR 0088's one state
   (`deriveBreakerState` and the stored state maps) and names no point.
6. **State rules** (`mimic-classic-state.ts`). A trip beats a run. Both limits,
   or neither, is *undefined*. Two different greys: *signal lost* (missing or
   stale) is grey with "?", and a plate shows `##.##`, or the last value with "?"
   when it is stale; *no signal configured* (no source, no
   asset, or a point the asset has not registered) is hollow and dashed with "–"
   and `- - -`. Neither can look like stopped or running.
7. **Colour is never the only carrier.** Every state also has a letter (R, S, T,
   O, C, U), a hover title and a place in the drawing's accessible name.
8. **Pipes** run horizontally and vertically through waypoints. A pipe with a
   flow source is moving, still (pale), or grey and dashed when the signal is
   lost. Under `prefers-reduced-motion` the dashes stand still.
9. **Alarms come from the alarm rules.** For a layout with a drawing the
   resolver also answers each shown asset's open alarms (at most 20) with their
   rule's point key and operator. Equipment and plates carry a mark by severity
   with the message. The `L`/`LL`/`H`/`HH` lamps light from those alarms; no
   limit is stored in the drawing.
10. **The resolver answers every point the drawing names**, not the headline
    three. A dashboard with no classic drawing runs the statements it ran
    before; one with a drawing runs two more.
11. **The builder** draws on a second canvas: add, move, resize, relabel,
    delete, draw and reroute pipes, choose artwork, role, state rule, plate rows,
    pipe colour and flow source, undo, preview with a site, save. A drawing
    starts blank or from one of seven sample views.
12. **The palette is a choice** stored in the drawing. `customer`: running red,
    stopped green, tripped yellow, open green, closed red. `product`: running
    and open green, stopped and closed plain, tripped red.
13. **Fixed SCADA colours are roles, not literals.** 13 fixed roles
    (`scada-run`, `scada-stop`, `scada-trip`, `scada-motor`, `scada-unknown`,
    `scada-process`, `scada-process-deep`, `scada-chlorine`, `scada-sludge`,
    `scada-decant`, `scada-water`, `scada-liquor`, `scada-plate`) are declared for
    both bases and cannot be customized. AGENTS.md §5's rule against colour
    literals holds with no exception. Two things are new and need the owner's
    yes: `scada-run` and `scada-stop` give red and green the opposite meaning to
    `critical` and `ok`; and the pale fills are below 3:1 against the light sheet
    (trip, chlorine, decant, water, liquor), so their `ink` edge carries the
    shape. In the dark theme the two yellows are below 3:1 against that edge and
    stand out from the sheet by themselves. By convention only the classic
    components use these roles.
14. **The sample views are code fixtures**
    (`apps/web/src/lib/mimic-classic-template/`) with neutral tags and sample
    values. No seed or migration reads them.
15. **A review page** showed the samples without the stack, for this ruling only.
    It is not kept in the repository.
16. **Every classic diagram carries its legend** (owner, 2026-12-23), because its
    colours are the opposite of the product's. It stands under the drawing in the
    tile, the expanded view, the editor and the preview, as text that keeps its
    size. It lists only what that drawing can show, from the same paint and letter
    tables the drawing uses, in the drawing's palette. Nothing is stored for it.

## The seven sample views

One per dashboard tab, at that tab's cell ratio, so a swap is one `layoutId` per
widget. A test holds that every listed role has an item
(`everyRoleOfTodayHasAnItem`). Each save body is 7–18 kB; the API's limit is
100 kB.

### Overview

| Role | Item in the new drawing |
|---|---|
| `ht-panel` | `plate HT PANEL` |
| `stp-analyser-1` | `plate AT-1 INLET QUALITY` |
| `stp-level-1` | `tank RAW SEWAGE SUMP`, `plate LT-1` |
| `stp-pump-1` | `symbol P-1`, `pipe flow` |
| `stp-pump-2` | `symbol P-2`, `pipe flow` |
| `stp-pump-3` | `symbol P-3`, `pipe flow` |
| `stp-pump-4` | `symbol P-4`, `pipe flow` |
| `stp-pressure-5` | `plate PT-5` |
| `stp-flow-1` | `plate FT-1` |
| `stp-basin-1` | `tank SBR BASIN 1`, `plate LEVEL 1`, `plate DO 1` |
| `stp-basin-2` | `tank SBR BASIN 2`, `plate LEVEL 2`, `plate DO 2` |
| `stp-blower-1` | `symbol BL-1`, `pipe flow` |
| `stp-blower-2` | `symbol BL-2`, `pipe flow` |
| `stp-blower-3` | `symbol BL-3`, `pipe flow` |
| `stp-flow-2` | `plate FT-2` |
| `stp-level-4` | `tank CONTACT TANK`, `plate LT-4` |
| `stp-chlorine-supply` | `plate SUPPLY` |
| `stp-flow-3` | `plate FT-3` |
| `stp-analyser-2` | `plate AT-2 OUTLET QUALITY` |
| `stp-drive-1` | `symbol THICKENER` |
| `stp-level-3` | `tank SUPERNATANT SUMP`, `plate LT-3` |
| `stp-level-2` | `tank SLUDGE SUMP`, `plate LT-2` |
| `stp-drive-2` | `symbol CEN-1`, `pipe flow` |
| `stp-drive-3` | `symbol CEN-2`, `pipe flow` |

### Inlet works

| Role | Item in the new drawing |
|---|---|
| `stp-gate-1` | `symbol MG-1`, `pipe flow` |
| `stp-gate-2` | `symbol MG-2`, `pipe flow` |
| `stp-gate-3` | `symbol MG-3`, `pipe flow` |
| `stp-screen-1` | `symbol CS-1` |
| `stp-level-1` | `tank`, `plate LT-1` |
| `stp-pump-1` | `symbol P-1`, `pipe flow` |
| `stp-pressure-1` | `plate PT-1` |
| `stp-pump-2` | `symbol P-2`, `pipe flow` |
| `stp-pressure-2` | `plate PT-2` |
| `stp-pump-3` | `symbol P-3`, `pipe flow` |
| `stp-pressure-3` | `plate PT-3` |
| `stp-pump-4` | `symbol P-4`, `pipe flow` |
| `stp-pressure-4` | `plate PT-4` |
| `stp-analyser-1` | `plate AT-1` |
| `stp-gate-5` | `symbol MV-5`, `pipe flow` |
| `stp-gate-4` | `symbol MV-4`, `pipe flow` |
| `stp-flow-1` | `plate FT-1` |
| `stp-pressure-5` | `plate PT-5` |
| `stp-gate-6` | `symbol MG-6`, `pipe flow` |
| `stp-screen-2` | `symbol FS-1` |
| `stp-gate-7` | `symbol MG-7`, `pipe flow` |
| `stp-drive-1` | `symbol DM-1` |
| `stp-pump-5` | `symbol RP-1`, `pipe flow` |
| `stp-drive-3` | `symbol CL-1` |
| `stp-gate-10` | `symbol MG-10`, `pipe flow` |
| `stp-gate-8` | `symbol MG-8`, `pipe flow` |
| `stp-gate-9` | `symbol MG-9`, `pipe flow` |
| `stp-drive-2` | `symbol DM-2` |
| `stp-pump-6` | `symbol RP-2`, `pipe flow` |
| `stp-drive-4` | `symbol CL-2` |
| `stp-gate-11` | `symbol MG-11`, `pipe flow` |
| `stp-conveyor-1` | `symbol CONV-1` |
| `stp-conveyor-2` | `symbol CONV-2` |

### SBR basins

| Role | Item in the new drawing |
|---|---|
| `stp-basin-1` | `tank`, `plate CYCLE 1`, `plate INFLOW 1`, `plate LEVEL 1`, `plate DO 1`, `plate TEMP 1`, `plate OUTFLOW 1` |
| `stp-gate-1` | `symbol IV-1`, `pipe flow` |
| `stp-gate-2` | `symbol AV-1` |
| `stp-gate-3` | `symbol PV-1`, `pipe flow` |
| `stp-pump-1` | `symbol RP-1`, `pipe flow` |
| `stp-pump-2` | `symbol WP-1`, `pipe flow` |
| `stp-decanter-1` | `plate`, `symbol`, `pipe flow` |
| `stp-basin-2` | `tank`, `plate CYCLE 2`, `plate INFLOW 2`, `plate LEVEL 2`, `plate DO 2`, `plate TEMP 2`, `plate OUTFLOW 2` |
| `stp-gate-4` | `symbol IV-2`, `pipe flow` |
| `stp-gate-5` | `symbol AV-2` |
| `stp-gate-6` | `symbol PV-2`, `pipe flow` |
| `stp-pump-3` | `symbol RP-2`, `pipe flow` |
| `stp-pump-4` | `symbol WP-2`, `pipe flow` |
| `stp-decanter-2` | `plate`, `symbol`, `pipe flow` |
| `stp-blower-1` | `symbol BL-1`, `plate VFD`, `pipe flow` |
| `stp-blower-2` | `symbol BL-2`, `plate VFD`, `pipe flow` |
| `stp-blower-3` | `symbol BL-3`, `plate VFD`, `pipe flow` |
| `stp-flow-1` | `plate FT-1` |

### Sludge handling

| Role | Item in the new drawing |
|---|---|
| `stp-drive-1` | `symbol ST-1` |
| `stp-gate-1` | `symbol MV-1`, `pipe flow` |
| `stp-level-1` | `tank SUPERNATANT SUMP`, `plate LT-1` |
| `stp-pump-1` | `symbol P-1`, `pipe flow` |
| `stp-pump-2` | `symbol P-2`, `pipe flow` |
| `stp-pump-3` | `symbol P-3`, `pipe flow` |
| `stp-pump-4` | `symbol P-4`, `pipe flow` |
| `stp-drive-2` | `symbol AG-2` |
| `stp-gate-4` | `symbol BV-4`, `pipe flow` |
| `stp-gate-5` | `symbol BV-5`, `pipe flow` |
| `stp-level-2` | `tank SLUDGE SUMP`, `plate LT-2` |
| `stp-drive-3` | `symbol AG-3` |
| `stp-pump-5` | `symbol P-5`, `pipe flow` |
| `stp-pump-6` | `symbol P-6`, `pipe flow` |
| `stp-drive-6` | `symbol AG-6` |
| `stp-drive-7` | `symbol AG-7` |
| `stp-level-switch-1` | `plate` |
| `stp-level-switch-2` | `plate` |
| `stp-pump-7` | `symbol DP-7`, `pipe flow` |
| `stp-pump-8` | `symbol DP-8`, `pipe flow` |
| `stp-gate-2` | `symbol MV-2`, `pipe flow` |
| `stp-drive-4` | `symbol CEN-1`, `pipe flow` |
| `stp-gate-3` | `symbol MV-3`, `pipe flow` |
| `stp-drive-5` | `symbol CEN-2`, `pipe flow` |

### Chlorination

| Role | Item in the new drawing |
|---|---|
| `stp-chlorine-supply` | `plate CHLORINE` |
| `stp-gas-leak-1` | `plate GAS LEAK 1` |
| `stp-gas-leak-2` | `plate GAS LEAK 2` |
| `stp-level-switch-1` | `plate LS-1` |
| `load-feeder-breaker` | `breaker LV FEEDER` |
| `stp-level-1` | `tank`, `plate LT-1` |
| `stp-pump-3` | `symbol P-3`, `pipe flow` |
| `stp-pump-4` | `symbol P-4`, `pipe flow` |
| `stp-blower-1` | `symbol AB-1`, `pipe flow` |
| `stp-blower-2` | `symbol AB-2`, `pipe flow` |
| `stp-pump-1` | `symbol P-1`, `pipe flow` |
| `stp-pump-2` | `symbol P-2`, `pipe flow` |
| `stp-flow-1` | `plate FT-1` |
| `stp-analyser-1` | `plate AT-1` |
| `stp-pump-5` | `symbol P-5`, `pipe flow` |
| `stp-pump-6` | `symbol P-6`, `pipe flow` |

### Electrical

| Role | Item in the new drawing |
|---|---|
| `ht-incomer-breaker` | `breaker`, `pipe flow` |
| `ht-panel` | `plate LINE V`, `plate`, `plate PHASE V` |
| `main-breaker` | `breaker`, `pipe flow` |
| `stp-transformer-1` | `plate LINE V`, `plate`, `plate PHASE V` |
| `mains-feeder-breaker` | `breaker`, `pipe flow` |
| `stp-transformer-2` | `plate LINE V`, `plate`, `plate PHASE V` |
| `dg-breaker` | `breaker`, `pipe flow` |
| `stp-dg-1` | `plate LINE V`, `plate`, `plate PHASE V` |
| `lt-panel` | `breaker`, `plate LINE V`, `plate`, `plate PHASE V`, `pipe flow` |
| `stp-dg-2` | `plate` |
| `stp-ups-1` | `plate` |
| `stp-ups-2` | `plate` |
| `stp-ups-3` | `plate` |
| `stp-motor-1` | `plate` |
| `stp-motor-2` | `plate` |
| `stp-motor-3` | `plate` |
| `stp-motor-4` | `plate` |

### Analog values

| Role | Item in the new drawing |
|---|---|
| `stp-level-1` | `plate` |
| `stp-level-2` | `plate` |
| `stp-level-3` | `plate` |
| `stp-level-4` | `plate` |
| `stp-flow-1` | `plate` |
| `stp-flow-2` | `plate` |
| `stp-flow-3` | `plate` |
| `stp-pressure-1` | `plate` |
| `stp-pressure-2` | `plate` |
| `stp-pressure-3` | `plate` |
| `stp-pressure-4` | `plate` |
| `stp-pressure-5` | `plate` |
| `stp-analyser-2` | `plate` |

## Known limits

- One flow source per pipe: lifted by Amendment 1.
- **The look follows the old screens, not `TRINETRA.html`** (AGENTS.md §5). That
  is the purpose, but it is a departure.
- An open alarm on a unit that no item draws is not shown on the drawing.
- The widget's `glyphSet` choice does not apply to a classic drawing. Its `motion`
  switch does (Amendment 1).
- The copilot can neither see nor edit a drawing. A save it proposes keeps it.
- A point key in a drawing is not checked on the server. The editor warns about
  an unknown one, and it shows as "no signal configured".
- A stored drawing that a later contract refuses is not drawn: the layout falls
  back to its cards, the read says `classicUnreadable`, the editor warns, and
  the next save from the editor removes it. An API save that names no `classic`
  is refused instead.
- A very large drawing can pass the contract and still exceed the API's 100 kB
  body limit. The editor warns from 75 kB; the samples are far below it.
- Artwork is new and simplified. It is not a copy of the old portal's pictures.

## Questions for the owner

All answered by the owner on 2026-12-23.

1. **Palette: as drawn**, running red and stopped green, with the legend in every
   diagram (decision 16). The product palette stays a choice in the drawing.
2. **`remote_selected` and `auto_manual_state`: use the samples' reading as it
   is**, 0 = local and 0 = manual, with no further check. One plant's live values
   fit it, which is evidence, not proof. If a site differs, its marks show the
   opposite until the value is changed in the drawing's rules.
3. **Idle blue: as drawn.** The units the old screens draw blue when idle stay
   blue; the legend names them.
4. **Opening and closing: left out of the legend** where no rule reads them
   (decision 16).
5. **Storage: the column is accepted** (option B, migration `0166`).
6. **Stale values: the last value stays, on grey with a "?"**. The old screens
   show it as if it were live.
7. **Rollout: side by side first.** The new layouts are saved beside the card
   ones, and both stay until operators have used them. The rollback is the old
   `layoutId`.
8. **Dark theme: follow the user's theme**, as built.
9. **Point keys:** the samples' keys are examples. Whoever puts a drawing on a
   dashboard checks them against that site.

## Dependencies

None.

## Consequences

- To withdraw it later: drop the column in a forward migration and delete the
  components, the samples and the 13 roles. No unit-card layout changes.
- The header of `0166` still says "proposed": a committed migration is not edited.
- AGENTS.md says "52 roles"; a `chore(agents):` PR must raise the count.
- `F4.426` changed the same resolver file for speed and landed first; its reads
  are kept as they are.

## Amendment 1 — motion, and lines with more than one source (2026-12-24)

The owner decided four things on 2026-12-24, after the first drawings were on a
site:

1. **All equipment moves while it runs.** Pumps, blowers, mixers and agitators
   turn; screens, conveyors, classifiers and centrifuges move; air bubbles rise in
   a basin.
2. **An alarm mark blinks until it is acknowledged**, then stands still until the
   alarm clears. A tripped unit blinks while its trip is active.
3. **A line that a pump feeds moves only when its valve is open and at least one
   of its pumps runs.** A line several pumps share can then move too. A gravity
   line still follows its valve.
4. **The widget's `motion` switch also controls the classic drawings**, on by
   default. A viewer's reduced-motion setting always wins.

### How it is built

- **Contract.** Three optional fields on the drawing, and a required
  `acknowledged` on each open alarm of the answer; no migration, no new
  dependency. A pipe
  takes `flowAll` (further sources that must all carry flow) and `flowAny` (at
  least one must), 1 to 8 each, of the same shape as `flow`. A vessel takes
  `airPipe`, the key of a pipe in the drawing. A stored drawing without them is
  valid and its lines behave as before. `acknowledged` is read from `bms.alarms.acknowledged_at` in the statement that
  already ran.
- **The combined rule** (`combineClassicFlow`). `flow` and every `flowAll` source
  must carry flow, and one `flowAny` source must. With known and unknown sources
  mixed, the line says only what is sure:

  | Valves | Pumps | Line |
  |---|---|---|
  | one is closed | anything | not flowing |
  | anything | none runs, all known | not flowing |
  | all open | one runs, others stopped or unknown | flowing |
  | all open | none is known to run, one is unknown | flow not known |
  | one is unknown, none closed | one runs, or one is unknown | flow not known |

- **What moves.** Only an item whose state is `running`. Stopped, tripped, lost,
  unknown and "no signal configured" items stand still. Equipment motion needs no
  change to a stored drawing.
- **Bubbles** follow the line `airPipe` names, so they need its process air valve
  and a blower by the same rule. No component names a point or an asset. A tank with no
  `airPipe` has no bubbles.
- **Motion is never the only sign.** Letters, colours and marks stay and do not
  move. The hover title and the accessible name say the flow, the trip, and
  whether an alarm is acknowledged. The legend says what a blink means, except
  to a viewer with reduced motion, who sees none. An acknowledgement refreshes the
  drawing at once through the canvas's one alarm socket.
- **Cost and safety.** The motion is CSS (`index.css`), so it causes no React
  render. It sets opacity, a transform or a dash, never a colour; each cycle is
  0.8 s or longer; and it exists only inside `prefers-reduced-motion:
  no-preference`. `tests/f4.427-classic-motion-gate.test.ts` holds all three. The
  editor's canvas stands still; its preview moves.
- **The samples.** Every line after a tee now names the pumps that share it, and
  some pipes are split at the tee so each part has its own sources.
  `everySharedLineNamesItsValvesAndPumps` holds the list, and
  `noLineFlowsOutOfOrIntoAStillOne` checks every joint in every state.

### Limits

- A valve with no signal is left out of a sample line's sources; with it, the line
  would never be known.
- On the overview, the two branches from the header to the basins keep their plain
  colour: which basin fills is decided by valves that view does not show. The two
  air branches to the basins are plain for the same reason (correction below).
- On the SBR view the selector air valve is drawn on the basin's air line, where the
  old screen has it, but does not control that line. A closed selector on a flowing
  line is normal there.
- One unacknowledged alarm keeps an item's mark blinking, also when the more severe
  one it names is acknowledged; the words then say to check the others. The answer
  holds an asset's first 20 open alarms, so with more than 20 the mark keeps
  blinking.

### Correction to the samples (2026-12-24)

The first site's live data showed two faults in the sample views. The contract and
the combined rule do not change.

1. **A basin's air line needs its process air valve, not its selector air valve.**
   The SBR view asked for both, as if they were in series. Over 24 hours, in
   5-minute averages where the signals were steady:

   | | Aerate phase on | Process valve open | Selector valve open | Aerate phase off | Process valve closed | Selector valve open |
   |---|---|---|---|---|---|---|
   | Basin 1 | 97 | 97 | 6 | 102 | 102 | 102 |
   | Basin 2 | 96 | 96 | 9 | 102 | 102 | 102 |

   So `air_1` needs `stp-gate-3` and `air_2` needs `stp-gate-6`, each with any one
   of the three blowers. The selector valves keep their symbols and state.
2. **The overview shows all three blowers.** It drew only `stp-blower-3`, so it
   showed no air when another blower supplied it. Each blower now has its own line,
   and the common line flows when any one runs. The two branches from it to the
   basins read nothing and keep their plain colour
   (`theOverviewClaimsNoAirForABasin`).

A stored drawing made from a sample keeps the old rule until it is edited.
