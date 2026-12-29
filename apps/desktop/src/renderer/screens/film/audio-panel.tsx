import { OWN_VOICE_ID } from "@magpiecut/core";
import type { ClipId, Cut, Project, VoiceLine } from "@magpiecut/core";
import {
  Badge,
  Button,
  MicIcon,
  MusicIcon,
  PanelNotice,
  PickerButton,
  Select,
} from "@magpiecut/ui";
import { useRef, useEffect, useMemo, useState } from "react";
import type { VoiceOption } from "../../hooks/use-edit-session.ts";
import type { Listening } from "../../hooks/use-listen.ts";
import type { OwnVoice } from "../../hooks/use-own-voice.ts";
import type { Messages } from "../../i18n/index.ts";
import { extractMusicKeywords, sortVoicesByQuality } from "../../rules/edit-rules.ts";
import type { CutVoiceProblem } from "../../rules/edit-rules.ts";
import type { LineDrafts } from "../../rules/voice-drafts.ts";
import { VoiceDialog } from "./voice-dialog.tsx";
import { VoiceLineCard } from "./voice-line.tsx";

/** The words of the lines and the user's own voice. They outlive the panel and the version. */
export interface Narration {
  readonly drafts: LineDrafts;
  readonly own: OwnVoice;
  readonly onDraftChange: (lineId: ClipId, text: string) => void;
  /** Puts the typed words of one line into the film. */
  readonly onApplyLine: (line: VoiceLine) => void;
  readonly onRecordLine: (lineId: ClipId) => void;
  readonly onContinueRecording: (lineId: ClipId) => void;
  readonly onImportLine: (lineId: ClipId) => void;
  readonly onRemoveRecording: (lineId: ClipId) => void;
  readonly getRecordingUrl: (lineId: ClipId) => Promise<string | null>;
}

export interface AudioPanelProps {
  readonly cut: Cut;
  readonly brief: Project["brief"];
  readonly fps: number;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly voiceProblems: ReadonlyArray<CutVoiceProblem>;
  readonly hasUnrecordedScript: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
  readonly narration: Narration;
  readonly listening: Listening;
  /** The lines that keep the film from being published, in order. Empty unless asked for. */
  readonly limitingLineIds: ReadonlyArray<string>;
  /** The line the user was brought to. */
  readonly focusedLineId: ClipId | null;
  /** The film must not play into the microphone or over a recording. */
  readonly onSilenceFilm: () => void;
  readonly onRecordVoiceOver: (
    voiceId: string,
    corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
  ) => void;
  readonly musicSelected: boolean;
  readonly onLevel: (gainDb: number) => void;
  readonly onPickMusic: () => void;
  readonly onRemoveMusic: () => void;
  readonly t: Messages;
}

