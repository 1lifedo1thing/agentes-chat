import { ALL_SITES, permissionPattern } from "./protocol";

type Api = Pick<typeof chrome, "permissions" | "storage">;
const KEY = "lentHosts";

/**
 * Every site is the installation's own (ADR 0304, addendum of 2026-12-14). Where the person keeps the extension out of
 * sites in the browser, a question in the panel can lend one site to an agent's request. Only those sites go back once
 * no tab or request uses them. The sites the person allowed in the browser are theirs to change.
 */
export class LentHosts {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private api: Api = chrome) {}

  /** The person allowed a question for a site the extension could not reach, and the browser let it in. */
  lend(url: string) {
    return this.serial(async () => {
      const pattern = permissionPattern(url);
      if (!(await this.api.permissions.contains({ origins: [pattern] }))) return;
      const lent = await this.read();
      if (!lent.includes(pattern)) await this.write([...lent, pattern]);
    });
  }

  /** With every site allowed again, nothing is on loan and the person's later limits are theirs. */
  giveBack(keep: readonly string[]) {
    return this.serial(async () => {
      const lent = await this.read();
      if (!lent.length) return;
      const { origins = [] } = await this.api.permissions.getAll();
      if (origins.includes(ALL_SITES)) return this.write([]);
      const unused = lent.filter((origin) => !keep.includes(origin));
      if (!unused.length) return;
      const removed = await this.api.permissions.remove({ origins: unused }).catch(() => false);
      // A site the browser kept stays on the list, to try again on the next release.
      if (removed) await this.write(lent.filter((origin) => keep.includes(origin)));
    });
  }

  private async read() {
    const { [KEY]: lent } = await this.api.storage.local.get(KEY);
    return Array.isArray(lent) ? lent.filter((origin): origin is string => typeof origin === "string") : [];
  }
  private write(lent: string[]) {
    return this.api.storage.local.set({ [KEY]: lent });
  }
  private serial(work: () => Promise<unknown>) {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => {});
    return next;
  }
}
