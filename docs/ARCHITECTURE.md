# PolicyFlow architecture — Milestone 1

## Workspaces
- `apps/web`: React, TypeScript and Vite policy governance workspace.
- `apps/api`: Express, TypeScript and Mongoose API.
- `docs`: architecture and delivery notes.

## Foundation
- Environment configuration is validated before API startup.
- MongoDB connection and graceful shutdown are explicit.
- Helmet, explicit CORS, bounded JSON parsing and redacted Pino logging are enabled.
- Liveness and readiness endpoints are separate.
- API errors use a stable JSON envelope.
- CI checks type safety, tests, production dependency vulnerabilities and builds.
- Docker Compose provides MongoDB, API and static frontend services.

## Product boundaries
The foundation does not contain policy records, approval workflows, employee acknowledgement, evidence uploads or compliance certification. Those are introduced in Milestone 2.
