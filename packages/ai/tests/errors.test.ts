import { expect, it } from "@effect/vitest";
import { toolFailureReason } from "../src/errors.ts";

it("treats a non-renewable Claude session as signed out even when auth status says logged in", () => {
  for (const message of [
    "Failed to authenticate: OAuth session expired and could not be refreshed",
    "this login reached its time limit and cannot be renewed. Run claude auth login to sign in again",
  ]) {
    expect(toolFailureReason(message)).toBe("signedOut");
  }
  expect(toolFailureReason("Request reached its time limit")).toBeUndefined();
});
