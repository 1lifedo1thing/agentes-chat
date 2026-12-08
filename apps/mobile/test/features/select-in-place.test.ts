import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSelecting, selectableText } from "../../src/features/chat/selecting";

const src = (path: string) => readFileSync(join(import.meta.dir, "../../src", path), "utf8");

describe("Select text, in place", () => {
  test("one message at a time per screen, and what is selected in it", () => {
    const store = createSelecting();
    let changes = 0;
    const stop = store.subscribe(() => changes++);
    store.start("m1");
    expect(store.get()).toEqual({ id: "m1", picked: "" });
    store.pick("m1", "a passage");
    expect(store.get()?.picked).toBe("a passage");
    // Another message's selection (a row left behind) changes nothing; the same words again draw nothing.
    store.pick("m2", "other words");
    store.pick("m1", "a passage");
    expect(store.get()).toEqual({ id: "m1", picked: "a passage" });
    store.start("m2");
    expect(store.get()).toEqual({ id: "m2", picked: "" });
    // A row of the earlier message leaving (its field's blur) doesn't end the one open now.
    store.end("m1");
    expect(store.get()?.id).toBe("m2");
    store.end();
    expect(store.get()).toBeNull();
    stop();
    expect(changes).toBe(4);
  });

  test("the words as they read: blocks apart, list marks kept, no markdown marks", () => {
    expect(selectableText("Hi **Ana**, see [the plan](https://example.com).\n\n- one\n- two")).toBe(
      "Hi Ana, see the plan.\n\n• one\n• two",
    );
    expect(selectableText("1. first\n2. second")).toBe("1. first\n2. second");
    expect(selectableText("## Title\nWords under it")).toBe("Title\n\nWords under it");
    expect(selectableText("```\nconst a = 1;\n```")).toBe("const a = 1;");
    expect(selectableText("   ")).toBe("");
  });

  test("the menu's Select text opens the words in place, with the bar over the field", () => {
    const actions = src("features/chat/screen/useConversationActions.tsx");
    expect(actions).toContain("const onSelectText = useLatest((m: Message) => selecting.start(m.id));");
    expect(actions).not.toContain("SelectTextSheet");
    const words = src("features/chat/SelectingWords.tsx");
    // No keyboard, the words always come back, the system's own menu hidden (the bar copies and quotes).
    const props = ["showSoftInputOnFocus={false}", "contextMenuHidden", "selectTextOnFocus", "onChangeText={noop}"];
    for (const prop of props) expect(words).toContain(prop);
    expect(words).toContain("onBlur={() => store?.end(id)}");
    const dock = src("features/chat/screen/ChatDock.tsx");
    expect(dock).toContain("<SelectingBar store={selecting} onQuote={onQuoteText} />");
    // A long message opens whole while its words are open to select.
    expect(src("features/chat/ClippedMessage.tsx")).toContain(
      "const open = fullMessages || tapped || selecting || Boolean(screen?.has(id)) || shownWhole.has(id);",
    );
  });
});
