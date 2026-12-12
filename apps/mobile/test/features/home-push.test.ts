import { describe, expect, test } from "bun:test";
import { holdChatsHome, openFromChatsHome } from "../../src/features/chats/home-push";

function tab() {
  const actions: unknown[] = [];
  const state = {
    type: "stack" as string | undefined,
    key: "main",
    index: 0,
    routes: [{ name: "(tabs)" }],
    routeNames: ["(tabs)", "chat/[channelId]"],
  };
  const base = {
    isFocused: () => true,
    getParent: () => undefined,
    getState: () => state,
    dispatchSync: (action: unknown) => actions.push(action),
  };
  const tabs = { ...base, getParent: () => base };
  const home = { ...base, getParent: () => tabs };
  return { home, base, state, actions };
}

describe("opening a conversation directly from Chats", () => {
  test("a tap at the tab root goes to the stack above the tabs with only the conversation id", () => {
    const { home, actions } = tab();
    const leave = holdChatsHome(home);
    try {
      expect(openFromChatsHome("dm-ada")).toBe(true);
      expect(actions).toEqual([
        { type: "NAVIGATE", target: "main", payload: { name: "chat/[channelId]", params: { channelId: "dm-ada" } } },
      ]);
    } finally {
      leave();
    }
    expect(openFromChatsHome("dm-ada")).toBe(false);
  });

  test("the first press can use the seeded stack, but a different navigator or missing target falls back", () => {
    const { home, state, actions } = tab();
    const leave = holdChatsHome(home);
    try {
      state.type = undefined;
      expect(openFromChatsHome("first")).toBe(true);
      state.type = "tab";
      expect(openFromChatsHome("next")).toBe(false);
      state.type = undefined;
      state.routes = [{ name: "sheet" }];
      expect(openFromChatsHome("next")).toBe(false);
      state.routes = [{ name: "(tabs)" }];
      state.key = "";
      expect(openFromChatsHome("next")).toBe(false);
      expect(actions).toHaveLength(1);
    } finally {
      leave();
    }
  });

  test("a stale focus or a different layout hands the tap back to the link", () => {
    const { home, state, actions } = tab();
    const leave = holdChatsHome(home);
    try {
      for (const id of ["", "dm?thread=root", "a/b"]) expect(openFromChatsHome(id)).toBe(false);
      home.isFocused = () => false;
      expect(openFromChatsHome("dm")).toBe(false);
      home.isFocused = () => true;
      state.routes.push({ name: "chat/[channelId]" });
      // An iOS preview is a preloaded route after the active route. Its link handles the promotion.
      expect(openFromChatsHome("dm")).toBe(false);
      state.index = 1;
      expect(openFromChatsHome("dm")).toBe(false);
      state.index = 0;
      state.routes = [{ name: "section" }];
      expect(openFromChatsHome("dm")).toBe(false);
      state.routes = [{ name: "(tabs)" }];
      state.routeNames = ["(tabs)"];
      expect(openFromChatsHome("dm")).toBe(false);
      expect(actions).toEqual([]);
    } finally {
      leave();
    }
  });

  test("releasing a previous workspace cannot remove or reuse the next one's navigator", () => {
    const old = tab();
    const current = tab();
    const release = holdChatsHome(old.home);
    const leave = holdChatsHome(current.home);
    try {
      release();
      expect(openFromChatsHome("channel")).toBe(true);
      expect(current.actions).toHaveLength(1);
      expect(old.actions).toHaveLength(0);
    } finally {
      leave();
    }
  });
});
