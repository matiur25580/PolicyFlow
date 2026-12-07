# PolicyFlow API reference

Base path: /api. This reference describes the Express routes present in the reviewed source revision. Health and authentication bootstrap routes are public; all other routes pass through bearer authentication and active-membership validation.

## Authentication and conventions

- Protected requests use Authorization: Bearer <accessToken>.
- Access tokens expire after 15 minutes. Refresh tokens are opaque, stored as SHA-256 digests, and rotated on refresh; sessions expire after 30 days.
- The authenticated membership determines organization scope. Client-supplied organization identifiers are not accepted as tenant selectors.
- Roles: owner, admin, policy_owner, approver, employee, viewer. Route-specific role restrictions are listed below; object-level assignment and ownership checks also apply.
- JSON validation failures use 400 VALIDATION_ERROR. Authentication failures use 401 UNAUTHORIZED; missing/inactive membership or role mismatch uses 403; permission failures use 403 FORBIDDEN. Domain errors use stable codes where implemented; unknown routes return 404 NOT_FOUND.
- Collection responses generally use { items: [...] }; pagination is provided on larger registers. CSV exports are bounded.
- All dates are ISO-compatible date values. Evidence is HTTPS reference metadata only; no file upload is implemented.

## Health and identity

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | /health/live | Public | Process liveness |
| GET | /health/ready | Public | MongoDB readiness; 503 when disconnected |
| POST | /auth/register | Public | Create user, workspace, owner membership and session |
| POST | /auth/login | Public | Authenticate and issue access/refresh tokens |
| POST | /auth/refresh | Public | Rotate a valid refresh session |
| POST | /auth/logout | Public | Revoke supplied refresh session |
| GET | /auth/me | Authenticated | Current user, workspace and role |
| GET | /members | Authenticated | List active workspace members |
| PATCH | /members/:id | owner, admin | Update member role/team/status; self-change and last-owner safeguards apply |

## Policy library and approvals

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | /dashboard | Authenticated | Workspace policy and governance summary |
| GET | /policies | Authenticated | Paginated/filterable policy register |
| POST | /policies | owner, admin, policy_owner | Create a policy and initial draft version |
| GET | /policies/:id | Authenticated | Policy detail and version context |
| POST | /policies/:id/versions | owner, admin, policy_owner | Create a new policy revision |
| POST | /policies/:id/submit | owner, admin, policy_owner | Submit a draft version into sequential approval |
| GET | /approvals | Authenticated | List approval work and assigned steps |
| PATCH | /approvals/:id/decision | Authenticated | Record assigned approver decision; sequence and assignment are enforced |
| POST | /policies/:id/publish | owner, admin, policy_owner | Publish only a fully approved current version |

Policy and version records are organization-scoped. Approval steps are ordered; only the active assigned approver can decide their step. Publishing requires approval completion.

## Acknowledgements, reviews and evidence

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /policies/:id/campaigns | owner, admin, policy_owner | Create an acknowledgement campaign for a published version |
| GET | /campaigns | Authenticated | List campaigns with acknowledgement progress |
| POST | /campaigns/:id/acknowledge | Authenticated | Record the current member's attestation when in the target audience |
| GET | /policies/:id/reviews | Authenticated | List policy effectiveness reviews |
| POST | /policies/:id/reviews | owner, admin, policy_owner | Schedule a review for a published version and active reviewer |
| PATCH | /reviews/:id/complete | Assigned reviewer or policy administrator | Complete five-criterion effectiveness review; follow-up may create a remediation finding |
| GET | /reports/review-effectiveness | owner, admin, policy_owner, approver, viewer | Review outcomes, overdue work and follow-up summary |
| POST | /policies/:id/evidence | owner, admin, policy_owner, approver | Attach HTTPS evidence-reference metadata |

Acknowledgements are unique per campaign/member. Review completion validates the five criteria and required follow-up/next-review dates. Evidence URLs are metadata; the service does not fetch or upload files.

