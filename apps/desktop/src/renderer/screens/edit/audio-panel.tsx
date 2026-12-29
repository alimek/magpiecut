import type { ClipId, Cut, Project } from "@magpiecut/core";
import { Badge, Button, MicIcon, MusicIcon, TextField } from "@magpiecut/ui";
import { useMemo } from "react";
import type { VoiceOption } from "../../hooks/use-edit-session.ts";
import type { Messages } from "../../i18n/index.ts";
import {
  extractMusicKeywords,
  formatFramesShort,
  sortVoicesByQuality,
} from "../../rules/edit-rules.ts";

export interface AudioPanelProps {
  readonly cut: Cut;
  readonly brief: Project["brief"];
  readonly fps: number;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly voiceDrafts: Readonly<Record<string, string>>;
  readonly onVoiceDraftChange: (lineId: ClipId, text: string) => void;
  readonly voiceProblemIds: ReadonlySet<string>;
  readonly hasUnrecordedScript: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
  readonly onRecordVoiceOver: (
    voiceId: string,
    corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
  ) => void;
  readonly onPickMusic: () => void;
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
  voiceDrafts,
  onVoiceDraftChange,
  voiceProblemIds,
  hasUnrecordedScript,
  recordingVoice,
  busyReason,
  onRecordVoiceOver,
  onPickMusic,
  t,
}: AudioPanelProps) {
  const sortedVoices = useMemo(() => sortVoicesByQuality(voices), [voices]);
  const musicKeywords = useMemo(
    () => extractMusicKeywords(cut.musicBrief, brief),
    [cut.musicBrief, brief],
  );
  const activeVoiceId = selectedVoiceId || sortedVoices[0]?.id || "";
  const voiceLines = cut.voiceScript ?? cut.voice;
  const handleRerecordVoice = () => {
    const corrections: Array<{ readonly id: ClipId; readonly text: string }> = [];
    for (const line of voiceLines) {
      corrections.push({ id: line.id, text: voiceDrafts[line.id] ?? line.text });
    }
    onRecordVoiceOver(activeVoiceId, corrections);
  };
  return (
    <div className="flex flex-col gap-4 pr-1">
      {/* Voice-over section */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MicIcon size={13} />
          <span>{t.edit.audioPanel.voiceHeading}</span>
        </div>

        <p className="m-0 rounded-md border border-border-subtle bg-card p-2 text-xs text-secondary">
          {t.edit.audioPanel.voiceLicenceNotice}
        </p>

        {onlyBasicVoices ? (
          <p className="m-0 rounded-md border border-warning/40 bg-warning-bg p-2 text-xs text-warning-ink">
            {t.edit.audioPanel.onlyBasicNotice}
          </p>
        ) : null}

        {sortedVoices.length > 0 ? (
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">
              {t.edit.audioPanel.voicePickerLabel}
            </span>
            <select
              aria-label={t.edit.audioPanel.voicePickerLabel}
              value={activeVoiceId}
              onChange={(event) => onSelectVoiceId(event.target.value)}
              className="h-control-md w-full rounded-md border border-border bg-input px-2.5 text-sm text-ink outline-none focus:border-focus"
            >
              {sortedVoices.map((voice) => {
                const qualityLabel =
                  voice.quality === "premium"
                    ? t.edit.audioPanel.voiceQuality.premium
                    : voice.quality === "enhanced"
                      ? t.edit.audioPanel.voiceQuality.enhanced
                      : t.edit.audioPanel.voiceQuality.standard;
                return (
                  <option key={voice.id} value={voice.id}>
                    {voice.name} ({qualityLabel})
                  </option>
                );
              })}
            </select>
          </label>
        ) : null}

        {voiceLines.length === 0 ? (
          <p className="m-0 text-xs text-muted">{t.edit.audioPanel.noVoiceLines}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant={hasUnrecordedScript ? "primary" : "secondary"}
              loading={recordingVoice}
              disabled={sortedVoices.length === 0 || Boolean(busyReason)}
              {...(busyReason ? { title: busyReason } : null)}
              onClick={handleRerecordVoice}
              className="w-full"
            >
              {recordingVoice ? t.edit.audioPanel.recordingVoice : t.edit.audioPanel.rerecordVoice}
            </Button>

            <span className="text-xs font-medium text-muted">{t.edit.audioPanel.linesHeading}</span>
            {voiceLines.map((line) => {
              const hasWarn = voiceProblemIds.has(line.id);
              return (
                <div
                  key={line.id}
                  className="flex flex-col gap-1.5 rounded-md border border-border-subtle bg-card p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted tabular-nums">
                      {formatFramesShort(line.startFrame, fps)}
                    </span>
                    {hasWarn ? <Badge tone="warning">!</Badge> : null}
                  </div>
                  <TextField
                    ariaLabel={t.edit.audioPanel.linesHeading}
                    value={voiceDrafts[line.id] ?? line.text}
                    onValueChange={(next) => onVoiceDraftChange(line.id, next)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Music section */}
      <section className="flex flex-col gap-2 border-t border-border-subtle pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MusicIcon size={13} />
          <span>{t.edit.audioPanel.musicHeading}</span>
        </div>
        <div className="rounded-md border border-border-subtle bg-card p-2 text-xs">
          <div className="text-muted">{t.edit.audioPanel.currentMusic}</div>
          <div className="mt-0.5 font-medium text-ink">
            {cut.music[0]?.title ?? t.edit.audioPanel.noMusicSelected}
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={Boolean(busyReason)}
          {...(busyReason ? { title: busyReason } : null)}
          onClick={onPickMusic}
        >
          {t.edit.audioPanel.pickMusicFile}
        </Button>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">{t.edit.audioPanel.suggestedKeywords}</span>
          <div className="flex flex-wrap gap-1">
            {musicKeywords.map((kw) => (
              <Badge key={kw} tone="neutral">
                {kw}
              </Badge>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
