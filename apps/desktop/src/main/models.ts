import { randomUUID } from "node:crypto";
import { checkModel, listModels, modelAsk, modelChat, ToolFailed } from "@magpiecut/ai";
import type { AiTool } from "@magpiecut/ai";
import { modelAddress, sameModelServer } from "@magpiecut/core";
import type { ModelKeyAction, ModelServer, ToolOption, ToolRole } from "@magpiecut/core";
import { Effect, Fiber, Schema } from "effect";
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
    (role === "describe" ? check.pictures : check.tools)
      ? [{ id: check.model, name: check.model, thinking: [] }]
      : [],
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
  const configure = Effect.fnUntraced(function* (input: ModelServer | null, key: ModelKeyAction) {
    const prefs = yield* store.preferences;
    const { own: old, ...next } = prefs;
    const same = input && sameModelServer(old?.server, input);
    if (!same) {
      next.consents = (prefs.consents ?? []).filter((c) => c.tool !== "own");
      if (next.plan === "own") {
        next.plan = null;
      }
      if (next.describe === "own") {
        next.describe = null;
      }
      if (next.planModel?.tool === "own") {
        delete next.planModel;
      }
      if (next.describeModel?.tool === "own") {
        delete next.describeModel;
      }
    }
    let own: Saved | undefined;
    if (input) {
      const endpoint = modelAddress(input.address);
      if (!endpoint) {
        return yield* Effect.fail("WrongAddress" as const);
      }
      const server = { ...input, address: endpoint.address };
      if (!endpoint.local && !(same && approved(prefs))) {
        const grant = { role: "models", tool: "own", destination: endpoint.address } as const;
        if (!(yield* ask(grant))) {
          return yield* Effect.fail("ConsentRequired" as const);
        }
        next.consents = [...(next.consents ?? []), grant];
      }
      let keyId = same && key._tag === "Keep" ? old?.keyId : undefined;
      if (key._tag === "Set") {
        keyId = randomUUID();
        yield* keys.save(server, keyId, key.value);
      }
      // A replacement credential may refer to a different account and model catalogue.
      const prior = same && old?.keyId === keyId ? old : undefined;
      own = {
        server,
        models: prior?.models ?? [],
        checked: prior?.checked ?? [],
        ...(keyId && { keyId }),
      };
    }
    yield* store
      .savePreferences({ ...next, ...(own && { own }) })
      .pipe(
        Effect.onError(() =>
          own?.keyId && own.keyId !== old?.keyId
            ? keys.remove(own.server, own.keyId).pipe(Effect.ignore)
            : Effect.void,
        ),
      );
    if (old?.keyId && old.keyId !== own?.keyId) {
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
    yield* Effect.uninterruptible(
      store.savePreferences({ ...prefs, own: { ...prefs.own, models } }),
    );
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
    const result = yield* checkModel(yield* connect(prefs.own), model);
    yield* Effect.uninterruptible(
      store.savePreferences({
        ...prefs,
        own: {
          ...prefs.own,
          checked: [...prefs.own.checked.filter((c) => c.model !== model), result],
        },
      }),
    );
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
  // Scope interruption to the network request. A preferences write must finish atomically.
  let active: Fiber.Fiber<unknown, unknown> | undefined;
  function cancellable<A, E>(work: Effect.Effect<A, E>) {
    return Effect.withFiber((fiber) => {
      active = fiber;
      return work.pipe(
        Effect.mapError((error) =>
          Schema.is(ToolFailed)(error) ? (error.serverError ?? "ToolFailed") : error,
        ),
        Effect.ensuring(
          Effect.sync(() => {
            active = undefined;
          }),
        ),
      );
    });
  }
  const cancel = Effect.suspend(() => (active ? Fiber.interrupt(active) : Effect.void));
  return {
    get,
    configure,
    list: cancellable(list),
    check: (model: string) => cancellable(check(model)),
    cancel,
    tools,
  };
}
