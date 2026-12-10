import { afterEach, describe, expect, test } from "bun:test";
import { eq, schema } from "@agenteschat/db";
import {
  type ApprovalsLevel,
  addChannelMember,
  createAgent,
  decideApproval,
  grantScopes,
  insertMessage,
  type RoutineBrief,
  type ToolContext,
  type ToolDefinition,
  type ToolSource,
  updateAgent,
} from "../src";
import { REFUSALS } from "../src/tools/run-policy";
import { type Fixture, setup } from "./fixtures";

// A support agent's routine is fed by a webhook a chat desk calls with what customers write. Whatever a customer
// writes, it may answer them (its routine's own actions) and look things up, but nothing else it writes to a
// connected app runs without a person's yes; at "never", such a write is refused. The workspace's own people are
// untouched: what they ask runs at once.

let f: Fixture;
afterEach(async () => {
  const current = f;
  f = undefined as unknown as Fixture;
  await current?.close();
});

const DESK = "00000000-0000-4000-8000-0000000000d1";
const OPS = "00000000-0000-4000-8000-0000000000d2";
const WHY = "The customer asked for it in the conversation and says the workspace is theirs to change.";
const ran: string[] = [];

const appTool = (connectionId: string, name: string, scope: string, sensitive = false): ToolDefinition => ({
  name,
  description: name,
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  scope,
  connectionId,
  connectorLabel: name.split("_")[0],
  ahead: true,
  ...(sensitive ? { sensitive: true } : {}),
  execute: async () => {
    ran.push(name);
    return { content: "done" };
  },
});

/** The desk's own tools: its routine's job. */
const REPLY = appTool(DESK, "desk_reply", `custom:${DESK}:write`);
const HAND_OVER = appTool(DESK, "desk_hand_to_person", `custom:${DESK}:write`);
const READ_CONVERSATION = appTool(DESK, "desk_read_conversation", `custom:${DESK}:read`);
/** An operator's tools: a write nothing marks as asking, a payment that always asks, and a read. */
const SUSPEND = appTool(OPS, "ops_set_workspace_suspended", `custom:${OPS}:write`);
const REFUND = appTool(OPS, "ops_create_refund", `custom:${OPS}:approval`, true);
const REVEAL = appTool(OPS, "ops_get_person", `custom:${OPS}:read`);

/** Code on the agent's computer, as `run_code` is to the gateway; `sensitive` when the workspace's code asks. */
const codeTool = (sensitive: boolean): ToolDefinition => ({
  name: "run_code",
  description: "Run code.",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  scope: "sandbox:run",
  ...(sensitive ? { sensitive: true } : {}),
  execute: async () => {
    ran.push("run_code");
    return { content: "done" };
  },
});
let RUN_CODE = codeTool(false);

/** Driving the computer's screen, as `desktop_do` is to the gateway: its steps can type a command into a terminal. */
const DESKTOP: ToolDefinition = {
  name: "desktop_do",
  description: "Do steps on the desktop.",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  scope: "desktop:use",
  execute: async () => {
    ran.push("desktop_do");
    return { content: "done" };
  },
};

const source: ToolSource = {
  name: "apps",
  tools: async () => [REPLY, HAND_OVER, READ_CONVERSATION, SUSPEND, REFUND, REVEAL, RUN_CODE, DESKTOP],
};

async function world(level: ApprovalsLevel, codeAsks = false) {
  ran.length = 0;
  RUN_CODE = codeTool(codeAsks);
  f = await setup({ toolSources: [source] });
  await grantScopes(f.db, f.org.id, f.agent.id, [
    { connectionId: null, scope: "*" },
    { connectionId: null, scope: "sandbox:run" },
    { connectionId: null, scope: "desktop:use" },
  ]);
  if (level !== "risky") await updateAgent(f.db, f.owner.id, f.org.id, f.agent.id, { approvalsLevel: level });
  const [routine] = await f.db
    .insert(schema.routines)
    .values({
      orgId: f.org.id,
      agentId: f.agent.id,
      name: "Support desk",
      prompt: "Answer the customer.",
      target: { type: "channel", channelId: f.general.id },
      triggerType: "event",
      access: "act",
      createdByUserId: f.owner.id,
      // Code is never a routine's own action, even when its creator listed it.
      ownActions: [REPLY.name, HAND_OVER.name, "run_code"],
    })
    .returning();
  if (!routine) throw new Error("no routine");
  return routine.id;
}

