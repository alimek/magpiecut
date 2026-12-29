import type { ToolChoice, ToolId, ToolOption, ToolRole, Tools } from "@magpiecut/core";
import { Button, Dialog, LogoMark, SegmentedControl, ToolJobRow } from "@magpiecut/ui";
import type { SelectOption, ToolJobStatus } from "@magpiecut/ui";
import type { Language, Messages } from "../i18n/index.ts";
import {
  SETTINGS_JOB_ROLES,
  buildToolJobRowModel,
  isToolOptionSelectable,
  parseToolChoiceValue,
} from "../rules/tool-rules.ts";
import type { SettingsJobRole, ToolJobProblem } from "../rules/tool-rules.ts";

export interface SettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly appVersion: string;
  readonly onChooseTool: (role: ToolRole, choice: ToolChoice) => void;
  readonly onOpenToolGuide: (toolId: ToolId) => void;
  readonly t: Messages;
}

function roleLabel(role: SettingsJobRole, t: Messages): string {
  switch (role) {
    case "describe":
      return t.settings.describeRole;
    case "plan":
      return t.settings.planRole;
    case "pictures":
      return t.settings.picturesRole;
    case "speech":
      return t.settings.speechRole;
  }
}

function disabledOptionReason(option: ToolOption, t: Messages): string {
  if (option.cost._tag === "PerUse") {
    return t.settings.optionDisabledReason.perUse;
  }
  switch (option.blocked) {
    case "missing":
      return t.settings.optionDisabledReason.missing;
    case "incompatible":
      return t.settings.optionDisabledReason.incompatible;
    case "signedOut":
      return t.settings.optionDisabledReason.signedOut;
    case "limitReached":
      return t.settings.optionDisabledReason.limitReached;
    case "noVoices":
      return t.settings.optionDisabledReason.noVoices;
    case "failed":
      return t.settings.optionDisabledReason.failed;
    case "checkAccount":
    case "unverified":
    case null:
      return t.settings.optionDisabledReason.checkAccount;
  }
}

function buildStatus(
  role: SettingsJobRole,
  problem: ToolJobProblem | null,
  onOpenToolGuide: (toolId: ToolId) => void,
  t: Messages,
): ToolJobStatus | null {
  if (!problem) {
    return null;
  }
  const name = problem.tool?.name ?? "";
  const command = problem.tool?.command ?? "";
  const guideId = problem.guideToolId;
  const action =
    guideId !== undefined
      ? {
          actionLabel:
            guideId === "macos" ? t.settings.voiceGuideAction : t.settings.installGuideAction,
          onAction: () => onOpenToolGuide(guideId),
          externalAction: true,
        }
      : {};

  switch (problem.kind) {
    case "missingAll":
      return {
        tone: role === "pictures" ? "neutral" : "warning",
        message: t.settings.jobProblems.missingAll(role),
        ...action,
      };
    case "missingChoice":
      return {
        tone: "warning",
        message: t.settings.jobProblems.missingChoice(name, problem.hasReadyAlternative),
        ...action,
      };
    case "incompatible":
      return {
        tone: "warning",
        message: t.settings.jobProblems.incompatible(name, problem.hasReadyAlternative),
        ...action,
      };
    case "signedOut":
      return {
        tone: "warning",
        message: t.settings.jobProblems.signedOut(name, command, problem.hasReadyAlternative),
      };
    case "limitReached":
      return {
        tone: "warning",
        message: t.settings.jobProblems.limitReached(name, problem.hasReadyAlternative),
      };
    case "perUse":
      return {
        tone: "warning",
        message: t.settings.jobProblems.perUse(name, problem.hasReadyAlternative),
      };
    case "checkAccount":
      return {
        tone: "warning",
        message: t.settings.jobProblems.checkAccount(name, command, problem.hasReadyAlternative),
      };
    case "noVoices":
      return {
        tone: "warning",
        message: t.settings.jobProblems.noVoices,
        ...action,
      };
    case "failed":
      return {
        tone: "danger",
        message: t.settings.jobProblems.failed(name, problem.hasReadyAlternative),
      };
  }
}

export function SettingsDialog({
  open,
  onOpenChange,
  language,
  onLanguageChange,
  tools,
  toolsLoaded,
  appVersion,
  onChooseTool,
  onOpenToolGuide,
  t,
}: SettingsDialogProps) {
  const jobsByRole = new Map((tools.jobs ?? []).map((job) => [job.role, job]));

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.settings.title}
      description={t.settings.description}
      closeLabel={t.common.close}
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <LogoMark size={20} />
            <span>
              {t.app.name}
              {appVersion ? ` · ${t.app.versionLabel(appVersion)}` : ""}
            </span>
          </div>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            {t.common.done}
          </Button>
        </div>
      }
    >
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-card p-3">
        <span className="text-md font-medium text-ink">{t.settings.languageLabel}</span>
        <SegmentedControl
          ariaLabel={t.settings.languageLabel}
          value={language}
          onValueChange={(value) => {
            if (value === "en" || value === "pl") {
              onLanguageChange(value);
            }
          }}
          options={[
            { value: "en", label: t.settings.languageEn },
            { value: "pl", label: t.settings.languagePl },
          ]}
        />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-card p-3">
        <h3 className="m-0 text-sm font-medium text-secondary">{t.settings.toolsHeading}</h3>

        {!toolsLoaded ? (
          <p className="m-0 py-2 text-sm text-secondary">{t.tools.checking}</p>
        ) : (
          <div className="divide-y divide-border-subtle">
            {SETTINGS_JOB_ROLES.map((role) => {
              const job = jobsByRole.get(role) ?? {
                role,
                preference: "automatic" as const,
                selected: null,
                options: [],
                lastFailure: null,
              };
              const model = buildToolJobRowModel(role, job);
              const label = roleLabel(role, t);

              const selectOptions: ReadonlyArray<SelectOption> = [
                { value: "automatic", label: t.settings.automaticOption },
                ...model.verifiedOptions.map((option) => {
                  const selectable = isToolOptionSelectable(option);
                  return {
                    value: option.id,
                    label: selectable
                      ? option.name
                      : `${option.name} (${disabledOptionReason(option, t)})`,
                    disabled: !selectable,
                  };
                }),
                { value: "off", label: t.settings.offOption },
              ];

              const chosenLabel = model.isOff
                ? t.settings.chosenOff
                : model.selectedOption
                  ? model.selectValue === "automatic"
                    ? t.settings.chosenAutomatic(model.selectedOption.name)
                    : model.selectedOption.name
                  : t.settings.chosenUnavailable;

              const chosenTone = model.isOff
                ? "muted"
                : model.selectedOption
                  ? "default"
                  : "warning";

              return (
                <ToolJobRow
                  key={role}
                  jobLabel={label}
                  chosenLabel={chosenLabel}
                  chosenTone={chosenTone}
                  selectLabel={label}
                  options={selectOptions}
                  value={model.selectValue}
                  onValueChange={(value) => {
                    const choice = parseToolChoiceValue(value, model.verifiedOptions);
                    if (choice !== undefined) {
                      onChooseTool(role, choice);
                    }
                  }}
                  status={buildStatus(role, model.problem, onOpenToolGuide, t)}
                />
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
