import type { DesktopApi, DesktopError, ToolId, ToolOption, Tools } from "@magpiecut/core";
import { Button, Dialog, LogoMark, SegmentedControl, SettingSelectRow } from "@magpiecut/ui";
import type { SelectOption, SettingStatus } from "@magpiecut/ui";
import type { useUpdates } from "../hooks/use-updates.ts";
import type { Language, Messages } from "../i18n/index.ts";
import {
  SETTINGS_JOB_ROLES,
  buildToolJobRowModel,
  isEditingTool,
  isToolOptionSelectable,
  parseToolChoiceValue,
} from "../rules/tool-rules.ts";
import type { SettingsJobRole, ToolJobProblem } from "../rules/tool-rules.ts";
import { ModelServerCard } from "./model-server-card.tsx";

export interface SettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly updates: ReturnType<typeof useUpdates>;
  readonly appVersion: string;
  readonly api: DesktopApi;
  readonly onToolsChange: (tools: Tools) => void;
  readonly reloadTools: () => Promise<void>;
  readonly showError: (error: DesktopError) => void;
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
  if (option.id === "own" && option.blocked === "incompatible") {
    return t.settings.noCompatibleModel;
  }
  if (option.id !== "own" && option.cost._tag === "PerUse") {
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
): SettingStatus | null {
  if (!problem) {
    return null;
  }
  if (problem.tool?.id === "own" && problem.kind === "incompatible") {
    return { tone: "warning", message: t.settings.noCompatibleModel };
  }
  const name = problem.tool?.id === "own" ? t.tools.names.own : (problem.tool?.name ?? "");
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

function optionLabel(option: ToolOption, model: string | null, t: Messages) {
  const name = option.id === "own" ? t.tools.names.own : option.name;
  if (!model || (model === "default" && option.id !== "own")) {
    return name;
  }
  return (
    name + ", " + (option.id === "claude" ? model.charAt(0).toUpperCase() + model.slice(1) : model)
  );
}

function JobRow({
  role,
  tools,
  api,
  onToolsChange,
  showError,
  onOpenToolGuide,
  t,
}: SettingsDialogProps & { role: SettingsJobRole }) {
  const job = tools.jobs?.find((item) => item.role === role);
  if (!job) {
    return null;
  }
  const row = buildToolJobRowModel(role, job);
  const assignment = role === "describe" || role === "plan" ? tools[role] : null;
  const automatic =
    row.selectValue === "automatic" && row.selectedOption
      ? t.settings.chosenAutomatic(optionLabel(row.selectedOption, assignment?.model ?? null, t))
      : t.settings.automaticOption;
  const entries = row.verifiedOptions.flatMap((option) => {
    const disabled = !isToolOptionSelectable(option);
    const models = !disabled && option.models?.length ? [...new Set(option.models)] : [null];
    return models.map((model) => ({
      option,
      model,
      value: model ? JSON.stringify([option.id, model]) : option.id,
      label:
        optionLabel(option, model, t) +
        (disabled ? " (" + disabledOptionReason(option, t) + ")" : ""),
      disabled,
    }));
  });
  const selected = entries.find(
    (item) => item.option.id === row.selectValue && item.model === assignment?.model,
  );
  const options: Array<SelectOption> = [
    { value: "automatic", label: automatic },
    ...entries,
    { value: "off", label: t.settings.offOption },
  ];
  const value = selected?.value ?? row.selectValue;
  if (!options.some((item) => item.value === value)) {
    options.push({
      value,
      label: row.selectedOption?.name ?? t.settings.chosenUnavailable,
      disabled: true,
    });
  }
  async function choose(next: string) {
    const item = entries.find((entry) => entry.value === next);
    const choice = parseToolChoiceValue(item?.option.id ?? next, row.verifiedOptions);
    if (choice === undefined) {
      return;
    }
    // Both choices use the native approval flow before replacing the previous preference.
    const reply =
      (role === "describe" || role === "plan") && item && isEditingTool(item.option)
        ? await api.chooseModel(role, item.option.id, item.model)
        : await api.chooseTool(role, choice);
    if (reply._tag === "Ok") {
      onToolsChange(reply.value);
    } else {
      showError(reply.error);
    }
  }
  return (
    <SettingSelectRow
      title={roleLabel(role, t)}
      hint={t.settings.hints[role]}
      options={options}
      value={value}
      onValueChange={(next) => void choose(next)}
      status={buildStatus(role, row.problem, onOpenToolGuide, t)}
    />
  );
}

function updateStatus({ state, canInstall }: SettingsDialogProps["updates"], t: Messages) {
  switch (state._tag) {
    case "Idle":
      return "";
    case "Checking":
      return t.updates.checking;
    case "Deferred":
      return t.updates.deferred;
    case "Current":
      return t.updates.current;
    case "Downloading":
      return `${t.updates.downloadingTitle(state.version)} · ${state.percent}%`;
    case "Ready":
      return canInstall
        ? t.updates.readyTitle(state.version)
        : `${t.updates.readyTitle(state.version)}. ${t.updates.busyNote}`;
    case "Installing":
      return t.updates.installingTitle;
    case "Failed":
      return t.updates.reasons[state.reason];
  }
}

export function SettingsDialog(props: SettingsDialogProps) {
  const {
    open,
    onOpenChange,
    language,
    onLanguageChange,
    toolsLoaded,
    appVersion,
    updates,
    t,
    api,
    reloadTools,
  } = props;
  const { state, canInstall, installNow, checkForUpdates } = updates;
  const ready = state._tag === "Ready";
  const canCheck =
    state._tag === "Idle" ||
    state._tag === "Current" ||
    (state._tag === "Failed" && state.reason !== "ReadOnly");
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.settings.title}
      closeLabel={t.common.close}
      size="wide"
      layout="scrollBody"
      footer={
        <div className="flex w-full items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted">
            <LogoMark size={20} />
            <span className="whitespace-nowrap">
              {t.app.name}
              {appVersion ? " · " + t.app.versionLabel(appVersion) : ""}
            </span>
            <Button
              size="sm"
              disabled={ready ? !canInstall : !canCheck}
              onClick={ready ? installNow : checkForUpdates}
            >
              {ready ? t.updates.restartAndInstall : t.updates.check}
            </Button>
            <span role="status" className="text-secondary">
              {updateStatus(updates, t)}
            </span>
          </div>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            {t.common.done}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-6">
        <section className="flex w-48 shrink-0 flex-col gap-3">
          <h3 className="m-0 text-lg font-semibold">{t.settings.languageLabel}</h3>
          <SegmentedControl
            fill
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
        </section>
        <section className="flex min-w-0 flex-1 flex-col gap-5">
          <div>
            <h3 className="m-0 text-lg font-semibold">{t.settings.toolsHeading}</h3>
            <p className="mt-1 mb-0 text-md text-secondary">{t.settings.description}</p>
          </div>
          <div className="rounded-lg border border-border bg-card">
            {!toolsLoaded ? (
              <p role="status" className="m-0 p-4 text-sm text-secondary">
                {t.tools.checking}
              </p>
            ) : (
              SETTINGS_JOB_ROLES.map((role) => <JobRow key={role} role={role} {...props} />)
            )}
          </div>
          {open ? <ModelServerCard api={api} reloadTools={reloadTools} t={t} /> : null}
        </section>
      </div>
    </Dialog>
  );
}
