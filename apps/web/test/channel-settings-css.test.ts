import { expect, test } from "bun:test";
import { builtCss, declarations, topLevel } from "./built-css";

// Channel settings (ADR 0134): one page, its fields and then the settings rows; Permissions and Members open a page of
// their own in the dialog, the way back before its title.
const css = topLevel(await builtCss());
const value = (selector: string, property: string) =>
  declarations(css, selector).findLast(([p]) => p === property)?.[1];

test("a channel's settings: rows from edge to edge of the dialog, a hairline over each, the last on its bottom edge", () => {
  expect(value(".channel-settings__rows.ac-setrows", "--card-pad")).toBe("var(--dialog-pad)");
  expect(value(".channel-settings__rows.ac-setrows", "margin")).toContain("var(--dialog-pad)");
  expect(value(".channel-settings__rows>.ac-setrow", "border-top")).toBe("1px solid var(--line)");
  expect(value(".ac-dialog>.channel-settings.ac-dialog__body:last-child", "padding-bottom")).toBe("0");
  // No nav column and no height of its own: the dialog is as tall as the page it shows.
  expect(declarations(css, ".channel-settings__nav")).toHaveLength(0);
  expect(value(".channel-settings.ac-dialog__body", "flex")).toBe("none");
});

test("a page's way back sits with its glyph on the head's padding line, where a face's edge would be", () => {
  expect(value(".ac-dialog__lead>.ac-btn--icon:only-child", "margin-inline-start")).toContain("var(--control-h-sm)");
});
