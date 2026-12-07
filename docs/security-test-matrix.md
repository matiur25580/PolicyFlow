# Security test matrix

This matrix distinguishes checks present in the repository from security properties that still need authenticated, database-backed integration tests. A missing-token HTTP test demonstrates rejection before route handling; it does not prove tenant isolation, role correctness or domain workflow safety.

## Existing automated evidence

| Area | Current evidence | What it demonstrates |
|---|---|---|
| HTTP liveness | Supertest checks GET /api/health/live | Stable process liveness response |
| Authentication boundary | Missing bearer token across every protected route/method family | Anonymous requests are rejected with 401 before protected handlers run |
| Token parsing | Malformed bearer token regression | Invalid signature/format is rejected |
| Error contract | Unknown route regression | Stable 404 envelope |
| Domain workflow | Existing source-level guards and schema constraints | Implemented membership, role, assignment, sequence, expiry, unique-index and lifecycle checks; not all have DB-backed tests |
| Assurance integrity | SHA-256 digest stored in manifest and rechecked on download | Stored snapshot mismatch is rejected |
| CI quality gates | Typecheck, Vitest, production dependency audit and build | Static/test/dependency/build gates for the reviewed commit |

## Protected HTTP surface

The HTTP regression suite exercises unauthenticated requests against auth/me, members, dashboard, policy register/detail/create/version/submit/publish, approvals and decisions, acknowledgement campaigns and attestations, review scheduling/completion/reporting, evidence, exception request/list/decision/revoke/export, findings create/list/assign/action/export, control mappings create/list/update/coverage/export, change-impact create/list/action/report/export, assurance pack create/list/download, audit list/export and policy reporting.

## Prioritized gaps

### P0 — required before sensitive production use
- Add database-backed cross-tenant tests for every tenant-owned collection and nested reference: policies, versions, workflows/steps, campaigns/acknowledgements, reviews, evidence, exceptions, findings, control mappings, change-impact plans, assurance packs and audit events.
- Add full role matrix tests for all routes, including employee/viewer restrictions, owner/admin controls, assigned approver/reviewer behavior and policy-owner privileges.
- Test object-ID substitution across tenants for policies, versions, campaigns, approvals, reviews, evidence references, exception/finding/mapping/plan IDs and assurance pack downloads.
- Test refresh-token rotation under concurrent reuse, expiry, logout, suspended membership, role change and session revocation.
- Test last-active-owner protection and privileged owner grants under concurrent membership changes.
- Test sequential approval invariants, out-of-order decisions, approver substitution and publish-before-final-approval attempts.
- Test acknowledgement audience membership, duplicate acknowledgement races and campaign expiry.
- Test exception self-review prevention, expiry boundaries, withdrawal/revocation authorization and append-only audit behavior.
- Test assurance package dataset completeness, size/count limit boundaries, snapshot immutability, hash tampering detection and tenant isolation.

### P1 — workflow and operational assurance
- Add authenticated end-to-end tests for registration/login/refresh/logout and all core policy lifecycle flows.
- Test version numbering, immutable published versions, rejected workflow resubmission and policy publication transitions.
- Test review checklist completeness, reviewer assignment, follow-up finding creation, retirement and next-review date rules.
- Test finding assignment, risk acceptance, resolution evidence URL validation, closure and reopening.
- Test control mapping uniqueness, same-tenant evidence ownership, active owner assignment and retired coverage handling.
- Test change-impact audience/team validation, owner authorization, required communication/completion notes and cancellation reason.
- Test pagination bounds, CSV escaping, filter validation and assurance export limits with large datasets.
- Test readiness during MongoDB disconnect, shutdown behavior, login/refresh abuse controls, rate limiting and request/query timeouts.
- Verify logs and audit metadata never contain passwords, access tokens, refresh tokens or secrets.

### P2 — resilience and governance
- Add property-based tests for lifecycle transitions and snapshot canonicalization.
- Add audit retention/export governance and documented tamper-resistance requirements.
- Exercise backup/restore and disaster-recovery procedures.
- Add SSO/MFA, secure-cookie/CSRF and lifecycle provisioning tests when those capabilities are implemented.

## Interpretation

The existing suite is a baseline, not a security certification. The proposed unauthenticated route matrix does not establish authenticated tenant isolation, full RBAC correctness, penetration-test completion, SOC 2 compliance or legal/regulatory compliance. Close P0 items with database-backed integration coverage before making those claims.
