import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  agentAddAccountHref,
  agentAiHref,
  BRAIN_LIST,
  brainFlowHrefs,
  brainStepHref,
  brainStepOf,
  opensAgentBrain,
} from "../../src/features/ai/brain-flow";
import { answerOnce, askOf, connectAiStartHref } from "../../src/features/ai/connect-flow";
import { changesAgentAi } from "../../src/features/shared/owner";

/**
 * An agent's own brain screens as the one place an account is added for it, as the web's "Quem pensa" (ADR 0032 §5):
 * "Pensa com", its "Adicionar conta" and Connect an AI's key or plan page as the step after it, each a pushed screen. A
 * notice about one agent opens them at the step it asked for, for whoever may change its AI. The screens are
 * components the tests can't render: what they wire in, as text.
 */
const src = (path: string) => readFileSync(join(import.meta.dir, "../../src/features", path), "utf8");
const route = (path: string) => readFileSync(join(import.meta.dir, "../../app/(app)/(main,sheet)", path), "utf8");

const members = new Map([
  ["u1", { roleIds: [] }],
  ["u2", { roleIds: ["r-sales"] }],
]);

describe("who may change an agent's AI", () => {
  test("its owner by name or by role and who manages it; nobody else, and the right hand keeps its own settings", () => {
    expect(changesAgentAi(members, "u1", { ownerUserId: "u1" })).toBe(true);
    expect(changesAgentAi(members, "u1", { ownerUserId: "u9", owns: true })).toBe(true);
    // A role that answers for it, read from the person's roles when the server doesn't say.
    expect(changesAgentAi(members, "u2", { ownerRoleId: "r-sales" })).toBe(true);
    expect(changesAgentAi(members, "u1", { ownerRoleId: "r-sales" })).toBe(false);
    // Who manages it (the server's `canManage`), owner or not.
    expect(changesAgentAi(members, "u1", { ownerUserId: "u9", canManage: true })).toBe(true);
    expect(changesAgentAi(members, "u1", { ownerUserId: "u9" })).toBe(false);
    expect(changesAgentAi(members, "u1", undefined)).toBe(false);
    expect(changesAgentAi(members, null, { ownerUserId: "u1" })).toBe(false);
    // A notice opens the brain screens for them, never for the right hand.
    expect(opensAgentBrain({ ownerUserId: "u1" }, "u1", members)).toBe(true);
    expect(opensAgentBrain({ ownerUserId: "u1", builtin: "right_hand", canManage: true }, "u1", members)).toBe(false);
    expect(opensAgentBrain({ ownerUserId: "u9" }, "u1", members)).toBe(false);
  });

  test("every screen and notice reads the one rule", () => {
    const ai = src("ai/AgentAiScreen.tsx");
    expect(ai).toContain("const allowed = changesAgentAi(dir.memberById, meId, agent);");
    expect(ai).not.toContain("ownsAgentMe(agent, meId) || managesAgent(agent)");
    expect(src("ai/AgentAddAccountScreen.tsx")).toContain(
      "const mayChange = changesAgentAi(dir.memberById, meId, dir.agentById.get(agentId));",
    );
    expect(src("ai/brain-flow.ts")).toContain(
      "Boolean(agent) && !isRightHand(agent) && changesAgentAi(memberById, meId, agent)",
    );
  });
});

