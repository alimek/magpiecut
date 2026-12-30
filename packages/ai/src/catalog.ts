import { Tool, macOSVoice } from "@magpiecut/core";
import type {
  ToolId,
  ToolOption,
  ToolRole,
  UseTerms,
  VoiceCost,
  VoiceSource,
} from "@magpiecut/core";
import { Schema } from "effect";
import type { AiTool, ToolInfo } from "./tool.ts";
import {
  antigravityAccount,
  antigravityOptions,
  askAntigravity,
  makePictureWithAntigravity,
} from "./tools/antigravity.ts";
import { askClaude, claudeAccount, claudeOptions } from "./tools/claude.ts";
import {
  askCodex,
  codexAccount,
  codexFeatures,
  codexOptions,
  makePictureWithCodex,
} from "./tools/codex.ts";
import { elevenSound, elevenSpeech, elevenVoices } from "./tools/elevenlabs.ts";

import { miniMaxSpeech, miniMaxVoices } from "./tools/minimax.ts";

export type KnownTool = {
  readonly id: ToolId;
  readonly command: string;
  readonly name: string;
  readonly installUrl: string;
  readonly testedVersion?: string;
  readonly roles: ReadonlyArray<ToolRole>;
  readonly cost: VoiceCost;
  readonly mayIncludeQuota?: boolean;
  readonly copies: ToolOption["copies"];
  readonly use?: UseTerms;
  readonly voices?: ToolOption["voices"];
  readonly reference?: boolean;
  readonly transparency?: boolean;
  readonly expects?: ReadonlyArray<{
    readonly args: ReadonlyArray<string>;
    readonly words: ReadonlyArray<string>;
  }>;
  readonly status?: {
    readonly args: ReadonlyArray<string>;
    readonly read: (
      output: string,
    ) => "subscription" | "perUse" | "unknown" | "signedOut" | "limitReached";
  };
  readonly ask?: (command: string) => AiTool["ask"];
  readonly makePicture?: (command: string, timeoutMs: number) => AiTool["makePicture"];
  readonly speech?: (command: string) => VoiceSource;
  readonly sound?: typeof elevenSound;
  /** Documented commands stay off until a real file and the billing and use terms are checked. */
  readonly unverified?: boolean;
};

export const codexTerms: UseTerms = {
  allows: "anything",
  termsUrl: "https://openai.com/policies/eu-terms-of-use/",
};
const subscription = { _tag: "Subscription" } as const;
const perUse = { _tag: "PerUse" } as const;
const free = { _tag: "Free" } as const;
const pictures = { reference: true, transparency: true };

