import { describe, expect, it } from "vite-plus/test";
import { messageToSend } from "../src/rules/message.ts";

const ready = { composing: false, working: false, disabled: false };

describe("sending a message", () => {
  it("keeps line breaks and ignores blank drafts", () => {
    expect(messageToSend("  Łódź\n日本語  ", ready)).toBe("Łódź\n日本語");
    expect(messageToSend("  \n ", ready)).toBeNull();
  });
  it("never sends a partial composition or a draft while sending is unavailable", () => {
    expect(messageToSend("にほ", { ...ready, composing: true })).toBeNull();
    expect(messageToSend("Next", { ...ready, working: true })).toBeNull();
    expect(messageToSend("Next", { ...ready, disabled: true })).toBeNull();
  });
});
