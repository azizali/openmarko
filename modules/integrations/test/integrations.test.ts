import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestDb, ownerSession, type TestDb, type Session } from "@app/testkit";
import { AppError } from "@app/kernel";
import { assignPlanManually, upsertPlan, usageEvents } from "@app/billing";
import { appCredentials, connect, disconnect, invoke, listConnections, pickConnection } from "../src";
import { credentials } from "../src/schema";
import { and, eq } from "drizzle-orm";

let t: TestDb;
let owner: Session;

beforeAll(async () => {
  t = await createTestDb();
  owner = await ownerSession(t.ctx);
  await upsertPlan(t.ctx, {
    id: "metered",
    name: "Metered",
    entitlements: {},
    meters: [
      { meter: "email.sent", included: null, overage: "charge", unitPriceMicros: 0 },
      { meter: "llm.tokens", included: null, overage: "charge", unitPriceMicros: 0 },
    ],
  });
  await assignPlanManually(t.ctx, owner.orgId, "metered");
});
afterAll(() => t.teardown());

const mail = { to: "a@b.test", subject: "Hi", text: "Hello", from: { email: "hello@app.test", name: "App" } };

describe("the one path to a provider: invoke (ADR 0002)", () => {
  test("calling a capability with nothing connected says Connect, with the capability named", async () => {
    const err = await invoke(t.ctx, owner.orgId, "email.send", mail).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(409);
    expect(err.details).toEqual({ needs: "email.send" });
  });

  test("after the app connects a provider (stub), the call works and is metered at the app's cost", async () => {
    await connect(t.ctx, {
      organizationId: null,
      providerId: "resend",
      target: { type: "app", id: null },
      label: "App Resend",
      secrets: { key: "re_x" },
    });
    const res = await invoke<{ messageId: string }>(t.ctx, owner.orgId, "email.send", mail);
    expect(res.mode).toBe("stub");
    expect(res.output.messageId).toMatch(/^stub-/);
    const rows = await t.ctx.db
      .select()
      .from(usageEvents)
      .where(and(eq(usageEvents.organizationId, owner.orgId), eq(usageEvents.meter, "email.sent")));
    expect(rows.length).toBe(1);
    expect(rows[0]!).toMatchObject({ mode: "stub", provider: "resend" });
    expect(rows[0]!.costMicros).toBeGreaterThan(0);
  });

  test("the app's own Connection serves every Organization, and an Organization can't bring its own email", async () => {
    const other = await ownerSession(t.ctx, { orgName: "No key" });
    await assignPlanManually(t.ctx, other.orgId, "metered");
    expect((await pickConnection(t.ctx, other.orgId, "email.send"))?.providerId).toBe("resend");
    expect(await appCredentials(t.ctx, "resend")).toEqual({ key: "re_x" });
    await expect(
      connect(t.ctx, {
        organizationId: other.orgId,
        providerId: "postmark",
        target: { type: "organization", id: other.orgId },
        label: "Own",
        secrets: { key: "pm" },
      }),
    ).rejects.toMatchObject({ status: 422 });
    const res = await invoke(t.ctx, other.orgId, "email.send", mail);
    expect(res.provider).toBe("resend");
  });

  test("a Plan that doesn't sell the meter blocks the call; the Organization's own key gets through", async () => {
    const bare = await ownerSession(t.ctx, { orgName: "Bare" });
    await upsertPlan(t.ctx, { id: "bare", name: "Bare", entitlements: {} });
    await assignPlanManually(t.ctx, bare.orgId, "bare");
    await expect(invoke(t.ctx, bare.orgId, "email.send", mail)).rejects.toMatchObject({ status: 402 });
    await connect(t.ctx, {
      organizationId: bare.orgId,
      providerId: "anthropic",
      target: { type: "organization", id: bare.orgId },
      label: "Own",
      secrets: { apiKey: "k" },
    });
    expect((await invoke(t.ctx, bare.orgId, "llm.complete", { prompt: "hi" })).mode).toBe("stub");
  });

  test("a provider's secret is stored encrypted and removed on disconnect", async () => {
    const id = await connect(t.ctx, {
      organizationId: owner.orgId,
      providerId: "anthropic",
      target: { type: "organization", id: owner.orgId },
      label: "Own",
      secrets: { apiKey: "sk-ant-x" },
    });
    const [cred] = await t.ctx.db.select().from(credentials).where(eq(credentials.connectionId, id));
    expect(cred!.ciphertext.toString()).not.toContain("sk-ant-x");
    await disconnect(t.ctx, owner.orgId, id, owner.userId);
    expect((await t.ctx.db.select().from(credentials).where(eq(credentials.connectionId, id))).length).toBe(0);
    expect((await listConnections(t.ctx, owner.orgId)).map((x) => x.providerId)).toEqual([]);
  });

  test("a provider that can't attach where it's asked is refused", async () => {
    await expect(
      connect(t.ctx, {
        organizationId: owner.orgId,
        providerId: "nope" as never,
        target: { type: "organization", id: owner.orgId },
        label: "x",
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      connect(t.ctx, {
        organizationId: owner.orgId,
        providerId: "resend",
        target: { type: "organization", id: owner.orgId },
        label: "x",
      }),
    ).rejects.toMatchObject({
      status: 422,
    });
  });
});