## Exceptions and findings

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /policies/:id/exceptions | owner, admin, policy_owner, approver, employee | Request a time-bound exception against a published version |
| GET | /exceptions | Authenticated | Paginated exception register; non-reviewer roles see own requests |
| PATCH | /exceptions/:id/decision | owner, admin, policy_owner, approver | Approve/reject a pending request; self-review prohibited |
| PATCH | /exceptions/:id/revoke | Requester or policy administrator, depending on state | Withdraw pending request or revoke an approved exception |
| GET | /exceptions.csv | owner, admin, policy_owner | Bounded exception CSV export |
| POST | /policies/:id/findings | owner, admin, policy_owner, approver, employee | Create a policy-linked finding with assignee and due date |
| GET | /findings | Authenticated | Paginated finding register; employee visibility is restricted |
| PATCH | /findings/:id/assign | owner, admin, policy_owner | Assign finding to an active workspace member |
| PATCH | /findings/:id/action | Authenticated | Start, risk-accept, resolve, close or reopen subject to role/assignee rules |
| GET | /findings.csv | owner, admin, policy_owner | Bounded finding CSV export |

Exceptions do not automatically override policy controls. Findings are governance records; resolution requires a note and HTTPS evidence reference, while closure/reopening have privileged controls and audit events.

## Framework mapping and change impact

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /policies/:id/control-mappings | owner, admin, policy_owner | Map a policy to a framework control |
| GET | /control-mappings | Authenticated | Paginated/filterable mapping register |
| PATCH | /control-mappings/:id | owner, admin, policy_owner | Update mapping, coverage, owner or evidence references |
| GET | /reports/control-coverage | owner, admin, policy_owner, approver, viewer | Framework coverage summary |
| GET | /control-mappings.csv | owner, admin, policy_owner | Bounded mapping CSV export |
| POST | /policies/:id/change-impact | owner, admin, policy_owner | Plan version-linked policy change communication |
| GET | /change-impact | Authenticated | Paginated change-impact plan register |
| PATCH | /change-impact/:id/action | Owner, plan owner or policy administrator according to transition | Progress, complete or cancel a plan |
| GET | /reports/change-impact | owner, admin, policy_owner, approver, viewer | Impact, overdue and lifecycle summary |
| GET | /change-impact.csv | owner, admin, policy_owner | Bounded change-impact CSV export |

Control mappings are unique per organization, policy, framework and control reference. Evidence references and accountable owners must belong to the same workspace. Change-impact plans coordinate work; they do not send email, training or intranet communications.

## Governance assurance and audit

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /assurance-packs | owner, admin | Create complete point-in-time governance snapshot |
| GET | /assurance-packs | owner, admin | List workspace assurance packages |
| GET | /assurance-packs/:id/download | owner, admin | Download tenant-bound snapshot after SHA-256 integrity verification |
| GET | /audit | owner, admin | Paginated workspace audit history |
| GET | /reports/overview | owner, admin, policy_owner, viewer | Policy status, acknowledgement progress and review forecast |
| GET | /reports/policies.csv | owner, admin, policy_owner, viewer | Bounded policy register CSV |
| GET | /audit.csv | owner, admin | Bounded audit CSV with optional filters |

Assurance packages are complete-only snapshots, limited to 10,000 total records, 5,000 per dataset and 10 MiB serialized. Password hashes and session/token records are excluded. SHA-256 verifies stored snapshot integrity against its manifest; it is not third-party certification or proof of source-system truth.

## Operational and integration boundaries

- Organization scope is derived from the verified active membership in the access token.
- The current web client stores tokens in sessionStorage. Production hardening should move refresh credentials to Secure, HttpOnly, SameSite cookies with CSRF protections.
- No SSO, MFA, outbound communication delivery, evidence file upload, external control-framework validation or legal compliance certification is claimed.
- Reports are derived workflow indicators. They do not establish legal compliance or external audit conclusions.
