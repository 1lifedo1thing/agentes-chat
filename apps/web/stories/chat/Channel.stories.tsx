import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { ENG_ID, ORG_ID, screen } from "../app";
import { groupedMessages } from "./grouped";

const meta = {
  title: "Web/Chat/Channel",
  parameters: { covers: { route: "/org/$orgId/c/$channelId", files: ["pages/ChannelPage.tsx"] } },
} satisfies Meta;
export default meta;

/** #eng as Walter sees it: João asks Ada, Ada answers and asks to merge the fix. Also at the tablet widths. */
export const Messages: StoryObj = {
  ...screen(`/org/${ORG_ID}/c/${ENG_ID}`, {
    play: async () => {
      const [answer] = await within(document.body).findAllByText(/^Found it:/);
      await expect(answer).toBeVisible();
    },
  }),
  tags: ["mid-width"],
};

export const GroupedMessages: StoryObj = {
  ...screen(`/org/${ORG_ID}/c/${ENG_ID}`, {
    state: groupedMessages,
    play: async () => {
      const first = await within(document.body).findByText("How did the invitation turn out?");
      const head = first.closest("article")?.querySelector(".ac-msg__bubble-head");
      const name = head?.querySelector(".ac-msg__name");
      const time = head?.querySelector(".ac-msg__time");
      if (!name || !time) throw new Error("Missing the speaker or the time");
      const box = name.getBoundingClientRect();
      await expect(box.height).toBeLessThanOrEqual(Math.ceil(parseFloat(getComputedStyle(name).lineHeight)));
      await expect(box.right).toBeLessThan(time.getBoundingClientRect().left);
      // The two facing corners tighten. A change of speaker restores the full curve.
      const bubble = (id: string) => {
        const el = document.querySelector(`[data-message-id="${id}"] .ac-msg__text`);
        if (!el) throw new Error(`Missing message ${id}`);
        return getComputedStyle(el);
      };
      const ready = bubble("ready");
      const share = bubble("share");
      await expect(ready.borderBottomRightRadius).toBe(share.borderTopRightRadius);
      await expect(parseFloat(ready.borderBottomRightRadius)).toBeLessThan(parseFloat(share.borderBottomRightRadius));
    },
  }),
  tags: ["mid-width", "long-text"],
};
