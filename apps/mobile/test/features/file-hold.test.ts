import { expect, test } from "bun:test";
import { fileHoldKeys } from "../../src/features/files/logic";

/*
 * Holding a file in a message offers the file's actions, not the message's: open it first, send a copy, Photos only for
 * a picture or a video, sharing and the Drive only for what lives in the Drive.
 */
test("holding a file offers open, a copy, Photos for a picture or a video, and sharing and the Drive", () => {
  expect(fileHoldKeys("pdf", true)).toEqual(["open", "copy", "share", "drive"]);
  expect(fileHoldKeys("image", true)).toEqual(["open", "copy", "photos", "share", "drive"]);
  expect(fileHoldKeys("video", true)).toEqual(["open", "copy", "photos", "share", "drive"]);
  // What lives in its conversation, not in the Drive (ADR 0113): nothing to share or find there.
  expect(fileHoldKeys("other", false)).toEqual(["open", "copy"]);
});

test("before its details come, holding a file offers only to open it", () => {
  expect(fileHoldKeys(null, true)).toEqual(["open"]);
});
