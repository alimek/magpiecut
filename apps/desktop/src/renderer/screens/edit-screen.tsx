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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createLiveValue } from "../hooks/live-value.ts";
import type { SoundLevels, VoiceOption } from "../hooks/use-edit-session.ts";
import type { Messages } from "../i18n/index.ts";
import {
  computeChangedIds,
  cutDurationFrames,
  describeCutContents,
  findCutVoiceProblems,
} from "../rules/edit-rules.ts";
import type { CutVoiceProblem } from "../rules/edit-rules.ts";
import { AudioPanel } from "./edit/audio-panel.tsx";
import { ConversationPanel } from "./edit/conversation-panel.tsx";
import { FootagePanel } from "./edit/footage-panel.tsx";
import { PreviewPanel } from "./edit/preview-panel.tsx";
import { ScriptPanel } from "./edit/script-panel.tsx";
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
  readonly reportedVoiceProblems: ReadonlyArray<CutVoiceProblem>;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly revising: boolean;
  readonly revisingStartedAt: number | null;
  readonly preparingMedia: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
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
  readonly onBackToFootage: () => void;
  readonly updateNotice?: ReactNode;
  readonly t: Messages;
}

type LeftTab = "script" | "footage" | "audio";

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
  reportedVoiceProblems,
  voices,
  onlyBasicVoices,
  selectedVoiceId,
  onSelectVoiceId,
  revising,
  revisingStartedAt,
  preparingMedia,
  recordingVoice,
  busyReason,
  onSelectVersion,
  onRevise,
  onManualEdit,
  onTimelineClipContextMenu,
  onPrepareMedia,
  onRecordVoiceOver,
  onPickMusic,
  onBackToFootage,
  updateNotice,
  t,
}: EditScreenProps) {
  const [leftTab, setLeftTab] = useState<LeftTab>("script");
  const [playhead, setPlayhead] = useState(() => createLiveValue(0));
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  // The timeline lives for the whole project. Playback and voice drafts belong to one version.
  const [voiceDrafts, setVoiceDrafts] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(cut?.id);
  if (version !== cut?.id) {
    setVersion(cut?.id);
    setPlayhead(createLiveValue(0));
    setVoiceDrafts({});
  }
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

  // Keyboard playback control (Space to play/pause when not typing in an input)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target !== null &&
        typeof target === "object" &&
        (("tagName" in target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) ||
          ("isContentEditable" in target && target.isContentEditable === true))
      ) {
        return;
      }
      if (!event.defaultPrevented && event.code === "Space" && cut && preview) {
        event.preventDefault();
        previewRef.current?.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cut, preview]);

  const changedIds = useMemo(
    () => computeChangedIds(previousCut, cut ?? undefined),
    [previousCut, cut],
  );

  const voiceProblems = useMemo(
    () => (cut ? findCutVoiceProblems(cut, reportedVoiceProblems) : []),
    [cut, reportedVoiceProblems],
  );

  const voiceProblemIds = useMemo(
    () => new Set<string>(voiceProblems.map((p) => p.lineId)),
    [voiceProblems],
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

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Top 3-column workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left sidebar: Script / Footage / Audio */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-sidebar p-3">
          <SegmentedControl
            ariaLabel={t.edit.tabs.script}
            value={leftTab}
            onValueChange={(value) => {
              if (value === "script" || value === "footage" || value === "audio") {
                setLeftTab(value);
              }
            }}
            options={[
              { value: "script", label: t.edit.tabs.script },
              { value: "footage", label: t.edit.tabs.footage },
              { value: "audio", label: t.edit.tabs.audio },
            ]}
            fill
            className="mb-3"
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
                voiceDrafts={voiceDrafts}
                onVoiceDraftChange={(lineId, text) =>
                  setVoiceDrafts((prev) => ({ ...prev, [lineId]: text }))
                }
                voiceProblemIds={voiceProblemIds}
                hasUnrecordedScript={cutContents?.hasUnrecordedScript ?? false}
                recordingVoice={recordingVoice}
                busyReason={busyReason}
                onRecordVoiceOver={onRecordVoiceOver}
                onPickMusic={onPickMusic}
                t={t}
              />
            )}
          </ScrollArea>

          {updateNotice ? <div className="mt-3 shrink-0">{updateNotice}</div> : null}
        </aside>

        <PreviewPanel
          key={cut.id}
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
          onSeek={seekToFrame}
          onManualEdit={onManualEdit}
          onPrepareMedia={onPrepareMedia}
          onShortenLine={() => setLeftTab("audio")}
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
          revising={revising}
          revisingStartedAt={revisingStartedAt}
          busyReason={busyReason}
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
        selectedClipId={selectedClipId}
        inviteToRecord={Boolean(cutContents?.hasUnrecordedScript) && leftTab !== "audio"}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          if (id && voiceProblemIds.has(id)) {
            setLeftTab("audio");
          }
        }}
        onSeek={seekToFrame}
        onManualEdit={onManualEdit}
        onClipContextMenu={onTimelineClipContextMenu}
        onOpenAudio={() => setLeftTab("audio")}
        t={t}
      />
    </div>
  );
}
