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

 
## Milestone 7 control crosswalk
- **PolicyControlMapping:** organization, policy, framework identifier and display label, control reference/title, primary/supporting mapping type, coverage state, rationale, accountable owner, evidence-reference IDs and creator/updater.
- Unique index prevents duplicate control references for a policy within a framework and tenant.
- Evidence references must already exist for the same policy and tenant; owner assignments require active membership.
- Only owner/admin/policy-owner can create or update mappings. Read visibility is tenant-scoped, with employees limited to their owned mappings.
- Framework summaries are derived from active mappings; retired mappings are excluded. Percentages are descriptive workflow metrics only.

 
## Milestone 8 change impact and communication planning
- **PolicyChangeImpactPlan:** tenant, policy and version references; title; impact level; impacted team names or all-workspace marker; required actions; communication channel/plan; planned/due dates; accountable active member; lifecycle status; communication/completion notes; creator/updater and completion timestamp.
- Version and policy must belong to the authenticated tenant; impacted teams must have active members; all-workspace targeting is exclusive.
- Plan owner or policy administrators may progress a plan. Planning requires a communication confirmation note; completion requires a completion note; cancellation is administrator-only with a reason.
- Read access is tenant-scoped; employee access is limited to plans they own. Summary excludes no records but separately counts overdue open work.
- This is a coordination register, not an outbound email/training delivery integration.

 
## Milestone 9 policy effectiveness review model
- **PolicyReviewSchedule** now snapshots the published version and assigned active reviewer, due date, five criterion ratings and notes, overall effectiveness, decision, follow-up plan/due date, linked remediation finding, next review date, reviewer and completion timestamp.
- Scheduling is limited to published policies and their verified current published version. Reviewers must be active workspace members.
- Only the assigned reviewer or owner/admin/policy-owner may complete a review. Each of the five criteria is required exactly once.
- Revise decisions, ineffective ratings or any criterion needing improvement require a follow-up plan and due date; completion creates a tenant-scoped remediation finding assigned to the policy owner (or reviewer if the owner is no longer active).
- Effective retain decisions require a future next-review date; retire decisions archive the policy.
- Review effectiveness reporting is derived from tenant-scoped review records; it is operational governance reporting, not certification.

 
## Milestone 10 governance assurance package
- **PolicyGovernanceAssurancePack** stores a workspace-scoped immutable snapshot, label, creator, generation time, manifest, per-dataset record counts and SHA-256 digest.
- Export data is queried using the authenticated workspace ObjectId for every tenant-owned collection. Membership profile data is fetched only for members of that workspace.
- Snapshot datasets: policies, versions, approval workflows and steps, acknowledgement campaigns and acknowledgements, review schedules, evidence-reference metadata, exception requests, findings, control mappings, change-impact plans, workspace membership profiles and audit events.
- User password hashes, refresh/access tokens and session records are excluded.
- Only owner/admin roles can create, list or download assurance packs. Downloads are tenant-bound and verify the reconstructed canonical snapshot against the stored SHA-256 digest before returning data.
- Complete-only limits: at most 10,000 total records, 5,000 per dataset and 10 MiB serialized. Exceeding a limit rejects the export without saving a partial snapshot.
- The export-created audit event is appended after the snapshot is persisted, so the package's audit dataset is a point-in-time cutoff immediately before its own creation event.
- Integrity proves that the stored snapshot has not changed relative to its manifest; it does not prove source-system truth, completeness beyond the declared snapshot cutoff, or third-party certification.
