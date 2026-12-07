# PolicyFlow

Enterprise policy governance and accountability platform.

PolicyFlow helps organizations manage internal policies through controlled versions, accountable ownership, sequential approvals, employee acknowledgements, scheduled reviews and evidence references.

## Technology
- React, TypeScript and Vite
- Node.js, Express and TypeScript
- MongoDB and Mongoose
- Zod validation, Pino structured logging, Helmet and explicit CORS
- Scrypt password hashing, signed access tokens and rotating opaque refresh sessions
- Vitest and Supertest
- Docker Compose and GitHub Actions

## Getting started
1. Copy `.env.example` to `.env`; set a random `JWT_SECRET` (at least 32 characters) for production.
2. Start MongoDB locally or run `docker compose up --build`.
3. Run `npm install`.
4. Run `npm run dev` to start the API and web workspaces.

## Milestones
- **Milestone 1:** MERN TypeScript foundation, secure API baseline, responsive policy workspace, tests, Docker and CI.
- **Milestone 2:** tenant-scoped policy library, version history, sequential approval chains, acknowledgement campaigns, review schedules, evidence references and audit history.

## Security and scope boundaries
- Tenant IDs are derived from authenticated membership, never trusted from client request bodies.
- Approval decisions are bound to the assigned approver and proceed sequentially.
- A policy can only be published after every configured approval step succeeds.
- Acknowledgement records are unique per campaign and employee.
- Evidence references are HTTPS metadata only; no file upload is implemented.
- PolicyFlow is an internal governance workflow, not legal advice or a compliance certification.
- Frontend tokens use sessionStorage; production should use Secure, HttpOnly, SameSite refresh cookies with CSRF protections.


## Milestone 3 — Governance intelligence & reporting
- Workspace-scoped policy lifecycle reporting and status distribution.
- Acknowledgement campaign completion metrics and pending audience counts.
- 30-day review forecast for upcoming policy obligations.
- Bounded policy register CSV export for authorized workspace members.
- Reporting data is derived from the authenticated organization and is not a compliance certification.


## Milestone 4 — Workspace administration & assurance
- Owner/admin-controlled workspace role and team updates with self-change protection.
- Last-active-owner invariant and owner-only owner grants.
- Tenant-scoped audit trail CSV export with bounded results.
- Member administration and audit export controls in the workspace UI.
- Regression coverage for unauthenticated administration and audit export access.


## Milestone 5 — Policy exceptions & waivers
- Tenant-scoped, time-bound exception requests tied to a published policy version.
- Required business justification, reason classification and compensating controls.
- Independent approval/rejection; requesters cannot approve their own requests.
- Requester withdrawal and privileged revocation with append-only audit events.
- Bounded, paginated register and administrator CSV export; no client-supplied tenant identifiers.
- Exceptions are governance records, not automatic policy overrides or legal waivers.

 
## Milestone 6 — Policy findings & remediation
- Tenant-scoped findings linked to a policy and optional published/version record.
- Severity and finding category, reporter, accountable assignee, remediation plan and due date.
- Workflow for open, in-progress, risk-accepted, resolved and closed findings.
- Resolution requires a documented note and HTTPS evidence reference; privileged closure and reopening are audited.
- Role-aware visibility, active-member assignment, paginated register and bounded CSV export.
- Findings are governance records and do not represent an external compliance certification.

 
## Milestone 7 — Framework crosswalk & control coverage
- Tenant-scoped policy-to-control mappings for ISO/IEC 27001:2022, NIST CSF 2.0, SOC 2, HIPAA, GDPR, CIS Controls v8 and custom frameworks.
- Control reference, title, primary/supporting relationship, coverage state, rationale and accountable active workspace owner.
- Optional evidence references are validated against the same policy and tenant.
- Framework-level coverage summaries, paginated register and bounded CSV export.
- Mapping changes emit append-only audit events; duplicate policy/framework/control mappings are prevented.
- Coverage percentages are workflow indicators, not certification or audit conclusions.

 
## Milestone 8 — Policy change impact & communication planning
- Version-linked change impact plans with low/moderate/high/critical impact classification.
- Explicit impacted-team or all-workspace audience, required actions, accountable owner and delivery dates.
- Communication channel and plan recorded for email, intranet, team meetings, training or other channels.
- Draft → planned → in-progress → completed lifecycle with evidence notes and administrator cancellation.
- Tenant-scoped register, status/impact filters, overdue metrics and bounded CSV export.
- Planning records coordinate work; PolicyFlow does not send communications or claim delivery.

 
## Milestone 9 — Policy effectiveness reviews
- Scheduled reviews are bound to a verified published policy version and an active assigned reviewer.
- Five-part assessment: accuracy, regulatory alignment, operational fit, ownership and evidence quality.
- Reviewers record criterion ratings, notes, an overall effectiveness rating and retain/revise/retire decision.
- Identified improvement needs require a documented plan and due date and automatically create a linked remediation finding.
- Retained effective policies require a future next-review date; retirement archives the policy.
- Tenant-scoped effectiveness metrics report review completion, overdue items, outcomes and remediation follow-ups.

 
## Milestone 10 — Governance assurance packages
- Owner/admin-only, point-in-time export of the complete authenticated workspace governance record set.
- Includes policies, immutable versions, approvals, acknowledgements, reviews, evidence-reference metadata, exceptions, findings, control mappings, change-impact plans, membership records and audit events.
- Package manifest records the workspace, generating administrator, timestamp, per-dataset counts, byte size and SHA-256 digest.
- Stored snapshots are immutable at the application schema layer and are re-hashed before every download.
- Complete exports only: creation is refused above 10,000 total records, 5,000 records in any dataset or 10 MB serialized size.
- Password hashes, access/refresh tokens and session records are never exported.
- JSON assurance packages are operational evidence bundles, not a legal opinion, external audit result or compliance certification.