export function AudioPanel({
  cut,
  brief,
  fps,
  voices,
  onlyBasicVoices,
  selectedVoiceId,
  onSelectVoiceId,
  voiceProblems,
  hasUnrecordedScript,
  recordingVoice,
  busyReason,
  narration,
  listening,
  limitingLineIds,
  focusedLineId,
  onSilenceFilm,
  onRecordVoiceOver,
  onPickMusic,
  musicSelected,
  onLevel,
  onRemoveMusic,
  t,
}: AudioPanelProps) {
  const text = t.edit.audioPanel;
  const [choosingVoice, setChoosingVoice] = useState(false);
  const sortedVoices = useMemo(() => sortVoicesByQuality(voices), [voices]);
  const musicKeywords = useMemo(
    () => extractMusicKeywords(cut.musicBrief, brief),
    [cut.musicBrief, brief],
  );
  const activeVoice = voices.find(({ id }) => id === selectedVoiceId) ?? sortedVoices[0];
  const lines = cut.voiceScript ?? [];
  const { drafts, own } = narration;
  const ownLines = lines.filter(({ recording }) => recording?.voiceId === OWN_VOICE_ID).length;
  const allOwn = lines.length > 0 && ownLines === lines.length;
  const track = cut.music[0];
  const musicRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (musicSelected) {
      musicRef.current?.scrollIntoView({ block: "start" });
    }
  }, [musicSelected]);

  // Nothing records or plays once its line can't be seen.
  const { leave } = own;
  const { stop: stopListening } = listening;
  useEffect(
    () => () => {
      leave();
      stopListening();
    },
    [leave, stopListening],
  );

  const beforeRecording = () => {
    stopListening();
    onSilenceFilm();
  };

  return (
    <div className="flex flex-col gap-4 pr-1">
      {/* Voice-over section */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MicIcon size={13} />
          <span>{text.voiceHeading}</span>
        </div>

        {allOwn ? <PanelNotice tone="positive">{text.ownVoiceNotice}</PanelNotice> : null}
        {onlyBasicVoices ? <PanelNotice tone="warning">{text.onlyBasicNotice}</PanelNotice> : null}

        {activeVoice ? (
          <div className="flex flex-col gap-1">
            <div className="flex min-h-badge-sm items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">{text.voicePickerLabel}</span>
              {activeVoice.use.allows !== "anything" ? (
                <Badge>{t.edit.voiceLine.use[activeVoice.use.allows]}</Badge>
              ) : null}
            </div>
            <PickerButton
              label={text.voicePickerLabel}
              value={`${activeVoice.name} (${text.voiceQuality[activeVoice.quality]})`}
              onClick={() => setChoosingVoice(true)}
            />
          </div>
        ) : null}

        {lines.length === 0 ? (
          <p className="m-0 text-xs text-muted">{text.noVoiceLines}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant={hasUnrecordedScript ? "primary" : "secondary"}
              loading={recordingVoice}
              disabled={
                !activeVoice || busyReason !== null || own.unsaved || (allOwn && drafts.size === 0)
              }
              {...(busyReason ? { title: busyReason } : null)}
              onClick={() => {
                if (activeVoice) {
                  onRecordVoiceOver(
                    activeVoice.id,
                    lines.flatMap(({ id }) => {
                      const words = drafts.get(id);
                      return words === undefined ? [] : [{ id, text: words }];
                    }),
                  );
                }
              }}
              className="w-full"
            >
              {recordingVoice ? text.recordingVoice : text.rerecordVoice}
            </Button>

            <span className="text-xs font-medium text-muted">{text.linesHeading}</span>
            {lines.map((line, index) => {
              const step = own.line?.lineId === line.id ? own.line.step : null;
              const allows = line.recording
                ? (line.recording.use?.allows ?? "private")
                : "anything";
              return (
                <VoiceLineCard
                  key={line.id}
                  number={index + 1}
                  line={line}
                  fps={fps}
                  draft={drafts.get(line.id)}
                  voiceName={voices.find(({ id }) => id === line.recording?.voiceId)?.name}
                  problem={voiceProblems.find(({ lineId }) => lineId === line.id)}
                  // Next to a voice for the whole film, only a mix needs to say which lines.
                  limit={
                    (ownLines > 0 || limitingLineIds.length > 0) && allows !== "anything"
                      ? allows
                      : null
                  }
                  takesFocus={line.id === focusedLineId}
                  step={step}
                  listening={listening.playing === line.id}
                  recordingElsewhere={!step && own.unsaved}
                  busyReason={busyReason}
                  actions={{
                    onTextChange: (words) => narration.onDraftChange(line.id, words),
                    onApply: () => narration.onApplyLine(line),
                    onListen: () => {
                      onSilenceFilm();
                      void listening.listen(line.id);
                    },
                    onStopListening: stopListening,
                    onRecord: () => {
                      beforeRecording();
                      narration.onRecordLine(line.id);
                    },
                    onContinue: () => {
                      beforeRecording();
                      narration.onContinueRecording(line.id);
                    },
                    onStop: own.stop,
                    onDiscard: own.discard,
                    onRetry: own.retry,
                    onImport: () => narration.onImportLine(line.id),
                    onRemoveRecording: () => {
                      stopListening();
                      narration.onRemoveRecording(line.id);
                    },
                    onOpenMicrophoneSettings: own.openSettings,
                  }}
                  t={t}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Music section */}
      <section ref={musicRef} className="flex flex-col gap-2 border-t border-border-subtle pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MusicIcon size={13} />
          <span>{text.musicHeading}</span>
        </div>
        <div className="rounded-md border border-border-subtle bg-card p-2 text-xs">
          <div className="text-muted">{text.currentMusic}</div>
          <div className="mt-0.5 font-medium wrap-anywhere text-ink">
            {cut.music[0]?.title ?? text.noMusicSelected}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="secondary"
            disabled={busyReason !== null}
            {...(busyReason ? { title: busyReason } : null)}
            onClick={onPickMusic}
          >
            {text.pickMusicFile}
          </Button>
          {track ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busyReason !== null}
              {...(busyReason ? { title: busyReason } : null)}
              onClick={onRemoveMusic}
            >
              {text.removeMusic}
            </Button>
          ) : null}
        </div>
        {track ? (
          <Select
            label={t.film.level}
            disabled={!!busyReason}
            value={String(track.gainDb)}
            options={[...new Set([0, -3, -6, -9, -12, -15, -18, -24, -30, -40, -60, track.gainDb])]
              .sort((a, b) => b - a)
              .map((db) => ({ value: String(db), label: db + " dB" }))}
            onValueChange={(value) => onLevel(Number(value))}
          />
        ) : null}
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">{text.suggestedKeywords}</span>
          <div className="flex flex-wrap gap-1">
            {musicKeywords.map((kw) => (
              <Badge key={kw} tone="neutral">
                {kw}
              </Badge>
            ))}
          </div>
        </div>
      </section>

      {choosingVoice && activeVoice ? (
        <VoiceDialog
          voices={sortedVoices}
          selectedVoiceId={activeVoice.id}
          onSelect={onSelectVoiceId}
          onClose={() => setChoosingVoice(false)}
          t={t}
        />
      ) : null}
    </div>
  );
}
