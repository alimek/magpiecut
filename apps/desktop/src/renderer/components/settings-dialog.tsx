import { selectTool } from "@magpiecut/core";
import type { DesktopApi, DesktopError, ToolId, ToolOption, Tools } from "@magpiecut/core";
import {
  Button,
  Dialog,
  LogoMark,
  SegmentedControl,
  SettingRow,
  SettingSelectRow,
} from "@magpiecut/ui";
import type { SelectOption, SettingStatus } from "@magpiecut/ui";
import type { useUpdates } from "../hooks/use-updates.ts";
import type { Language, Messages } from "../i18n/index.ts";
import {
  SETTINGS_JOB_ROLES,
  buildToolJobRowModel,
  isToolOptionSelectable,
  parseToolChoiceValue,
} from "../rules/tool-rules.ts";
import type { SettingsJobRole, ToolJobProblem } from "../rules/tool-rules.ts";
import { ModelSelects } from "./model-selects.tsx";
import type { ModelChoice } from "../rules/model-steps.ts";
import { MusicKeyCard } from "./music-key-card.tsx";
import type { MusicKeyProps } from "./music-key-card.tsx";
import { ModelServerCard } from "./model-server-card.tsx";

export interface SettingsDialogProps {
  readonly musicKey: MusicKeyProps;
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

function optionLabel(option: ToolOption, t: Messages) {
  return option.id === "own" ? t.tools.names.own : option.name;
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
  const suggested =
    row.selectValue === "automatic" ? job.selected : selectTool(row.verifiedOptions, "automatic");
  const automaticTool = row.verifiedOptions.find((option) => option.id === suggested);
  const automatic = automaticTool
    ? t.settings.chosenAutomatic(optionLabel(automaticTool, t))
    : t.settings.automaticOption;
  const options: Array<SelectOption> = [
    { value: "automatic", label: automatic },
    ...row.verifiedOptions.map((option) => {
      const disabled = !isToolOptionSelectable(option);
      return {
        value: option.id,
        label:
          optionLabel(option, t) + (disabled ? " (" + disabledOptionReason(option, t) + ")" : ""),
        disabled,
      };
    }),
    { value: "off", label: t.settings.offOption },
  ];
  const value = row.selectValue;
  if (!options.some((item) => item.value === value)) {
    options.push({
      value,
      label: row.selectedOption?.name ?? t.settings.chosenUnavailable,
      disabled: true,
    });
  }
  async function choose(next: string | ModelChoice) {
    const choice =
      typeof next === "string" ? parseToolChoiceValue(next, row.verifiedOptions) : next.tool;
    if (choice === undefined) {
      return;
    }
    const reply =
      typeof next !== "string" && (role === "describe" || role === "plan")
        ? await api.chooseModel(role, next.tool, next.model, next.thinking)
        : await api.chooseTool(role, choice);
    if (reply._tag === "Ok") {
      onToolsChange(reply.value);
    } else {
      showError(reply.error);
    }
  }
  const props = {
    title: roleLabel(role, t),
    hint: t.settings.hints[role],
    status: buildStatus(role, row.problem, onOpenToolGuide, t),
  };
  if (role === "describe" || role === "plan") {
    return (
      <SettingRow {...props}>
        <ModelSelects
          tools={tools}
          role={role}
          t={t}
          onModel={(choice) => void choose(choice)}
          settings={{ options, value, onChoice: (next) => void choose(next) }}
        />
      </SettingRow>
    );
  }
  return (
    <SettingSelectRow
      {...props}
      options={options}
      value={value}
      onValueChange={(next) => void choose(next)}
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
        <section className="sticky top-0 flex w-48 shrink-0 flex-col gap-3">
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
          {open ? (
            <>
              <ModelServerCard api={api} reloadTools={reloadTools} t={t} />
              <MusicKeyCard {...props.musicKey} api={api} t={t} />
            </>
          ) : null}
        </section>
      </div>
    </Dialog>
  );
}
