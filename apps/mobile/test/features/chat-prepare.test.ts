import { describe, expect, test } from "bun:test";
import { BLOCKS_KEPT, BLOCKS_KEPT_CHARS, blocksOf } from "../../src/features/chat/logic";
import { prepareOpenings, prepareRows } from "../../src/features/chat/row-text";
import { message, translator } from "./fixtures";

const reads = { t: await translator("pt-BR"), language: "pt-BR", myHandle: "ada", names: false };
const row = (i: number) => ({
  kind: "message" as const,
  key: String(i),
  message: message({ id: String(i), body: `**row ${i}**` }),
  grouped: false,
});

function idleQueue() {
  const pending = new Set<() => void>();
  const idle = (run: () => void) => {
    pending.add(run);
    return () => pending.delete(run);
  };
  const flush = () => {
    for (const run of pending) {
      pending.delete(run);
      run();
    }
  };
  return { idle, flush, pending };
}

describe("preparing messages during idle time", () => {
  test("an opening reads only a short tail of each cached page, newest first, skipping thread replies", () => {
    const touched = new Set<number>();
    const page = (start: number) =>
      Array.from({ length: 80 }, (_, i) => ({
        ...row(start + i).message,
        threadId: i === 78 ? "thread" : null,
        get body() {
          touched.add(start + i);
          return "**hello**";
        },
      }));
    const { idle, flush } = idleQueue();
    prepareOpenings([page(0), page(100)], reads, idle);
    expect(touched.size).toBe(0);
    flush();
    expect([...touched].slice(0, 2)).toEqual([79, 77]);
    expect(touched.has(67)).toBe(false);
    expect(touched.has(178)).toBe(false);
    expect(touched.has(179)).toBe(true);
    expect(touched.size).toBe(22);
  });

  test("leaving home cancels preparation before any words are read", () => {
    const { idle, flush, pending } = idleQueue();
    let readsOfBody = 0;
    const sample = {
      ...row(1).message,
      get body() {
        readsOfBody++;
        return "hi";
      },
    };
    const cancel = prepareOpenings([[sample]], reads, idle);
    expect(pending.size).toBe(1);
    cancel();
    flush();
    expect(readsOfBody).toBe(0);
  });

  test("history longer than the text cache never evicts the rows about to show", () => {
    const messages = Array.from({ length: BLOCKS_KEPT + 50 }, (_, i) => row(i));
    const last = messages.at(-1)?.message;
    if (!last) throw new Error("Expected a latest message");
    const prepared = blocksOf(last.body);
    const { idle, flush } = idleQueue();
    prepareRows(messages, reads, idle);
    flush();
    expect(blocksOf(last.body)).toBe(prepared);
  });

  test("a jump before the first idle slice warms both sides of the new position, ignoring distant history", () => {
    const touched = new Set<number>();
    const rows = Array.from({ length: 2000 }, (_, i) => {
      const item = row(i);
      return {
        ...item,
        get message() {
          touched.add(i);
          return item.message;
        },
      };
    });
    let first = 1990;
    const { idle, flush } = idleQueue();
    prepareRows(rows, reads, idle, () => first);
    expect(touched.size).toBe(0);
    first = 600;
    flush();
    expect(touched.has(600)).toBe(true);
    expect(touched.has(590)).toBe(true);
    expect(touched.has(610)).toBe(true);
    expect(touched.has(1990)).toBe(false);
    expect(touched.size).toBeLessThan(100);
  });

  test("no speculative work on an empty page or a body too big to cache", () => {
    const { idle, flush, pending } = idleQueue();
    prepareRows([], reads, idle);
    expect(pending.size).toBe(0);
    const huge = row(0);
    huge.message.body = "a".repeat(BLOCKS_KEPT_CHARS + 1);
    let parsed = false;
    Object.defineProperty(huge.message, "meta", {
      get: () => {
        parsed = true;
        return null;
      },
    });
    prepareRows([huge], reads, idle);
    flush();
    expect(parsed).toBe(false);
  });

  test("a drag or a screen losing focus can cancel pending work", () => {
    const { idle, flush, pending } = idleQueue();
    const cancel = prepareRows([row(1)], reads, idle);
    expect(pending.size).toBe(1);
    cancel();
    expect(pending.size).toBe(0);
    flush();
  });
});
