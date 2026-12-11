import { describe, expect, test } from "bun:test";
import type { ConnectorDef } from "@agenteschat/client";
import type { LevelState } from "@agenteschat/client/lib/access-levels";
import type { ConnectedItem } from "@agenteschat/client/lib/connected";
import {
  agentsMatching,
  agentUseLine,
  type ConnectTarget,
  connectChoices,
  connectedDetail,
  connectsAsOwn,
  connectsByAddress,
  connectsViaComposio,
  connectWay,
  levelChanges,
  losesText,
  pickedText,
  searchesAgents,
  whoChoice,
  whoUsesValue,
} from "../../src/features/connectors/logic";
import { translator } from "./fixtures";

/**
 * Connecting asks nothing it can assume (ADR 0016 addendum of 2026-12-10): who it is for, every agent, what is
 * sensitive asking first. These are the decisions behind the phone's straight path and its connection screen.
 */

const def = (id: string, over: Partial<ConnectorDef> = {}): ConnectorDef => ({
  id,
  label: id.charAt(0).toUpperCase() + id.slice(1),
  description: `${id} for Acme`,
  kind: "catalog",
  category: "dev",
  auth: ["oauth"],
  oauthConfigured: true,
  available: true,
  serverUrl: `https://mcp.${id}.example/mcp`,
  iconUrl: null,
  brandColor: null,
  scopes: [],
  tools: [],
  ...over,
});

/** A connection as the lists build it: only what these decisions read. */
const item = (over: Partial<ConnectedItem> = {}): ConnectedItem =>
  ({
    id: "c-1",
    def: null,
    server: null,
    custom: false,
    viaComposio: false,
    viaGithubApp: false,
    ownerUserId: null,
    withKey: false,
    toolsError: null,
    ...over,
  }) as unknown as ConnectedItem;

const ADMIN = true;
const MEMBER = false;

describe("how Conectar goes", () => {
  test("straight to the service's own page when it has one, whoever connects it", () => {
    const notion = def("notion", { auth: ["oauth", "api_key"] });
    expect(connectWay({ def: notion }, ADMIN, false)).toBe("signIn");
    expect(connectWay({ def: notion }, MEMBER, false)).toBe("signIn");
    // A vendor's own server: its page, or it answers that it needs a key and the screen asks for one then.
    const sentry = def("sentry", { kind: "remote_mcp", auth: ["api_key"] });
    expect(connectWay({ def: sentry }, ADMIN, false)).toBe("signIn");
  });

  test("a screen first only for what must be typed or said: a key, an address, X's consent", () => {
    // No sign-in page here: a key, or OAuth not set up on this server.
    expect(connectWay({ def: def("linear", { auth: ["api_key"] }) }, ADMIN, false)).toBe("form");
    const noOAuthHere = def("notion", { oauthConfigured: false, auth: ["oauth", "api_key"] });
    expect(connectWay({ def: noOAuthHere }, ADMIN, false)).toBe("form");
    expect(connectWay({ def: def("x") }, ADMIN, false)).toBe("form");
    expect(connectWay({ def: null }, ADMIN, false)).toBe("form");
  });

  test("GitHub for the team goes through the agentes.chat app where it can be installed, else its sign-in", () => {
    const github = def("github");
    expect(connectWay({ def: github }, ADMIN, true)).toBe("app");
    expect(connectWay({ def: github }, ADMIN, false)).toBe("signIn");
    // An account's own sign-in, asked for; or one's own GitHub (the app is the workspace's).
    expect(connectWay({ def: github, account: true }, ADMIN, true)).toBe("signIn");
    expect(connectWay({ def: github, personal: true }, ADMIN, true)).toBe("signIn");
    expect(connectWay({ def: github }, MEMBER, true)).toBe("signIn");
    // Through Composio: its page, never the app.
    expect(connectWay({ def: def("github", { via: "composio" }) }, ADMIN, true)).toBe("signIn");
  });

  test("Reconectar signs in again the way the account did: its page, or a key asked for again", () => {
    const linear = def("linear", { auth: ["oauth", "api_key"] });
    const oauth = item({ def: linear });
    const keyed = item({ def: linear, withKey: true });
    expect(connectWay({ def: linear, item: oauth, mode: "reconnect" }, ADMIN, false)).toBe("signIn");
    expect(connectWay({ def: linear, item: keyed, mode: "reconnect" }, ADMIN, false)).toBe("form");
    // A server by address that took a key, and another account of it.
    const server = item({ custom: true, server: { serverUrl: "https://mcp.acme.dev/mcp" } as never, withKey: true });
    expect(connectWay({ def: null, item: server, mode: "reconnect" }, ADMIN, false)).toBe("form");
    expect(connectWay({ def: null, item: { ...server, withKey: false }, mode: "add" }, ADMIN, false)).toBe("signIn");
    // Composio's page is the only way in there, whatever the account was.
    const composio = item({ def: linear, viaComposio: true, withKey: true });
    expect(connectWay({ def: linear, item: composio, mode: "reconnect" }, ADMIN, false)).toBe("signIn");
  });
});