describe("the step a notice lands on", () => {
  const may = { keys: true, hold: false };
  test("a key on the key's page with its maker, Claude or ChatGPT on its sign-in, anything else on the list", () => {
    expect(brainStepOf({ intent: "api_key", provider: "openai" }, may)).toEqual({ at: "key", provider: "openai" });
    expect(brainStepOf({ intent: "api_key" }, may)).toEqual({ at: "key" });
    expect(brainStepOf({ intent: "claude" }, may)).toEqual({ at: "plan", plan: "claude" });
    expect(brainStepOf({ intent: "chatgpt" }, may)).toEqual({ at: "plan", plan: "chatgpt" });
    expect(brainStepOf({ intent: "task" }, may)).toEqual(BRAIN_LIST);
    expect(brainStepOf({}, may)).toEqual(BRAIN_LIST);
    // The plan a card names (the computer's own sign-in of that CLI isn't there): its sign-in.
    expect(brainStepOf({ intent: "task", plan: "gemini" }, may)).toEqual({ at: "plan", plan: "gemini" });
    expect(brainStepOf({ plan: "nonsense" }, may)).toEqual(BRAIN_LIST);
  });

  test("a key for who doesn't add the workspace's keys stops on Adicionar conta; on a billing hold, the list", () => {
    expect(brainStepOf({ intent: "api_key", provider: "openai" }, { keys: false, hold: false })).toEqual({ at: "add" });
    expect(brainStepOf({ intent: "api_key" }, { keys: true, hold: true })).toEqual(BRAIN_LIST);
    expect(brainStepOf({ intent: "claude" }, { keys: true, hold: true })).toEqual(BRAIN_LIST);
  });
});

describe("the screens a notice pushes", () => {
  test("the list alone; or the screens under the step in place and the step sliding in, the message with each", () => {
    expect(brainFlowHrefs("a1", BRAIN_LIST)).toEqual(["/agent-ai/a1"]);
    expect(brainFlowHrefs("a1", BRAIN_LIST, "m1")).toEqual(["/agent-ai/a1?from=m1"]);
    expect(brainFlowHrefs("a1", { at: "add" }, "m1")).toEqual([
      "/agent-ai/a1?from=m1&adding=1&still=1",
      "/agent-add-account/a1?from=m1",
    ]);
    expect(brainFlowHrefs("a1", { at: "key", provider: "openai" }, "m1")).toEqual([
      "/agent-ai/a1?from=m1&adding=1&still=1",
      "/agent-add-account/a1?from=m1&still=1",
      "/connect-ai?agentId=a1&intent=api_key&provider=openai&from=m1&brain=1",
    ]);
    expect(brainFlowHrefs("a1", { at: "plan", plan: "chatgpt" })).toEqual([
      "/agent-ai/a1?adding=1&still=1",
      "/agent-add-account/a1?still=1",
      "/connect-ai?agentId=a1&plan=chatgpt&brain=1",
    ]);
    // Its own account signed in again: right over the list, as its "Entrar de novo", whose Pronto lands on the list.
    expect(brainFlowHrefs("a1", { at: "again", plan: "claude" }, "m1")).toEqual([
      "/agent-ai/a1?from=m1&still=1",
      "/connect-ai?agentId=a1&plan=claude&from=m1",
    ]);
    expect(agentAiHref("a1")).toBe("/agent-ai/a1");
    expect(agentAddAccountHref("a1")).toBe("/agent-add-account/a1");
    expect(brainStepHref("a1", { at: "plan", plan: "zen" })).toBe("/connect-ai?agentId=a1&plan=zen&brain=1");
  });

  test("each is pushed, so the system's back walks back through them; the routes take what the notice passed", () => {
    const card = src("ai/NoAiCard.tsx");
    expect(card).toContain("for (const href of brainFlowHrefs(agentId, step, from)) router.push(href as never);");
    expect(card).toContain("export const openConnectAi = (request: ConnectAiAsk = {}) =>");
    expect(route("agent-ai/[id].tsx")).toContain(
      '<AgentAiScreen agentId={id ?? ""} {...(from ? { from } : {})} adding={adding === "1"} />',
    );
    expect(route("agent-add-account/[id].tsx")).toContain(
      '<AgentAddAccountScreen agentId={id ?? ""} {...(from ? { from } : {})} />',
    );
  });

  test("Connect's first page reads the step as any address, and its Pronto takes Adicionar conta along", () => {
    expect(askOf({ agentId: "a1", plan: "gemini", brain: "1" })).toEqual({ agentId: "a1", plan: "gemini", brain: "1" });
    expect(connectAiStartHref()).toBe("/connect-ai");
    expect(connectAiStartHref({ agentId: "a 1", intent: "api_key", from: "" })).toBe(
      "/connect-ai?agentId=a%201&intent=api_key",
    );
    expect(src("ai/ConnectAi.tsx")).toContain(
      'const leave = () => router.dismiss(depth + (ask.brain === "1" ? 1 : 0));',
    );
  });
});

