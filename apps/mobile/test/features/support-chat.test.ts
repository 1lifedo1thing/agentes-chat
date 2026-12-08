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

  test("only the chat's own server stays in the view", () => {
    expect(staysInChat("https://chat.example.com", "https://chat.example.com/widget?x=1")).toBe(true);
    expect(staysInChat("https://chat.example.com", "https://files.example.com/a.pdf")).toBe(false);
    expect(staysInChat("https://chat.example.com", "not a url")).toBe(false);
  });
});
