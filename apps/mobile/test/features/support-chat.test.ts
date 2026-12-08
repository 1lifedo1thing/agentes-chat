import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FORWARD_TOKENS, postToPage, staysInChat } from "../../src/features/me/support-chat";

const SRC = join(import.meta.dir, "..", "..");
const read = (...path: string[]) => readFileSync(join(SRC, ...path), "utf8");

/** The scripts run against a stand-in for the page's window, recording what it posts and to whom. */
const pageWindow = () => {
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const toApp: string[] = [];
  const toSelf: string[] = [];
  const window = {
    addEventListener: (_: string, f: (e: { data: unknown }) => void) => listeners.push(f),
    postMessage: (m: string) => {
      toSelf.push(m);
      for (const f of listeners) f({ data: m });
    },
    ReactNativeWebView: { postMessage: (m: string) => toApp.push(m) },
  };
  const run = (script: string) => new Function("window", script)(window);
  return { run, toApp, toSelf };
};

describe("the support chat on the phone", () => {
  test("Você shows Fale com a gente only where the server has a support chat, pushing its page", () => {
    const me = read("src", "features", "me", "MeScreen.tsx");
    expect(me).toContain("{server?.supportChat ? (");
    expect(me).toContain('onPress={() => pushScreen("/me/support-chat")}');
    // A group of its own, not a preference: right above Sign out.
    const preferences = me.indexOf('<GroupedHeader>{t("mobile.me.preferences")}</GroupedHeader>');
    const row = me.indexOf('key="supportChat"');
    expect(row).toBeGreaterThan(me.indexOf("</GroupedList>", preferences));
    expect(row).toBeLessThan(me.indexOf('key="signOut"'));
    expect(existsSync(join(SRC, "app", "(app)", "(main,sheet)", "me", "support-chat.tsx"))).toBe(true);
  });

  test("the page's own new token reaches the app; what the app tells the page does not come back", () => {
    const page = pageWindow();
    page.run(FORWARD_TOKENS);
    page.run(postToPage(['chatwoot-widget:{"event":"set-user","identifier":"u_1"}']));
    expect(page.toSelf).toEqual(['chatwoot-widget:{"event":"set-user","identifier":"u_1"}']);
    expect(page.toApp).toEqual([]);
    page.run(`window.postMessage('chatwoot-widget:{"event":"setAuthCookie","data":{"widgetAuthToken":"t2"}}', "*");`);
    expect(page.toApp).toEqual(['chatwoot-widget:{"event":"setAuthCookie","data":{"widgetAuthToken":"t2"}}']);
  });

  test("a message with quotes and a line break posts as it was", () => {
    const page = pageWindow();
    const tricky = 'chatwoot-widget:{"event":"set-user","user":{"name":"Ana \\"A\\"\\n</script>"}}';
    page.run(postToPage([tricky]));
    expect(page.toSelf).toEqual([tricky]);
  });

  test("only the chat's own page stays in the view; a file it opens, even on its own server, goes to the browser", () => {
    const chat = "https://chat.example.com";
    expect(staysInChat(chat, "https://chat.example.com/widget?x=1", true)).toBe(true);
    expect(staysInChat(chat, "about:blank", true)).toBe(true);
    expect(staysInChat(chat, "https://chat.example.com/rails/active_storage/blobs/a.pdf", true)).toBe(false);
    expect(staysInChat(chat, "https://files.example.com/a.pdf", true)).toBe(false);
    expect(staysInChat(chat, "not a url", true)).toBe(false);
    // What the page frames inside itself loads there.
    expect(staysInChat(chat, "https://call.example.com/room", false)).toBe(true);
  });

  test("the page: Try again when it never loads or answers an HTTP error; hidden until told who I am", () => {
    const page = read("src", "features", "me", "SupportChatPage.tsx").replace(/\s+/g, " ");
    expect(page).toContain("staysInChat(chat.url, request.url, request.isTopFrame !== false)");
    expect(page).toContain("onError={() => setFailed(true)}");
    expect(page).toContain("onHttpError={() => setFailed(true)}");
    expect(page).toContain(
      "if (!src || told || failed) return; const timer = setTimeout(() => setFailed(true), SUPPORT_CHAT_LOAD_MS);",
    );
    expect(page).toContain("web.current?.injectJavaScript(postToPage(hello)); setTold(true);");
    expect(page).toContain("style={[styles.fill, told ? null : styles.hidden]}");
    expect(page).toContain("setFailed(false); setTold(false); setLoads(0); setLife((n) => n + 1);");
    // Its token is kept from the page's first word and from any new one.
    expect(page).toContain(
      "const token = widgetToken(message); if (token) void writeValue(STORED.supportChat, supportTokenToSave(meId, token));",
    );
    expect(page).toContain('if (message.event === "loaded") setLoads((n) => n + 1);');
  });
});