describe("Adicionar conta", () => {
  const screen = src("ai/AgentAddAccountScreen.tsx");
  test("plans for whoever may change the agent's AI, the key for who also adds the workspace's keys", () => {
    expect(screen).toContain("const plans = mayChange && !hold;");
    expect(screen).toContain('const keys = mayChange && can(org, "manage_credentials") && !hold;');
    expect(screen).not.toContain("canUsePlans");
  });

  test("on a computer where only someone else adds accounts, the plans stay listed, dimmed, under who adds them", () => {
    expect(screen).toContain(
      "plans && view !== undefined && !view.canManageAccounts && view.computer !== null && view.accountsSupported;",
    );
    expect(screen).toContain("disabled={lockedHere}");
    expect(screen).toContain('t("connectAi.accountsLocked", { name: pairer?.name.split(" ")[0] ?? "", computer })');
  });

  test("every plan opens its own sign-in and the key its page, as steps of these screens, never Connect's first page", () => {
    expect(screen).toContain(
      'const add = (c: PlanChoice) => router.push(brainStepHref(agentId, { at: "plan", plan: c }, from) as never);',
    );
    expect(screen).toContain('onPress={() => router.push(brainStepHref(agentId, { at: "key" }, from) as never)}');
    expect(screen).not.toContain("openConnectAi(");
    expect(screen).not.toContain("intent: c");
  });
});

describe("Pensa com", () => {
  const ai = src("ai/AgentAiScreen.tsx");
  test("Adicionar conta and Outra IA for whoever may change its AI; another account of a plan on that plan's page", () => {
    expect(ai).toContain("const mayAdd = view !== undefined && allowed && !hold;");
    expect(ai).toContain("const adds = allowed && view?.canManageAccounts === true;");
    expect(ai).not.toContain("{view.canUsePlans ? (");
    expect(ai).toContain('<GroupedHeader>{t("mobile.ai.another")}</GroupedHeader>');
    // Gemini's (antigravity) account opens Gemini's sign-in, not Connect's first page.
    expect(ai).toContain("...(kind && !planOf(a?.provider) ? { plan: planOfKind(kind) } : {}),");
    expect(ai).not.toContain("intent: planOfKind(kind)");
    expect(ai).toContain("if (arm()) openAgentAddAccount(agentId, from);");
  });

  test("back from a step, the account or the key it brought is said under the list", () => {
    // Opened under a notice's step: armed once what it has loads, as "Adicionar conta" arms it.
    expect(ai).toContain("if (armed.current && view && arm()) armed.current = false;");
    expect(ai).toContain(
      'const key = view.brain === "model" && (was.before.brain !== "model" || (view.keyId ?? null) !== was.keyId);',
    );
    expect(ai).toContain("line: accountSaved(t, i18n.language, name, null, { model: view.model }, view),");
    expect(ai).toContain('line: t("agentPage.work.brain.v2.added", { ...g, account: said }),');
    // Undo only where it can put back what it had.
    expect(ai).toContain('undoable: was.before.brain !== "model",');
  });

  test("the message a notice came from is answered once the agent can think, once, whoever sees it first", () => {
    expect(ai).toContain("useAnswerOnceReady(agentId, allowed ? from : undefined);");
    expect(ai).toContain('if (state === "no_ai") waited.current = true;');
    expect(ai).toContain("else if (waited.current) answerOnce(from, (id) => api.chat.answerNow(orgId, id));");
    expect(src("ai/ConnectAi.tsx")).toContain(
      "if (ask.from) answerOnce(ask.from, (id) => api.chat.answerNow(orgId, id));",
    );
  });

  test("answerOnce asks once per message, and again after a refusal", async () => {
    const asked: string[] = [];
    let refuse = true;
    const send = (id: string) => {
      asked.push(id);
      return refuse ? Promise.reject(new Error("ai.still_missing")) : Promise.resolve();
    };
    answerOnce("brain-m1", send);
    answerOnce("brain-m1", send);
    expect(asked).toEqual(["brain-m1"]);
    await new Promise((r) => setTimeout(r, 0));
    refuse = false;
    answerOnce("brain-m1", send);
    answerOnce("brain-m1", send);
    await new Promise((r) => setTimeout(r, 0));
    answerOnce("brain-m1", send);
    expect(asked).toEqual(["brain-m1", "brain-m1"]);
  });
});

