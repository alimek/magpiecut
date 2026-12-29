import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Effect, Schema as S } from "effect";
import type { CliTool } from "@magpiecut/core";
import { modelArgs } from "../model-args.ts";
import { ToolFailed } from "../errors.ts";
import { runProcess } from "../process.ts";
import { failure, temporaryFolder } from "../tools/shared.ts";
import { definitions } from "./turn.ts";
import type { ChatDriver, Session } from "./turn.ts";
import { linkSignIn } from "./sign-in.ts";
import { mcpServer } from "./mcp.ts";

const event = S.decodeUnknownOption(
  S.fromJsonString(
    S.Union([
      S.Struct({
        type: S.Literal("stream_event"),
        event: S.Struct({ delta: S.Struct({ type: S.Literal("text_delta"), text: S.String }) }),
      }),
      S.Struct({ type: S.Literal("result"), is_error: S.Boolean, result: S.optionalKey(S.String) }),
      S.Struct({
        type: S.Literal("item.completed"),
        item: S.Struct({ type: S.Literal("agent_message"), text: S.String }),
      }),
      S.Struct({ type: S.Literal("error"), message: S.String }),
      S.Struct({ type: S.Literal("turn.failed"), error: S.Struct({ message: S.String }) }),
      S.Struct({ type: S.Literal("turn.completed") }),
      S.Struct({
        event: S.Literal("step_update"),
        step_update: S.Struct({ step_type: S.Literal("agent_response"), text_delta: S.String }),
      }),
      S.Struct({
        event: S.Literal("result"),
        result: S.Struct({
          status: S.String,
          error: S.optionalKey(S.String),
          response: S.optionalKey(S.String),
        }),
      }),
    ]),
  ),
);
type Relay = { command: string; args: Array<string> };
const names = definitions.map((tool) => tool.name);
async function invocation(
  tool: CliTool,
  folder: string,
  server: Relay,
  { system, prompt, model, thinking }: Session,
) {
  const choice = modelArgs(tool, model, thinking);
  const home = join(folder, "home");
  const cwd = join(folder, "work");
  await mkdir(cwd);
  switch (tool) {
    case "claude":
      return {
        cwd,
        stdin: prompt,
        args: [
          "--print",
          "--restricted",
          "--tools",
          "",
          "--strict-mcp-config",
          "--mcp-config",
          JSON.stringify({ mcpServers: { magpiecut: server } }),
          "--allowedTools",
          ...names.map((name) => "mcp__magpiecut__" + name),
          "--disable-slash-commands",
          "--no-chrome",
          "--no-session-persistence",
          "--permission-mode",
          "dontAsk",
          "--system-prompt",
          system,
          "--output-format",
          "stream-json",
          "--verbose",
          "--include-partial-messages",
          ...choice,
        ],
      };
    case "codex": {
      // Isolate skills, memories and AGENTS.md as well as config.toml. Link only the CLI sign-in.
      const location = join(home, ".codex");
      const saveSignIn = await linkSignIn(
        join(process.env["CODEX_HOME"] ?? join(homedir(), ".codex"), "auth.json"),
        join(location, "auth.json"),
      );
      const disabled = [
        "apps",
        "browser_use",
        "computer_use",
        "hooks",
        "in_app_browser",
        "plugins",
        "shell_tool",
        "unified_exec",
        "view_image",
        "image_generation",
        "code_mode",
        "multi_agent_v2",
        "memories",
      ];
      return {
        cwd,
        home,
        saveSignIn,
        stdin: prompt,
        args: [
          "exec",
          "--ephemeral",
          "--ignore-user-config",
          "--ignore-rules",
          "--skip-git-repo-check",
          "--no-subagents",
          "--no-read-memories",
          "--web-search",
          "disabled",
          "--strict-config",
          ...disabled.flatMap((feature) => ["--disable", feature]),
          ...[
            'approval_policy="never"',
            'default_permissions="film"',
            'permissions.film.filesystem={":root"="none",":project_roots"="read"}',
            "permissions.film.network.enabled=false",
            "project_doc_max_bytes=0",
            "developer_instructions=" + JSON.stringify(system),
            "mcp_servers.magpiecut.command=" + JSON.stringify(server.command),
            "mcp_servers.magpiecut.args=" + JSON.stringify(server.args),
            "mcp_servers.magpiecut.required=true",
            'mcp_servers.magpiecut.default_tools_approval_mode="auto"',
          ].flatMap((config) => ["--config", config]),
          ...choice,
          "--json",
          "-",
        ],
      };
    }
    case "antigravity": {
      // inheritMcp includes global servers. Give this turn an empty profile apart from sign-in.
      const auth = ".gemini/antigravity-cli/antigravity-oauth-token";
      const agents = join(cwd, ".agents");
      const saveSignIn = await linkSignIn(join(homedir(), auth), join(home, auth));
      await mkdir(join(agents, "agents"), { recursive: true });
      await writeFile(
        join(agents, "agents/magpiecut.md"),
        `---
name: magpiecut
description: Film editor
tools: [finish]
mainAgent: true
excludeDefaultComponents: true
inheritMcp: true
---
${system}
`,
      );
      const tools = Object.fromEntries(names.map((name) => [name, { eager: true }]));
      await writeFile(
        join(agents, "mcp_config.json"),
        JSON.stringify({ mcpServers: { magpiecut: { ...server, tools } } }),
      );
      const settings = {
        agentMode: "",
        allowNonWorkspaceAccess: false,
        enableTerminalSandbox: true,
        sharedServer: "off",
        toolPermission: "request-review",
        permissions: {
          allow: ["mcp(magpiecut/*)"],
          deny: ["read_file(*)", "write_file(*)", "command(*)", "read_url(*)", "execute_url(*)"],
        },
      };
      return {
        cwd,
        home,
        saveSignIn,
        stdin: JSON.stringify({ event: "user", message: { content: prompt } }) + "\n",
        args: [
          "--agent",
          "magpiecut",
          "--settings",
          JSON.stringify(settings),
          "--sandbox",
          "--no-server",
          "--disable-slash-commands",
          "--input-format",
          "stream-json",
          "--output-format",
          "stream-json",
          ...choice,
        ],
      };
    }
  }
}

