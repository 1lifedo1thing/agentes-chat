import {
  type Agent,
  keys,
  useApi,
  useCatalog,
  useConnections,
  useCustomServerAction,
  useCustomServers,
  useDisconnect,
  useGitHubApp,
} from "@agenteschat/client";
import { type Level, type LevelState, levelIn, resourcesOf, saveLevels } from "@agenteschat/client/lib/access-levels";
import { canEditAudience, managesAgent } from "@agenteschat/client/lib/audience";
import { type ConnectedItem, connectedItems, itemName } from "@agenteschat/client/lib/connected";
import { checkedLevel } from "@agenteschat/client/lib/connector-use";
import { githubDisconnectNote } from "@agenteschat/client/lib/github-app";
import { connectorBrand } from "@agenteschat/client/lib/scopes";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useOrg } from "@/providers/org";
import { Button, EmptyState, GroupedList, GroupedRow, SkeletonList, Text, useToast } from "@/ui";
import { useAgentsAccess } from "../settings/hooks";
import { SettingsPage } from "../settings/parts";
import { AgentFace } from "../shared/Face";
import { LoadFailed } from "../shared/FirstUse";
import { useColors, useDirectory, useMeId, useMyRoleIds, useOrgId } from "../shared/hooks";
import { SheetTitle } from "../shared/PromptForm";
import { errorHaptic, successHaptic } from "../shared/parts";
import { useSheet } from "../shared/SheetHost";
import { losesText } from "./logic";

/** The agents that have a connection now, read from their access trees, and how many the team has. */
export function useConnectionUsers(item: ConnectedItem | undefined) {
  const dir = useDirectory();
  const access = useAgentsAccess(dir.agents, Boolean(item));
  const using = item
    ? dir.agents.filter((a) => levelIn(access.byAgent.get(a.id), `connector:${item.id}`) !== "none")
    : [];
  return { using, total: dir.agents.length, loading: dir.loading || access.loading };
}

/** A few agents' faces, each over the one before it, cut out of it by a ring of what is under them. */
export function AgentFaces({
  agents,
  size = 22,
  ground,
  max = 3,
}: {
  agents: readonly Pick<Agent, "id">[];
  size?: number;
  /** The color under the faces: their rings. */
  ground: string;
  max?: number;
}) {
  if (agents.length === 0) return null;
  return (
    <View style={styles.faces} accessible={false}>
      {agents.slice(0, max).map((a, i) => (
        <View key={a.id} style={i > 0 ? [styles.over, { borderColor: ground, borderRadius: size / 3 }] : null}>
          <AgentFace agentId={a.id} size={size} live={false} />
        </View>
      ))}
    </View>
  );
}

/** The connection a screen pushed over it reads, live: a rename or a new sign-in shows as it lands. */
export function useConnectionItem(connectionId: string) {
  const orgId = useOrgId();
  const catalog = useCatalog();
  const connections = useConnections(orgId);
  const servers = useCustomServers(orgId);
  const item = connectedItems(connections.data ?? [], servers.data ?? [], catalog.data?.connectors ?? []).find(
    (i) => i.id === connectionId,
  );
  const loading = !item && (catalog.isPending || connections.isPending || servers.isPending);
  const failed = !item && !loading && (catalog.isError || connections.isError || servers.isError);
  const retry = () => void Promise.all([catalog.refetch(), connections.refetch(), servers.refetch()]);
  return { item, loading, failed, retry };
}

/**
 * "Quem usa", pushed over a connection's screen (ADR 0016 addendum of 2026-12-10): "Todos os agentes" first, then a
 * check per agent, each change saved as it is made (no Salvar). A check gives the connection's whole level; an agent
 * that has only part of it (reading, a few tools) keeps that while checked, and its line says so. A personal
 * connection goes on for the agents its person may change, a team one for the agents the person manages (ADR 0085
 * addendum of 2026-11-17): the server refuses the rest, so they aren't listed.
 */
export function WhoScreen({ connectionId }: { connectionId: string }) {
  const { t } = useTranslation();
  const { item, loading, failed, retry } = useConnectionItem(connectionId);
  return (
    <SettingsPage title={t("connectors.who")} {...(item ? { subtitle: itemName(t, item) } : {})}>
      {item ? (
        <WhoList item={item} />
      ) : loading ? (
        <SkeletonList rows={3} />
      ) : failed ? (
        <LoadFailed onRetry={retry} />
      ) : (
        <EmptyState size="inline" title={t("common.gone")} />
      )}
    </SettingsPage>
  );
}

