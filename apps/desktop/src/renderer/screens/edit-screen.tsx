import { filmUse, findVoiceProblems } from "@magpiecut/core";
import type {
  ClipId,
  Cut,
  CutEdit,
  FootageItem,
  Preview,
  Project,
  VideoClip,
} from "@magpiecut/core";
import type { CutPreviewHandle } from "@magpiecut/render/preview";
import { Button, FilmIcon, ScrollArea, SegmentedControl } from "@magpiecut/ui";
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createLiveValue } from "../hooks/live-value.ts";
import type { SoundLevels, VoiceOption } from "../hooks/use-edit-session.ts";
import { useListen } from "../hooks/use-listen.ts";
import { useSpaceToPlay } from "../hooks/use-space-to-play.ts";
import type { Messages } from "../i18n/index.ts";
import {
  computeChangedIds,
  cutDurationFrames,
  describeCutContents,
  findCutVoiceProblems,
  findFilmLimit,
} from "../rules/edit-rules.ts";
import { AudioPanel } from "./edit/audio-panel.tsx";
import type { Narration } from "./edit/audio-panel.tsx";
import type { Correction } from "../hooks/use-jobs.ts";
import { ConversationPanel } from "./edit/conversation-panel.tsx";
import { FootagePanel } from "./edit/footage-panel.tsx";
import { PreviewPanel } from "./edit/preview-panel.tsx";
import { ScriptPanel } from "./edit/script-panel.tsx";
import { ShotInspector } from "./edit/shot-inspector.tsx";
import { TimelinePanel } from "./edit/timeline-panel.tsx";

export interface EditScreenProps {
  readonly project: Project;
  readonly cut: Cut | null;
  readonly previousCut: Cut | undefined;
  readonly allCuts: ReadonlyArray<Cut>;
  readonly preview: Preview | null;
  readonly soundLevels: SoundLevels;
  readonly assets: ReadonlyArray<FootageItem>;
  readonly changesByCutId: ReadonlyMap<string, ReadonlyArray<string>>;
  readonly leftTab: LeftTab;
  readonly onLeftTabChange: (tab: LeftTab) => void;
  readonly narration: Narration;
  /** The first line that limited the film when the user asked to see them. Null shows none. */
  readonly limitsShownFrom: ClipId | null;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly notice?: ReactNode;
  readonly correction: Correction | undefined;
  readonly onCancel: () => void;
  readonly onBack: () => void;
  readonly onEditRequest: () => void;
  readonly revisingStartedAt: number | null;
  readonly preparingMedia: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
  readonly canRevise: boolean;
  readonly revisionToolLine?: ReactNode;
  readonly onSelectVersion: (version: number) => void;
  readonly onRevise: (instruction: string) => void;
  readonly onManualEdit: (edit: CutEdit) => Promise<boolean>;
  readonly onTimelineClipContextMenu: (clip: VideoClip, fps: number, onJump: () => void) => void;
  readonly onPrepareMedia: () => void;
  readonly onRecordVoiceOver: (
    voiceId: string,
    corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
  ) => void;
  readonly onPickMusic: () => void;
  readonly onRemoveMusic: () => void;
  readonly onBackToFootage: () => void;
  readonly updateNotice?: ReactNode;
  readonly t: Messages;
}

export type LeftTab = "script" | "footage" | "audio";

