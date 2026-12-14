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
        return el;
      };
      const ready = getComputedStyle(bubble("ready"));
      const share = getComputedStyle(bubble("share"));
      await expect(ready.borderBottomRightRadius).toBe(share.borderTopRightRadius);
      await expect(parseFloat(ready.borderBottomRightRadius)).toBeLessThan(parseFloat(share.borderBottomRightRadius));
      // Two read messages stay as close together as two without receipts.
      const gap = (a: string, b: string) =>
        bubble(b).getBoundingClientRect().top - bubble(a).getBoundingClientRect().bottom;
      await expect(gap("ready", "share")).toBeCloseTo(gap("invite", "blue"), 0);
      // The latest check floats across the lower corner. Its arrival cannot resize or rewrap the bubble.
      const done = bubble("done");
      const receipt = done.querySelector(":scope > .ac-msg__bubble-receipt");
      const latest = receipt?.querySelector(".ac-receipt__check");
      const icon = latest?.querySelector(".ac-icon");
      const words = done.querySelector("p");
      if (!receipt || !latest || !icon || !words) throw new Error("Missing the last message or its receipt");
      await expect(latest).toBeVisible();
      const mark = latest.getBoundingClientRect();
      const glyph = icon.getBoundingClientRect();
      const boxEnd = done.getBoundingClientRect();
      const line = words.getBoundingClientRect();
      receipt.remove();
      const plain = done.getBoundingClientRect();
      const plainLine = words.getBoundingClientRect();
      done.append(receipt);
      await expect(boxEnd.width).toBe(plain.width);
      await expect(boxEnd.height).toBe(plain.height);
      await expect(line.width).toBe(plainLine.width);
      await expect(line.height).toBe(plainLine.height);
      await expect(mark.left).toBeGreaterThan(line.right);
      await expect(glyph.left).toBeLessThan(boxEnd.right);
      await expect(glyph.right).toBeGreaterThan(boxEnd.right);
      await expect(mark.top).toBeLessThan(boxEnd.bottom);
      await expect(mark.bottom).toBeGreaterThan(boxEnd.bottom);
      await expect(glyph.width).toBeLessThanOrEqual(mark.width / 2);
      const bar = done.closest("article")?.querySelector(".ac-msg__actions")?.getBoundingClientRect();
      if (bar) await expect(bar.bottom <= mark.top || bar.right <= mark.left).toBe(true);
      // The earlier check straddles this bubble's top corner, even while faded out.
      const check = document.querySelector('[data-message-id="ready"] .ac-receipt__check')?.getBoundingClientRect();
      if (!check) throw new Error("Missing the first receipt");
      const corner = bubble("ready").getBoundingClientRect();
      await expect(check.left).toBeLessThan(corner.right);
      await expect(check.right).toBeGreaterThan(corner.right);
      await expect(check.top).toBeLessThanOrEqual(corner.top);
      await expect(check.bottom).toBeGreaterThan(corner.top);
    },
  }),
  tags: ["mid-width", "long-text"],
};
