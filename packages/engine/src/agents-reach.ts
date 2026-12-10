import { and, desc, type Executor, eq, isNotNull, isNull, schema, sql } from "@agenteschat/db";
import { lentOnlyOffline } from "./machines";
import { runState } from "./run-state";

const { agentRuns, machineAccounts, machines } = schema;

/**
 * Why a computer's agents can't reach the internet (ADR 0237, amendment 2026-12-10): the computer it is lent "only"
 * is offline or paused (`lent_offline`) or online but carries nothing (`lent_stalled`), the workspace's own computer's
 * way out is down on our side (`ours`), or a person's computer or a self-host server has no internet (`own`).
 */
export type ReachCause = "lent_offline" | "lent_stalled" | "ours" | "own";

/** Both lent causes are one outage: a lender going from offline to online-but-stalled is said once. */
export const reachFamily = (cause: ReachCause) =>
  cause === "lent_offline" || cause === "lent_stalled" ? "lent" : cause;

export interface CutOff {
  ok: false;
  cause: ReachCause;
  /** When the outage began; it stays put for the whole cut (never a retry's time), so its `key` does too. */
  since: string;
  /** `<family>:<causeMachineId>:<since>`: one chat line per conversation and one inbox item per outage. */
  key: string;
  /** The lender for `lent_*`, else the computer itself. */
  machineId: string;
  /** That computer's name, as its owner typed it. */
  computer: string;
  /** For `lent_*`: whose computer it is (they hold the switch with the workspace's admins). */
  ownerId: string | null;
}

export type AgentsReach = { ok: true } | CutOff;

const OK: AgentsReach = { ok: true };

/**
 * A network failure that is the computer's own, not the provider's edge dropping connections: it couldn't look the
 * name up or route at all. `ECONNRESET`, timeouts and a bare "fetch failed" also happen when the provider drops
 * connections, so they read as the provider's (`provider_unavailable`).
 */
const LOCAL_NETWORK = /\bE(?:AI_AGAIN|NOTFOUND|NETUNREACH|HOSTUNREACH)\b/;

export const localNetworkFailure = (failure: { message: string; provider?: { cause?: string } }) =>
  failure.provider?.cause === "network" && LOCAL_NETWORK.test(failure.message);

const keyOf = (cause: ReachCause, machineId: string, since: string) => `${reachFamily(cause)}:${machineId}:${since}`;

/** The no-internet wait of the oldest run still waiting on `machineId` (`waitingForBrain.noInternet`), if any. */
async function waitingCut(db: Executor, orgId: string, machineId: string) {
  const [row] = await db
    .select({
      cut: sql<{ cause: ReachCause; since: string; key: string } | null>`${runState}->'waitingForBrain'->'noInternet'`,
    })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.orgId, orgId),
        eq(agentRuns.waitingMachineId, machineId),
        eq(agentRuns.status, "waiting_input"),
        sql`${runState}->'waitingForBrain' ? 'noInternet'`,
      ),
    )
    .orderBy(agentRuns.updatedAt)
    .limit(1);
  return row?.cut ?? null;
}

/** When the computer's sign-ins last answered a turn: the start of a cut that has no other start. */
async function lastSuccess(db: Executor, orgId: string, machineId: string) {
  const [row] = await db
    .select({ at: machineAccounts.lastSuccessAt })
    .from(machineAccounts)
    .where(
      and(
        eq(machineAccounts.orgId, orgId),
        eq(machineAccounts.machineId, machineId),
        isNotNull(machineAccounts.lastSuccessAt),
      ),
    )
    .orderBy(desc(machineAccounts.lastSuccessAt))
    .limit(1);
  return row?.at ?? null;
}

/**
 * Whether `machineId`'s agents can reach the internet now, and if not why, since when and whose computer it is: the
 * one answer every surface reads (the chat line, the receipt, presence, the computer pages, the inbox item, the
 * operator API). `failure`: a turn's CLI failure just now, which counts only when it is a local network error
 * (`localNetworkFailure`). Order: lent first (a restart of the workspace's computer changes nothing), then ours, then
 * the computer's own. A cut that runs already wait on keeps its key, so offline then stalled stays one outage.
 * `preflight`: before a turn, only what the turn itself can't change (lent, ours): a computer whose runs wait on their
 * own CLI's network failure still gets the new turn, which is how it is found back.
 */
export async function agentsReach(
  deps: { db: Executor; machines?: { status(machineId: string): Promise<{ online: boolean } | null> } },
  orgId: string,
  machineId: string,
  failure?: { message: string; provider?: { cause?: string } },
  options: { preflight?: boolean; kind?: string } = {},
): Promise<AgentsReach> {
  const { db } = deps;
  const [m] = await db
    .select()
    .from(machines)
    .where(and(eq(machines.orgId, orgId), eq(machines.id, machineId), isNull(machines.deletedAt)));
  if (!m) return OK;
  // What its runner says it is, where the caller read it: the row's otherwise.
  const kind = options.kind ?? m.kind;
  const cut = async (cause: ReachCause, at: Date, causeId: string, computer: string, ownerId: string | null) => {
    const waiting = await waitingCut(db, orgId, causeId);
    const same = waiting && reachFamily(waiting.cause) === reachFamily(cause) ? waiting : null;
    const since = same?.since ?? at.toISOString();
    return {
      ok: false as const,
      cause,
      since,
      key: same?.key ?? keyOf(cause, causeId, since),
      machineId: causeId,
      computer,
      ownerId,
    };
  };
  if (kind === "managed" || kind === "host") {
    const lent = await lentOnlyOffline(deps, orgId).catch(() => null);
    if (lent)
      return cut(
        lent.stalled ? "lent_stalled" : "lent_offline",
        lent.since ?? m.createdAt,
        lent.machineId,
        lent.name,
        lent.pairedByUserId,
      );
  }
  const own = kind === "managed" ? ("ours" as const) : ("own" as const);
  if (kind === "managed" && m.egressWaitingAt) return cut("ours", m.egressWaitingAt, m.id, m.name, null);
  if (failure && localNetworkFailure(failure))
    return cut(own, (await lastSuccess(db, orgId, m.id)) ?? m.createdAt, m.id, m.name, m.pairedByUserId);
  if (options.preflight) return OK;
  const waiting = await waitingCut(db, orgId, m.id);
  if (waiting && reachFamily(waiting.cause) !== "lent")
    return { ok: false, ...waiting, machineId: m.id, computer: m.name, ownerId: m.pairedByUserId };
  return OK;
}

/** Every computer of `orgId` whose agents wait for the internet now (`waitingForBrain.noInternet`), by computer. */
export async function noInternetWaits(db: Executor, orgId: string) {
  const rows = await db
    .select({
      machineId: agentRuns.waitingMachineId,
      agentId: agentRuns.agentId,
      cut: sql<{ cause: ReachCause; since: string; key: string }>`${runState}->'waitingForBrain'->'noInternet'`,
    })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.orgId, orgId),
        eq(agentRuns.status, "waiting_input"),
        isNotNull(agentRuns.waitingMachineId),
        sql`${runState}->'waitingForBrain' ? 'noInternet'`,
      ),
    );
  const out = new Map<string, { cause: ReachCause; since: string; key: string; agentIds: string[] }>();
  for (const r of rows) {
    if (!r.machineId) continue;
    const at = out.get(r.machineId) ?? { ...r.cut, agentIds: [] };
    if (!at.agentIds.includes(r.agentId)) at.agentIds.push(r.agentId);
    out.set(r.machineId, at);
  }
  return out;
}
