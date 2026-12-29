import { ModelName, modelAddress, sameModelServer } from "@magpiecut/core";
import type {
  DesktopApi,
  DesktopError,
  ModelCheck,
  ModelServer,
  ServerStatus,
} from "@magpiecut/core";
import {
  Button,
  ChevronDownIcon,
  ConnectionCard,
  IconButton,
  Menu,
  Select,
  TextField,
} from "@magpiecut/ui";
import { Schema } from "effect";
import { useEffect, useRef, useState } from "react";
import type { Messages } from "../i18n/index.ts";
import { keyAction, modelAbility } from "../rules/model-settings.ts";

const initial: ModelServer = { address: "", api: "openai", contextTokens: 4096 };
const sizes = [4096, 8192, 32_768, 131_072, 204_800];
type Phase = "loading" | "saving" | "listing" | "checking";
type Problem = DesktopError | "https" | "name" | "cancelled";

type Props = {
  api: DesktopApi;
  reloadTools: () => Promise<void>;
  t: Messages;
};

export function ModelServerCard({ api, reloadTools, t }: Props) {
  const copy = t.settings.server;
  const [saved, setSaved] = useState<ServerStatus | null>(null);
  const [server, setServer] = useState(initial);
  const [model, setModel] = useState("");
  const [remove, setRemove] = useState(false);
  const [phase, setPhase] = useState<Phase | null>("loading");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [check, setCheck] = useState<ModelCheck | null>(null);
  const password = useRef<HTMLInputElement>(null);
  const [field, resetField] = useState(0);
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    let open = true;
    void api.getModelServer().then((reply) => {
      if (!open) {
        return;
      }
      setPhase(null);
      if (reply._tag === "Error") {
        setProblem(reply.error);
      } else if (reply.value) {
        const status = reply.value;
        const last = status.checked.at(-1);
        setSaved(status);
        setServer(status.server);
        setModel(last?.model ?? status.models[0] ?? "");
        setCheck(last ?? null);
      }
    });
    return () => {
      open = false;
      run.current?.abort();
    };
  }, [api]);

  const endpoint = modelAddress(server.address.trim());
  const current = sameModelServer(saved?.server, { ...server, address: server.address.trim() })
    ? saved
    : null;
  const models = [...new Set(current?.models)];
  const busy = phase !== null;
  const canCancel = phase === "listing" || phase === "checking";
  const ability = check && modelAbility(check);
  const destination = endpoint?.local ? copy.local : (endpoint?.address ?? "");
  const failure = problem && { ...t.errors, ...copy.errors }[problem];
  const message = phase ? copy[phase] : failure || (ability ? copy[ability] : "");
  const status = [message, destination].filter(Boolean).join(" ");

  function changed() {
    setProblem(null);
    setCheck(null);
  }
  function changeServer(next: ModelServer) {
    changed();
    if (server.address !== next.address || server.api !== next.api) {
      // Neither a saved nor a newly typed password follows an address edit.
      resetField((n) => n + 1);
      setRemove(false);
      setModel("");
    }
    setServer(next);
  }
  function choose(name: string) {
    changed();
    setModel(name);
    setCheck(current?.checked.find((c) => c.model === name) ?? null);
  }

  function save(draft: ModelServer) {
    // Read the uncontrolled field just for this call. Remount to clear SDK input state too.
    const action = keyAction(saved, draft, remove, password.current?.value.trim() ?? "");
    resetField((n) => n + 1);
    return api.configureModelServer(draft, action);
  }

  async function test() {
    if (busy) {
      return;
    }
    changed();
    const draft = { ...server, address: server.address.trim() };
    if (!endpoint || draft.address.length > 2048) {
      setProblem(
        /^http:\/\//iu.test(draft.address) &&
          modelAddress(draft.address.replace(/^http:/iu, "https:"))
          ? "https"
          : "WrongAddress",
      );
      return;
    }
    const typed = model.trim();
    if (typed && !Schema.is(ModelName)(typed)) {
      setProblem("name");
      return;
    }
    const controller = new AbortController();
    run.current = controller;
    const { signal } = controller;
    try {
      setPhase("saving");
      const configured = await save(draft);
      if (configured._tag === "Error" || !configured.value) {
        setProblem(configured._tag === "Error" ? configured.error : "StorageFailed");
        return;
      }
      const next = configured.value;
      void reloadTools();
      if (signal.aborted) {
        return;
      }
      setSaved(next);
      setServer(next.server);
      setRemove(false);
      signal.addEventListener("abort", () => void api.cancelModelTest(), { once: true });
      setPhase("listing");
      const list = await api.listModels();
      if (signal.aborted) {
        return;
      }
      // Some compatible servers support inference without a /models endpoint.
      if (list._tag === "Error" && !(typed && list.error === "WrongAddress")) {
        setProblem(list.error);
        return;
      }
      const names = list._tag === "Ok" ? list.value : next.models;
      setSaved({ ...next, models: names });
      const name = typed || names[0];
      if (!name) {
        setProblem("name");
        return;
      }
      setModel(name);
      setPhase("checking");
      const checked = await api.checkModel(name);
      if (signal.aborted) {
        return;
      }
      if (checked._tag === "Error") {
        setProblem(checked.error);
        return;
      }
      setCheck(checked.value);
      setSaved({
        ...next,
        models: names,
        checked: [...next.checked.filter((c) => c.model !== name), checked.value],
      });
      void reloadTools();
    } finally {
      run.current = null;
      if (signal.aborted) {
        setProblem("cancelled");
      }
      setPhase(null);
    }
  }

  const contextSizes = sizes.includes(server.contextTokens)
    ? sizes
    : [...sizes, server.contextTokens];
  return (
    <ConnectionCard
      title={copy.title}
      hint={copy.hint}
      mode={{
        ariaLabel: copy.api,
        options: [
          { value: "openai", label: "OpenAI" },
          { value: "anthropic", label: "Anthropic" },
        ],
        value: server.api,
        disabled: busy,
        onValueChange: (value) => {
          if (value === "openai" || value === "anthropic") {
            changeServer({ ...server, api: value });
          }
        },
      }}
      status={status}
      tone={
        problem && problem !== "cancelled"
          ? "danger"
          : ability === "both"
            ? "positive"
            : ability
              ? "warning"
              : "neutral"
      }
      action={
        <Button
          variant="secondary"
          size="sm"
          disabled={busy && !canCancel}
          onClick={() => {
            if (canCancel) {
              run.current?.abort();
            } else {
              void test();
            }
          }}
        >
          {canCancel ? t.common.cancel : current ? copy.again : copy.test}
        </Button>
      }
    >
      <TextField
        label={copy.address}
        placeholder="http://localhost:11434/v1"
        type="url"
        disabled={busy}
        value={server.address}
        onValueChange={(address) => changeServer({ ...server, address })}
      />
      <TextField
        label={copy.model}
        placeholder={copy.modelHint}
        disabled={busy}
        value={model}
        onValueChange={choose}
        trailingAction={
          models.length ? (
            <Menu
              align="end"
              className="max-h-60 max-w-sm overflow-y-auto wrap-anywhere"
              trigger={
                <IconButton
                  label={copy.pick}
                  icon={<ChevronDownIcon size={14} />}
                  size="sm"
                  disabled={busy}
                />
              }
              items={models.map((name) => ({ kind: "item", value: name, label: name }))}
              onAction={choose}
            />
          ) : null
        }
      />
      <TextField
        key={field}
        inputRef={password}
        type="password"
        label={copy.key}
        disabled={busy}
        placeholder={current?.hasKey ? (remove ? copy.removing : copy.kept) : copy.optional}
        onValueChange={() => {
          changed();
          setRemove(false);
        }}
        trailingAction={
          current?.hasKey ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                changed();
                resetField((n) => n + 1);
                setRemove(!remove);
              }}
            >
              {remove ? copy.keep : copy.remove}
            </Button>
          ) : null
        }
      />
      <Select
        embedded
        label={copy.context}
        disabled={busy}
        value={String(server.contextTokens)}
        options={contextSizes.map((n) => ({
          value: String(n),
          label: n % 1024 === 0 ? String(n / 1024) + "k" : String(n),
        }))}
        onValueChange={(value) => changeServer({ ...server, contextTokens: Number(value) })}
      />
      <p className="col-span-2 -mt-2 mb-0 text-xs text-muted">{copy.contextHint}</p>
    </ConnectionCard>
  );
}