describe("the notices about one agent", () => {
  test("its no-AI card: the brain screens at the step it asked for, its own account signed in again over the list", () => {
    const card = src("ai/NoAiCard.tsx");
    expect(card).toContain("const toBrain = opensAgentBrain(agent, meId, dir.memberById);");
    expect(card).toContain('? { at: "again", plan: again }');
    expect(card).toContain(
      ": brainStepOf({ intent: card.intent, provider: card.provider, plan }, { keys, hold: false }),",
    );
    // Anyone else keeps Connect, at the card's step.
    expect(card).toMatch(/: openConnectAi\(\{\s*from: m\.id,\s*intent: card\.intent,/);
    // The plan line's fix too (the right hand's keeps Connect).
    expect(card).toContain(
      'fix === "connectMine" ? BRAIN_LIST : brainStepOf({ intent: "api_key" }, { keys, hold: false }),',
    );
    // The kept card is the whole team's: Connect.
    expect(card).toContain("onPress={() => openConnectAi({ from: m.id })}");
  });

  test("the receipt's Conectar (inline and in its sheet) and a failed run's key", () => {
    const receipts = src("chat/AgentReceipts.tsx");
    expect(receipts).toContain("if (only && opensAgentBrain(dir.agentById.get(only), meId, dir.memberById))");
    expect(receipts).toContain('{ keys: can(org, "manage_credentials"), hold: held },');
    expect(receipts).toContain('? openAgentBrain(failedAgent, { at: "key" })');
    expect(receipts).toContain(': openConnectAi({ agentId: failedAgent, intent: "api_key" })');
    // The sheet's button runs the line's own action.
    expect(receipts).toContain("act?.();");
  });

  test("the DM's banner, the profile's row, signed-out rows and widgets; the workspace's banner keeps Connect", () => {
    const banner = src("chat/NoAiBanner.tsx");
    expect(banner).toContain('banner.kind === "agent" && opensAgentBrain(agent, meId, dir.memberById)');
    expect(banner).toContain(": openConnectAi(banner.agentId ? { agentId: banner.agentId } : {});");
    const profile = src("agents/AgentProfileScreen.tsx");
    expect(profile).toMatch(
      /opensAgentBrain\(agent, meId, dir\.memberById\)\s*\? openAgentBrain\(id, BRAIN_LIST\)\s*: openConnectAi\(\{ agentId: id, plan: agentPlan\(agent\) \?\? undefined \}\)/,
    );
    const rows = src("ai/SignedOutRows.tsx");
    expect(rows).toContain("? openAgentBrain(agentId, BRAIN_LIST)");
    expect(rows).toContain('openAgentBrain(agentId, { at: "again", plan });');
    const widgets = src("dashboards/hooks.ts");
    expect(widgets).toContain(
      "if (opensAgentBrain(agent, meId, dir.memberById)) return { connect: () => openAgentBrain(agent.id, BRAIN_LIST) };",
    );
  });
});