describe("what connecting assumes", () => {
  test("for whom: the team's for who manages connectors, one's own for anyone else or from Pessoal", () => {
    const notion = def("notion");
    expect(connectsAsOwn({ def: notion }, ADMIN)).toBe(false);
    expect(connectsAsOwn({ def: notion, personal: true }, ADMIN)).toBe(true);
    expect(connectsAsOwn({ def: notion }, MEMBER)).toBe(true);
    // A new sign-in or another account keeps its owner.
    const mine = item({ def: notion, ownerUserId: "u-1" });
    const team = item({ def: notion });
    expect(connectsAsOwn({ def: notion, item: mine, mode: "reconnect" }, ADMIN)).toBe(true);
    expect(connectsAsOwn({ def: notion, item: team, mode: "reconnect" }, MEMBER)).toBe(false);
  });

  test("a server by its address, and what signs in through Composio", () => {
    const target = (over: Partial<ConnectTarget>): ConnectTarget => ({ def: null, ...over });
    expect(connectsByAddress(target({}))).toBe(true);
    expect(connectsByAddress(target({ def: def("sentry", { kind: "remote_mcp" }) }))).toBe(true);
    expect(connectsByAddress(target({ def: def("notion") }))).toBe(false);
    expect(connectsByAddress(target({ item: item({ server: {} as never }) }))).toBe(true);
    expect(connectsViaComposio(target({ def: def("hubspot", { via: "composio" }) }))).toBe(true);
    expect(connectsViaComposio(target({ def: def("hubspot", { via: "composio" }), item: item() }))).toBe(false);
    expect(connectsViaComposio(target({ item: item({ viaComposio: true }) }))).toBe(true);
  });

  test("Configurações avançadas only where there is something to choose", () => {
    const several = true;
    // For whom: who manages connectors, with someone else in the workspace.
    expect(connectChoices(def("notion"), ADMIN, several)).toBe(true);
    expect(connectChoices(def("notion"), ADMIN, !several)).toBe(false);
    expect(connectChoices(def("notion"), MEMBER, several)).toBe(false);
    // A key besides the sign-in page, for anyone; a key alone is no choice.
    expect(connectChoices(def("notion", { auth: ["oauth", "api_key"] }), MEMBER, several)).toBe(true);
    expect(connectChoices(def("linear", { auth: ["api_key"] }), MEMBER, several)).toBe(false);
    // The workspace's own OAuth app (a server by address), and GitHub's app or an account: who manages connectors.
    expect(connectChoices(def("sentry", { kind: "remote_mcp" }), ADMIN, !several)).toBe(true);
    expect(connectChoices(def("github"), ADMIN, !several)).toBe(true);
    expect(connectChoices(def("github"), MEMBER, several)).toBe(false);
    // Through Composio only its page signs in: for whom is all there is.
    const hubspot = def("hubspot", { via: "composio", auth: ["oauth", "api_key"] });
    expect(connectChoices(hubspot, ADMIN, !several)).toBe(false);
    expect(connectChoices(def("hubspot", { via: "composio" }), ADMIN, several)).toBe(true);
  });
});

describe("what the connection's screen and its notices say", () => {
  test("Quem usa: nobody yet, every agent, one or two by name, else how many of the team", async () => {
    const t = await translator("pt-BR");
    expect(whoUsesValue(t, [], 3)).toBe("Nenhum agente ainda");
    expect(whoUsesValue(t, ["Ana", "Bia"], 2)).toBe("Todos os agentes");
    expect(whoUsesValue(t, ["Ana"], 3)).toBe("Ana");
    expect(whoUsesValue(t, ["Ana", "Bia"], 3)).toBe("Ana e Bia");
    expect(whoUsesValue(t, ["Ana", "Bia", "Caio"], 5)).toBe("3 de 5 agentes");
    const en = await translator("en");
    expect(whoUsesValue(en, ["Ana"], 1)).toBe("All agents");
    expect(whoUsesValue(en, [], 1)).toBe("No agents yet");
  });

  test("disconnecting says who loses it at once, by name, the rest as a count", async () => {
    const t = await translator("pt-BR");
    expect(losesText(t, [])).toBe("Nenhum agente usa agora. Para voltar, é só conectar de novo.");
    expect(losesText(t, ["Ana"])).toBe("Ana perde o acesso na hora. Conectando de novo, volta a usar.");
    expect(losesText(t, ["Ana", "Bia"])).toBe(
      "Ana e Bia perdem o acesso na hora. Conectando de novo, todos voltam a usar.",
    );
    // One more than the sentence names is named too: never "e mais 1".
    expect(losesText(t, ["A", "B", "C", "D", "E"])).toContain("A, B, C, D e E perdem");
    expect(losesText(t, ["A", "B", "C", "D", "E", "F", "G"])).toBe(
      "A, B, C, D e mais 3 perdem o acesso na hora. Conectando de novo, todos voltam a usar.",
    );
    const en = await translator("en");
    expect(losesText(en, ["Ana"])).toBe("Ana loses access right away. Connect again and it's back.");
  });

  test("the connected notice's line: the routine that started, unread tools, one's own, or who uses it", async () => {
    const t = await translator("pt-BR");
    const notion = def("notion");
    const routine = { agent: "Lia", name: "Resumo do dia" };
    expect(connectedDetail(t, item({ def: notion }), routine)).toBe("Lia já começou a rotina Resumo do dia.");
    expect(connectedDetail(t, item({ def: notion, toolsError: "401" }), null)).toBe("Sem ferramentas agora");
    expect(connectedDetail(t, item({ def: notion, ownerUserId: "u-1" }), null)).toBe(
      "Seus agentes só usam quando você pede.",
    );
    // A git host of one's own: the work of their code sessions goes out in their name.
    expect(connectedDetail(t, item({ def: def("github"), ownerUserId: "u-1" }), null)).toBe(
      "Nas sessões de código, commits, pushes e pull requests do que você pedir saem no seu nome.",
    );
    expect(connectedDetail(t, item({ def: notion }), null)).toBe("Todos os agentes podem usar.");
  });
});

