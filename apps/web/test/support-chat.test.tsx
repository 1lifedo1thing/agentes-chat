import { afterEach, describe, expect, test } from "bun:test";
import { setupDom } from "@agenteschat/ui/testing/dom";

setupDom();

import { act, cleanup, fireEvent } from "@testing-library/react";
import { createFakeApi, ORG_ID, seedState } from "./fake-api";
import { renderApp, screen, settle } from "./render";

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (window as { __agentesDesktop?: unknown }).__agentesDesktop;
});

const CHAT = { url: "https://chat.example.com", websiteToken: "site-token" };
const ROW = "Fale com a gente";
const click = (el: Element) => act(async () => fireEvent.click(el));
const open = async (state = seedState({ authConfig: { supportChat: CHAT } }), search = "") => {
  const r = await renderApp(`/org/${ORG_ID}${search}`, { api: createFakeApi(state) });
  await settle(6);
  return { ...r, state };
};
const frame = () => document.querySelector<HTMLIFrameElement>(".support-chat iframe");
/** A message from the chat's page, as it posts them. */
const fromPage = (data: object, origin = CHAT.url) =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: `chatwoot-widget:${JSON.stringify(data)}`,
        origin,
        source: frame()?.contentWindow ?? null,
      }),
    );
  });

describe("Chat with us", () => {
  test("no row where the server has no support chat, nor in the desktop app", async () => {
    await open(seedState());
    expect(screen().queryByRole("button", { name: ROW })).toBeNull();
    cleanup();
    (window as { __agentesDesktop?: unknown }).__agentesDesktop = {};
    await open();
    expect(screen().queryByRole("button", { name: ROW })).toBeNull();
  });

  test("the row opens the chat's page in a panel, told who I am once it loads; its token is kept for next time", async () => {
    const { router, state } = await open();
    await click(screen().getByRole("button", { name: ROW }));
    await settle(4);
    expect(router.state.location.search).toMatchObject({ support: "chat" });
    expect(screen().getByRole("complementary", { name: ROW })).toBeTruthy();
    const iframe = frame();
    expect(iframe?.getAttribute("src")).toBe("https://chat.example.com/widget?website_token=site-token&locale=pt_BR");
    expect(iframe?.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    const sent: string[] = [];
    // The test DOM loads no frame: its window is a stand-in that records what it is told.
    if (iframe) Object.defineProperty(iframe, "contentWindow", { value: { postMessage: (m: string) => sent.push(m) } });

    // Not from the chat's own origin: ignored.
    await fromPage({ event: "loaded", config: { authToken: "evil" } }, "https://evil.example.com");
    expect(sent).toEqual([]);

    await fromPage({ event: "loaded", config: { authToken: "tok-1" } });
    await settle(2);
    expect(state.calls.some((c) => c.method === "account.supportChatIdentity")).toBe(true);
    const events = sent.map((m) => JSON.parse(m.slice("chatwoot-widget:".length)));
    expect(events.map((e) => e.event)).toEqual([
      "config-set",
      "set-user",
      "set-locale",
      "set-color-scheme",
      "toggle-open",
    ]);
    expect(events[1]).toMatchObject({ identifier: "u-walter", user: { identifier_hash: "fake-hash" } });
    expect(events[1].user.custom_attributes).toMatchObject({ workspace_id: ORG_ID });
    expect(JSON.parse(localStorage.getItem("agentes.supportChat") ?? "{}")).toEqual({
      userId: "u-walter",
      token: "tok-1",
    });

    // Its own close button closes the panel.
    await fromPage({ event: "closeWindow" });
    await settle(4);
    expect(screen().queryByRole("complementary", { name: ROW })).toBeNull();

    // Opened again, the page opens the same conversation.
    await click(screen().getByRole("button", { name: ROW }));
    await settle(4);
    expect(frame()?.getAttribute("src")).toContain("&cw_conversation=tok-1");
  });
});
