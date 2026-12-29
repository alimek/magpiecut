import { OWN_VOICE_ID } from "@magpiecut/core";
import type { VoiceLine } from "@magpiecut/core";
import {
  AlertTriangleIcon,
  Badge,
  Button,
  CloseIcon,
  FolderOpenIcon,
  IconButton,
  LoaderIcon,
  Menu,
  MicIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  TextField,
  TrashIcon,
} from "@magpiecut/ui";
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { useElapsedSeconds } from "../../hooks/use-elapsed.ts";
import type { OwnVoiceStep } from "../../hooks/use-own-voice.ts";
import type { Messages } from "../../i18n/index.ts";
import { formatElapsedSeconds, formatFramesShort } from "../../rules/edit-rules.ts";
import type { CutVoiceProblem } from "../../rules/edit-rules.ts";

/** What the user can do with one line. */
interface VoiceLineActions {
  readonly onTextChange: (text: string) => void;
  readonly onApply: () => void;
  readonly onListen: () => void;
  readonly onStopListening: () => void;
  readonly onRecord: () => void;
  /** After the app has said that macOS will ask. */
  readonly onContinue: () => void;
  readonly onStop: () => void;
  /** Also leaves a question or a failure. */
  readonly onDiscard: () => void;
  readonly onRetry: () => void;
  readonly onImport: () => void;
  readonly onRemoveRecording: () => void;
  readonly onOpenMicrophoneSettings: () => void;
}

export interface VoiceLineCardProps {
  readonly number: number;
  readonly line: VoiceLine;
  readonly fps: number;
  /** Words that aren't in the film yet. */
  readonly draft: string | undefined;
  readonly voiceName: string | undefined;
  readonly problem: CutVoiceProblem | undefined;
  /** What this line keeps the whole film from. */
  readonly limit: "private" | "nonCommercial" | null;
  /** The user was brought to this line, so it scrolls into view with focus. */
  readonly takesFocus: boolean;
  readonly step: OwnVoiceStep | null;
  readonly listening: boolean;
  /** Another line is being recorded, or its recording isn't saved yet. */
  readonly recordingElsewhere: boolean;
  readonly busyReason: string | null;
  readonly actions: VoiceLineActions;
  readonly t: Messages;
}

