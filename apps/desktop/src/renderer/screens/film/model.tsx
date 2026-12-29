import type { DesktopApi, DesktopError, Tools } from "@magpiecut/core";
import { Select } from "@magpiecut/ui";
import type { Messages } from "../../i18n/index.ts";
import { isEditingTool, isToolOptionSelectable } from "../../rules/tool-rules.ts";
export interface ModelProps {
  api: DesktopApi;
  t: Messages;
  tools: Tools;
  toolsLoaded: boolean;
  onTools: (tools: Tools) => void;
  onError: (error: DesktopError) => void;
  onSettings: () => void;
}
export function Model({ api, t, tools, toolsLoaded, onTools, onError, onSettings }: ModelProps) {
  const job = tools.jobs?.find((item) => item.role === "plan");
  const entries =
    job?.options
      .filter(isEditingTool)
      .filter(isToolOptionSelectable)
      .flatMap((option) => {
        const models = option.models?.length ? [...new Set(option.models)] : [null];
        return models.map((model) => {
          const name = option.id === "own" ? t.tools.names.own : option.name;
          const label =
            model && (model !== "default" || option.id === "own")
              ? name +
                ", " +
                (option.id === "claude" ? model.charAt(0).toUpperCase() + model.slice(1) : model)
              : name;
          return { value: JSON.stringify([option.id, model]), label, tool: option.id, model };
        });
      }) ?? [];
  const chosen = entries.find(
    (entry) =>
      entry.tool === tools.plan?.tool && (!entry.model || entry.model === tools.plan.model),
  );
  return (
    <Select
      embedded
      className="w-44"
      ariaLabel={t.film.model}
      value={chosen?.value ?? ""}
      options={[
        ...(!chosen
          ? [
              {
                value: "",
                label: toolsLoaded ? (tools.plan?.model ?? t.film.choose) : t.common.working,
                disabled: true,
              },
            ]
          : []),
        ...entries,
        { value: "settings", label: t.common.openSettings },
      ]}
      onValueChange={(value) => {
        const pick = entries.find((entry) => entry.value === value);
        if (!pick) {
          return onSettings();
        }
        void api.chooseModel("plan", pick.tool, pick.model).then((result) => {
          if (result._tag === "Ok") {
            onTools(result.value);
          } else {
            onError(result.error);
          }
        });
      }}
    />
  );
}