// Order is the preference among eligible tools. Never try the next entry during a job.
export const knownTools: ReadonlyArray<KnownTool> = [
  {
    id: "claude",
    name: "Claude Code",
    command: "claude",
    testedVersion: "2.1.358",
    installUrl: "https://code.claude.com/docs/en/setup",
    roles: ["describe", "plan"],
    copies: "noSession",
    cost: subscription,
    use: { allows: "anything", termsUrl: "https://www.anthropic.com/legal/consumer-terms" },
    expects: [{ args: ["--help"], words: [...claudeOptions, "--model"] }],
    status: { args: ["auth", "status", "--json"], read: claudeAccount },
    ask: askClaude,
  },
  {
    id: "codex",
    name: "Codex",
    command: "codex",
    testedVersion: "0.180.0",
    installUrl: "https://developers.openai.com/codex/cli/",
    roles: ["describe", "plan", "pictures"],
    copies: "images",
    cost: subscription,
    use: codexTerms,
    expects: [
      { args: ["exec", "--help"], words: [...codexOptions, "--model"] },
      { args: ["features", "list"], words: codexFeatures },
    ],
    status: { args: ["login", "status"], read: codexAccount },
    ask: askCodex,
    makePicture: makePictureWithCodex,
    ...pictures,
  },
  {
    id: "antigravity",
    name: "Antigravity",
    command: "agy",
    testedVersion: "1.6.4",
    installUrl: "https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli",
    roles: ["describe", "plan", "pictures"],
    copies: "conversationsAndImages",
    cost: subscription,
    use: { allows: "anything", termsUrl: "https://antigravity.google/terms" },
    expects: [{ args: ["--help"], words: [...antigravityOptions, "--model", "usage", "models"] }],
    status: { args: ["usage", "--json"], read: antigravityAccount },
    ask: askAntigravity,
    makePicture: makePictureWithAntigravity,
    ...pictures,
  },
  {
    id: "macos",
    name: "macOS",
    command: "magpie-audio",
    installUrl: "https://support.apple.com/guide/mac-help/mchlp2290/mac",
    roles: ["speech"],
    cost: free,
    copies: "local",
    use: macOSVoice.use,
  },
  {
    id: "piper",
    name: "Piper",
    command: "piper",
    installUrl: "https://github.com/OHF-Voice/piper1-gpl",
    roles: ["speech"],
    cost: free,
    copies: "local",
    unverified: true,
  },
  {
    id: "minimax",
    mayIncludeQuota: true,
    name: "MiniMax",
    command: "mmx",
    installUrl: "https://github.com/MiniMax-AI/cli",
    roles: ["speech", "pictures", "video"],
    cost: perUse,
    copies: "provider",
    unverified: true,
    reference: true,
    voices: miniMaxVoices,
    speech: miniMaxSpeech,
  },
  {
    id: "elevenlabs",
    mayIncludeQuota: true,
    name: "ElevenLabs",
    command: "elevenlabs",
    installUrl: "https://github.com/elevenlabs/cli",
    roles: ["speech", "effects", "pictures", "video"],
    cost: perUse,
    copies: "provider",
    unverified: true,
    ...pictures,
    voices: elevenVoices,
    speech: elevenSpeech,
    sound: elevenSound,
  },
  {
    id: "openai",
    name: "OpenAI API",
    command: "openai",
    installUrl: "https://developers.openai.com/api/docs/libraries/openai-cli",
    roles: ["speech", "pictures"],
    cost: perUse,
    copies: "provider",
    unverified: true,
    reference: true,
  },
  {
    id: "runway",
    name: "Runway",
    command: "runway",
    installUrl: "https://docs.dev.runwayml.com/guides/quickstart/",
    roles: ["pictures", "video"],
    cost: perUse,
    copies: "provider",
    unverified: true,
  },
];

export const toolGuides = knownTools.flatMap(({ id, name, command, installUrl }) =>
  Schema.is(Tool)(id) ? [{ id, name, command, installUrl }] : [],
);

const allowedGuideUrls = new Map<ToolId, string>(
  knownTools.flatMap((known) => (known.unverified ? [] : [[known.id, known.installUrl] as const])),
);

/** Official installation guide URL for a verified tool, from the fixed catalog allow-list. */
export function toolGuideUrl(id: ToolId | "lyria"): string | undefined {
  if (id === "lyria") {
    return "https://aistudio.google.com/apikey";
  }
  return allowedGuideUrls.get(id);
}

export function toolOptions(
  role: ToolRole,
  installed: ReadonlyArray<ToolInfo>,
): ReadonlyArray<ToolOption> {
  return knownTools.flatMap<ToolOption>((known) => {
    if (!known.roles.includes(role)) {
      return [];
    }
    const found = installed.find((item) => item.id === known.id);
    const voices = found?.voices ?? known.voices;
    const { id, name, copies, testedVersion, use } = known;
    const unsupported =
      found &&
      ((role === "pictures" && !found.canMakePictures) ||
        (role === "describe" && !found.canLookAtPictures) ||
        ((role === "describe" || role === "plan") && !found.canAnswerAsJson));
    return {
      id,
      name,
      copies,
      ...(found?.models && (role === "plan" || role === "describe") && { models: found.models }),
      command: known.command,
      installUrl: known.installUrl,
      verified: !known.unverified,
      version: found?.version ?? null,
      ...(testedVersion && { testedVersion }),
      ...(use && { use }),
      cost: found?.cost ?? known.cost,
      mayIncludeQuota: !!known.mayIncludeQuota,
      account: found?.account ?? (known.cost._tag === "Free" ? "local" : "unknown"),
      blocked: !found ? "missing" : (found.blocked ?? (unsupported ? "incompatible" : null)),
      ...(role === "pictures" && {
        reference: !!known.reference,
        transparency: !!known.transparency,
      }),
      ...(role === "speech" &&
        voices && { voices, languages: [...new Set(voices.map((voice) => voice.language))] }),
    };
  });
}
