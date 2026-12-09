import { describe, expect, test } from "bun:test";
import {
  barInset,
  cellFrame,
  circleAt,
  GRID,
  gridColumns,
  landingGuess,
  leavingFrame,
  menuHeight,
  mix,
  onScreen,
  PANEL,
  panelFrames,
} from "../../src/features/chat/attach/geometry";
import { menuRows, opensInPanel } from "../../src/features/chat/attach/menu";
import { fitWithin, isLibraryUri, jpegName, LIBRARY_MAX_SIDE } from "../../src/features/chat/attach/photo-file";

// A 402×874 phone (iPhone 17): status bar 62, home indicator 34, screen corners 62.
const PHONE = { screen: { w: 402, h: 874 }, insets: { top: 62, bottom: 34 }, displayRadius: 62 };
const plusAt = (y: number, x = 16) => ({ x, y, w: 48, h: 48 });

describe("the attachment panel's frames", () => {
  test("over the keyboard: the menu comes out of the '+', the sheet keeps its left edge and runs to the bottom", () => {
    const plus = plusAt(478);
    const f = panelFrames({ ...PHONE, plus, rows: 7 });
    expect(f.circle).toEqual(plus);
    expect(f.radius.circle).toBe(24);
    // The menu's icons sit under the "+"'s glyph, its middle a little under the "+"'s.
    expect(f.menu.x).toBe(12);
    expect(f.menu.w).toBe(PANEL.menuWidth);
    expect(f.menu.h).toBe(menuHeight(7));
    expect(f.menu.y + f.menu.h / 2).toBe(plus.y + plus.h / 2 + PANEL.centerOffset);
    // The sheet: the screen's width less its edges, to 12 over the screen's bottom, at least two thirds tall.
    expect(f.sheet.x).toBe(f.menu.x);
    expect(f.sheet.w).toBe(402 - 24);
    expect(f.sheet.y + f.sheet.h).toBeCloseTo(874 - 12, 6);
    expect(f.sheet.y).toBeLessThanOrEqual(f.menu.y);
    expect(f.sheet.h).toBeGreaterThanOrEqual(874 * PANEL.sheetShare - 0.001);
    // Its corners follow the screen's, 12 in from them.
    expect(f.radius.sheet).toBe(50);
  });

  test("with the keyboard down the menu stays on the screen, above the home indicator", () => {
    const f = panelFrames({ ...PHONE, plus: plusAt(784), rows: 7 });
    expect(f.menu.y + f.menu.h).toBe(874 - 34);
    expect(f.sheet.y).toBeGreaterThanOrEqual(62 + 12);
  });

  test("on an iPad's conversation pane the sheet is a phone's width, at the '+'", () => {
    const f = panelFrames({
      screen: { w: 1024, h: 1366 },
      insets: { top: 24, bottom: 20 },
      displayRadius: 44,
      plus: plusAt(900, 420),
      rows: 5,
    });
    expect(f.sheet.w).toBe(PANEL.maxWidth);
    expect(f.sheet.x).toBe(416);
    expect(f.menu.x).toBe(416);
  });

  test("never past the screen's top or sides, and square corners on a screen with square corners", () => {
    const f = panelFrames({
      screen: { w: 375, h: 667 },
      insets: { top: 20, bottom: 0 },
      displayRadius: 0,
      plus: plusAt(200, 360),
      rows: 7,
    });
    expect(f.menu.x + f.menu.w).toBeLessThanOrEqual(375 - 12);
    expect(f.menu.y).toBeGreaterThanOrEqual(20 + 12);
    expect(f.sheet.y).toBeGreaterThanOrEqual(20 + 12);
    expect(f.radius.sheet).toBe(PANEL.sheetMinRadius);
  });

  test("the '+' is measured by its middle, at its own size, whatever a press shrank it to", () => {
    expect(circleAt({ x: 18.5, y: 480.5, w: 43, h: 43 }, 48)).toEqual({ x: 16, y: 478, w: 48, h: 48 });
  });

  test("the sheet's controls sit on the arc of its corners", () => {
    expect(barInset(50)).toBe(26);
    expect(barInset(PANEL.sheetMinRadius)).toBe(PANEL.edge);
  });
});

