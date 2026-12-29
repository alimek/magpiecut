import type { Cut } from "@magpiecut/core";
import { Button, Conversation, PromptField } from "@magpiecut/ui";
import type { ConversationMessage } from "@magpiecut/ui";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { useElapsedSeconds } from "../../hooks/use-elapsed.ts";
import type { Messages } from "../../i18n/index.ts";
import {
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
  readonly revising: boolean;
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

/** What the user asked for, what came of it, and the versions of the film. */
export function ConversationPanel({
  cut,
  previousCut,
  allCuts,
  totalFrames,
  fps,
  changedIds,
  changesByCutId,
  revising,
  revisingStartedAt,
  busyReason,
  canRevise = true,
  toolLine,
  onSelectVersion,
  onRevise,
  t,
}: ConversationPanelProps) {
  const reviseElapsed = useElapsedSeconds(revising ? revisingStartedAt : null);
  const conversationMessages: ReadonlyArray<ConversationMessage> = useMemo(() => {
    const durationText = formatFramesShort(totalFrames, fps);
    const deltaSeconds = Math.round(changedIds.durationDeltaFrames / fps);
    const detail =
      previousCut && deltaSeconds !== 0
        ? deltaSeconds < 0
          ? t.edit.versionShorter(Math.abs(deltaSeconds))
          : t.edit.versionLonger(deltaSeconds)
        : t.edit.versionScenesAndShots(cut.scenes.length, cut.video.length);

    const notedChanges = changesByCutId.get(cut.id) ?? [];
    // The conversation is a live region too. Manual versions store the operation tag.
    const { instruction } = cut;
    const prompt =
      previousCut && notedChanges.length === 0 && isManualChange(instruction, t.edit.manualChanges)
        ? t.edit.manualChanges[instruction]
        : instruction;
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
            onClick: () => onSelectVersion(previousCut.version),
          },
        ]
      : suggestions.map((label, idx) => ({
          id: `sug-${idx + 1}`,
          label,
          disabled: Boolean(busyReason) || !canRevise,
          onClick: () => onRevise(label),
        }));

    return [
      { id: `u-${cut.id}`, role: "user", text: prompt },
      {
        id: `a-${cut.id}`,
        role: "assistant",
        heading: t.edit.versionReady(cut.version, durationText, detail),
        changes: bulletItems,
        actions,
      },
    ];
  }, [
    cut,
    previousCut,
    totalFrames,
    fps,
    changedIds,
    changesByCutId,
    onSelectVersion,
    onRevise,
    busyReason,
    canRevise,
    t,
  ]);
  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-border-subtle bg-sidebar xl:w-80 2xl:w-96">
      <Conversation
        title={t.edit.conversationTitle}
        className="rounded-none border-0"
        headerActions={
          <div className="flex flex-wrap items-center gap-1">
            {allCuts.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={item.version === cut.version ? "primary" : "ghost"}
                onClick={() => onSelectVersion(item.version)}
              >
                {t.edit.versionLabel(item.version)}
              </Button>
            ))}
          </div>
        }
        messages={conversationMessages}
        loading={revising}
        loadingLabel={t.edit.thinkingWithElapsed(formatElapsedSeconds(reviseElapsed))}
        footer={
          <div className="flex flex-col gap-2">
            <PromptField
              placeholder={t.edit.promptPlaceholder}
              ariaLabel={t.edit.promptAriaLabel}
              sendLabel={t.edit.sendLabel}
              loading={revising}
              disabled={Boolean(busyReason) || !canRevise}
              {...(busyReason && !revising ? { description: busyReason } : null)}
              onSubmit={onRevise}
            />
            {toolLine}
          </div>
        }
      />
    </aside>
  );
}
