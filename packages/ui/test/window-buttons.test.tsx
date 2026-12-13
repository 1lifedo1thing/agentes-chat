import { afterEach, describe, expect, test } from "bun:test";
import { setupDom } from "../testing/dom";

setupDom();

import { cleanup, fireEvent, render } from "@testing-library/react";
import { WindowButtons, type WindowButtonsProps } from "../src/components/WindowButtons";
import { icons } from "../src/icons/Icon";

afterEach(cleanup);

const words = { minimize: "Minimizar", maximize: "Maximizar", restore: "Restaurar", close: "Fechar" };

function setup(over: Partial<WindowButtonsProps> = {}) {
  const calls: string[] = [];
  const view = render(
    <WindowButtons
      words={words}
      onMinimize={() => calls.push("minimize")}
      onMaximize={() => calls.push("maximize")}
      onClose={() => calls.push("close")}
      {...over}
    />,
  );
  const buttons = [...view.container.querySelectorAll<HTMLButtonElement>("button")];
  return { ...view, calls, buttons };
}

/** The mark a button draws, by the shapes of the kit's icon it renders. */
const markOf = (button: HTMLButtonElement) => {
  const drawn = [...(button.querySelector("svg")?.children ?? [])].map((el) => el.outerHTML);
  return Object.entries(icons).find(
    ([name, shapes]) =>
      name.startsWith("window") &&
      shapes.length === drawn.length &&
      shapes.every(([tag], i) => drawn[i]?.startsWith(`<${tag}`)) &&
      shapes.every(([, attrs], i) => Object.values(attrs).every((v) => drawn[i]?.includes(`"${v}"`))),
  )?.[0];
};

describe("the window's buttons the app draws itself", () => {
  test("minimize, maximize and close, in Windows' order, each named in the person's words", () => {
    const { buttons } = setup();
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Minimizar", "Maximizar", "Fechar"]);
    expect(buttons.map((b) => b.title)).toEqual(["Minimizar", "Maximizar", "Fechar"]);
    expect(buttons.map(markOf)).toEqual(["windowMinimize", "windowMaximize", "windowClose"]);
  });

  test("a maximized window's middle button puts it back, with the two squares", () => {
    const { buttons } = setup({ maximized: true });
    expect(buttons[1]?.getAttribute("aria-label")).toBe("Restaurar");
    expect(buttons[1] && markOf(buttons[1])).toBe("windowRestore");
  });

  test("each one asks for its own action", () => {
    const { buttons, calls } = setup({ maximized: true });
    for (const button of buttons) fireEvent.click(button);
    expect(calls).toEqual(["minimize", "maximize", "close"]);
  });

  test("they stay out of the keyboard's order and a press keeps the focus where it was", () => {
    const { buttons } = setup();
    expect(buttons.map((b) => b.tabIndex)).toEqual([-1, -1, -1]);
    for (const button of buttons) expect(fireEvent.mouseDown(button)).toBe(false);
  });

  test("another window in front rests the marks", () => {
    expect(setup().container.querySelector(".ac-winbtns--inactive")).toBeNull();
    cleanup();
    expect(setup({ inactive: true }).container.querySelector(".ac-winbtns--inactive")).not.toBeNull();
  });
});
