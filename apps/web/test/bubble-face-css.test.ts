import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sheet = (file: string) => readFileSync(join(import.meta.dir, "../src", file), "utf8");
/** Every bubble face in a sheet, by the color it is made from: `msg` (someone else's, and the cards under it), `own`. */
const faces = (css: string) =>
  [
    ...css.matchAll(
      /background-image: linear-gradient\(\s*135deg,\s*color-mix\(in srgb, var\(--(msg|own)-bubble\), #fff var\(--face-up\)\),\s*color-mix\(in srgb, var\(--\1-bubble\), #000 var\(--face-down\)\)\s*\);/g,
    ),
  ].map((m) => m[1]);
/** The declarations of the first rule with this exact selector. */
const rule = (css: string, selector: string) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? "" : css.slice(at, css.indexOf("}", at));
};

test("a bubble's face: a light from the top left on someone else's bubble, on mine and on the cards under theirs", () => {
  const looks = sheet("chat/looks.css");
  expect(faces(looks)).toEqual(["msg", "own"]);
  expect(faces(sheet("over-pages.css"))).toEqual(["msg"]);
  // Never as far as white on the page; less on the dark page and on a solid bubble, whose light words keep their
  // contrast.
  expect(looks).toMatch(/\n\.ac-msg\[data-look="bubbles"\] \{\s*--face-up: 35%;\s*--face-down: 2\.5%;\s*\}/);
  expect(looks).toMatch(/\[data-theme="dark"\] \.ac-msg\[data-look="bubbles"\] \{\s*--face-up: 5%;\s*--face-down: 8%;/);
  expect(looks).toMatch(
    /\.ac-msg--own\[data-look="bubbles"\]\[data-tone="strong"\] \{\s*--face-up: 8%;\s*--face-down: 6%;/,
  );
});

test("a mention's amber stays flat, and an address on a bubble has no plate", () => {
  const looks = sheet("chat/looks.css");
  // The mention's rule comes after the bubble's and sets the whole background, the face with it.
  const bubble = looks.indexOf('.ac-msg[data-look="bubbles"]:not(.ac-msg--own) .ac-msg__text {');
  const mention = '.ac-msg--mentions-me[data-look="bubbles"]:not(.ac-msg--own) .ac-msg__text';
  expect(looks.indexOf(`${mention} {`)).toBeGreaterThan(bubble);
  expect(rule(looks, mention)).toContain("background: color-mix(in srgb, var(--attention) 13%, var(--msg-bubble));");
  expect(rule(looks, '.ac-msg[data-look="bubbles"] .ac-msg__text .link-pill')).toContain("background: none;");
});
