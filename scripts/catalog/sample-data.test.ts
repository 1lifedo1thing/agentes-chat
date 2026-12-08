import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isSampleData, SAMPLE_DATA, swap } from "./sample-data";

const ROOT = join(import.meta.dir, "../..");
const scan = (pattern: string) =>
  [...new Bun.Glob(pattern).scanSync({ cwd: ROOT })].filter((f) => !f.includes("node_modules"));
const SOURCES = "*.{ts,tsx,js,css,html}";

/** The files a source names by a path of its own (an import, a stylesheet's, a URL), from the repository's root. */
const named = (file: string, source: string) =>
  [...source.matchAll(/["'`(]((?:\.{1,2}|@)\/[^"'`()\s?]+)/g)].map(([, path = ""]) =>
    path.startsWith("@/") ? join("apps/web/src", path.slice(2)) : join(dirname(file), path),
  );
const readsSampleData = (file: string, source: string) =>
  named(file, source).filter((path) => ["", "/", ".ts", ".tsx"].some((end) => isSampleData(path + end)));

describe("the list of sample data", () => {
  test.each([
    ["apps/web/stories/files/page.ts", true],
    ["packages/ui/stories/Button.stories.tsx", true],
    ["apps/web/test/fakes/artifacts.ts", true],
    ["apps/web/test/fake-api.ts", true],
    ["apps/web/test/fake-api.tsx", false],
    ["apps/web/test/drive.test.tsx", false],
    ["apps/web/src/stories/x.ts", false],
    ["packages/ui/src/components/Button.tsx", false],
    ["apps/desktop/src/host/fake.ts", false],
    ["scripts/catalog/capture.ts", false],
    ["", false],
  ])("%p: %p", (path, want) => {
    expect(isSampleData(path)).toBe(want);
  });

  test("a file of the app that reads sample data is found, however it names it", () => {
    const file = "apps/web/src/pages/DrivePage.tsx";
    for (const source of [
      'import { files } from "../../stories/files/page";',
      "const { seedState } = await import('@/../test/fake-api');",
      "const art = new URL(`../../stories/art.png?url`, import.meta.url);",
      'const all = import.meta.glob("../../stories/*.ts");',
    ]) {
      expect(readsSampleData(file, source)).toHaveLength(1);
    }
    expect(readsSampleData("apps/web/src/a.css", "@import url(../stories/look.css);")).toHaveLength(1);
    expect(readsSampleData(file, 'import { Drive } from "@/components/Drive"; import x from "./stories";')).toEqual([]);
  });

  test("no file of the app reads sample data: what both read is the app's", () => {
    const app = [...scan(`{apps,packages}/*/{src,app,runner}/**/${SOURCES}`), ...scan(`apps/*/${SOURCES}`)].filter(
      (f) => !/\.test\.tsx?$/.test(f),
    );
    expect(app.length).toBeGreaterThan(1000);
    const found = app.flatMap((f) =>
      readsSampleData(f, readFileSync(join(ROOT, f), "utf8")).map((d) => `${f} reads ${d}`),
    );
    expect(found).toEqual([]);
  });

  test("each path is there, and what sample data reads of the stories', tests' and scripts' folders is on the list too", () => {
    expect(SAMPLE_DATA.filter((p) => !existsSync(join(ROOT, p)))).toEqual([]);
    const files = SAMPLE_DATA.flatMap((p) => (p.endsWith("/") ? scan(`${p}**/*.{ts,tsx}`) : [p]));
    expect(files.length).toBeGreaterThan(200);
    const missing = files.flatMap((f) =>
      named(f, readFileSync(join(ROOT, f), "utf8"))
        .flatMap((path) => ["", ".ts", ".tsx"].map((end) => path + end))
        .filter((path) => /(^|\/)(stories|test|scripts)\//.test(path) && Bun.file(join(ROOT, path)).size > 0)
        .filter((path) => !isSampleData(path))
        .map((path) => `${f} reads ${path}`),
    );
    expect(missing).toEqual([]);
  });
});

describe("a checkout with the sample data swapped", () => {
  const dir = mkdtempSync(join(tmpdir(), "catalog-swap-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, "repo");
  mkdirSync(repo);
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Ada", "-c", "user.email=ada@example.com", ...args], {
      cwd: repo,
      encoding: "utf8",
    }).trim();
  const commit = (files: Record<string, string | null>) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(join(repo, dirname(file)), { recursive: true });
      if (text === null) rmSync(join(repo, file));
      else writeFileSync(join(repo, file), text);
    }
    git("add", "-A");
    git("commit", "-qm", "x");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  const main = commit({
    "apps/web/src/Card.tsx": "main's card",
    "apps/web/stories/page.ts": "main's files",
    "apps/web/stories/Drive.stories.tsx": "main's Drive",
    "apps/web/stories/Old.stories.tsx": "a part the pull request removed",
    "apps/web/test/card.test.tsx": "main's test",
  });
  const pull = commit({
    "apps/web/src/Card.tsx": "the pull request's card",
    "apps/web/src/New.tsx": "a part main lacks",
    "apps/web/stories/page.ts": "the pull request's files",
    "apps/web/stories/Drive.stories.tsx": "the pull request's Drive",
    "apps/web/stories/Old.stories.tsx": null,
    "apps/web/stories/New.stories.tsx": "shows the part main lacks",
    "apps/web/stories/more.ts": "data the pull request adds",
    "apps/web/test/card.test.tsx": "the pull request's test",
  });
  const tree = (name: string, app: string, data: string) => {
    const web = join(dir, name, "apps/web");
    if (!swap(repo, app, data, join(dir, name))) return existsSync(web);
    const files = [...new Bun.Glob("**/*").scanSync({ cwd: web })];
    return Object.fromEntries(files.map((f) => [f, readFileSync(join(web, f), "utf8")]));
  };

  test("main's app with the pull request's sample data: nothing else of the pull request, and no story of a part main lacks", () => {
    expect(tree("main-app", main, pull)).toEqual({
      "src/Card.tsx": "main's card",
      "stories/Drive.stories.tsx": "the pull request's Drive",
      "stories/more.ts": "data the pull request adds",
      "stories/page.ts": "the pull request's files",
      "test/card.test.tsx": "main's test",
    });
  });

  test("the pull request's app with main's sample data: main's own stories, but for a part that is gone", () => {
    expect(tree("main-data", pull, main)).toEqual({
      "src/Card.tsx": "the pull request's card",
      "src/New.tsx": "a part main lacks",
      "stories/Drive.stories.tsx": "main's Drive",
      "stories/page.ts": "main's files",
      "test/card.test.tsx": "the pull request's test",
    });
  });

  test("none is made when no sample data changed", () => {
    expect(tree("same", pull, commit({ "apps/web/src/Card.tsx": "another card" }))).toBe(false);
  });
});
