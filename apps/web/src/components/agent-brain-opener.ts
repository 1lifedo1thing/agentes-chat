import { useAiStatus } from "@agenteschat/client";
import type { BrainScreen } from "@agenteschat/client/lib/agent-edit";
import { ownsAgentAs } from "@agenteschat/client/lib/agent-owner";
import { managesAgent } from "@agenteschat/client/lib/audience";
import { aiStateOf } from "@agenteschat/client/lib/no-ai";
import { isRightHand } from "@agenteschat/client/lib/right-hand";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { type AgentPanelOpener, useOpenAgentPanel } from "@/components/agent-panel-context";
import { useConnectAi } from "@/components/connect-ai-context";
import { useOrg } from "@/components/org-context";
import { useDirectory } from "@/hooks/useDirectory";
import { STORAGE_KEYS, sessionStore } from "@/lib/storage";

/** A message whose "Conectar" opened its agent's "Quem pensa" in this tab: answered once the agent can think. */
const openedFromKey = (messageId: string) => `${STORAGE_KEYS.noAiOpened}.from.${messageId}`;

/**
 * An agent's own "Quem pensa" on the screen asked for (ADR 0032 §5), from a no-AI notice about that one agent: in the
 * panel beside the conversation, or on its page out of one. Adding an account, a plan or an API key, all happens in that
 * one dialog. Null where Connect stays the way: the right hand (its own settings), an agent whose AI the person can't
 * change on its page (neither who manages it nor its owner, by name or by role, as the page's `viewer`: Connect says who
 * connects it), or an agent not known here. `from`: the message it was opened from, answered
 * once the agent can think (`useAnswerOnceConnected`). `panel`: the conversation's panel, for a caller above its
 * provider.
 */
export function useAgentBrainOpener(panel?: AgentPanelOpener | null) {
  const { org, me } = useOrg();
  const dir = useDirectory(org.id);
  const shown = useOpenAgentPanel();
  const openPanel = panel === undefined ? shown : panel;
  const navigate = useNavigate();
  return (agentId: string | undefined, screen: BrainScreen, from?: string) => {
    const agent = agentId ? dir.agentById.get(agentId) : undefined;
    if (!agent || isRightHand(agent)) return null;
    if (!managesAgent(agent) && !ownsAgentAs(agent, me.user.id, dir.rolesOf(me.user.id))) return null;
    return () => {
      if (from) sessionStore.set(openedFromKey(from), "1");
      if (openPanel) openPanel(agent.id, "settings", `brain:${screen}`);
      else
        void navigate({
          to: "/org/$orgId/agents/$agentId",
          params: { orgId: org.id, agentId: agent.id },
          search: { tab: "settings", sec: "brain", brain: screen },
        });
    };
  };
}

/**
 * A message whose "Connect" opened its agent's "Quem pensa" (`useAgentBrainOpener`): once the agent can think, the
 * message is answered, as Connect answers the one it was opened from. Once per tab; "Answer now" stays if refused.
 */
export function useAnswerOnceConnected(messageId: string, agentId: string | undefined) {
  const { org } = useOrg();
  const status = useAiStatus(org.id);
  const connect = useConnectAi();
  const state = agentId ? aiStateOf(status.data, agentId) : undefined;
  const ready = state !== undefined && state !== "no_ai";
  // biome-ignore lint/correctness/useExhaustiveDependencies: `connect` changes with each answer; once per message here
  useEffect(() => {
    const key = openedFromKey(messageId);
    if (!ready || !connect || !sessionStore.get(key)) return;
    sessionStore.remove(key);
    void connect.answer(messageId);
  }, [ready, messageId]);
}