describe("the photo grid", () => {
  test("three columns on a phone, four on the widest sheet", () => {
    expect(gridColumns(378)).toBe(3);
    expect(gridColumns(PANEL.maxWidth)).toBe(4);
    expect(gridColumns(300)).toBe(GRID.minColumns);
  });

  test("a cell's frame from its index and the scroll, the panel showing between cells", () => {
    expect(cellFrame(4, 3, 378, 0)).toEqual({ x: 126, y: 126, w: 124, h: 124 });
    expect(cellFrame(4, 3, 378, 100)).toEqual({ x: 126, y: 26, w: 124, h: 124 });
  });

  test("a picked photo leaves from its cell in the window, or from the sheet's middle once scrolled away", () => {
    const sheet = { x: 12, y: 285, w: 378, h: 577 };
    expect(leavingFrame({ x: 126, y: 26, w: 124, h: 124 }, sheet)).toEqual({ x: 138, y: 311, w: 124, h: 124 });
    expect(leavingFrame({ x: 126, y: -300, w: 124, h: 124 }, sheet)).toEqual({
      x: 12 + (378 - 124) / 2,
      y: 285 + (577 - 124) / 2,
      w: 124,
      h: 124,
    });
  });

  test("a copy lands on its thumbnail, kept on the screen when the strip runs past its edge", () => {
    expect(onScreen({ x: 500, y: 300, w: 96, h: 72 }, 402)).toEqual({ x: 402 - 12 - 96, y: 300, w: 96, h: 72 });
    expect(onScreen({ x: 80, y: 300, w: 96, h: 72 }, 402)).toEqual({ x: 80, y: 300, w: 96, h: 72 });
    const guess = landingGuess(plusAt(478), 1, { w: 96, h: 72 });
    expect(guess.y + guess.h).toBeLessThan(478);
    expect(guess.x).toBeGreaterThan(landingGuess(plusAt(478), 0, { w: 96, h: 72 }).x);
    expect(mix(0.25, 0, 100)).toBe(25);
  });
});

describe("the menu", () => {
  test("what goes in the message first, then the conversation's own actions; Paste and GIFs only when there", () => {
    expect(menuRows({ paste: false, media: false }).map((r) => r.pick)).toEqual([
      "camera",
      "photos",
      "file",
      "summary",
      "remind",
    ]);
    expect(menuRows({ paste: true, media: true }).map((r) => r.pick)).toEqual([
      "camera",
      "photos",
      "file",
      "paste",
      "media",
      "summary",
      "remind",
    ]);
  });

  test("only the camera and the photos open in the panel; every other pick closes it first", () => {
    const picks = ["camera", "photos", "file", "paste", "media", "summary", "remind"] as const;
    expect(picks.filter((p) => opensInPanel(p))).toEqual(["camera", "photos"]);
  });
});

describe("a library photo as a file", () => {
  test("waits as the library's address and goes up as a JPEG under its own name", () => {
    expect(isLibraryUri("ph://26687849-33F9-4402-8EC0-A622CD011D70/L0/001")).toBe(true);
    expect(isLibraryUri("file:///var/mobile/photo.jpg")).toBe(false);
    expect(jpegName("IMG_0001.HEIC")).toBe("IMG_0001.jpg");
    expect(jpegName("beach.day.png")).toBe("beach.day.jpg");
    expect(jpegName("README")).toBe("README.jpg");
    expect(jpegName(null)).toBe("photo.jpg");
    expect(jpegName("  ")).toBe("photo.jpg");
  });

  test("made smaller only past the longest side it goes up at", () => {
    expect(fitWithin(8064, 6048, LIBRARY_MAX_SIDE)).toEqual({ width: LIBRARY_MAX_SIDE });
    expect(fitWithin(6048, 8064, LIBRARY_MAX_SIDE)).toEqual({ height: LIBRARY_MAX_SIDE });
    expect(fitWithin(4032, 3024, LIBRARY_MAX_SIDE)).toBeNull();
    expect(fitWithin(undefined, 3024, LIBRARY_MAX_SIDE)).toBeNull();
  });
});
