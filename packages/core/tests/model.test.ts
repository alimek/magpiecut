import { expect, it } from "vite-plus/test";
import { modelAddress } from "../src/model.ts";
import { selectTool } from "../src/tools.ts";
import type { ToolOption } from "../src/tools.ts";

it("keeps local model traffic on loopback and distinguishes the local network", () => {
  expect(modelAddress("http://localhost:9000")).toEqual({
    address: "http://127.0.0.1:9000/v1",
    local: true,
    destination: "Nothing leaves this Mac",
  });
  expect(modelAddress("http://[::1]:8000/v1/")?.local).toBe(true);
  for (const address of [
    "http://10.2.3.4",
    "http://172.31.0.4",
    "http://192.168.10.1",
    "http://[fd00::1]",
    "https://models.example/api",
  ]) {
    expect(modelAddress(address)?.local).toBe(false);
  }
  for (const address of [
    "http://models.example",
    "http://172.32.0.4",
    "http://127.0.0.1.example",
    "http://localhost@models.example",
    "https://key@models.example",
    "file:///tmp/server",
    "https://models.example/?key=test",
    "https://models.example/#secret",
  ]) {
    expect(modelAddress(address)).toBeUndefined();
  }
});

it("never falls back to a configured endpoint without an explicit choice", () => {
  const option: ToolOption = {
    id: "own",
    name: "Test",
    verified: true,
    version: null,
    command: "",
    installUrl: "",
    account: "local",
    cost: { _tag: "Free" },
    mayIncludeQuota: false,
    copies: "local",
    blocked: null,
  };
  expect(selectTool([option], "automatic")).toBeNull();
  expect(selectTool([option], "own")).toBe("own");
  expect(selectTool([{ ...option, blocked: "incompatible" }], "own")).toBeNull();
  expect(selectTool([{ ...option, account: "unknown", cost: { _tag: "PerUse" } }], "own")).toBe(
    "own",
  );
});