describe("Who uses it: every agent, or only the ones picked", () => {
  /** The agents' levels on the connection, as the access trees say them. */
  const levels = (map: Record<string, LevelState>) => (id: string) => map[id] ?? "none";
  const WHOLE = ["none", "read", "write"] as const;

  test("All agents is checked while every agent has it, at any level; else Specific agents", () => {
    expect(whoChoice(["write", "write", "write"])).toBe("all");
    // Only reading, or tool by tool, still uses it.
    expect(whoChoice(["write", "read", "custom"])).toBe("all");
    expect(whoChoice(["write", "none", "write"])).toBe("some");
    expect(whoChoice(["none", "none"])).toBe("some");
    expect(whoChoice([])).toBe("some");
  });

  test("All agents gives it to every agent without it, the connection's top level; a partial one keeps its part", () => {
    const now = levels({ ana: "write", bia: "read", caio: "custom" });
    expect(levelChanges(["ana", "bia", "caio", "dora", "eli"], true, now, WHOLE)).toEqual([
      { id: "dora", from: "none", to: "write" },
      { id: "eli", from: "none", to: "write" },
    ]);
    // A connection that only reads gives reading.
    expect(levelChanges(["dora"], true, now, ["none", "read"])).toEqual([{ id: "dora", from: "none", to: "read" }]);
    // Every agent already on it: nothing to save.
    expect(levelChanges(["ana", "bia", "caio"], true, now, WHOLE)).toEqual([]);
  });

  test("a tap on the pick screen turns one agent on or off, its part of it going too", () => {
    const now = levels({ ana: "write", caio: "custom" });
    expect(levelChanges(["bia"], true, now, WHOLE)).toEqual([{ id: "bia", from: "none", to: "write" }]);
    expect(levelChanges(["ana"], false, now, WHOLE)).toEqual([{ id: "ana", from: "write", to: "none" }]);
    expect(levelChanges(["caio"], false, now, WHOLE)).toEqual([{ id: "caio", from: "custom", to: "none" }]);
    expect(levelChanges(["bia"], false, now, WHOLE)).toEqual([]);
  });

  test("Specific agents' line: the picked by name while a sentence says them all, else how many", async () => {
    const t = await translator("pt-BR");
    expect(pickedText(t, [])).toBe("Só os que você escolher.");
    expect(pickedText(t, ["Ana"])).toBe("Ana");
    expect(pickedText(t, ["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
    // One more than a sentence names is named too.
    expect(pickedText(t, ["A", "B", "C", "D", "E"])).toBe("A, B, C, D e E");
    expect(pickedText(t, ["A", "B", "C", "D", "E", "F"])).toBe("6 agentes escolhidos");
    const en = await translator("en");
    expect(pickedText(en, [])).toBe("Only the ones you pick.");
    expect(pickedText(en, ["A", "B", "C", "D", "E", "F"])).toBe("6 agents picked");
  });

  test("under an agent: the part it has when only part, else its role", async () => {
    const t = await translator("pt-BR");
    expect(agentUseLine(t, "read", "Suporte")).toBe("Só consulta");
    expect(agentUseLine(t, "custom", "Suporte")).toBe("Algumas ferramentas");
    expect(agentUseLine(t, "write", "Suporte")).toBe("Suporte");
    expect(agentUseLine(t, "none", "")).toBeUndefined();
  });

  test("the pick screen searches from eight agents, by any word of a name or role", () => {
    expect(searchesAgents(7)).toBe(false);
    expect(searchesAgents(8)).toBe(true);
    const agents = [
      { name: "Lia", role: "Atendimento" },
      { name: "Théo", role: "Finanças" },
      { name: "Nina", role: null },
    ];
    expect(agentsMatching(agents, "").map((a) => a.name)).toEqual(["Lia", "Théo", "Nina"]);
    expect(agentsMatching(agents, "theo").map((a) => a.name)).toEqual(["Théo"]);
    expect(agentsMatching(agents, " financas ").map((a) => a.name)).toEqual(["Théo"]);
    expect(agentsMatching(agents, "lia atend").map((a) => a.name)).toEqual(["Lia"]);
    expect(agentsMatching(agents, "zé")).toEqual([]);
  });
});
