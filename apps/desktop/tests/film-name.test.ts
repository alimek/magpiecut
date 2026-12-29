import { expect, it } from "vite-plus/test";
import { filmName } from "../src/main/chat.ts";

it("starts the automatic name with whole words from the request", () => {
  expect(filmName("  A day\n  outside  ")).toBe("A day outside");
  expect(filmName("Make a short film of the red kite flying across the sky")).toBe(
    "Make a short film of the red kite flying across",
  );
  expect(filmName("☀️".repeat(55))).toBe("☀️".repeat(48));
});