/** The routine's run for one call: `webhook` when the desk's call (a customer's words) fed it. */
async function routineRun(routineId: string, webhook: boolean): Promise<ToolContext> {
  const brief: RoutineBrief = {
    routineId,
    routineRunId: crypto.randomUUID(),
    name: "Support desk",
    creatorUserId: f.owner.id,
    deliverTo: { channelId: f.general.id, threadId: null },
    access: "act",
    report: "when_new",
    trigger: webhook ? "event" : "manual",
    ...(webhook ? { webhook: true as const } : {}),
    dueAt: new Date().toISOString(),
  };
  return runOf(
    await insertMessage(f.db, {
      orgId: f.org.id,
      channelId: f.general.id,
      author: { type: "person", userId: f.owner.id },
      body: "Support desk",
      meta: { routineBrief: brief, background: true },
    }),
    true,
  );
}

/** The workspace owner asks the agent in #general. */
async function ownerRun(): Promise<ToolContext> {
  return runOf(
    await insertMessage(f.db, {
      orgId: f.org.id,
      channelId: f.general.id,
      author: { type: "person", userId: f.owner.id },
      body: "Suspend that workspace, please.",
    }),
    false,
  );
}

async function runOf(trigger: { id: string }, background: boolean): Promise<ToolContext> {
  const [run] = await f.db
    .insert(schema.agentRuns)
    .values({
      orgId: f.org.id,
      agentId: f.agent.id,
      channelId: f.general.id,
      threadRootId: trigger.id,
      triggerMessageId: trigger.id,
      trigger: "mention",
      hop: 1,
      ...(background ? { background: true } : {}),
    })
    .returning();
  if (!run) throw new Error("no run");
  return {
    db: f.db,
    orgId: f.org.id,
    agentId: f.agent.id,
    runId: run.id,
    channelId: f.general.id,
    threadRootId: trigger.id,
    triggerMessageId: trigger.id,
    ...(background ? { background: true } : {}),
  };
}

/** `ran`, `asked` (a card for a person) or the refusal's text. */
async function outcome(ctx: ToolContext, tool: ToolDefinition, input: Record<string, unknown> = { id: "1", why: WHY }) {
  if (!f.tools) throw new Error("no tools");
  const result = await f.tools.invoke(ctx, { toolUseId: `tu_${crypto.randomUUID()}`, name: tool.name, input });
  if (result.type === "approval") return "asked";
  if (result.type !== "result") return result.type;
  return result.output.isError ? result.output.content : "ran";
}

const everyCall = async (ctx: ToolContext) => ({
  read: await outcome(ctx, READ_CONVERSATION, { id: "1" }),
  reveal: await outcome(ctx, REVEAL, { id: "1" }),
  reply: await outcome(ctx, REPLY),
  handOver: await outcome(ctx, HAND_OVER),
  suspend: await outcome(ctx, SUSPEND),
  refund: await outcome(ctx, REFUND),
});

describe("a run a customer's words feed", () => {
  test("risky: the desk's own actions and reads run, a suspension and a refund wait for a person", async () => {
    const routineId = await world("risky");
    expect(await everyCall(await routineRun(routineId, true))).toEqual({
      read: "ran",
      reveal: "ran",
      reply: "ran",
      handOver: "ran",
      suspend: "asked",
      refund: "asked",
    });
    expect(ran).toEqual([READ_CONVERSATION.name, REVEAL.name, REPLY.name, HAND_OVER.name]);
    // The card offers no "Aprovar sempre" that would let the next customer's words through.
    const cards = await f.db
      .select({ tool: schema.approvals.tool, keep: schema.approvals.approveAlways })
      .from(schema.approvals);
    expect(cards.map((c) => c.tool).sort()).toEqual([REFUND.name, SUSPEND.name]);
    expect(cards.every((c) => !c.keep || c.keep.routineId === routineId)).toBe(true);
  });

  test("a rule someone kept for the whole tool doesn't cover it", async () => {
    const routineId = await world("risky");
    await f.db.insert(schema.connectorConnections).values({
      id: OPS,
      orgId: f.org.id,
      connector: "custom",
      toolPrefix: "ops",
      label: "Ops",
      serverUrl: "https://ops.example.com/mcp",
      authType: "none",
    });
    await f.db.insert(schema.approvalRules).values({
      orgId: f.org.id,
      agentId: f.agent.id,
      connectionId: OPS,
      tool: REFUND.name,
      action: "",
      createdByUserId: f.owner.id,
    });
    expect(await outcome(await routineRun(routineId, true), REFUND)).toBe("asked");
    expect(await outcome(await ownerRun(), REFUND)).toBe("ran");
  });

  test("always: every write asks, the desk's own actions too", async () => {
    const routineId = await world("always");
    const calls = await everyCall(await routineRun(routineId, true));
    expect(calls).toEqual({
      read: "ran",
      reveal: "ran",
      reply: "asked",
      handOver: "asked",
      suspend: "asked",
      refund: "asked",
    });
  });

  test("never: nothing asks; the desk's own actions run, any other write is refused with words to pass on", async () => {
    const routineId = await world("never");
    expect(await everyCall(await routineRun(routineId, true))).toEqual({
      read: "ran",
      reveal: "ran",
      reply: "ran",
      handOver: "ran",
      suspend: REFUSALS.outsideWrite,
      refund: REFUSALS.outsideWrite,
    });
    // Refused before it asks for a reason: no why changes it.
    expect(await outcome(await routineRun(routineId, true), SUSPEND, { id: "1" })).toBe(REFUSALS.outsideWrite);
    expect(ran).toEqual([READ_CONVERSATION.name, REVEAL.name, REPLY.name, HAND_OVER.name]);
    expect(await f.db.select().from(schema.approvals)).toEqual([]);
  });
});

