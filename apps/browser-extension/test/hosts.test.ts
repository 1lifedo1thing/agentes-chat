import { expect, test } from "bun:test";
import { LentHosts } from "../src/hosts";

const app = "https://app.example.com/*";
const mine = "https://mine.example.com/*";
const shop = "https://shop.example.com/*";

function browser(granted: string[], refuse = false) {
  const origins = new Set(granted);
  const local: Record<string, unknown> = {};
  const api = {
    permissions: {
      contains: async ({ origins: asked = [] }: { origins?: string[] }) =>
        asked.every((origin) => origins.has(origin) || origins.has("<all_urls>")),
      getAll: async () => ({ origins: [...origins] }),
      remove: async ({ origins: gone = [] }: { origins?: string[] }) => {
        if (refuse) return false;
        for (const origin of gone) origins.delete(origin);
        return true;
      },
    },
    storage: {
      local: {
        get: async (key: string) => ({ [key]: local[key] }),
        set: async (value: object) => Object.assign(local, value),
      },
    },
  };
  return { origins, local, hosts: new LentHosts(api as unknown as typeof chrome) };
}

test("a site a question lent goes back once unused, never one the person allowed in the browser", async () => {
  // The person keeps the extension to the app and a site of their own. The panel's question added the shop.
  const { origins, hosts } = browser([app, mine, shop]);
  await hosts.lend("https://shop.example.com/cart");
  // The person refused the browser's dialog for this one, so there is nothing to give back.
  await hosts.lend("https://other.example.com/");
  await hosts.giveBack([app, shop]);
  expect([...origins].sort()).toEqual([app, mine, shop]);
  await hosts.giveBack([app]);
  expect([...origins].sort()).toEqual([app, mine]);
  // Disconnecting keeps nothing, and still leaves the person's own sites alone.
  await hosts.giveBack([]);
  expect([...origins].sort()).toEqual([app, mine]);
});

test("with every site allowed again, nothing is on loan", async () => {
  const { origins, local, hosts } = browser([shop]);
  await hosts.lend("https://shop.example.com/");
  origins.add("<all_urls>");
  await hosts.giveBack([]);
  expect(origins.has(shop)).toBe(true);
  expect(local.lentHosts).toEqual([]);
});

test("a site the browser keeps is tried again on the next release", async () => {
  const { local, hosts } = browser([shop], true);
  await hosts.lend("https://shop.example.com/");
  await hosts.giveBack([]);
  expect(local.lentHosts).toEqual([shop]);
});
