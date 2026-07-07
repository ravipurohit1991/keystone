# Keystone

**Belief-dependency engineering.** Every decision you make rests on assumptions — and when
reality quietly changes one of them, the decision keeps standing there looking fine. Keystone
makes that structure visible: assumptions are foundations, decisions are built on top of them,
and when an assumption shifts or breaks, **stress propagates through everything you built on it**.

Instead of reviewing decisions on a calendar ("revisit in 3 months"), you review them when the
ground actually moves.

![Keystone structure view with demo data](docs/screenshots/structure-view.png)

*The demo workspace: a small product studio's decision structure. One assumption has broken
(cloud credits, red hatching) and one has shifted (data-residency rules, amber). The stress
travels up the struts — the two decisions resting on them glow red and physically tremble,
while decisions built on* those *decisions inherit a damped share of the instability (21%, 19%).*

## The mechanic

| Concept | What it is |
| --- | --- |
| **Assumption** | A belief about the world, laid as a foundation block. Has a status — `holds`, `shifted`, or `broken` — and a confidence level. |
| **Decision** | Something you decided. It *rests on* assumptions (and optionally on earlier decisions) through weighted, load-bearing links (1–5). |
| **Tremor** | A recorded status change on an assumption — with a note about what happened. The app shows you exactly which decisions just came under stress. |
| **Stress** | The weighted share of a decision's foundations that have moved: `shifted` counts half, `broken` counts full. Stress arriving through an upstream decision is damped (×0.7) — a shaky decision transmits most, but not all, of its instability upward. The detail drawer breaks that number down per foundation, so you can see *which* link is actually driving the stress, not just the total. |
| **Reaffirm** | You re-examined a stressed decision and it still stands: the current shifts are *absorbed* (with a note) and stop counting against it. |
| **Rebuild** | The decision no longer survives its broken foundations: it is retired (kept for the record) and a successor is created, resting only on the foundations that still hold. |

Click any decision to see what it rests on, retune the weights, or respond to stress:

![Decision under stress with review actions](docs/screenshots/decision-under-stress.png)

Click an assumption to record what reality did to it. The tremor log keeps the history, and the
affected decisions are listed the moment you record the change:

![Assumption detail with status change](docs/screenshots/assumption-tremor.png)

## Run it

Backend (Python 3.11+, [uv](https://docs.astral.sh/uv/)):

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload    # http://localhost:8000  (docs at /docs)
```

Frontend (Node 20+):

```bash
cd frontend
npm install
npm run dev                             # http://localhost:5173
```

Open http://localhost:5173 and click **Load demo structure** to explore with the sample data,
or start laying your own foundations. Everything is stored in a single local SQLite file
(`backend/keystone.db`) — no accounts, no cloud.

> Port 8000 already taken? Start uvicorn on another port and point the dev proxy at it:
> `VITE_API_TARGET=http://localhost:8123 npm run dev`

### Or with Docker

```bash
docker compose up --build               # app on http://localhost:8080
```

## How it's built

```
backend/                    FastAPI + SQLModel + SQLite
  app/
    models.py               Assumption, Decision, Link, Tremor, Review
    services/stress.py      stress propagation + cycle detection
    api/routes/             REST endpoints under /api
    demo_data.py            the demo workspace
  tests/                    pytest suite for the engine and the API
frontend/                   Vite + React 18 + TypeScript
  src/
    components/StructureCanvas.tsx   custom SVG canvas: layout, pan/zoom, wobble
    components/DetailDrawer.tsx      assumption/decision inspectors (Fluent UI)
    lib/layout.ts                    layered "structural" graph layout
```

The graph canvas is hand-rolled SVG (no graph library): assumptions form the foundation row,
decisions stack by dependency depth, and a barycenter pass keeps the struts short. Stressed
decisions tremble via CSS animation — the higher the stress, the harder the wobble. App chrome
(drawers, dialogs, inputs) is [Fluent UI v9](https://github.com/microsoft/fluentui) on a custom
dark "blueprint" theme.

The backend keeps the dependency graph acyclic, computes stress on read (no denormalized
state), and records every tremor and review so a decision's history is auditable.

### API at a glance

| Method & path | Purpose |
| --- | --- |
| `GET /api/graph` | Full structure: assumptions, decisions (with stress), links, tremor log |
| `POST /api/assumptions` · `PATCH /api/assumptions/{id}` | Create / edit assumptions |
| `PATCH /api/assumptions/{id}/status` | Record a tremor; returns the affected decisions |
| `POST /api/decisions` | Create a decision with its foundations |
| `POST /api/decisions/{id}/links` | Rest a decision on another assumption/decision (cycle-checked) |
| `POST /api/decisions/{id}/reviews` | Respond to stress: `reaffirm` (absorb) or `revise` (rebuild) |
| `POST /api/demo` | Seed the demo workspace into an empty database |

### Tests

```bash
cd backend
uv run pytest
```

Covers the stress math (weighted averaging, damping chains, absorption, per-link breakdown),
propagation through the API, reaffirm/rebuild semantics, cycle rejection, and the demo seed.

## License

[AGPL-3.0-or-later](LICENSE) — © Ravi Purushottam
