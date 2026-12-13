import { Outlet, useRouterState } from "@tanstack/react-router";
import { Activity, type ComponentType, lazy, Suspense, useState } from "react";
import type { ChannelPage as ChannelPageFn } from "@/pages/ChannelPage";
import type { DmPage as DmPageFn } from "@/pages/DmPage";

/** Number of recently visited conversations kept warm inside React `<Activity mode="hidden">` panes. */
const POOL_MAX = 6;

type ChannelProps = Parameters<typeof ChannelPageFn>[0];
type DmProps = Parameters<typeof DmPageFn>[0];

let channelPromise: Promise<{ default: ComponentType<ChannelProps> }> | null = null;
const loadChannel = () => {
  channelPromise ??= import("@/pages/ChannelPage").then((m) => ({ default: m.ChannelPage }));
  return channelPromise;
};
const LazyChannelPage = lazy(loadChannel);

let dmPromise: Promise<{ default: ComponentType<DmProps> }> | null = null;
const loadDm = () => {
  dmPromise ??= import("@/pages/DmPage").then((m) => ({ default: m.DmPage }));
  return dmPromise;
};
const LazyDmPage = lazy(loadDm);

/** Preloads the conversation page chunks on sidebar hover so cold first clicks don't wait on module fetch. */
export function preloadConversationChunk(kind: "channel" | "dm") {
  if (kind === "channel") void loadChannel().catch(() => undefined);
  else void loadDm().catch(() => undefined);
}

function PooledChannel({ channelId }: { channelId: string }) {
  return (
    <Suspense fallback={null}>
      <LazyChannelPage channelId={channelId} />
    </Suspense>
  );
}

function PooledDm({ target }: { target: { agentId: string } | { userId: string } }) {
  return (
    <Suspense fallback={null}>
      <LazyDmPage target={target} />
    </Suspense>
  );
}

type PoolEntry =
  | { key: string; kind: "channel"; id: string }
  | { key: string; kind: "dm-agent"; id: string }
  | { key: string; kind: "dm-person"; id: string };

interface RouteMatch {
  entry: PoolEntry | null;
  evictKey: string | null;
}

function matchConversation(
  orgId: string,
  routeId: string | undefined,
  params: Record<string, unknown>,
  search: Record<string, unknown>,
): RouteMatch {
  if (params.orgId !== orgId) return { entry: null, evictKey: null };
  const hasJump =
    (typeof search.m === "string" && search.m.length > 0) ||
    (typeof search.adjust === "string" && search.adjust.length > 0);

  if (routeId === "/org/$orgId/c/$channelId" && typeof params.channelId === "string" && params.channelId) {
    const id = params.channelId;
    const key = `c:${id}`;
    return hasJump ? { entry: null, evictKey: key } : { entry: { key, kind: "channel", id }, evictKey: null };
  }
  if (routeId === "/org/$orgId/dm/agent/$agentId" && typeof params.agentId === "string" && params.agentId) {
    const id = params.agentId;
    const key = `dm-agent:${id}`;
    return hasJump ? { entry: null, evictKey: key } : { entry: { key, kind: "dm-agent", id }, evictKey: null };
  }
  if (routeId === "/org/$orgId/dm/person/$userId" && typeof params.userId === "string" && params.userId) {
    const id = params.userId;
    const key = `dm-person:${id}`;
    return hasJump ? { entry: null, evictKey: key } : { entry: { key, kind: "dm-person", id }, evictKey: null };
  }
  return { entry: null, evictKey: null };
}

/**
 * Keeps the last `POOL_MAX` visited conversations mounted inside React 19 `<Activity mode="visible" | "hidden">`.
 * Switching back to a recent conversation flips `mode="visible"` in a single frame — zero DOM teardown/rebuild,
 * zero Markdown re-parsing, zero GC pause — while inactive conversations have their effects paused and zero layout cost.
 */
export function ConversationOutlet({ orgId }: { orgId: string }) {
  // Follow the exact committed leaf match in `s.matches` (the exact array `<Outlet />` renders), so `<Outlet />`
  // never transiently mounts a duplicate `ChannelPage` during transitions into or out of pooled conversation routes.
  const { routeId, params, search } = useRouterState({
    select: (s) => {
      const leaf = s.matches[s.matches.length - 1];
      return {
        routeId: leaf?.routeId as string | undefined,
        params: (leaf?.params ?? {}) as Record<string, unknown>,
        search: (leaf?.search ?? {}) as Record<string, unknown>,
      };
    },
  });
  const { entry: active, evictKey } = matchConversation(orgId, routeId, params, search);

  const [poolState, setPoolState] = useState<{ orgId: string; entries: PoolEntry[]; order: string[] }>({
    orgId,
    entries: [],
    order: [],
  });

  // Synchronize pool during render so the active conversation renders on the very first commit frame.
  let entries = poolState.orgId === orgId ? poolState.entries : [];
  let order = poolState.orgId === orgId ? poolState.order : [];
  let changed = poolState.orgId !== orgId;

  if (evictKey && entries.some((e) => e.key === evictKey)) {
    entries = entries.filter((e) => e.key !== evictKey);
    order = order.filter((k) => k !== evictKey);
    changed = true;
  }

  if (active) {
    const exists = entries.some((e) => e.key === active.key);
    const alreadyNewest = order[order.length - 1] === active.key;
    if (!exists || !alreadyNewest) {
      const nextOrder = [...order.filter((k) => k !== active.key), active.key];
      let nextEntries = exists ? entries : [...entries, active];
      // Preserve DOM order of kept entries (never reorder siblings in JSX, which resets WebKit scrollTop)
      // and evict only the least recently used entry when exceeding `POOL_MAX`.
      while (nextOrder.length > POOL_MAX) {
        const oldest = nextOrder.shift();
        if (oldest) nextEntries = nextEntries.filter((e) => e.key !== oldest);
      }
      entries = nextEntries;
      order = nextOrder;
      changed = true;
    }
  }

  if (changed) {
    setPoolState({ orgId, entries, order });
  }

  // Render the active route (whether `<Outlet />` or the active pooled `<Activity>`) first in DOM order so any
  // document-level selector (`document.querySelector(".channel__header")`, accessibility landmarks, tests) always
  // resolves the visible conversation first, while `ChannelPage` preserves scroll across Activity transitions.
  const orderedEntries = active
    ? [...entries.filter((e) => e.key === active.key), ...entries.filter((e) => e.key !== active.key)]
    : entries;

  return (
    <>
      {active === null && <Outlet />}
      {orderedEntries.map((item) => {
        const mode = active?.key === item.key ? "visible" : "hidden";
        return (
          <Activity key={`${orgId}:${item.key}`} mode={mode}>
            {item.kind === "channel" ? (
              <PooledChannel channelId={item.id} />
            ) : item.kind === "dm-agent" ? (
              <PooledDm target={{ agentId: item.id }} />
            ) : (
              <PooledDm target={{ userId: item.id }} />
            )}
          </Activity>
        );
      })}
    </>
  );
}
