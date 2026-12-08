import { afterEach, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { browser, createTestServer, signUp, type TestServer } from "./harness";

let t: TestServer | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

const CHAT = {
  SUPPORT_CHAT_URL: "https://chat.example.com/",
  SUPPORT_CHAT_WEBSITE_TOKEN: "site-token-fake",
  SUPPORT_CHAT_HMAC_TOKEN: "hmac-key-fake",
};
const frameSrc = (res: Response) =>
  (res.headers.get("content-security-policy") ?? "").split(";").find((d) => d.trim().startsWith("frame-src")) ?? "";

describe("the support chat", () => {
  test("off: auth-config has none, identity is 404 support_chat.off, frames allow nothing new", async () => {
    // Two of three set is still off.
    t = await createTestServer({ env: { ...CHAT, SUPPORT_CHAT_HMAC_TOKEN: "" } });
    const config = await browser(t)("/api/app/auth-config");
    expect(await config.json()).toMatchObject({ supportChat: null });
    expect(frameSrc(config)).not.toContain("chat.example.com");
    const person = browser(t);
    await signUp(person, "ana@example.com");
    const res = await person("/api/app/support-chat/identity");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "support_chat.off" } });
  });

  test("on: auth-config gives the origin and website token, never the key; frames may show the chat", async () => {
    t = await createTestServer({ env: CHAT });
    const config = await browser(t)("/api/app/auth-config");
    const body = await config.json();
    expect(body).toMatchObject({ supportChat: { url: "https://chat.example.com", websiteToken: "site-token-fake" } });
    expect(JSON.stringify(body)).not.toContain("hmac-key-fake");
    expect(frameSrc(config)).toContain("https://chat.example.com");
    expect(frameSrc(config)).toContain("blob:");
  });

  test("identity: 401 signed out; signed in, the id signed with the key (HMAC-SHA256 hex)", async () => {
    t = await createTestServer({ env: CHAT });
    expect((await browser(t)("/api/app/support-chat/identity")).status).toBe(401);
    const person = browser(t);
    await signUp(person, "ana@example.com");
    const res = await person("/api/app/support-chat/identity");
    expect(res.status).toBe(200);
    const who = (await res.json()) as { identifier: string; identifierHash: string; name: string; email: string };
    expect(who.email).toBe("ana@example.com");
    expect(who.identifier).not.toContain("@");
    expect(who.identifierHash).toBe(createHmac("sha256", "hmac-key-fake").update(who.identifier).digest("hex"));
  });
});
