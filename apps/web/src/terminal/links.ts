import type { ILink, ILinkProvider, Terminal } from "@xterm/xterm";

/** An https address in a shell's output, up to a space or a quote; a sentence's last mark is not part of it. */
const ADDRESS = /https:\/\/[^\s"'<>`]+/g;
const TRAILING = /[.,;:!?)\]}]+$/;

/**
 * A shell's https addresses as links (the page a program prints for its sign-in, ADR 0280): each read over the rows a
 * long line wrapped onto, so the whole address opens from any of them. `open` is the page's way to open one: a new tab
 * on the web, the phone's browser from its terminal page.
 */
export function addressLinks(shell: Pick<Terminal, "buffer" | "cols">, open: (url: string) => void): ILinkProvider {
  return {
    provideLinks(row, callback) {
      const buffer = shell.buffer.active;
      let first = row - 1;
      while (first > 0 && buffer.getLine(first)?.isWrapped) first--;
      let last = first;
      while (buffer.getLine(last + 1)?.isWrapped) last++;
      const cols = shell.cols;
      // Each row as its full width, so a place in the text is a cell: the addresses are plain ASCII.
      let text = "";
      for (let y = first; y <= last; y++) text += (buffer.getLine(y)?.translateToString(false) ?? "").padEnd(cols);
      const cell = (at: number) => ({ x: (at % cols) + 1, y: first + Math.floor(at / cols) + 1 });
      const links: ILink[] = [];
      for (const found of text.matchAll(ADDRESS)) {
        const address = found[0].replace(TRAILING, "");
        const start = cell(found.index);
        const end = cell(found.index + address.length - 1);
        if (address.length <= "https://".length || row < start.y || row > end.y) continue;
        links.push({ range: { start, end }, text: address, activate: (_event, url) => open(url) });
      }
      callback(links.length > 0 ? links : undefined);
    },
  };
}
