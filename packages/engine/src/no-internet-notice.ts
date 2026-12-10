import type { Executor } from "@agenteschat/db";
import { noInternetWaits, type ReachCause } from "./agents-reach";
import { getMachine } from "./machines";
import { adminsOf } from "./notification-producers";
import { type NotificationDeps, notify, resolveNotifications } from "./notifications";
import { enqueue } from "./outbox";

/*
 * "Agents have no internet" in the inbox (ADR 0237, amendment 2026-12-10): who can fix it hears it once a run has
 * waited `NO_INTERNET_NOTICE_MS` for it. The lent causes go to who configures the workspace and the lender's owner
 * (they hold the "use only" switch), the computer's own cause to its owner alone (nobody else can fix its Wi-Fi), and
 * ours to nobody (nothing for them to do). It resolves itself once nothing waits on that computer's internet.
 */

/** Cut off this long with a run waiting: the inbox. Shorter would ping people for blips. */
export const NO_INTERNET_NOTICE_MS = 5 * 60_000;

export const NO_INTERNET_NOTICE_JOB = "agents.no_internet_notice";

/**
 * One row per computer and day: a new outage the same day reopens it, and a lender that drops every night pushes at
 * most once a day.
 */
const groupPrefix = (orgId: string, machineId: string) => `no_internet:${orgId}:${machineId}:`;
const groupOf = (orgId: string, machineId: string, at: Date) =>
  `${groupPrefix(orgId, machineId)}${at.toISOString().slice(0, 10)}`;

/** Queued when a run first waits on an outage (`key`): its check comes due once the grace is over. */
export async function queueNoInternetNotice(
  db: Executor,
  orgId: string,
  cut: { cause: ReachCause; key: string; machineId: string },
) {
  if (cut.cause === "ours") return;
  await enqueue(db, {
    orgId,
    kind: NO_INTERNET_NOTICE_JOB,
    payload: { machineId: cut.machineId, key: cut.key },
    dedupeKey: `${NO_INTERNET_NOTICE_JOB}:${cut.key}`,
    runAt: new Date(Date.now() + NO_INTERNET_NOTICE_MS),
  });
}

/** `agents.no_internet_notice`: a run still waits on the same outage: who can fix it hears it. */
export async function noticeAgentsNoInternet(deps: NotificationDeps, orgId: string, machineId: string, key: string) {
  const waiting = (await noInternetWaits(deps.db, orgId)).get(machineId);
  if (!waiting || waiting.key !== key || waiting.cause === "ours") return;
  const machine = await getMachine(deps.db, orgId, machineId);
  if (!machine) return;
  const lent = waiting.cause === "lent_offline" || waiting.cause === "lent_stalled";
  const owner = machine.pairedByUserId;
  const userIds = lent
    ? [...(await adminsOf(deps, orgId, "configure")), ...(owner ? [owner] : [])]
    : owner
      ? [owner]
      : await adminsOf(deps, orgId, "configure");
  const now = deps.now?.() ?? new Date();
  await notify(deps, {
    orgId,
    userIds,
    kind: "agents_no_internet",
    groupKey: groupOf(orgId, machineId, now),
    source: { machineId, label: machine.name },
    latest: { title: machine.name, reason: waiting.cause, since: waiting.since },
  });
}

/** Nothing waits on `machineId`'s internet anymore: its inbox item is done. */
export async function resolveAgentsNoInternet(deps: NotificationDeps, orgId: string, machineId: string) {
  if ((await noInternetWaits(deps.db, orgId)).has(machineId)) return;
  await resolveNotifications(deps, orgId, { groupKeyPrefix: groupPrefix(orgId, machineId) });
}