function Warning({ children }: { readonly children: ReactNode }) {
  return (
    <p role="status" className="m-0 flex items-start gap-1 text-xs text-warning">
      <AlertTriangleIcon size={12} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** A question about the microphone, with its answer below it. */
function Question({
  text,
  answer,
  onAnswer,
  onDismiss,
  t,
}: {
  readonly text: string;
  readonly answer: string;
  readonly onAnswer: () => void;
  readonly onDismiss: () => void;
  readonly t: Messages;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p role="status" className="m-0 text-xs text-secondary">
        {text}
      </p>
      <div className="flex items-center gap-1">
        <Button size="sm" onClick={onAnswer}>
          {answer}
        </Button>
        <IconButton
          size="sm"
          label={t.edit.voiceLine.notNow}
          icon={<CloseIcon size={14} />}
          onClick={onDismiss}
        />
      </div>
    </div>
  );
}

function RecordingRow({
  startedAt,
  actions,
  t,
}: {
  readonly startedAt: number;
  readonly actions: VoiceLineActions;
  readonly t: Messages;
}) {
  const seconds = useElapsedSeconds(startedAt);
  return (
    <div className="flex min-h-control-sm items-center gap-1">
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full bg-danger" />
        <span role="status" className="sr-only">
          {t.edit.voiceLine.recording}
        </span>
        <span className="font-mono text-xs text-ink tabular-nums">
          {formatElapsedSeconds(seconds)}
        </span>
      </span>
      <Button size="sm" leadingIcon={<StopIcon size={14} />} onClick={actions.onStop}>
        {t.edit.voiceLine.stop}
      </Button>
      <IconButton
        size="sm"
        label={t.edit.voiceLine.discardRecording}
        icon={<CloseIcon size={14} />}
        onClick={actions.onDiscard}
      />
    </div>
  );
}

/** Who speaks the line, and recording it yourself. */
function VoiceLineSource({
  line,
  voiceName,
  step,
  listening,
  recordingElsewhere,
  busyReason,
  actions,
  t,
}: Omit<VoiceLineCardProps, "number" | "fps" | "draft" | "problem" | "limit" | "takesFocus">) {
  const text = t.edit.voiceLine;
  switch (step?._tag) {
    case "AskingMicrophone":
      return (
        <Question
          text={text.askMicrophone}
          answer={text.continue}
          onAnswer={actions.onContinue}
          onDismiss={actions.onDiscard}
          t={t}
        />
      );
    case "MicrophoneDenied":
      return (
        <Question
          text={text.microphoneDenied}
          answer={text.openSettings}
          onAnswer={actions.onOpenMicrophoneSettings}
          onDismiss={actions.onDiscard}
          t={t}
        />
      );
    case "Recording":
      return <RecordingRow startedAt={step.startedAt} actions={actions} t={t} />;
    case "Starting":
    case "Saving":
      return (
        <p role="status" className="m-0 flex min-h-control-sm items-center gap-1.5">
          <LoaderIcon
            size={12}
            className="shrink-0 animate-spin text-muted motion-reduce:animate-none"
          />
          <span className="text-xs text-muted">
            {step._tag === "Starting" ? text.starting : text.saving}
          </span>
        </p>
      );
    case "NotSaved":
      return (
        <div className="flex min-h-control-sm flex-wrap items-center gap-1">
          <span role="status" className="flex-1 text-xs text-secondary">
            {step.error === "Busy" ? text.busy : text.notSaved}
          </span>
          <Button size="sm" onClick={actions.onRetry}>
            {t.common.retry}
          </Button>
          <IconButton
            size="sm"
            label={text.discardRecording}
            icon={<CloseIcon size={14} />}
            onClick={actions.onDiscard}
          />
        </div>
      );
    default:
      break;
  }

  if (!line.recording) {
    return (
      <div className="flex min-h-control-sm flex-wrap items-center gap-1">
        <span className="flex-1 text-xs whitespace-nowrap text-muted">{text.noRecording}</span>
        <span className="flex items-center gap-1">
          <Button
            size="sm"
            leadingIcon={<MicIcon size={14} />}
            disabled={recordingElsewhere}
            onClick={actions.onRecord}
          >
            {text.record}
          </Button>
          <IconButton
            size="sm"
            label={text.importFile}
            icon={<FolderOpenIcon size={14} />}
            disabled={recordingElsewhere || busyReason !== null}
            onClick={actions.onImport}
          />
        </span>
      </div>
    );
  }

  const own = line.recording.voiceId === OWN_VOICE_ID;
  return (
    <div className="flex min-h-control-sm items-center gap-1">
      {own ? (
        <span className="flex min-w-0 flex-1 items-center gap-1 text-xs font-medium text-ink">
          <MicIcon size={12} className="shrink-0 text-positive" />
          <span className="truncate">{text.yourVoice}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-xs text-secondary">
          {voiceName ?? text.anotherVoice}
        </span>
      )}
      <IconButton
        size="sm"
        label={listening ? t.edit.pause : text.listen}
        icon={listening ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
        onClick={listening ? actions.onStopListening : actions.onListen}
      />
      <IconButton
        size="sm"
        label={own ? text.recordAgain : text.recordYourself}
        icon={<MicIcon size={14} />}
        disabled={recordingElsewhere}
        onClick={actions.onRecord}
      />
      <Menu
        align="end"
        trigger={<IconButton size="sm" label={text.more} icon={<MoreHorizontalIcon size={14} />} />}
        items={[
          {
            kind: "item",
            value: "import",
            label: text.importFile,
            icon: <FolderOpenIcon size={14} />,
            disabled: recordingElsewhere || busyReason !== null,
          },
          {
            kind: "item",
            value: "remove",
            label: text.removeRecording,
            icon: <TrashIcon size={14} />,
            disabled: recordingElsewhere || busyReason !== null,
          },
        ]}
        onAction={(value) =>
          value === "import" ? actions.onImport() : actions.onRemoveRecording()
        }
      />
    </div>
  );
}

/** One line of the voice-over: what it says, who speaks it, and what is wrong with it. */
export function VoiceLineCard(props: VoiceLineCardProps) {
  const { number, line, fps, draft, problem, limit, takesFocus, step, busyReason, actions, t } =
    props;
  const text = t.edit.voiceLine;
  const labelId = useId();
  const card = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLDivElement>(null);
  const time = formatFramesShort(line.startFrame, fps);
  const recording = step?._tag === "Recording";

  // The button that was pressed is gone in the next step. Focus moves to what comes next, so the
  // keyboard and VoiceOver stay on the line.
  const stepTag = step?._tag;
  const shownStep = useRef(stepTag);
  useEffect(() => {
    if (shownStep.current === stepTag) {
      return;
    }
    shownStep.current = stepTag;
    const focused = document.activeElement;
    if (focused === null || focused === document.body || focused === card.current) {
      (source.current?.querySelector("button") ?? card.current)?.focus();
    }
  }, [stepTag]);

  useEffect(() => {
    if (takesFocus) {
      card.current?.focus();
    }
  }, [takesFocus]);

  return (
    <div
      ref={card}
      role="group"
      tabIndex={-1}
      aria-labelledby={labelId}
      className={`flex flex-col gap-1.5 rounded-md border bg-card p-2 outline-none focus-visible:outline-2 focus-visible:outline-focus ${
        recording ? "border-danger" : problem ? "border-warning" : "border-border-subtle"
      }`}
    >
      <div className="flex min-h-badge-sm flex-wrap items-center gap-x-2 gap-y-1">
        <span id={labelId} className="flex items-center gap-2">
          <span className="text-xs font-medium text-secondary">{text.lineLabel(number)}</span>
          <span className="font-mono text-xs text-muted tabular-nums">{time}</span>
        </span>
        <span className="flex-1" />
        {draft !== undefined ? <Badge tone="accent">{text.changed}</Badge> : null}
        {limit ? <Badge>{text.use[limit]}</Badge> : null}
      </div>

      {recording ? (
        <p className="m-0 text-base font-medium text-ink">{draft ?? line.text}</p>
      ) : (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft?.trim() && busyReason === null) {
              actions.onApply();
            }
          }}
        >
          <TextField
            ariaLabel={text.fieldLabel(number, time)}
            value={draft ?? line.text}
            onValueChange={actions.onTextChange}
          />
          {draft !== undefined ? (
            <>
              {line.recording?.voiceId === OWN_VOICE_ID ? (
                <p className="m-0 text-xs text-secondary">{text.changedOwnVoice}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!draft.trim() || busyReason !== null}
                  {...(busyReason !== null ? { title: busyReason } : null)}
                >
                  {text.apply}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    card.current?.querySelector("input")?.focus();
                    actions.onTextChange(line.text);
                  }}
                >
                  {text.discardWords}
                </Button>
              </div>
            </>
          ) : null}
        </form>
      )}

      <div ref={source}>
        <VoiceLineSource {...props} />
      </div>

      {step?._tag === "Rejected" ? (
        <Warning>{text.rejected(step.reason)}</Warning>
      ) : problem && !recording ? (
        <Warning>
          {problem._tag === "VoiceLineLeftOut"
            ? text.leftOut
            : text.cutOff((problem.missingFrames / fps).toFixed(1))}
        </Warning>
      ) : null}
    </div>
  );
}