function WhoList({ item }: { item: ConnectedItem }) {
  const { t } = useTranslation();
  const { org } = useOrg();
  const c = useColors();
  const api = useApi();
  const qc = useQueryClient();
  const toast = useToast();
  const orgId = useOrgId();
  const dir = useDirectory();
  const me = useMeId() ?? "";
  // Mine to change: its owner's, or held through the role that answers for it (ADR 0085, addendum of 2026-11-21).
  const myRoleIds = useMyRoleIds();
  const list = dir.agents.filter((a) =>
    item.ownerUserId ? canEditAudience(org ?? undefined, a, me, myRoleIds) : managesAgent(a),
  );
  const access = useAgentsAccess(list);
  const resourceId = `connector:${item.id}`;
  // What was picked while it saves, so the check moves at once.
  const [picked, setPicked] = useState<Record<string, LevelState>>({});
  const [busy, setBusy] = useState(false);
  const level = (agentId: string): LevelState => picked[agentId] ?? levelIn(access.byAgent.get(agentId), resourceId);
  const tree = list.map((a) => access.byAgent.get(a.id)).find((x) => x !== undefined);
  const levels: Level[] = (tree && resourcesOf(tree).find((r) => r.id === resourceId)?.levels) ?? [
    "none",
    "read",
    "write",
  ];
  const set = async (ids: string[], on: boolean) => {
    const changes = ids
      .map((id) => ({ id, from: level(id), to: on ? checkedLevel(levels, level(id)) : ("none" as LevelState) }))
      .filter((x) => x.to !== x.from && x.to !== "custom");
    if (changes.length === 0) return;
    setPicked((now) => ({ ...now, ...Object.fromEntries(changes.map((x) => [x.id, x.to])) }));
    setBusy(true);
    try {
      for (const x of changes) {
        const saved = await saveLevels(api, orgId, x.id, { [resourceId]: x.to as Level });
        qc.setQueryData(keys.agentAccess(orgId, x.id), saved);
      }
      successHaptic();
    } catch {
      errorHaptic();
      const one = changes.length === 1 ? dir.agentById.get(changes[0]?.id ?? "") : undefined;
      toast({
        title: one ? t("mobile.connectors.levelFailed", { name: one.name }) : t("mobile.connectors.everyoneFailed"),
        icon: "x",
      });
    } finally {
      setBusy(false);
      setPicked({});
      void qc.invalidateQueries({ queryKey: keys.access(orgId) });
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "org" && q.queryKey[4] === "scopes" });
    }
  };
  if (dir.loading || access.loading) return <SkeletonList rows={3} />;
  if (list.length === 0) return <EmptyState size="inline" title={t("connectors.usedByNone")} />;
  const onCount = list.filter((a) => level(a.id) !== "none").length;
  return (
    <GroupedList>
      {list.length > 1 ? (
        <GroupedRow
          key="all"
          leading={<AgentFaces agents={list} ground={c.raised} />}
          label={t("connectorUse.everyone")}
          checked={onCount === list.length}
          disabled={busy}
          onPress={() =>
            void set(
              list.map((a) => a.id),
              onCount < list.length,
            )
          }
        />
      ) : null}
      {list.map((a) => {
        const l = level(a.id);
        const line = l === "read" || l === "custom" ? t(`connectorUse.partly.${l}`) : a.role || undefined;
        return (
          <GroupedRow
            key={a.id}
            leading={<AgentFace agentId={a.id} size={36} live={false} />}
            label={a.name}
            {...(line ? { sub: line } : {})}
            checked={l !== "none"}
            disabled={busy}
            onPress={() => void set([a.id], l === "none")}
          />
        );
      })}
    </GroupedList>
  );
}

/**
 * "Desconectar X?", in the app's sheet over the connection's screen: the faces of who loses it on top, the sentence
 * under them (who, by name, loses it at once), what else goes with it (an account through Composio, the agentes.chat
 * GitHub app), then Desconectar in red and Cancelar.
 */
export function DisconnectSheet({
  item,
  using,
  onDone,
}: {
  item: ConnectedItem;
  using: readonly Agent[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sheet = useSheet();
  const qc = useQueryClient();
  const toast = useToast();
  const orgId = useOrgId();
  const disconnect = useDisconnect(orgId);
  const { disconnect: disconnectServer } = useCustomServerAction(orgId);
  const pending = disconnect.isPending || disconnectServer.isPending;
  const name = itemName(t, item);
  // GitHub and the agentes.chat app: the app alone is uninstalled with it, an account goes and the app stays.
  const installations = useGitHubApp(orgId, item.def?.id === "github").data?.installations ?? [];
  const githubNote = githubDisconnectNote(t, item, installations);
  const run = () => {
    const done = {
      onSuccess: () => {
        successHaptic();
        // Agents lose the connection's grants.
        void qc.invalidateQueries({ queryKey: keys.access(orgId) });
        sheet.close();
        onDone();
        toast({
          title:
            githubNote && !item.viaGithubApp ? t("githubApp.keptApp") : t("mobile.connectors.disconnected", { name }),
        });
      },
      onError: () => {
        errorHaptic();
        toast({ title: t("mobile.connectors.disconnectFailed", { name }), icon: "x" });
      },
    };
    // A server connected by address is removed through its own endpoint (as on the web).
    if (item.custom) disconnectServer.mutate(item.id, done);
    else disconnect.mutate(item.id, done);
  };
  return (
    <View style={styles.sheet}>
      <SheetTitle title={t("connectors.disconnectTitle", { name })} />
      {using.length > 0 ? <AgentFaces agents={using} size={36} ground={c.grouped} max={5} /> : null}
      <Text variant="body">
        {losesText(
          t,
          using.map((a) => a.name),
        )}
      </Text>
      {item.viaComposio ? (
        <Text variant="small" tone="muted">
          {t("connectors.composio.disconnectNote", { name: item.def ? connectorBrand(item.def) : name })}
        </Text>
      ) : null}
      {githubNote ? (
        <Text variant="small" tone="muted">
          {githubNote}
        </Text>
      ) : null}
      <Button variant="secondary" danger wide label={t("connectors.disconnect")} loading={pending} onPress={run} />
      <Button variant="text" wide label={t("common.cancel")} disabled={pending} onPress={sheet.close} />
    </View>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: "row", alignItems: "center" },
  // Each face over the one before it, cut out of it by a ring of the color under them.
  over: { marginLeft: -4, borderWidth: 1.5 },
  sheet: { gap: 12 },
});
