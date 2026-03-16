# XAI Proctoring Showcase

Working showcase scaffold for the XAI proctoring system architecture.

## Included

- `xai-proctoring-architecture.md`: complete architecture and data flow documentation.
- `xai-proctoring-diagrams.md`: Mermaid visual diagrams.
- `apps/web`: Next.js dashboard showcase (student, proctor, admin, architecture views).
- `services/mock-api`: Express mock backend providing deterministic demo data.
- `services/ml-training`: dataset-driven training scripts for gaze and multi-face models.
- `packages/shared`: shared types between frontend and backend.

## Quick Start (Local)

1. Install dependencies:

```bash
npm install
```

Note:
- This now includes TensorFlow.js + MediaPipe face/object detection packages for stronger gaze, multi-face, and device inference.

2. Start both services:

```bash
npm run dev
```

3. Open:

- `http://localhost:3000` (showcase UI)
- `http://localhost:4000/health` (mock API)
- `http://localhost:4000/ready` (readiness)

## Quick Start (Docker)

```bash
docker compose up
```

## Quality Checks

```bash
npm run typecheck
npm run test
```

## Stronger Model Path

- Browser runtime now combines:
  - MediaPipe face detector (multi-face count quality)
  - MediaPipe FaceMesh (gaze + eye landmarks)
  - COCO-SSD object detector (phone/foreign-object red-box tagging)
- For production-grade accuracy, train and deploy server-side models from:
  - `services/ml-training/README.md`
- Browser recommendation for best inference support: latest Chrome or Edge.

## API Contract

- OpenAPI spec: `infra/openapi.yaml`
- Demo reset endpoint: `POST /api/admin/reset` (resets in-memory appeal data)

## Current Showcase Features

- Dashboard KPIs for active sessions, flags, appeals, and XAI latency.
- Live exam page with browser camera activation and session controls.
- Face/device auto-tagging with multi-frame confirmation + cooldowns to reduce false positives.
- Visual overlays in live proctoring:
  - Green face box
  - Eye boxes with gaze-shift highlighting
  - Red boxes for suspicious device/foreign objects
- Only tagged snippets are saved (pre/post event window), not full-session recordings.
- Student event center to review and challenge flagged events.
- Proctor live monitor view for active sessions and tagged events.
- Admin snapshot for platform health metrics.
- Architecture page linking to full technical docs.

## Core Routes

- `http://localhost:3000/` student dashboard + challenge flow
- `http://localhost:3000/exam/live` active exam proctoring
- `http://localhost:3000/proctor` proctor live monitoring + appeal review

## Suggested Next Build Steps

1. Add auth and role-based routes (`student`, `proctor`, `admin`).
2. Replace mock API with the real Web App service (Node/Express) and PostgreSQL.
3. Add WebSocket stream updates for live detection events.
4. Add event timeline with video segment playback + attention map overlay.
5. Add appeal submission and review actions with persistence.
