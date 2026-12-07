import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";

const protectedRoutes: Array<[string, string]> = [
  ["GET", "/api/auth/me"], ["GET", "/api/members"], ["PATCH", "/api/members/000000000000000000000001"],
  ["GET", "/api/dashboard"], ["GET", "/api/policies"], ["POST", "/api/policies"],
  ["GET", "/api/policies/000000000000000000000001"], ["POST", "/api/policies/000000000000000000000001/versions"],
  ["POST", "/api/policies/000000000000000000000001/submit"], ["GET", "/api/approvals"],
  ["PATCH", "/api/approvals/000000000000000000000001/decision"], ["POST", "/api/policies/000000000000000000000001/publish"],
  ["POST", "/api/policies/000000000000000000000001/campaigns"], ["GET", "/api/campaigns"],
  ["POST", "/api/campaigns/000000000000000000000001/acknowledge"], ["GET", "/api/policies/000000000000000000000001/reviews"],
  ["POST", "/api/policies/000000000000000000000001/reviews"], ["PATCH", "/api/reviews/000000000000000000000001/complete"],
  ["GET", "/api/reports/review-effectiveness"], ["POST", "/api/policies/000000000000000000000001/evidence"],
  ["POST", "/api/policies/000000000000000000000001/exceptions"], ["GET", "/api/exceptions"],
  ["PATCH", "/api/exceptions/000000000000000000000001/decision"], ["PATCH", "/api/exceptions/000000000000000000000001/revoke"],
  ["GET", "/api/exceptions.csv"], ["POST", "/api/policies/000000000000000000000001/findings"],
  ["GET", "/api/findings"], ["PATCH", "/api/findings/000000000000000000000001/assign"],
  ["PATCH", "/api/findings/000000000000000000000001/action"], ["GET", "/api/findings.csv"],
  ["POST", "/api/policies/000000000000000000000001/control-mappings"], ["GET", "/api/control-mappings"],
  ["PATCH", "/api/control-mappings/000000000000000000000001"], ["GET", "/api/reports/control-coverage"],
  ["GET", "/api/control-mappings.csv"], ["POST", "/api/policies/000000000000000000000001/change-impact"],
  ["GET", "/api/change-impact"], ["PATCH", "/api/change-impact/000000000000000000000001/action"],
  ["GET", "/api/reports/change-impact"], ["GET", "/api/change-impact.csv"],
  ["POST", "/api/assurance-packs"], ["GET", "/api/assurance-packs"],
  ["GET", "/api/assurance-packs/000000000000000000000001/download"], ["GET", "/api/audit"],
  ["GET", "/api/reports/overview"], ["GET", "/api/reports/policies.csv"], ["GET", "/api/audit.csv"],
];

describe("PolicyFlow HTTP security boundary", () => {
  it("serves liveness without authentication", async () => {
    const response = await request(createApp()).get("/api/health/live");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "policyflow-api" });
  });

  it("reports readiness with an explicit database state", async () => {
    const response = await request(createApp()).get("/api/health/ready");
    expect([200, 503]).toContain(response.status);
    expect(["ready", "not_ready"]).toContain(response.body.status);
    expect(["connected", "disconnected"]).toContain(response.body.database);
  });

  it.each(protectedRoutes)("rejects unauthenticated %s %s", async (method, path) => {
    const agent = request(createApp());
    const response = method === "GET" ? await agent.get(path)
      : method === "POST" ? await agent.post(path)
      : await agent.patch(path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects malformed bearer tokens", async () => {
    const response = await request(createApp()).get("/api/policies")
      .set("Authorization", "Bearer malformed-token");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns a stable not-found response", async () => {
    const response = await request(createApp()).get("/missing");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
