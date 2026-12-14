import { usePlugin } from "@agenteschat/client";
import { agentGrammar } from "@agenteschat/client/lib/grammar";
import { pluginBillingText, pluginErrorText, pluginName, pluginWords } from "@agenteschat/client/lib/plugins";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Icon, SkeletonList, Text, useTheme } from "@/ui";
import { router } from "@/ui/navigation";
import { TerminalView } from "../coding/TerminalScreen";
import { AgentFace } from "../shared/Face";
import { LoadFailed } from "../shared/FirstUse";
import { useDirectory, useOrgId } from "../shared/hooks";
import { PushedHeader } from "../shared/parts";
import { terminalStage } from "./plugins";

/**
 * A plugin's sign-in in the agent's own terminal (ADR 0280), pushed from its sheet's "Run the sign-in": HeyGen's
 * program signs in only for someone at a terminal, so the person runs it here, in a shell in the agent's own folder
 * that ends with this screen. The command is typed once the shell is live, and the address it prints opens in the
 * phone's browser on a tap, where the person enters its code. Over the shell, the install as the server sees it:
 * looking by itself while it waits, then done with how the account pays, or why it stopped.
 */
export function PluginTerminalScreen({ installId }: { installId: string }) {
  const { t, i18n } = useTranslation();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const orgId = useOrgId();
  const dir = useDirectory();
  const read = usePlugin(orgId, installId);
  const row = read.data;
  const agentName = row ? (dir.anyAgent(row.agentId)?.name ?? "") : "";
  const g = agentGrammar(agentName);
  const name = row ? pluginName(t, row.plugin) : "";
  const stage = row ? terminalStage(row) : null;
  const title =
    stage === "done" ? t("plugins.flow.doneTitle", { plugin: name }) : t("plugins.flow.title", { ...g, plugin: name });

  if (!row) {
    return (
      <>
        <PushedHeader title={t("codeTerminal.label")} />
        <ScrollView style={{ backgroundColor: c.bg }}>
          {read.isError ? <LoadFailed onRetry={() => void read.refetch()} /> : <SkeletonList rows={5} />}
        </ScrollView>
      </>
    );
  }
  if (stage === "done" || stage === "stopped") {
    const billing = pluginBillingText(t, row);
    return (
      <>
        <PushedHeader title={title} />
        <ScrollView
          style={{ backgroundColor: c.bg }}
          contentContainerStyle={[styles.end, { paddingBottom: insets.bottom + 24 }]}
        >
          {stage === "done" ? (
            <>
              <Text variant="body">
                {t(`plugins.${pluginWords(row.plugin)}.done`, {
                  ...g,
                  account: row.account ?? name,
                })}
              </Text>
              {billing ? (
                <View style={styles.line}>
                  <Icon name="wallet" size={15} color={c.faint} />
                  <Text variant="footnote" tone="faint" style={styles.grow}>
                    {billing}
                  </Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text variant="body">{pluginErrorText(t, (k) => i18n.exists(k), row)}</Text>
          )}
          <Button
            variant="primary"
            wide
            label={stage === "done" ? t("plugins.flow.done") : t("common.back")}
            onPress={() => router.back()}
          />
        </ScrollView>
      </>
    );
  }
  const command = row.detail.command;
  return (
    <>
      <PushedHeader title={title} />
      <View style={[styles.bar, { backgroundColor: c.sunken }]} accessibilityRole="progressbar">
        <AgentFace agentId={row.agentId} size={20} mode="think" />
        <Text variant="footnote" tone="muted" style={styles.grow} accessibilityLiveRegion="polite">
          {stage === "checking" ? t(`plugins.flow.step.${row.step ?? "check"}`) : t("plugins.terminalFlow.waiting", g)}
        </Text>
      </View>
      <TerminalView
        agentId={row.agentId}
        links
        {...(stage === "signIn" && command ? { typeWhenLive: `${command}\r` } : {})}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  // The install's state over the shell: on the sunken ground, at the rows' inset, as the terminal's own notes.
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  end: { gap: 16, paddingHorizontal: 16, paddingTop: 16 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
});
