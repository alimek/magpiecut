import { randomUUID } from "node:crypto";
import { checkModel, listModels, modelAsk, modelChat, ToolFailed } from "@magpiecut/ai";
import type { AiTool } from "@magpiecut/ai";
import { modelAddress } from "@magpiecut/core";
import type { ModelServer, ToolOption, ToolRole } from "@magpiecut/core";
import { Effect } from "effect";
import type { Consent, Preferences, Store } from "./storage";
import type { modelKeys } from "./model-key";

type Saved = NonNullable<Preferences["own"]>;
function status(own: Preferences["own"]) {
  const endpoint = own && modelAddress(own.server.address);
  return own && endpoint
    ? {
        server: own.server,
        models: own.models,
        checked: own.checked,
        hasKey: !!own.keyId,
        destination: endpoint.destination,
      }
    : null;
}

export function serverOption(role: ToolRole, own: Preferences["own"]): Array<ToolOption> {
  if (!own || (role !== "describe" && role !== "plan")) {
    return [];
  }
  const endpoint = modelAddress(own.server.address);
  if (!endpoint) {
    return [];
  }
  const models = own.checked.flatMap((check) =>
    (role === "describe" ? check.pictures : check.tools) ? [check.model] : [],
  );
  return [
    {
      id: "own",
      name: endpoint.destination,
      version: null,
      models,
      command: "",
      installUrl: "",
      account: endpoint.local ? "local" : "unknown",
      cost: endpoint.local ? { _tag: "Free" } : { _tag: "PerUse" },
      copies: endpoint.local ? "local" : "provider",
      verified: true,
      mayIncludeQuota: false,
      blocked: models.length ? null : "incompatible",
    },
  ];
}

function approved(prefs: Preferences) {
  const endpoint = prefs.own && modelAddress(prefs.own.server.address);
  return (
    endpoint &&
    (endpoint.local ||
      prefs.consents?.some(
        (entry) =>
          entry.tool === "own" && entry.role === "models" && entry.destination === endpoint.address,
      ))
  );
}

export function modelServers(
  store: Store,
  keys: typeof modelKeys,
  ask: (consent: Consent) => Effect.Effect<boolean, "StorageFailed">,
) {
  const get = store.preferences.pipe(Effect.map((p) => status(p.own)));
  const configure = Effect.fnUntraced(function* (input: ModelServer | null, useKey: boolean) {
    const prefs = yield* store.preferences;
    const { own: old, ...rest } = prefs;
    const next = {
      ...rest,
      consents: (prefs.consents ?? []).filter((c) => c.tool !== "own"),
      ...(prefs.describe === "own" && { describe: null }),
      ...(prefs.plan === "own" && { plan: null }),
    };
    if (next.planModel?.tool === "own") {
      delete next.planModel;
    }
    if (next.describeModel?.tool === "own") {
      delete next.describeModel;
    }
    let own: Saved | undefined;
    if (input) {
      const endpoint = modelAddress(input.address);
      if (!endpoint) {
        return yield* Effect.fail("InvalidRequest" as const);
      }
      const server = { ...input, address: endpoint.address };
      if (
        !endpoint.local &&
        !(yield* ask({ role: "models", tool: "own", destination: endpoint.address }))
      ) {
        return yield* Effect.fail("ConsentRequired" as const);
      }
      if (!endpoint.local) {
        next.consents.push({ role: "models", tool: "own", destination: endpoint.address });
      }
      const keyId = useKey ? randomUUID() : undefined;
      if (keyId) {
        yield* keys.save(server, keyId);
      }
      own = { server, models: [], checked: [], ...(keyId && { keyId }) };
    }
    yield* store
      .savePreferences({ ...next, ...(own && { own }) })
      .pipe(
        Effect.onError(() =>
          own?.keyId ? keys.remove(own.server, own.keyId).pipe(Effect.ignore) : Effect.void,
        ),
      );
    if (old?.keyId) {
      yield* keys.remove(old.server, old.keyId);
    }
    return status(own);
  });
  const connect = Effect.fnUntraced(function* (own: Saved) {
    const key = own.keyId ? yield* keys.load(own.server, own.keyId) : undefined;
    return { server: own.server, ...(key && { key }) };
  });
  const list = Effect.gen(function* () {
    const prefs = yield* store.preferences;
    if (!prefs.own) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!approved(prefs)) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    const models = yield* listModels(yield* connect(prefs.own));
    yield* store.savePreferences({ ...prefs, own: { ...prefs.own, models } });
    return models;
  });
  const check = Effect.fnUntraced(function* (model: string) {
    const prefs = yield* store.preferences;
    if (!prefs.own) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!approved(prefs)) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    const cached = prefs.own.checked.find((c) => c.model === model);
    // A busy server can fail one test. Only a full pass is final, so the user can check again.
    if (cached?.pictures && cached.tools) {
      return cached;
    }
    const result = yield* checkModel(yield* connect(prefs.own), model);
    yield* store.savePreferences({
      ...prefs,
      own: {
        ...prefs.own,
        checked: [...prefs.own.checked.filter((c) => c.model !== model), result],
      },
    });
    return result;
  });
  function tools(own: Preferences["own"]): Array<AiTool> {
    const endpoint = own && modelAddress(own.server.address);
    if (!own || !endpoint) {
      return [];
    }
    const failed = new ToolFailed({ tool: "own", message: "Cannot use this model." });
    const connection = connect(own).pipe(Effect.mapError(() => failed));
    return [
      {
        contextTokens: own.server.contextTokens,
        info: {
          id: "own",
          version: own.server.api,
          name: endpoint.destination,
          models: own.models,
          account: endpoint.local ? "local" : "unknown",
          cost: endpoint.local ? { _tag: "Free" } : { _tag: "PerUse" },
          blocked: null,
          canAnswerAsJson: own.checked.some((c) => c.tools),
          canLookAtPictures: own.checked.some((c) => c.pictures),
          canMakePictures: false,
        },
        chat: (session) =>
          connection.pipe(Effect.flatMap((client) => modelChat(client, own.checked)(session))),
        ask: (request) =>
          connection.pipe(Effect.flatMap((client) => modelAsk(client, own.checked)(request))),
        makePicture: () => Effect.fail(failed),
      },
    ];
  }
  return { get, configure, list, check, tools };
}
