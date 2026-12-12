import { describe, expect, test } from "bun:test";
import { BLOCKS_KEPT, BLOCKS_KEPT_CHARS, blocksOf } from "../../src/features/chat/logic";
import { prepareOpenings, prepareRows } from "../../src/features/chat/row-text";
import { openingRowSize, type Row } from "../../src/features/chat/screen/rows";
import { message, translator } from "./fixtures";

const reads = { t: await translator("pt-BR"), language: "pt-BR", myHandle: "ada", names: false };
const row = (i: number) => ({
  kind: "message" as const,
  key: String(i),
  message: message({ id: String(i), body: `**row ${i}**` }),
  grouped: false,
});

describe("sizing the first viewport of a chat", () => {
  const phone = { width: 390, height: 844 };
  const history = (body: string) =>
    Array.from({ length: 32 }, (_, i) => ({ ...row(i), message: message({ id: String(i), body }) }));
  const small = history("ok");
  const replies = history("A paragraph of an answer. ".repeat(8));

  test("short messages, short chats and views without a measured size keep the usual allocation", () => {
    expect(openingRowSize(small, phone, 1, null)).toBe(72);
    expect(openingRowSize(replies.slice(-3), phone, 1, null)).toBe(72);
    expect(openingRowSize(replies, null, 1, null)).toBe(72);
    expect(openingRowSize([], phone, 1, null)).toBe(72);
    expect(openingRowSize(replies, { ...phone, height: 0 }, 1, null)).toBe(72);
  });

  test("only the tail changes the opening, including explicit line breaks, text size and available width", () => {
    const size = openingRowSize(replies, phone, 1, null);
    expect(size).toBeGreaterThan(144);
    expect(openingRowSize([...replies, ...small], phone, 1, null)).toBe(72);
    expect(openingRowSize([...small, ...replies], phone, 1, null)).toBe(size);
    expect(openingRowSize(history("one\ntwo\nthree\nfour"), phone, 1, null)).toBeGreaterThan(72);
    expect(openingRowSize(replies, { ...phone, width: 720 }, 1, null)).toBeLessThan(size);
    expect(openingRowSize(replies, phone, 1.3, null)).toBeGreaterThan(size);
    expect(openingRowSize(replies, phone, 1, { fontSize: 12, lineHeight: 17 })).toBeLessThan(size);
  });

  test("huge replies and markers keep room for other rows, even with accessibility text", () => {
    const old: Row = {
      ...row(0),
      get message(): never {
        throw Error("read outside the viewport");
      },
    };
    const big = history("x".repeat(100_000));
    const size = openingRowSize([old, ...big], phone, 3, null);
    expect(size).toBe(240);
    expect(openingRowSize([...big, { kind: "unseen", key: "unread" }], phone, 1, null)).toBeLessThan(size);
    expect(openingRowSize([old, ...small], { ...phone, height: 2000 }, 1, null)).toBe(72);
  });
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
