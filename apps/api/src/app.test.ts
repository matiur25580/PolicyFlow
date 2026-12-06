import {describe,it,expect} from "vitest";
import request from "supertest";
import {createApp} from "./app.js";
describe("PolicyFlow foundation",()=>{it("serves liveness",async()=>{const r=await request(createApp()).get("/api/health/live");expect(r.status).toBe(200);expect(r.body).toMatchObject({status:"ok",service:"policyflow-api"});});it("protects the policy library behind authentication",async()=>{const r=await request(createApp()).get("/api/policies");expect(r.status).toBe(401);expect(r.body.error.code).toBe("UNAUTHORIZED");});it("returns stable not-found response",async()=>{const r=await request(createApp()).get("/missing");expect(r.status).toBe(404);expect(r.body.error.code).toBe("NOT_FOUND");});});
