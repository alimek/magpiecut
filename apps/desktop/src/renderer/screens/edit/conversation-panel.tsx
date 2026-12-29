import type { Cut } from "@magpiecut/core";
import {
  CorrectionStatus,
  Conversation,
  HistoryPicker,
  PromptField,
  JobStatus,
} from "@magpiecut/ui";
import type { ConversationMessage } from "@magpiecut/ui";
import type { Correction } from "../../hooks/use-jobs.ts";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { correctionDraft } from "../../hooks/correction-draft.ts";
import { useElapsedSeconds } from "../../hooks/use-elapsed.ts";
import type { Messages } from "../../i18n/index.ts";
import {
  cutDurationFrames,
  buildRevisionSuggestions,
  formatElapsedSeconds,
  formatFramesShort,
} from "../../rules/edit-rules.ts";
import type { CutHighlightSet } from "../../rules/edit-rules.ts";

export interface ConversationPanelProps {
  readonly cut: Cut;
  readonly previousCut: Cut | undefined;
  readonly allCuts: ReadonlyArray<Cut>;
  readonly totalFrames: number;
  readonly fps: number;
  readonly changedIds: CutHighlightSet;
  readonly changesByCutId: ReadonlyMap<string, ReadonlyArray<string>>;
  readonly correction: Correction | undefined;
  readonly onCancel: () => void;
  readonly onBack: () => void;
  readonly onEditRequest: () => void;
  readonly revisingStartedAt: number | null;
  readonly busyReason: string | null;
  readonly canRevise?: boolean;
  readonly toolLine?: ReactNode;
  readonly onSelectVersion: (version: number) => void;
  readonly onRevise: (instruction: string) => void;
  readonly t: Messages;
}

const isManualChange = <Names extends object>(
  instruction: string,
  names: Names,
): instruction is Extract<keyof Names, string> => Object.hasOwn(names, instruction);

function requestLabel(cut: Cut, t: Messages) {
  const { instruction } = cut;
  const manual = cut.manual || (cut.parentVersion === undefined && cut.version > 1);
  return manual && isManualChange(instruction, t.edit.manualChanges)
    ? t.edit.manualChanges[instruction]
    : instruction;
}

function reason(error: NonNullable<Correction["error"]>, tool: Correction["tool"], t: Messages) {
  if (error === "cancelled") {
    return t.common.cancelled;
  }
  if (error === "ToolFailed") {
    return tool ? t.history.stopped(t.tools.fullNames[tool]) : t.history.failed;
  }
  if (error === "CutNotPlanned") {
    return t.history.invalidCut;
  }
  return t.errors[error].split(". ")[0] + (t.errors[error].includes(". ") ? "." : "");
}

function Draft({
  cut,
  input,
  busyReason,
  canRevise,
  correction,
  onEditRequest,
  onRevise,
  t,
}: Pick<
  ConversationPanelProps,
  "cut" | "busyReason" | "correction" | "onEditRequest" | "onRevise" | "t"
> & {
  readonly canRevise: boolean;
  readonly input: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const draft = correctionDraft(cut);
  const [value, setValue] = useState(correction ? draft.read : draft.recover);
  return (
    <PromptField
      inputRef={input}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        draft.write(next);
        if (!correction) {
          draft.clearRequest();
        }
        if (correction?.pause && !next.trim()) {
          onEditRequest();
        }
      }}
      placeholder={t.edit.promptPlaceholder}
      ariaLabel={t.edit.promptAriaLabel}
      sendLabel={t.edit.sendLabel}
      sendDisabled={!!busyReason || !canRevise || (!!correction && !correction.error)}
      onSubmit={(text) => {
        input.current?.focus();
        onRevise(text);
      }}
    />
  );
}