/** What the panels share. Each panel is in its own file in `edit/`. */
export function EditScreen({
  project,
  cut,
  previousCut,
  allCuts,
  preview,
  soundLevels,
  assets,
  changesByCutId,
  leftTab,
  onLeftTabChange,
  narration,
  limitsShownFrom,
  voices,
  onlyBasicVoices,
  selectedVoiceId,
  onSelectVoiceId,
  notice,
  correction,
  onCancel,
  onBack,
  onEditRequest,
  revisingStartedAt,
  preparingMedia,
  recordingVoice,
  busyReason,
  canRevise,
  revisionToolLine,
  onSelectVersion,
  onRevise,
  onManualEdit,
  onTimelineClipContextMenu,
  onPrepareMedia,
  onRecordVoiceOver,
  onPickMusic,
  onRemoveMusic,
  onBackToFootage,
  updateNotice,
  t,
}: EditScreenProps) {
  const [playhead] = useState(() => createLiveValue(0));
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const previewRef = useRef<CutPreviewHandle | null>(null);
  const cutContents = useMemo(() => (cut ? describeCutContents(cut) : null), [cut]);

  const fps = Math.max(1, Math.round(project.frameRate.numerator / project.frameRate.denominator));
  const totalFrames = useMemo(() => (cut ? Math.max(1, cutDurationFrames(cut)) : 1), [cut]);

  const seekToFrame = useCallback(
    (frame: number) => {
      const clamped = Math.max(0, Math.min(totalFrames - 1, Math.round(frame)));
      playhead.set(clamped);
      previewRef.current?.seekTo(clamped);
    },
    [playhead, totalFrames],
  );

  const listening = useListen(narration.getRecordingUrl);
  const recordingStep = narration.own.line?.step._tag;
  const playLocked = recordingStep === "Starting" || recordingStep === "Recording";
  const togglePlay = () => {
    if (!playLocked) {
      listening.stop();
      previewRef.current?.toggle();
    }
  };
  const editorRef = useRef<HTMLDivElement>(null);
  useSpaceToPlay(editorRef, togglePlay);

  const changedIds = useMemo(
    () => computeChangedIds(previousCut, cut ?? undefined),
    [previousCut, cut],
  );

  const voiceProblems = useMemo(
    () => (cut ? findCutVoiceProblems(cut, findVoiceProblems(cut, project.frameRate)) : []),
    [cut, project.frameRate],
  );

  const voiceProblemIds = useMemo(
    () => new Set<string>(voiceProblems.map((p) => p.lineId)),
    [voiceProblems],
  );

  const limitingLineIds = useMemo(
    () =>
      cut && limitsShownFrom !== null ? (findFilmLimit(cut, filmUse(cut))?.lineIds ?? []) : [],
    [cut, limitsShownFrom],
  );

  const selectClip = useCallback(
    (id: string | null) => {
      setSelectedClipId(id);
      if (id && voiceProblemIds.has(id)) {
        onLeftTabChange("audio");
      }
    },
    [onLeftTabChange, voiceProblemIds],
  );

  if (!cut) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas p-8 text-center">
        <FilmIcon size={28} className="text-muted" />
        <h2 className="m-0 text-lg font-semibold text-ink">{t.edit.noCutTitle}</h2>
        <p className="m-0 max-w-md text-sm text-secondary">{t.edit.noCutDescription}</p>
        <Button variant="primary" onClick={onBackToFootage}>
          {t.app.nav.footage}
        </Button>
      </div>
    );
  }

  const selectedClip = cut.video.find(({ id }) => id === selectedClipId);
  const selectedSource =
    selectedClip &&
    [...assets, ...(preview?.media ?? [])].find((item) =>
      "assetId" in item ? item.assetId === selectedClip.assetId : item.id === selectedClip.assetId,
    );

  return (
    <div ref={editorRef} className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Top 3-column workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left sidebar: Script / Footage / Audio */}
        <aside className="flex w-56 shrink-0 flex-col gap-3 border-r border-border-subtle bg-sidebar p-3 xl:w-64 2xl:w-72">
          <SegmentedControl
            ariaLabel={t.edit.tabs.script}
            value={leftTab}
            onValueChange={(value) => {
              if (value === "script" || value === "footage" || value === "audio") {
                onLeftTabChange(value);
              }
            }}
            options={[
              { value: "script", label: t.edit.tabs.script },
              { value: "footage", label: t.edit.tabs.footage },
              { value: "audio", label: t.edit.tabs.audio },
            ]}
            fill
          />

          <ScrollArea ariaLabel={t.edit.tabs[leftTab]} className="min-h-0 flex-1">
            {leftTab === "script" ? (
              <ScriptPanel
                cut={cut}
                fps={fps}
                changedIds={changedIds}
                playhead={playhead}
                onSeek={seekToFrame}
              />
            ) : leftTab === "footage" ? (
              <FootagePanel
                cut={cut}
                assets={assets}
                selectedClipId={selectedClipId}
                onSelectShot={(clip) => {
                  setSelectedClipId(clip.id);
                  seekToFrame(clip.startFrame);
                }}
                t={t}
              />
            ) : (
              <AudioPanel
                cut={cut}
                brief={project.brief}
                fps={fps}
                voices={voices}
                onlyBasicVoices={onlyBasicVoices}
                selectedVoiceId={selectedVoiceId}
                onSelectVoiceId={onSelectVoiceId}
                voiceProblems={voiceProblems}
                hasUnrecordedScript={cutContents?.hasUnrecordedScript ?? false}
                recordingVoice={recordingVoice}
                busyReason={busyReason}
                narration={narration}
                listening={listening}
                limitingLineIds={limitingLineIds}
                focusedLineId={limitsShownFrom}
                onSilenceFilm={() => previewRef.current?.pause()}
                onRecordVoiceOver={onRecordVoiceOver}
                onPickMusic={onPickMusic}
                onRemoveMusic={onRemoveMusic}
                t={t}
              />
            )}
          </ScrollArea>

          {leftTab === "footage" && selectedClip && selectedSource ? (
            <ShotInspector
              clip={selectedClip}
              source={selectedSource}
              film={project}
              fps={fps}
              busyReason={busyReason}
              onManualEdit={onManualEdit}
              t={t}
            />
          ) : null}

          {updateNotice ? <div className="shrink-0">{updateNotice}</div> : null}
        </aside>

        <PreviewPanel
          notice={notice}
          project={project}
          cut={cut}
          preview={preview}
          previewRef={previewRef}
          playhead={playhead}
          totalFrames={totalFrames}
          fps={fps}
          voiceProblem={voiceProblems[0]}
          preparingMedia={preparingMedia}
          busyReason={busyReason}
          playLocked={playLocked}
          onTogglePlay={togglePlay}
          onSeek={seekToFrame}
          onManualEdit={onManualEdit}
          onPrepareMedia={onPrepareMedia}
          onShortenLine={() => onLeftTabChange("audio")}
          t={t}
        />

        <ConversationPanel
          cut={cut}
          previousCut={previousCut}
          allCuts={allCuts}
          totalFrames={totalFrames}
          fps={fps}
          changedIds={changedIds}
          changesByCutId={changesByCutId}
          correction={correction}
          onCancel={onCancel}
          onBack={onBack}
          onEditRequest={onEditRequest}
          revisingStartedAt={revisingStartedAt}
          busyReason={busyReason}
          canRevise={canRevise}
          toolLine={revisionToolLine}
          onSelectVersion={onSelectVersion}
          onRevise={onRevise}
          t={t}
        />
      </div>

      <TimelinePanel
        project={project}
        cut={cut}
        soundLevels={soundLevels}
        playhead={playhead}
        totalFrames={totalFrames}
        fps={fps}
        changedIds={changedIds}
        voiceProblemIds={voiceProblemIds}
        limitingLineIds={limitingLineIds}
        selectedClipId={selectedClipId}
        inviteToRecord={Boolean(cutContents?.hasUnrecordedScript) && leftTab !== "audio"}
        onSelectClip={selectClip}
        onSeek={seekToFrame}
        onManualEdit={onManualEdit}
        onClipContextMenu={onTimelineClipContextMenu}
        onOpenAudio={() => onLeftTabChange("audio")}
        t={t}
      />
    </div>
  );
}
