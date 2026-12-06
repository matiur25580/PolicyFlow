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


## Milestone 2 policy domain
- **PolicyRecord:** tenant-scoped policy metadata, accountable owner, lifecycle status and published version pointer.
- **PolicyVersion:** immutable revision content, sequence number, change summary and approval/publication state.
- **ApprovalWorkflow / ApprovalStep:** ordered approval chain with user-bound decisions and a sequential queue.
- **AcknowledgementCampaign / Acknowledgement:** published-version attestation campaign and unique per-user acknowledgement records.
- **PolicyReviewSchedule:** scheduled retain/revise/retire review with outcome and reviewer metadata.
- **PolicyEvidenceReference:** HTTPS-only evidence metadata and optional SHA-256 reference.
- **AuditEvent:** append-only application audit history.

Policy and version identifiers are validated within the authenticated organization. Campaign acknowledgements require active membership and audience match. No upload or legal compliance certification is implemented.


## Milestone 5 policy exception workflow
- **PolicyExceptionRequest:** tenant, policy and immutable published-version references; requester; reason; business justification; compensating controls; requested expiry; decision and revocation metadata.
- Requests are restricted to published policies and a maximum requested duration of 365 days.
- Reviewers must have an active workspace role and cannot approve their own requests.
- Requesters may withdraw pending requests; owner/admin/policy-owner roles may revoke active requests.
- Every request, decision and revocation emits an append-only audit event.
- The workflow records exceptions for governance visibility; it does not mutate policy text or automatically bypass policy controls.

 
## Milestone 6 policy finding and remediation model
- **PolicyGovernanceFinding:** tenant, policy and optional version references; reporter and active-member assignee; category; severity; description; remediation plan; due date; workflow state; risk-acceptance and resolution evidence metadata.
- The register is tenant-scoped; employee visibility is restricted to findings they reported or are assigned. Policy administrators and approvers can review the workspace register.
- Assignments require active workspace membership. Only the assignee or a policy administrator may start and resolve assigned work.
- Risk acceptance, closure and reopening are restricted to owner/admin/policy-owner roles and emit audit events.
- Resolution requires a documented note and an HTTPS evidence reference; closure is a separate administrative step.