export const cliChat = (tool: CliTool, command: string): ChatDriver =>
  Effect.fnUntraced(function* (session) {
    const folder = yield* temporaryFolder(tool);
    const server = yield* mcpServer(tool, session);
    const { saveSignIn, ...options } = yield* Effect.tryPromise({
      try: () => invocation(tool, folder, server, session),
      catch: () => new ToolFailed({ tool, message: "Could not prepare the editor." }),
    });
    let reason: string | undefined;
    let success = false;
    let streamed = false;
    const result = yield* runProcess({
      ...options,
      tool,
      command,
      timeoutMs: 600_000,
      onLine: (line) => {
        const parsed = event(line);
        if (parsed._tag === "None") {
          return;
        }
        const value = parsed.value;
        if ("type" in value) {
          switch (value.type) {
            case "result":
              success = !value.is_error;
              if (!success) {
                reason = value.result;
              } else if (!streamed && value.result) {
                session.text(value.result);
              }
              break;
            case "stream_event":
              streamed = true;
              session.text(value.event.delta.text);
              break;
            case "item.completed":
              session.text((streamed ? "\n" : "") + value.item.text);
              streamed = true;
              break;
            case "error":
              reason = value.message;
              break;
            case "turn.failed":
              success = false;
              reason = value.error.message;
              break;
            case "turn.completed":
              success = true;
              break;
          }
        } else if (value.event === "step_update") {
          streamed = true;
          session.text(value.step_update.text_delta);
        } else {
          success = value.result.status === "SUCCESS";
          if (!success) {
            reason = value.result.error || value.result.response;
          } else if (!streamed && value.result.response) {
            session.text(value.result.response);
          }
        }
      },
    }).pipe(
      Effect.onExit(() =>
        saveSignIn
          ? Effect.tryPromise({
              try: saveSignIn,
              catch: () =>
                new ToolFailed({ tool, message: "Could not save the refreshed sign-in." }),
            })
          : Effect.void,
      ),
    );
    if (!success || result.exitCode !== 0) {
      return yield* failure(tool, result, reason);
    }
  }, Effect.scoped);
