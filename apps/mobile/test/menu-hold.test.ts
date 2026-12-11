import { afterEach, beforeEach, expect, jest, mock, test } from "bun:test";
import { menuHold } from "../src/ui/menu-hold";

const touch = (pageX = 10, pageY = 10, count = 1) => ({ nativeEvent: { pageX, pageY, touches: Array(count) } });

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

test("a resting finger prepares the menu once before the native hold opens it", () => {
  const prepare = mock(() => {});
  const hold = menuHold(prepare);
  hold.onTouchStart(touch());
  jest.advanceTimersByTime(60);
  expect(prepare).not.toHaveBeenCalled();
  hold.onTouchMove(touch(13, 8));
  jest.advanceTimersByTime(100);
  expect(prepare).toHaveBeenCalledTimes(1);
  hold.onTouchEnd();
  jest.advanceTimersByTime(500);
  expect(prepare).toHaveBeenCalledTimes(1);
});

test("a tap, scroll, horizontal pull, second finger or cancellation never builds a menu", () => {
  const prepare = mock(() => {});
  const hold = menuHold(prepare);
  for (const interrupt of [
    hold.onTouchEnd,
    () => hold.onTouchMove(touch(10, 20)),
    () => hold.onTouchMove(touch(30)),
    () => hold.onTouchStart(touch(12, 11, 2)),
    hold.onTouchCancel,
  ]) {
    hold.onTouchStart(touch());
    jest.advanceTimersByTime(25);
    interrupt();
    jest.advanceTimersByTime(500);
  }
  expect(prepare).not.toHaveBeenCalled();
});