### Project completion
All ten planned milestones are implemented and merged to `main`. Deployment and production secret configuration remain an operator-owned step; no deployment is performed by this workflow.


---

## Enterprise project guide

### Product positioning
Governance teams manage controlled policy versions, approvals, acknowledgements, reviews, exceptions, findings and assurance evidence.

### Capability map
- Policy governance command center
- Policy library and ownership
- Version history and comparison
- Sequential approval workflow
- Acknowledgement campaigns
- Scheduled review calendar
- Policy exception register
- Findings and remediation
- Framework control crosswalk
- Change impact planning
- Effectiveness review workspace
- Governance assurance package

### Architecture and engineering approach
Build on the repository's existing React, TypeScript, Express and MongoDB/Mongoose foundation. Keep domain rules and authorization in the API, validate untrusted input at boundaries, and preserve tenant scope and auditable workflow decisions where implemented.

### Security and operational guidance
- Keep production secrets outside source control; use managed secret injection and HTTPS.
- Apply least privilege, bounded pagination, validated lifecycle transitions and server-side authorization.
- Treat the frontend as a user-experience layer, not a security boundary.
- The feature and integration boundaries documented in the milestone notes remain authoritative.

### Quality gates
Run the repository's documented typecheck, test, lint/format and build commands before release. Verify CI against the exact commit being reviewed.

### Industry-aligned roadmap candidates
Potential future investments include SSO/MFA, lifecycle-based provisioning, event-driven integrations with retry/idempotency contracts, richer observability and service objectives, accessibility verification, retention controls, recovery exercises and threat-model review. These are candidates, not claims of delivered functionality.

## Illustrative dashboard gallery
The 12 dashboard concepts below are arranged in a **single vertical column**. All records, counts and chart values are fictional sample data. These are illustrative mockups, not captured product screenshots, live metrics or proof that every pictured workflow is implemented.

![PolicyFlow — 12 illustrative dashboard concepts](docs/assets/dashboard-gallery.svg)

1. **Policy governance command center** — A concept view showing the workflow context, operational signals and review priorities for policy governance command center.
2. **Policy library and ownership** — A concept view showing the workflow context, operational signals and review priorities for policy library and ownership.
3. **Version history and comparison** — A concept view showing the workflow context, operational signals and review priorities for version history and comparison.
4. **Sequential approval workflow** — A concept view showing the workflow context, operational signals and review priorities for sequential approval workflow.
5. **Acknowledgement campaigns** — A concept view showing the workflow context, operational signals and review priorities for acknowledgement campaigns.
6. **Scheduled review calendar** — A concept view showing the workflow context, operational signals and review priorities for scheduled review calendar.
7. **Policy exception register** — A concept view showing the workflow context, operational signals and review priorities for policy exception register.
8. **Findings and remediation** — A concept view showing the workflow context, operational signals and review priorities for findings and remediation.
9. **Framework control crosswalk** — A concept view showing the workflow context, operational signals and review priorities for framework control crosswalk.
10. **Change impact planning** — A concept view showing the workflow context, operational signals and review priorities for change impact planning.
11. **Effectiveness review workspace** — A concept view showing the workflow context, operational signals and review priorities for effectiveness review workspace.
12. **Governance assurance package** — A concept view showing the workflow context, operational signals and review priorities for governance assurance package.


## API and security references
- [API reference](docs/API.md) — implemented route contracts, access roles, tenant scope and integration boundaries.
- [Security test matrix](docs/security-test-matrix.md) — current automated evidence and prioritized integration-test gaps.