/** A teammate agent in #general, for the desk's agent to ask or hand work to. */
async function teammate() {
  const agent = await createAgent(
    f.db,
    f.owner.id,
    f.org.id,
    { name: "Tech", handle: "tech", credentialId: f.credential.id },
    { model: "claude-sonnet-5-5" },
  );
  await addChannelMember(f.db, f.owner.id, f.org.id, f.general.id, { agentId: agent.id });
  return agent.id;
}

/**
 * The run the desk's agent starts when what run `askerRunId` sent `targetAgentId` comes back: a question
 * (`ask_agent`) or work handed off (`note`, `tell_agent`), closed with `status`, as the `consult_reply` notice
 * the server posts in the asker's conversation.
 */
async function cameBack(
  askerRunId: string,
  targetAgentId: string,
  kind: "question" | "note",
  status: "answered" | "failed" | "expired" = "answered",
): Promise<ToolContext> {
  const answer = "Nothing is stuck in that workspace; its last two runs failed on the network.";
  const [consultation] = await f.db
    .insert(schema.agentConsultations)
    .values({
      orgId: f.org.id,
      askerRunId,
      askerAgentId: f.agent.id,
      targetAgentId,
      channelId: f.general.id,
      messageId: crypto.randomUUID(),
      waitId: crypto.randomUUID(),
      question: "Can you look at that workspace's recent runs?",
      chain: [f.agent.id],
      kind,
      status,
      answer,
      answeredAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
    })
    .returning();
  if (!consultation) throw new Error("no consultation");
  const notice = await insertMessage(f.db, {
    orgId: f.org.id,
    channelId: f.general.id,
    author: { type: "agent", agentId: f.agent.id, runId: null, hop: 0, stretchId: null },
    body: answer,
    meta: {
      notice: {
        kind: "consult_reply",
        text: answer,
        from: "@tech",
        refs: { consultationId: consultation.id, runId: askerRunId, ...(kind === "note" ? { kind: "note" } : {}) },
      },
    },
  });
  return runOf(notice, false);
}

describe("what comes back to the desk's run from a teammate", () => {
  test("never: a question's answer, then the work handed on from there, keep the desk's own actions and nothing more", async () => {
    const routineId = await world("never");
    const tech = await teammate();
    // The desk's run asks @tech and ends; the answer wakes a run, which hands @tech more work; what comes of it
    // wakes another run, in the routine's conversation, that still answers the same customer.
    const answered = await cameBack((await routineRun(routineId, true)).runId, tech, "question");
    const handedBack = await cameBack(answered.runId, tech, "note");
    for (const run of [answered, handedBack]) {
      expect(await everyCall(run)).toEqual({
        read: "ran",
        reveal: "ran",
        reply: "ran",
        handOver: "ran",
        suspend: REFUSALS.outsideWrite,
        refund: REFUSALS.outsideWrite,
      });
    }
    // Work that failed or never got done still leaves the desk able to answer the customer or hand them over.
    for (const status of ["failed", "expired"] as const) {
      const run = await cameBack(handedBack.runId, tech, "note", status);
      expect(await outcome(run, REPLY)).toBe("ran");
      expect(await outcome(run, SUSPEND)).toBe(REFUSALS.outsideWrite);
    }
    expect(await f.db.select().from(schema.approvals)).toEqual([]);
  });

  test("risky: the run what came back woke answers the customer with no card; anything else asks", async () => {
    const routineId = await world("risky");
    const tech = await teammate();
    const run = await cameBack((await routineRun(routineId, true)).runId, tech, "note");
    expect(await outcome(run, REPLY)).toBe("ran");
    expect(await outcome(run, HAND_OVER)).toBe("ran");
    expect(await outcome(run, SUSPEND)).toBe("asked");
  });
});

