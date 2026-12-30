import type { Tools } from "@magpiecut/core";
import { Select } from "@magpiecut/ui";
import type { SelectOption } from "@magpiecut/ui";
import { useRef, useState } from "react";
import type { Messages } from "../i18n/index.ts";
import { modelSteps } from "../rules/model-steps.ts";
import type { ModelChoice } from "../rules/model-steps.ts";

interface Props {
  tools: Tools;
  role: "describe" | "plan";
  t: Messages;
  /** Ends when the choice is saved or has failed. */
  onModel: (choice: ModelChoice) => Promise<void>;
  disabled?: boolean;
  stacked?: boolean;
  settings?: {
    options: ReadonlyArray<SelectOption>;
    value: string;
    onChoice: (value: string) => void;
  };
}

export function ModelSelects({
  tools,
  role,
  t,
  onModel,
  disabled = false,
  stacked,
  settings,
}: Props) {
  const job = tools.jobs?.find((item) => item.role === role);
  // The next step builds on this choice, also while it is still being saved.
  const [picked, setPicked] = useState<ModelChoice | null>(null);
  const picks = useRef(0);
  const current = picked ?? tools[role];
  const {
    tools: available,
    tool,
    models,
    model,
    levels,
    choose,
  } = modelSteps(job?.options ?? [], current);
  const options: Array<SelectOption> = available.map(({ id }) => ({
    value: id,
    label: t.tools.fullNames[id],
  }));
  if (!tool) {
    options.unshift({ value: "", label: t.film.choose, disabled: true });
  }
  const value = picked?.tool ?? settings?.value ?? tool?.id ?? "";
  const visible = tool && value === tool.id;
  const pick = async (choice: ModelChoice) => {
    picks.current += 1;
    const mine = picks.current;
    setPicked(choice);
    await onModel(choice);
    if (mine === picks.current) {
      setPicked(null);
    }
  };
  const change = (step: "tool" | "model" | "thinking", next: string) => {
    const choice = choose(step, next);
    if (choice) {
      void pick(choice);
    } else if (step === "tool") {
      settings?.onChoice(next);
    }
  };
  const field = stacked ? "w-full" : "grow basis-40";
  return (
    <div className={stacked ? "flex flex-col gap-3" : "flex flex-wrap gap-3"}>
      <Select
        label={t.settings.tool}
        className={field}
        disabled={disabled || (!settings && !available.length)}
        value={value}
        options={settings?.options ?? options}
        onValueChange={(next) => change("tool", next)}
      />
      {visible && (
        <Select
          label={t.film.model}
          className={field}
          disabled={disabled || !models.length}
          value={model?.id ?? ""}
          options={
            models.length
              ? models.map(({ id, name }) => ({ value: id, label: name }))
              : [{ value: "", label: t.settings.automaticOption }]
          }
          onValueChange={(next) => change("model", next)}
        />
      )}
      {visible && levels.length > 0 && (
        <Select
          label={t.settings.thinking}
          className={field}
          disabled={disabled}
          value={current?.thinking ?? "automatic"}
          options={[
            { value: "automatic", label: t.settings.automaticOption },
            ...levels.map((level) => ({ value: level, label: t.settings.levels[level] })),
          ]}
          onValueChange={(next) => change("thinking", next)}
        />
      )}
    </div>
  );
}
