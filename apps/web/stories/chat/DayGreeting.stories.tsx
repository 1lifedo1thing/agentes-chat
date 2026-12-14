import type { Message } from "@agenteschat/client";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { forgetGreetings, markVisit } from "@/lib/welcome";
import type { FakeState } from "../../test/fake-api";
import { ADA_ID, ATLAS_ID, ENG_ID, NOW, ORG_ID, screen } from "../app";
import { onPage } from "../plays";
import { said } from "./said";
import { listStill } from "./still";

const meta = {
  title: "Web/Chat/Day greeting",
  parameters: {
    covers: {
      route: "/org/$orgId/c/$channelId",
      files: ["pages/ChannelPage.tsx", "components/Sky.tsx", "components/ToLatest.tsx"],
    },
  },
} satisfies Meta;
export default meta;

const ENG = `/org/${ORG_ID}/c/${ENG_ID}`;
/** A third agent of the workspace, made up for these stories. */
const BEA_ID = "00000000-0000-4000-8000-0000000000b3";
const page = () => within(document.body);

/**
 * The visit before this one: yesterday at 09:58 on this browser's clock, so the first channel opened greets. The
 * greetings this page load already gave are forgotten, as a new page load does.
 */
const visitedYesterday = () => {
  forgetGreetings();
  const day = new Date(NOW);
  markVisit(ORG_ID, new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 9, 58).getTime());
};

/** What the agents left in #eng overnight, before the seeded morning (João's 401, Ada's fix and her merge request). */
const overnight: Message[] = [
  said("m-night-1", { type: "agent", id: ATLAS_ID }, "Nightly backup finished: 14 GB, checksum verified.", 60 * 15),
  said("m-night-2", { type: "agent", id: ATLAS_ID }, "Disk on db-2 is at 81%. I'll clean the old snapshots.", 60 * 14),
  said("m-night-3", { type: "agent", id: ATLAS_ID }, "Done: 9 snapshots removed, db-2 is at 63%.", 60 * 13),
  said(
    "m-night-4",
    { type: "agent", id: ADA_ID },
    "The flaky checkout test failed twice tonight. Opened #118.",
    60 * 6,
  ),
];

/** The greeting on screen, the list under it still. */
const greets = async () => {
  await onPage(".sky-welcome");
  await listStill();
};

const greeted = (change: (s: FakeState) => void = () => {}) => ({
  state: (s: FakeState) => {
    change(s);
    return undefined;
  },
  prepare: visitedYesterday,
  play: greets,
});

/**
 * The first channel of a new day: what Ada and Atlas left since yesterday's visit and the requests waiting for Walter,
 * each with its way there, on a card standing on the composer over the conversation's foot.
 */
export const Greeting: StoryObj = {
  ...screen(
    ENG,
    greeted((s) => {
      s.messages.unshift(...overnight);
    }),
  ),
  tags: ["mid-width"],
};

/** One agent wrote, one request waits. */
export const OneAgent: StoryObj = screen(
  ENG,
  greeted((s) => {
    s.messages.unshift(...overnight.filter((m) => m.author.id === ADA_ID));
    s.approvals = s.approvals.filter((a) => a.id !== "ap-deploy");
  }),
);

/** The agents wrote and nothing waits on Walter: one line. */
export const NothingWaiting: StoryObj = screen(
  ENG,
  greeted((s) => {
    s.messages.unshift(...overnight);
    s.approvals = s.approvals.filter((a) => a.status !== "pending");
  }),
);

/** No agent wrote here since the last visit: the greeting says so, with no way to read, and still counts what waits. */
export const QuietSince: StoryObj = screen(
  ENG,
  greeted((s) => {
    s.messages = s.messages.filter((m) => m.author.type !== "agent");
  }),
);

/** Names someone set, of any length, and a person's long first name: the words wrap, "Read" goes under them. */
export const LongNames: StoryObj = {
  ...screen(
    ENG,
    greeted((s) => {
      s.messages.unshift(...overnight);
      for (const a of s.agents)
        a.name = a.id === ADA_ID ? "Ada Lovelace of the Release Train" : "Atlas Infrastructure On-Call";
      if (s.me) s.me.user = { ...s.me.user, name: "Wolfgang-Maximilian Schwarzenegger" };
    }),
  ),
  tags: ["long-text", "narrow"],
};

/** A third agent wrote too: two faces and "+1", the first two by name and "1 more". */
export const MoreThanTwo: StoryObj = screen(
  ENG,
  greeted((s) => {
    s.agents.push({
      id: BEA_ID,
      name: "Bea",
      handle: "bea",
      role: "Support",
      instructions: "",
      model: "claude-sonnet-5-5",
      ownerUserId: "u-walter",
      hasCredential: true,
      monthlyBudgetUsd: null,
      createdAt: "2026-10-01T10:00:00.000Z",
    });
    s.messages.unshift(
      ...overnight,
      said(
        "m-night-5",
        { type: "agent", id: BEA_ID },
        "Two customers asked about the outage. I answered both.",
        60 * 5,
      ),
    );
  }),
);

/**
 * Opened far up the conversation (a link to an older message): the way down to the latest messages floats over the
 * greeting, never under it. The day before was a long one, so the list is more than two screens tall.
 */
export const WayDownOverIt: StoryObj = screen(`${ENG}?m=m-before-2`, {
  ...greeted((s) => {
    const day = Array.from({ length: 24 }, (_, i) =>
      said(
        `m-before-${i}`,
        { type: "person", id: "u-joao" },
        `Checklist item ${i + 1} for the release is done.`,
        60 * 40 - i * 10,
      ),
    );
    s.messages.unshift(...day, ...overnight);
  }),
  play: async () => {
    await greets();
    await onPage(".channel__latest[data-shown]");
  },
});

/** "Read" goes to the first message the agents left since the visit, and the greeting leaves. */
export const ReadGoesToTheFirst: StoryObj = screen(ENG, {
  ...greeted((s) => {
    s.messages.unshift(...overnight);
  }),
  play: async () => {
    await greets();
    await userEvent.click(await page().findByRole("button", { name: "Read" }, { timeout: 5000 }));
    await waitFor(() => expect(document.querySelector(".sky-welcome")).toBeNull(), { timeout: 5000 });
    const first = document.querySelector<HTMLElement>('[data-message-id="m-night-1"]');
    await expect(first).not.toBeNull();
    await listStill();
  },
});
