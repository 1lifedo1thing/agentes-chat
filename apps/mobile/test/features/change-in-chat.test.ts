import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * A change in a conversation on the phone, as on the web (ADR 0092, amendment of 2026-12-08): one bubble of the agent's
 * in every state, its sentence and states from the shared library (`changeSentence`, `changeState`, `addedWords`,
 * tested in packages/client), in the message card's frame, with the request's button in the agent's tone.
 */

const src = (f: string) => readFileSync(join(import.meta.dir, "../../src/features", f), "utf8");
const between = (text: string, from: string, to: string) => text.slice(text.indexOf(from), text.indexOf(to));
const card = src("agents/InstructionProposalCard.tsx");
const bubble = between(card, "function ChangeBubble(", "export function ChangeEnd(");

describe("a change in a conversation", () => {
  test("every state is the bubble: no request card, no title, face or icon in the chat", () => {
    const chat = between(card, "export function InstructionProposalCard(", "const hasText");
    expect(chat).toContain("return rows.length > 0 ? <ChangeInChat rows={rows} /> : null;");
    expect(chat).not.toContain("ProposalRowsCard");
    for (const gone of ["<AskCard", "<Face", "<LineIcon", "<IconTile", "proposalTitle("])
      expect([gone, bubble.includes(gone)]).toEqual([gone, false]);
    // Settled rows in one bubble, the viewer's question in its own.
    expect(card).toContain("{rest.length > 0 ? <ChangeBubble rows={rest} /> : null}");
    expect(card).toContain("{ask.length > 0 ? <ChangeBubble rows={ask} /> : null}");
  });

  test("its words come from the shared library, said in the agent's voice", () => {
    expect(bubble).toContain(
      'changeSentence(t, i18n.language, rows, agentName, asking ? "ask" : made ? "made" : "proposed")',
    );
    expect(bubble).toContain("const states = rows.map(changeState);");
    expect(bubble).toContain("const words = addedWords(texts[0]?.lines);");
    // What changes in two lines at most; a removal struck through.
    expect(bubble).toContain(
      '<Text variant="footnote" tone="muted" numberOfLines={2} style={words.gone ? styles.struck : undefined}>',
    );
    expect(card).toContain('t("proposals.line.leftOut", { why: lowerFirst(why, p.reviewLocale ?? locale) })');
  });

  test("in the message card's frame, so the bubbles' own corners", () => {
    expect(bubble).toContain("const card = useMessageCardFrame();");
    expect(bubble).toContain("<View style={[styles.bubble, card.style]}>");
    expect(card).not.toContain("borderTopLeftRadius");
  });

  test("a question's one button is a request's, in the asking agent's tone; Undo and See the change are its words", () => {
    expect(bubble).toContain("const tint = useAskTint(proposerOf(rows[0] as Proposal));");
    const at = bubble.indexOf("<Button");
    const button = bubble.slice(at, bubble.indexOf("/>", at));
    expect(button).toContain('size="ask"');
    expect(button).toContain("tint={tint}");
    expect(button).toContain('label={t(deleting ? "rightHand.remove.deleteNow" : "proposals.makeChange")}');
    expect(bubble).toContain('<RowAction label={t("ask.seeChange")} onPress={() => setOpen(!open)} />');
    expect(bubble).toContain("onPress={() => undoThese(undoable.map((p) => p.id))}");
    // A line per agent only when they ended apart, or each changes a setting of its own.
    expect(bubble).toContain(
      "const each = rows.length > 1 && (said.some((w) => w !== said[0]) || (settings.length > 0 && !deleting));",
    );
  });
});