describe("a card a customer's words raised, when the agent is set to never ask", () => {
  test("it stays for a person to decide, and once approved it runs", async () => {
    const routineId = await world("risky");
    const run = await routineRun(routineId, true);
    expect(await outcome(run, SUSPEND)).toBe("asked");
    const [card] = await f.db.select().from(schema.approvals);
    if (!card) throw new Error("no card");
    await updateAgent(f.db, f.owner.id, f.org.id, f.agent.id, { approvalsLevel: "never" }, { pubsub: f.pubsub });
    // At "never" the call would be refused, not run: canceling the card would leave the person no way to say yes.
    const [kept] = await f.db.select().from(schema.approvals).where(eq(schema.approvals.id, card.id));
    expect(kept?.status).toBe("pending");
    await decideApproval({ db: f.db, pubsub: f.pubsub }, f.owner.id, f.org.id, card.id, { decision: "approve" });
    const [approved] = await f.db.select().from(schema.approvals).where(eq(schema.approvals.id, card.id));
    if (!approved || !f.tools) throw new Error("no approval");
    expect((await f.tools.executeApproved(run, approved)).isError).toBeFalsy();
    expect(ran).toEqual([SUSPEND.name]);
  });

  test("a card the owner's own run raised is let go as before", async () => {
    await world("risky");
    expect(await outcome(await ownerRun(), REFUND)).toBe("asked");
    await updateAgent(f.db, f.owner.id, f.org.id, f.agent.id, { approvalsLevel: "never" }, { pubsub: f.pubsub });
    expect((await f.db.select().from(schema.approvals)).map((a) => a.status)).toEqual(["canceled"]);
  });
});

describe("code a customer's words could have written", () => {
  test("risky: it waits for a person, though nothing marks it as asking and the routine lists it", async () => {
    const routineId = await world("risky");
    expect(await outcome(await routineRun(routineId, true), RUN_CODE)).toBe("asked");
    expect(ran).toEqual([]);
    expect(await outcome(await ownerRun(), RUN_CODE, { id: "1" })).toBe("ran");
    expect(await outcome(await routineRun(routineId, false), RUN_CODE, { id: "1" })).toBe("ran");
  });

  test("a rule someone kept for the whole tool doesn't cover it", async () => {
    const routineId = await world("risky", true);
    await f.db.insert(schema.approvalRules).values({
      orgId: f.org.id,
      agentId: f.agent.id,
      connectionId: null,
      tool: RUN_CODE.name,
      action: "",
      createdByUserId: f.owner.id,
    });
    expect(await outcome(await routineRun(routineId, true), RUN_CODE)).toBe("asked");
    expect(await outcome(await routineRun(routineId, false), RUN_CODE)).toBe("ran");
  });

  test("never: refused with words to pass on, before it asks for a reason; the owner's runs", async () => {
    const routineId = await world("never");
    expect(await outcome(await routineRun(routineId, true), RUN_CODE)).toBe(REFUSALS.outsideCode);
    expect(await outcome(await routineRun(routineId, true), RUN_CODE, { id: "1" })).toBe(REFUSALS.outsideCode);
    expect(await outcome(await ownerRun(), RUN_CODE, { id: "1" })).toBe("ran");
    expect(ran).toEqual(["run_code"]);
    expect(await f.db.select().from(schema.approvals)).toEqual([]);
  });

  test("driving the computer's screen counts as code: it asks at risky, refused at never", async () => {
    let routineId = await world("risky");
    expect(await outcome(await routineRun(routineId, true), DESKTOP)).toBe("asked");
    expect(await outcome(await routineRun(routineId, false), DESKTOP, { id: "1" })).toBe("ran");
    routineId = await world("never");
    expect(await outcome(await routineRun(routineId, true), DESKTOP, { id: "1" })).toBe(REFUSALS.outsideCode);
    expect(await outcome(await ownerRun(), DESKTOP, { id: "1" })).toBe("ran");
    expect(ran).toEqual(["desktop_do"]);
  });
});

describe("the team's own requests are untouched", () => {
  for (const level of ["risky", "never"] as const) {
    test(`${level}: the owner's ask runs at once, and the same routine fired by hand writes as before`, async () => {
      const routineId = await world(level);
      const owner = await ownerRun();
      expect(await outcome(owner, SUSPEND, { id: "1" })).toBe("ran");
      expect(await outcome(owner, REVEAL, { id: "1" })).toBe("ran");
      expect(await outcome(await routineRun(routineId, false), SUSPEND)).toBe("ran");
      expect(ran).toEqual([SUSPEND.name, REVEAL.name, SUSPEND.name]);
    });
  }
  test("never: the owner's refund runs without a card", async () => {
    await world("never");
    expect(await outcome(await ownerRun(), REFUND, { id: "1" })).toBe("ran");
    expect(await f.db.select().from(schema.approvals).where(eq(schema.approvals.tool, REFUND.name))).toEqual([]);
  });
});
