import { expect, it } from "vite-plus/test";
import { keyAction, modelAbility } from "../src/renderer/rules/model-settings.ts";

const server = { address: "http://127.0.0.1:8080/v1", api: "openai", contextTokens: 4096 } as const;
const saved = {
  server,
  hasKey: true,
  checked: [],
  models: [],
  destination: "Nothing leaves this Mac",
};

it("keeps a credential only for the same normalized endpoint and API", () => {
  expect(
    keyAction(
      saved,
      { ...server, address: "http://localhost:8080", contextTokens: 8192 },
      false,
      "",
    )._tag,
  ).toBe("Keep");
  for (const draft of [
    { ...server, address: "http://localhost:8081" },
    { ...server, address: "http://localhost:8080/other" },
    { ...server, address: "https://models.example" },
    { ...server, api: "anthropic" as const },
  ]) {
    expect(keyAction(saved, draft, false, "")._tag).toBe("Remove");
  }
  expect(keyAction(saved, server, true, "")._tag).toBe("Remove");
  expect(keyAction(saved, server, false, "replacement")._tag).toBe("Set");
});

it("distinguishes describing pictures from editing with the timeline", () => {
  const model = "example";
  expect(modelAbility({ model, pictures: true, tools: true })).toBe("both");
  expect(modelAbility({ model, pictures: true, tools: false })).toBe("describe");
  expect(modelAbility({ model, pictures: false, tools: true })).toBe("edit");
  expect(modelAbility({ model, pictures: false, tools: false })).toBe("neither");
});
