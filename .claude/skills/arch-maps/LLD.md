# LLD and flow maps

Rules for step 3 of [`SKILL.md`](SKILL.md) when writing `draw.py` (the LLD) or `draw_flows.py` (one map per flow). Exact colors, sizes and the grid live in `draw.py`; these are the rules and their reasons.

## Layout

- **Read left to right, in rows**, in the order things happen. One row per flow keeps each flow's arrows short and parallel.
- **A fixed grid**: column `A` = outside, `X1`/`X2` = your deployable's parts, `X3` = managed services; rows ~160 px apart; every box 220×64. A grid makes boxes line up, so arrows run straight.
- Outside pieces sit in **sand dashed groups** named by who they are (USERS, TEAM, CLIENTS). Your deployable is a **tinted dashed area** named by its kind (API SERVICE, WORKER, APP). The platform, if one, is an outer dashed frame with its logo.
- Title (22 px, 800) and **one sentence** of subtitle, top-left. Write the map in the repo's language.

## Boxes: three kinds

- `service`: a managed resource you own (database, queue, bucket). Solid color, white text.
- `part`: a piece inside your deployable (a route group, a consumer, a cron handler). The role color at 20%, inside the deployable's area.
- `api`: an outside API you only call, with no resource of yours. Dashed border, placed **outside** the deployable's area.

**One color per role**, so a color means the same thing on every map: slate = outside · indigo = your deployable · green = files and source of truth · red = database · orange = queue and async · teal = AI and search · purple = scheduled job.

Icons: real logos from Simple Icons (`brands.json`; add one by copying its `path d` from simpleicons.org), the rest Lucide (`LUCIDE` in `draw.py`).

## Arrows

- Dashed and orthogonal. **One color per flow** (`FLOW` in `draw.py`), the same color in its pill label and in the **legend** under the map, outside every group.
- One pill per arrow, on its longest segment; `at=` slides it along, `dy=` lifts it off a short arrow.
- Clear space is the rule: a pill sits only on its own arrow, an arrow enters a box at its edge and never through its text, and each arrowhead stays visible. When two things cross, move the grid.

## Flow maps

- Only the boxes the flow touches.
- Arrows **numbered** in order (`1. …`, `2. …`); two steps on one arrow share its pill (`2. draft · 6. saved`).
- Title `Flow N · Name` and one sentence saying why the flow is shaped this way.
- Files `flows/N-name.svg`, one per flow, built in `draw_flows.py` from the same `box()`/`arrow()`.
