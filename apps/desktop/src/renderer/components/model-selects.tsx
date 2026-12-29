import type { Tools } from "@magpiecut/core";
import { Select } from "@magpiecut/ui";
import type { SelectOption } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import { modelSteps } from "../rules/model-steps.ts";
import type { ModelChoice } from "../rules/model-steps.ts";

interface Props {
  tools: Tools;
  role: "describe" | "plan";
  t: Messages;
  onModel: (choice: ModelChoice) => void;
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
  const current = tools[role];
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
  const value = settings?.value ?? tool?.id ?? "";
  const visible = tool && value === tool.id;
  const change = (step: "tool" | "model" | "thinking", next: string) => {
    const choice = choose(step, next);
    if (choice) {
      onModel(choice);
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
