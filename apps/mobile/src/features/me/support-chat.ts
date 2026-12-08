/**
 * The support chat's page in a WebView (`SupportChatPage`). Pure, so the tests run it. In a WebView the page is the
 * window itself: it hands the app `loaded` and its close through `ReactNativeWebView`, but a new conversation token
 * (`setAuthCookie`) it posts to its own window, where only this script, run before its own, hears it.
 */
export const FORWARD_TOKENS = `window.addEventListener("message", function (e) {
  if (typeof e.data === "string" && e.data.indexOf("chatwoot-widget:") === 0 && e.data.indexOf('"setAuthCookie"') > 0)
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(e.data);
});
true;`;

/** The messages (`supportChatHello`) as the script that posts them to the page, as Chatwoot's own phone widget does. */
export const postToPage = (messages: string[]) =>
  `${messages.map((m) => `window.postMessage(${JSON.stringify(m)}, "*");`).join("\n")}\ntrue;`;

/** The page stays in the view only on the chat's own server; anything else it opens (a file, a link) is the browser's. */
export const staysInChat = (chatUrl: string, url: string) => {
  try {
    return new URL(url).origin === chatUrl || url === "about:blank";
  } catch {
    return false;
  }
};
