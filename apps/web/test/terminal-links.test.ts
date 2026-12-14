import { describe, expect, test } from "bun:test";
import type { ILink } from "@xterm/xterm";
import { addressLinks } from "../src/terminal/links";

/** A shell's rows as xterm keeps them: each row its own line, a long line's next rows marked as wrapped. */
function shellOf(rows: string[], cols: number, wrapped: number[] = []) {
  return {
    cols,
    buffer: {
      active: {
        getLine: (y: number) =>
          y >= 0 && y < rows.length
            ? { isWrapped: wrapped.includes(y), translateToString: () => (rows[y] ?? "").padEnd(cols) }
            : undefined,
      },
    },
  } as unknown as Parameters<typeof addressLinks>[0];
}

/** The links on one row (1-based, as xterm asks), and what each opens. */
function linksAt(shell: Parameters<typeof addressLinks>[0], row: number) {
  const opened: string[] = [];
  let found: ILink[] | undefined;
  addressLinks(shell, (url) => opened.push(url)).provideLinks(row, (links) => {
    found = links;
  });
  return { found, opened };
}

describe("a terminal's https addresses as links (a plugin's sign-in, ADR 0280)", () => {
  test("an address in a line, without the sentence's last mark, opens what it says", () => {
    const shell = shellOf(["Open https://app.heygen.com/device, then enter the code."], 80);
    const { found, opened } = linksAt(shell, 1);
    expect(found?.map((l) => [l.text, l.range])).toEqual([
      ["https://app.heygen.com/device", { start: { x: 6, y: 1 }, end: { x: 34, y: 1 } }],
    ]);
    found?.[0]?.activate(new MouseEvent("click"), found[0].text);
    expect(opened).toEqual(["https://app.heygen.com/device"]);
  });

  test("an address a narrow screen wrapped onto two rows is one link, from either row", () => {
    const shell = shellOf(["Visit https://exampl", "e.com/a/b/device now"], 20, [1]);
    const range = { start: { x: 7, y: 1 }, end: { x: 16, y: 2 } };
    for (const row of [1, 2]) {
      expect(linksAt(shell, row).found?.map((l) => [l.text, l.range])).toEqual([
        ["https://example.com/a/b/device", range],
      ]);
    }
  });

  test("a row without one, a bare scheme and plain http are no links", () => {
    for (const line of ["Waiting for approval", "https://", "http://example.com/device"]) {
      expect(linksAt(shellOf([line], 40), 1).found).toBeUndefined();
    }
  });

  test("two addresses on a row are two links; one in quotes stops at its quote", () => {
    const shell = shellOf(['Go to "https://example.com/a" or https://example.com/b)'], 80);
    expect(linksAt(shell, 1).found?.map((l) => l.text)).toEqual(["https://example.com/a", "https://example.com/b"]);
  });
});
