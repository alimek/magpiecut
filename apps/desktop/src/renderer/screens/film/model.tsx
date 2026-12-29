import type { DesktopApi, DesktopError, Tools } from "@magpiecut/core";
import { ChoicePopover } from "@magpiecut/ui";
import type { Messages } from "../../i18n/index.ts";
import { ModelSelects } from "../../components/model-selects.tsx";
import { modelSteps } from "../../rules/model-steps.ts";
import type { ModelChoice } from "../../rules/model-steps.ts";

export interface ModelProps {
  api: DesktopApi;
  t: Messages;
  tools: Tools;
  toolsLoaded: boolean;
  choosingModel: boolean;
  onModel: (choice: ModelChoice) => Promise<void>;
  onError: (error: DesktopError) => void;
  onSettings: () => void;
}
export function Model({ t, tools, toolsLoaded, onModel, onSettings }: ModelProps) {
  const job = tools.jobs?.find((item) => item.role === "plan");
  const { tool, model, levels } = modelSteps(job?.options ?? [], tools.plan);
  const label = tool
    ? [
        t.tools.fullNames[tool.id],
        model?.name,
        levels.length
          ? tools.plan?.thinking
            ? t.settings.levels[tools.plan.thinking]
            : t.settings.automaticOption
          : undefined,
      ]
        .filter(Boolean)
        .join(" · ")
    : toolsLoaded
      ? t.film.choose
      : t.common.working;
  return (
    <ChoicePopover
      title={t.film.model}
      label={label}
      action={t.common.openSettings}
      onAction={onSettings}
    >
      <ModelSelects
        tools={tools}
        role="plan"
        stacked
        t={t}
        onModel={(choice) => void onModel(choice)}
      />
    </ChoicePopover>
  );
}
