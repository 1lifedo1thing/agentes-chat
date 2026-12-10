import type { AgentBrain, AiComputer, ApiClient, MachineAccount, PlanUsage } from "@agenteschat/client";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fakeAgentBrain, fakeMachinesOf } from "../../test/fake-api";
import { ADA_ID, NOW, ORG_ID, screen } from "../app";
import { dialogOpen, press } from "../plays";

/*
 * "Who thinks" on the agent's page, under the account in use: what its runs do at the plan's limit (ADR 0041 §6). The
 * accounts they go on with, in order, or that it waits, with Add another account as the way out.
 */
const meta = {
  title: "Web/Agents/Who thinks at a limit",
  parameters: {
    covers: {
      route: "/org/$orgId/agents/$agentId/",
      files: ["pages/agent/brain/BrainDialog.tsx", "pages/agent/brain/state.tsx"],
    },
  },
} satisfies Meta;
export default meta;

/** Ada's page with "Who thinks" open on its first screen, as a notice's link opens it: no words to find, any language. */
const agent = `/org/${ORG_ID}/agents/${ADA_ID}?tab=settings&sec=brain&brain=model`;

const used = (usedPercent: number): PlanUsage => ({
  windows: [{ kind: "five_hour", usedPercent, resetsAt: new Date(NOW.getTime() + 2 * 3600_000).toISOString() }],
  source: "probe",
  at: NOW.toISOString(),
});

/** Walter's Claude account on the MacBook, for all of his agents there. */
const claude = (id: string, label: string, usedPercent: number): MachineAccount => ({
  id,
  kind: "claude_code",
  label,
  named: true,
  email: `${id}@example.com`,
  plan: "max",
  status: "active",
  ownerId: "u-walter",
  ownerName: "Walter Nogueira",
  mine: true,
  usedBy: [],
  usage: used(usedPercent),
  provider: null,
  keyHint: null,
  shared: true,
  serves: "everyone",
  useOrder: null,
  movable: true,
});

/** Ada on Claude Code on Walter's MacBook, with these accounts there; `own`: the MacBook's own sign-in. */
const onMac =
  (accounts: MachineAccount[], patch: Partial<AgentBrain>, own?: AiComputer["own"]) => async (api: ApiClient) => {
    const mac = fakeMachinesOf.get(api)?.pair({
      id: "machine_1",
      name: "MacBook",
      os: "darwin",
      access: { folders: [], tools: { claude: true, codex: true, commands: true, browser: true } },
      browser: { available: true, version: "1", chrome: null, reason: null },
    });
    if (mac) await api.sandbox.setTarget(ORG_ID, ADA_ID, mac.id);
    fakeMachinesOf.get(api)?.setAiAccounts({
      accounts: accounts.map((a) => ({ ...a, machineId: "machine_1", computer: "MacBook" })),
      computers: [
        {
          machineId: "machine_1",
          name: "MacBook",
          online: true,
          mine: true,
          canAdd: true,
          keys: true,
          brains: { claude_code: true, codex: true },
          ...(own ? { own } : {}),
        },
      ],
    });
    api.agents.brain = async () =>
      fakeAgentBrain(ADA_ID, { brain: "claude_code", effectiveModel: "sonnet", accounts, ...patch });
  };

const opened = async () => {
  await dialogOpen();
};

const work = claude("acct_work", "Work", 40);
const personal = claude("acct_personal", "Personal", 10);

/** Two accounts: at its limit Ada goes on with the next one. */
export const GoesOn: StoryObj = screen(agent, {
  prepare: onMac([work, personal], { account: work.id }),
  play: opened,
});

/** Four accounts: the next two by name, then how many more. */
export const GoesOnInOrder: StoryObj = {
  ...screen(agent, {
    prepare: onMac([work, personal, claude("acct_team", "Team", 5), claude("acct_spare", "Spare", 0)], {
      account: work.id,
    }),
    play: opened,
  }),
  tags: ["long-text"],
};

/** One account: it waits at its limit, and Add another account is the way out. */
export const Waits: StoryObj = {
  ...screen(agent, {
    prepare: onMac([work], { account: work.id }),
    play: opened,
  }),
  tags: ["long-text"],
};

/** The computer's own sign-in goes on with the accounts added beside it too. */
export const OwnSignInGoesOn: StoryObj = screen(agent, {
  prepare: onMac(
    [personal],
    { account: null, ownSignIn: true, ownUsage: { claude_code: used(30) } },
    { claude_code: { plan: "max", usage: used(30) } },
  ),
  play: opened,
});

/** At its limit now: the next account takes its runs meanwhile, so nothing is stuck. */
export const AtLimitGoesOn: StoryObj = screen(agent, {
  prepare: onMac([claude("acct_work", "Work", 100), personal], { account: work.id }),
  play: opened,
});

/** At its limit now with nothing to go on with: it waits, and one more account takes its runs at once. */
export const AtLimitWaits: StoryObj = {
  ...screen(agent, {
    prepare: onMac([claude("acct_work", "Work", 100)], { account: work.id }),
    play: opened,
  }),
  tags: ["long-text"],
};

/** Add another account, before any limit: Claude's sign-in, for one more account after its own. */
export const AddAnotherAccount: StoryObj = screen(agent, {
  prepare: onMac([work], { account: work.id }),
  play: async () => {
    await opened();
    await press("Add another account");
    await dialogOpen(/Add a Claude account/);
  },
});
