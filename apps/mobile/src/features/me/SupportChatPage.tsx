import { useAuthConfig, useSupportChatIdentity } from "@agenteschat/client";
import {
  readWidgetMessage,
  type SupportChat,
  savedSupportToken,
  supportChatHello,
  supportChatUrl,
  supportTokenToSave,
  widgetCloses,
  widgetToken,
} from "@agenteschat/client/lib/support-chat";
import Constants from "expo-constants";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { readValue, STORED, writeValue } from "@/lib/storage";
import { useOrgMaybe } from "@/providers/org";
import { SCREEN_X, useTheme } from "@/ui";
import { goBack } from "@/ui/navigation";
import { openPage } from "../ai/parts";
import { LoadFailed } from "../shared/FirstUse";
import { useMeId } from "../shared/hooks";
import { PushedHeader } from "../shared/parts";
import { FORWARD_TOKENS, postToPage, staysInChat } from "./support-chat";

/** Fale com a gente, pushed from Você where the server has a support chat (`AuthConfig.supportChat`). */
export function SupportChatPage() {
  const { t } = useTranslation();
  const chat = useAuthConfig().data?.supportChat;
  const meId = useMeId();
  return (
    <>
      <PushedHeader title={t("supportChat.open")} />
      {chat && meId ? <ChatView chat={chat} meId={meId} /> : null}
    </>
  );
}

/**
 * The chat's own page (`/widget`) in a WebView, as Chatwoot's phone widget shows it: once it says it loaded, it is told
 * who the person is (signed by our server) and the rest (`supportChatHello`); its token is kept in SecureStore for
 * the next open, and what it opens elsewhere goes to the browser.
 */
function ChatView({ chat, meId }: { chat: SupportChat; meId: string }) {
  const { i18n } = useTranslation();
  const identity = useSupportChatIdentity();
  const org = useOrgMaybe()?.org;
  const { scheme } = useTheme();
  const top = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const [failed, setFailed] = useState(false);
  const [life, setLife] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the address is read once, a token kept later must not reload it
  useEffect(() => {
    void readValue(STORED.supportChat).then((saved) =>
      setSrc(supportChatUrl(chat, i18n.language, savedSupportToken(saved, meId))),
    );
  }, []);

  useEffect(() => {
    if (!loads || !identity.data) return;
    const hello = supportChatHello({
      identity: identity.data,
      locale: i18n.language,
      scheme,
      workspaceId: org?.id ?? null,
      role: org?.role ?? null,
      appVersion: Constants.expoConfig?.version ?? "",
      framed: false,
    });
    web.current?.injectJavaScript(postToPage(hello));
  }, [loads, identity.data, i18n.language, scheme, org?.id, org?.role]);

  const retry = () => {
    setFailed(false);
    setLife((n) => n + 1);
    if (identity.isError) void identity.refetch();
  };

  return (
    <View style={[styles.fill, { paddingTop: top, paddingBottom: bottom }]}>
      {failed || identity.isError ? (
        <View style={styles.middle}>
          <LoadFailed onRetry={retry} />
        </View>
      ) : src ? (
        <WebView
          key={life}
          ref={web}
          source={{ uri: src }}
          originWhitelist={[chat.url]}
          injectedJavaScriptBeforeContentLoaded={FORWARD_TOKENS}
          onShouldStartLoadWithRequest={(request) => {
            if (staysInChat(chat.url, request.url)) return true;
            openPage(request.url);
            return false;
          }}
          onMessage={(e) => {
            const message = readWidgetMessage(e.nativeEvent.data);
            if (!message) return;
            const token = widgetToken(message);
            if (token) void writeValue(STORED.supportChat, supportTokenToSave(meId, token));
            if (message.event === "loaded") setLoads((n) => n + 1);
            if (widgetCloses(message)) goBack("/me");
          }}
          onError={() => setFailed(true)}
          onContentProcessDidTerminate={() => setLife((n) => n + 1)}
          onRenderProcessGone={() => setLife((n) => n + 1)}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          style={styles.fill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: SCREEN_X },
});
