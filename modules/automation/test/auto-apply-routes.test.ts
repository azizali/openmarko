// Auto-apply levels over HTTP: read them, set one action without touching the others, and only with auto-apply's Edit.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { addMember } from "@app/organizations";
import { composedApp, createTestDb, ownerSession, requester, type Session, type TestDb } from "@app/testkit";
import { autoApplyFor } from "../src";

let t: TestDb;
let call: ReturnType<typeof requester>;
let owner: Session;
const url = (s: Session) => `/api/v1/organizations/${s.orgId}/auto-apply`;

beforeAll(async () => {
  t = await createTestDb();
  call = requester(await composedApp(t.ctx));
  owner = await ownerSession(t.ctx);
});
afterAll(() => t.teardown());

describe("auto-apply routes", () => {
  test("nothing set reads empty, and every action asks first", async () => {
    const r = await call("GET", url(owner), { headers: owner.headers });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({});
    expect(await autoApplyFor(t.ctx, owner.orgId, "seo.publish")).toBe("ask");
  });

  test("setting one action keeps the others", async () => {
    await call("PUT", url(owner), { headers: owner.headers, body: { action: "seo.track", level: "on" } });
    const r = await call("PUT", url(owner), { headers: owner.headers, body: { action: "seo.publish", level: "off" } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ "seo.track": "on", "seo.publish": "off" });
    expect(await autoApplyFor(t.ctx, owner.orgId, "seo.track")).toBe("on");
  });

  test("an action that isn't resource.action is refused", async () => {
    const r = await call("PUT", url(owner), { headers: owner.headers, body: { action: "anything goes", level: "on" } });
    expect(r.status).toBe(422);
  });

  test("a viewer can read but not change it", async () => {
    const viewer = await ownerSession(t.ctx, { orgName: "Viewer's own" });
    await addMember(t.ctx, owner.orgId, viewer.userId, "viewer");
    const asViewer = { ...viewer, orgId: owner.orgId };
    expect((await call("PUT", url(asViewer), { headers: viewer.headers, body: { action: "seo.track", level: "off" } })).status).toBe(403);
  });
});
