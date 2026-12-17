import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { adminSession, createTestDb, ownerSession, requester, type TestDb, type Session } from "@app/testkit";
import { compose, buildApi } from "@app/server";
import { addMember } from "@app/organizations";
import { connect } from "@app/integrations";

let t: TestDb;
let call: ReturnType<typeof requester>;
let owner: Session;

beforeAll(async () => {
  t = await createTestDb();
  call = requester(buildApi(t.ctx, compose(t.ctx)));
  owner = await ownerSession(t.ctx, { orgName: "Connections" });
});
afterAll(() => t.teardown());

const anthropic = { providerId: "anthropic", label: "Anthropic", values: { apiKey: "sk-ant-secret" } };

describe("Settings → Connections", () => {
  test("the catalog lists providers with their fields, for the connect forms", async () => {
    const r = await call("GET", `/api/v1/organizations/${owner.orgId}/connections/providers`, { headers: owner.headers });
    expect(r.status).toBe(200);
    expect(r.body.find((p: { id: string }) => p.id === "anthropic")).toMatchObject({
      category: "AI models",
      fields: [{ key: "apiKey", secret: true }],
    });
    // Email goes out under the app's sender, so it's the app's alone (Platform admin → Integrations).
    expect(r.body.some((p: { id: string }) => p.id === "resend")).toBe(false);
  });

  test("an Owner connects a provider, and the listing never shows its secret", async () => {
    const r = await call("POST", `/api/v1/organizations/${owner.orgId}/connections`, { headers: owner.headers, body: anthropic });
    expect(r.status).toBe(200);
    const list = await call("GET", `/api/v1/organizations/${owner.orgId}/connections`, { headers: owner.headers });
    expect(list.body.map((c: { providerId: string }) => c.providerId)).toContain("anthropic");
    expect(list.text).not.toContain("sk-ant-secret");
  });

  test("a Viewer can't connect a provider (it needs the capabilities' permission)", async () => {
    const viewer = await ownerSession(t.ctx, { orgName: "viewer home" });
    await addMember(t.ctx, owner.orgId, viewer.userId, "viewer");
    const r = await call("POST", `/api/v1/organizations/${owner.orgId}/connections`, { headers: viewer.headers, body: anthropic });
    expect(r.status).toBe(403);
  });

  test("an Organization can't connect an email provider: that's the app's own", async () => {
    const r = await call("POST", `/api/v1/organizations/${owner.orgId}/connections`, {
      headers: owner.headers,
      body: { providerId: "postmark", label: "Postmark", values: { key: "pm" } },
    });
    expect(r.status).toBe(422);
  });

  test("model keys from different vendors sit side by side", async () => {
    await call("POST", `/api/v1/organizations/${owner.orgId}/connections`, {
      headers: owner.headers,
      body: { providerId: "openai", label: "OpenAI", values: { apiKey: "sk-openai" } },
    });
    const list = await call("GET", `/api/v1/organizations/${owner.orgId}/connections`, { headers: owner.headers });
    expect(
      list.body
        .filter((c: { capabilities: string[] }) => c.capabilities.includes("llm.complete"))
        .map((c: { providerId: string }) => c.providerId),
    ).toEqual(["anthropic", "openai"]);
  });

  test("the app's own accounts are set by an admin only, and listed without secrets", async () => {
    const body = { providerId: "anthropic", values: { apiKey: "sk-ant-test-key" } };
    expect((await call("POST", "/api/v1/admin/connections", { body })).status).toBe(401);
    expect((await call("POST", "/api/v1/admin/connections", { headers: owner.headers, body })).status).toBe(403);
    const admin = await adminSession(t.ctx);
    expect((await call("POST", "/api/v1/admin/connections", { headers: admin.headers, body })).status).toBe(200);
    const list = await call("GET", "/api/v1/admin/connections", { headers: admin.headers });
    expect(list.body).toEqual([expect.objectContaining({ providerId: "anthropic", targetType: "app", label: "Anthropic" })]);
    expect(list.text).not.toContain("sk-ant");
    const providers = await call("GET", "/api/v1/admin/connections/providers", { headers: admin.headers });
    expect(providers.body[0].fields.some((f: { key: string }) => f.key === "webhookSecret")).toBe(true);
  });

  test("an Organization's own key is live, with no way to ask for anything else", async () => {
    const home = await ownerSession(t.ctx, { orgName: "Own key" });
    const url = `/api/v1/organizations/${home.orgId}/connections`;
    await call("POST", url, { headers: home.headers, body: { ...anthropic, mode: "stub" } });
    const list = await call("GET", url, { headers: home.headers });
    expect(list.body).toEqual([expect.objectContaining({ providerId: "anthropic", mode: "live" })]);
  });

  test("an admin chooses live or stub when connecting, and switches it later", async () => {
    const admin = await adminSession(t.ctx);
    const url = "/api/v1/admin/connections";
    const headers = admin.headers;
    const mode = async (providerId: string) =>
      (await call("GET", url, { headers })).body.find((c: { providerId: string }) => c.providerId === providerId);

    const made = await call("POST", url, { headers, body: { providerId: "openai", values: { apiKey: "sk-test" }, mode: "live" } });
    expect((await mode("openai")).mode).toBe("live");

    const body = { mode: "stub" };
    expect((await call("PATCH", `${url}/${made.body.id}`, { body })).status).toBe(401);
    expect((await call("PATCH", `${url}/${made.body.id}`, { headers: owner.headers, body })).status).toBe(403);
    expect((await call("PATCH", `${url}/${made.body.id}`, { headers, body })).status).toBe(200);
    expect((await mode("openai")).mode).toBe("stub");
    expect((await call("PATCH", `${url}/${made.body.id}`, { headers, body: { mode: "live" } })).status).toBe(200);
    expect((await mode("openai")).mode).toBe("live");
  });

  test("an account with no key can't go live, and one connected without a mode is a stub", async () => {
    const admin = await adminSession(t.ctx);
    const url = "/api/v1/admin/connections";
    const headers = admin.headers;
    const id = await connect(t.ctx, { organizationId: null, providerId: "google_ai", target: { type: "app", id: null }, label: "Google" });
    const row = (await call("GET", url, { headers })).body.find((c: { id: string }) => c.id === id);
    expect(row.mode).toBe("stub");
    const r = await call("PATCH", `${url}/${id}`, { headers, body: { mode: "live" } });
    expect(r.status).toBe(422);
    expect(r.text).toContain("no key");
  });

  test("disconnecting needs setup.connect and removes the connection from the list", async () => {
    const list = await call("GET", `/api/v1/organizations/${owner.orgId}/connections`, { headers: owner.headers });
    const id = (list.body as { id: string; providerId: string }[]).find((c) => c.providerId === "openai")!.id;
    expect((await call("DELETE", `/api/v1/organizations/${owner.orgId}/connections/${id}`, { headers: owner.headers })).status).toBe(200);
    const after = await call("GET", `/api/v1/organizations/${owner.orgId}/connections`, { headers: owner.headers });
    expect(after.body.some((c: { id: string }) => c.id === id)).toBe(false);
  });
});