/** What the user asked for, what came of it, and the versions of the film. */
export function ConversationPanel({
  cut,
  previousCut,
  allCuts,
  totalFrames,
  fps,
  changedIds,
  changesByCutId,
  correction,
  onCancel,
  onBack,
  onEditRequest,
  revisingStartedAt,
  busyReason,
  canRevise = true,
  toolLine,
  onSelectVersion,
  onRevise,
  t,
}: ConversationPanelProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const reviseElapsed = useElapsedSeconds(revisingStartedAt);
  const [draftRevision, refreshDraft] = useState(0);
  const entries = useMemo(
    () =>
      allCuts.toReversed().map((item) => ({
        value: item.version,
        title: t.edit.versionLabel(item.version),
        description: requestLabel(item, t),
        detail: formatFramesShort(cutDurationFrames(item), fps),
        time:
          (Number.isFinite(Date.parse(item.createdAt)) ? t.history.dateTime(item.createdAt) : "") +
          (item.parentVersion ? t.history.from(item.parentVersion) : ""),
      })),
    [allCuts, t, fps],
  );
  const fill = (text: string) => {
    const draft = correctionDraft(cut);
    draft.write(text);
    draft.clearRequest();
    refreshDraft((n) => n + 1);
    requestAnimationFrame(() => input.current?.focus());
  };
  const durationText = formatFramesShort(totalFrames, fps);
  const deltaSeconds = Math.round(changedIds.durationDeltaFrames / fps);
  const detail =
    previousCut && deltaSeconds !== 0
      ? deltaSeconds < 0
        ? t.edit.versionShorter(Math.abs(deltaSeconds))
        : t.edit.versionLonger(deltaSeconds)
      : t.edit.versionScenesAndShots(cut.scenes.length, cut.video.length);

  const notedChanges = changesByCutId.get(cut.id) ?? [];
  const prompt = requestLabel(cut, t);
  const bulletItems = notedChanges.map((text, idx) => ({
    id: `note-${idx}`,
    text,
    changed: Boolean(previousCut),
  }));

  const suggestions = buildRevisionSuggestions(cut, fps, t.edit.suggestions);
  const actions = previousCut
    ? [
        {
          id: "revert",
          label: t.edit.revertToVersion(previousCut.version),
          onClick: onBack,
        },
      ]
    : suggestions.map((label, idx) => ({
        id: `sug-${idx + 1}`,
        label,
        disabled: Boolean(busyReason) || !canRevise,
        onClick: () => {
          const current = input.current?.value ?? "";
          fill(current ? current + "\n" + label : label);
        },
      }));

  const request = correction && !correction.pause ? correction : undefined;
  const conversationMessages: Array<ConversationMessage> = request
    ? [{ id: "request-" + cut.id, role: "user", text: request.text }]
    : [
        // A film can be made from footage alone.
        ...(prompt ? [{ id: `u-${cut.id}`, role: "user" as const, text: prompt }] : []),
        {
          id: `a-${cut.id}`,
          role: "assistant",
          heading: t.edit.versionReady(cut.version, durationText, detail),
          changes: bulletItems,
          actions,
        },
      ];
  return (
    <aside className="flex min-h-0 w-72 shrink-0 flex-col border-l border-border-subtle bg-sidebar xl:w-80 2xl:w-96">
      <Conversation
        title={t.edit.conversationTitle}
        className="rounded-none border-0"
        headerActions={
          <HistoryPicker
            keepVisible={input}
            entries={entries}
            value={cut.version}
            label={t.edit.versionLabel(cut.version)}
            title={t.history.title}
            search={t.history.search}
            empty={t.history.empty}
            onSelect={onSelectVersion}
          />
        }
        messages={conversationMessages}
        response={
          request ? (
            request.error ? (
              <CorrectionStatus
                title={request.error === "cancelled" ? t.common.cancelled : t.history.failureTitle}
                reason={
                  request.error === "cancelled"
                    ? t.history.unchangedFilm
                    : reason(request.error, request.tool, t) + " " + t.history.unchangedFilm
                }
                retry={t.common.retry}
                edit={t.history.edit}
                busy={!!busyReason}
                onRetry={() => {
                  input.current?.focus();
                  onRevise(request.text);
                }}
                onEdit={() => {
                  const current = input.current?.value ?? "";
                  onEditRequest();
                  fill(current ? request.text + "\n" + current : request.text);
                }}
              />
            ) : (
              <JobStatus
                label={t.edit.thinkingLabel}
                detail={formatElapsedSeconds(reviseElapsed)}
                cancel={t.common.cancel}
                onCancel={onCancel}
              />
            )
          ) : null
        }
        footer={
          <div className="flex flex-col gap-2">
            <Draft
              key={cut.id + "-" + draftRevision + (request?.text ?? "")}
              cut={cut}
              input={input}
              busyReason={busyReason}
              canRevise={canRevise}
              correction={correction}
              onEditRequest={onEditRequest}
              onRevise={onRevise}
              t={t}
            />
            {toolLine}
          </div>
        }
      />
    </aside>
  );
}
