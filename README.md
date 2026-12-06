# PolicyFlow

Enterprise policy governance and accountability platform.

PolicyFlow helps organizations manage internal policies through controlled versions, accountable ownership, approval workflows, employee acknowledgements, scheduled reviews and evidence references.

## Technology
- React, TypeScript and Vite
- Node.js, Express and TypeScript
- MongoDB and Mongoose
- Zod configuration validation, Pino structured logging, Helmet and explicit CORS
- Vitest and Supertest
- Docker Compose and GitHub Actions

## Getting started
1. Copy `.env.example` to `.env` and adjust values.
2. Start MongoDB locally or run `docker compose up --build`.
3. Install dependencies with `npm install`.
4. Run `npm run dev` to start the API and web workspaces.

API liveness: `GET /api/health/live`; readiness: `GET /api/health/ready`.

## Milestones
- **Milestone 1 — Engineering foundation:** monorepo, validated configuration, secure API baseline, frontend shell, tests, Docker and CI.
- **Milestone 2 — Policy governance:** tenant-scoped policy library, version history, approval chains, acknowledgement campaigns, review schedules, evidence metadata and audit history.

PolicyFlow supports internal governance workflows; it is not legal advice or a regulatory compliance certification service.
