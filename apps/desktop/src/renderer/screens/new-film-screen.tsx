import { thumbnailUrl, descriptionCounts } from "@magpiecut/core";
import type {
  AssetDescription,
  AssetId,
  Brief,
  DescriptionQuality,
  FootageItem,
  PhotosAccess,
  Project,
  ProjectId,
  Tool,
  ToolId,
  Tools,
} from "@magpiecut/core";
import {
  Banner,
  Button,
  FilmIcon,
  LogoMark,
  PlusIcon,
  ScrollArea,
  SegmentedControl,
  SidebarRow,
  TextField,
  ThumbnailImage,
  ToolGuideCard,
  ToolGuideRow,
} from "@magpiecut/ui";
import type { ReactNode, RefObject } from "react";
import type { Messages } from "../i18n/index.ts";
import { cutDurationFrames, formatFramesShort } from "../rules/edit-rules.ts";
import { getJobBlockReason } from "../rules/tool-rules.ts";

export interface NewFilmScreenProps {
  readonly projects: ReadonlyArray<Project>;
  readonly activeProjectId: ProjectId | null;
  readonly damagedCount: number;
  readonly saveFailed: boolean;
  readonly filmName: string;
  readonly brief: Brief;
  readonly onFilmNameChange: (name: string) => void;
  readonly onBriefChange: (brief: Brief) => void;
  readonly onFlushBrief: () => void;
  readonly onSelectProject: (projectId: ProjectId) => void;
  readonly onFilmContextMenu: (projectId: ProjectId) => void;
  readonly onStartNewFilm: () => void;
  readonly selectedAssets: ReadonlyArray<FootageItem>;
  readonly quality: DescriptionQuality;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly photosAccess: PhotosAccess;
  readonly onOpenPhotosSettings: () => void;
  readonly onOpenPickPhotos: () => void;
  readonly onAddFromDisk: () => void;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly toolGuides: ReadonlyArray<{ readonly id: Tool; readonly name: string }>;
  readonly onOpenToolGuide: (toolId: ToolId) => void;
  readonly onOpenSettings: () => void;
  readonly updateNotice?: ReactNode;
  readonly mainRef?: RefObject<HTMLElement | null>;
  readonly onPrimaryAction: () => void;
  readonly primaryBusy: boolean;
  readonly busyReason: string | null;
  readonly t: Messages;
}

export function NewFilmScreen({
  projects,
  activeProjectId,
  damagedCount,
  saveFailed,
  filmName,
  brief,
  onFilmNameChange,
  onBriefChange,
  onFlushBrief,
  onSelectProject,
  onFilmContextMenu,
  onStartNewFilm,
  selectedAssets,
  descriptions,
  quality,
  photosAccess,
  onOpenPhotosSettings,
  onOpenPickPhotos,
  onAddFromDisk,
  tools,
  toolsLoaded,
  toolGuides,
  onOpenToolGuide,
  onOpenSettings,
  updateNotice,
  mainRef,
  onPrimaryAction,
  primaryBusy,
  busyReason,
  t,
}: NewFilmScreenProps) {
  const hasCut = projects.some(({ id, cuts }) => id === activeProjectId && cuts.length > 0);
  const photosAssets = selectedAssets.filter((item) => item.source === "Photos");
  const diskAssets = selectedAssets.filter((item) => item.source === "Disk");

  const {
    send: toDescribeCount,
    reuse,
    renew,
  } = descriptionCounts(
    selectedAssets.map((item) => item.id),
    descriptions,
    quality,
  );

  const canDescribe = toDescribeCount > 0 && tools.describe !== null;
  const describeBlock =
    toDescribeCount > 0 ? getJobBlockReason("describe", tools, toolsLoaded) : null;
  const describeGuideId = describeBlock?.action === "guide" ? describeBlock.guideToolId : undefined;
  const primaryLabel =
    toDescribeCount > 0
      ? t.newFilm.describeCta(toDescribeCount)
      : selectedAssets.length > 0
        ? t.newFilm.openFootageCta
        : t.newFilm.buildFilmCta;

  const summaryText =
    selectedAssets.length === 0
      ? t.newFilm.noFootageSummary
      : toDescribeCount > 0
        ? t.newFilm.describeSummary(toDescribeCount, reuse, renew)
        : t.newFilm.allDescribedSummary(selectedAssets.length);

  const lengthValue = String(brief.lengthSeconds ?? "auto");
  const voiceValue =
    brief.voiceLanguage === "pl" ? "pl" : brief.voiceLanguage === "none" ? "none" : "en";

  const fullTools = tools.installed.filter(
    (item) => item.canAnswerAsJson && item.canLookAtPictures,
  );
  const onlyFullTool =
    tools.installed.length === 1 && fullTools.length === 1 ? fullTools[0] : undefined;
  const usableTools = tools.installed.filter(
    (item) => item.canAnswerAsJson || item.canLookAtPictures,
  );
  const allAiBlocked =
    tools.installed.length > 0 &&
    usableTools.length === 0 &&
    tools.describe === null &&
    tools.plan === null &&
    (tools.jobs?.some(
      (job) => (job.role === "describe" || job.role === "plan") && job.preference !== null,
    ) ??
      true);
  const guides =
    toolGuides.length > 0
      ? toolGuides
      : ([
          { id: "claude", name: t.tools.fullNames.claude },
          { id: "codex", name: t.tools.fullNames.codex },
          { id: "antigravity", name: t.tools.fullNames.antigravity },
        ] as const);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Left sidebar: Your films */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-sidebar p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <h2 className="m-0 text-sm font-medium text-secondary">{t.newFilm.sidebarHeading}</h2>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={<PlusIcon size={14} />}
            onClick={onStartNewFilm}
          >
            {t.newFilm.newFilmButton}
          </Button>
        </div>

        <ScrollArea ariaLabel={t.newFilm.sidebarHeading} className="min-h-0 flex-1">
          {projects.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-panel px-3 py-6 text-center">
              <LogoMark size={36} />
              <p className="m-0 text-sm font-medium text-ink">{t.newFilm.emptyLibraryTitle}</p>
              <p className="m-0 text-xs text-secondary">{t.newFilm.emptyLibraryDescription}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {projects.map((project) => {
                const latestCut = project.cuts.at(-1);
                const fps = project.frameRate.numerator / project.frameRate.denominator;
                const subtitle = latestCut
                  ? formatFramesShort(cutDurationFrames(latestCut), fps)
                  : t.newFilm.noCutYet;
                const coverId = project.assetIds[0];
                return (
                  <div
                    key={project.id}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onFilmContextMenu(project.id);
                    }}
                  >
                    <SidebarRow
                      title={project.name}
                      subtitle={
                        latestCut &&
                        project.changedAt &&
                        Number.isFinite(Date.parse(project.changedAt))
                          ? subtitle + ", " + t.history.changed(project.changedAt)
                          : subtitle
                      }
                      selected={project.id === activeProjectId}
                      onClick={() => onSelectProject(project.id)}
                      thumbnail={
                        coverId ? (
                          <ThumbnailImage src={thumbnailUrl(coverId)} />
                        ) : (
                          <div className="flex size-full items-center justify-center bg-control text-muted">
                            <FilmIcon size={14} />
                          </div>
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>

        {updateNotice ? <div className="mt-3 shrink-0">{updateNotice}</div> : null}
      </aside>

      {/* Main content */}
      <main
        ref={mainRef}
        tabIndex={-1}
        aria-label={t.newFilm.heading}
        className="min-h-0 flex-1 overflow-y-auto bg-canvas px-8 py-8 outline-none"
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          {saveFailed ? (
            <Banner
              tone="danger"
              title={t.newFilm.saveFailedTitle}
              description={t.newFilm.saveFailedDescription}
              action={
                <Button size="sm" variant="secondary" onClick={onFlushBrief}>
                  {t.common.retry}
                </Button>
              }
            />
          ) : null}

          {damagedCount > 0 ? (
            <Banner
              tone="warning"
              title={t.newFilm.damagedProjectsTitle(damagedCount)}
              description={t.newFilm.damagedProjectsDescription}
            />
          ) : null}

          {toolsLoaded && tools.installed.length === 0 ? (
            <ToolGuideCard
              title={t.tools.noneInstalledTitle}
              description={t.tools.noneInstalledDescription}
              footerNote={t.tools.guideFooterNote}
            >
              {guides.map((guide) => (
                <ToolGuideRow
                  key={guide.id}
                  name={guide.name}
                  description={t.tools.guideDescriptions[guide.id]}
                  actionLabel={t.tools.installGuide}
                  onAction={() => onOpenToolGuide(guide.id)}
                />
              ))}
            </ToolGuideCard>
          ) : toolsLoaded && allAiBlocked ? (
            <Banner
              tone="warning"
              title={t.tools.needsAttentionTitle}
              description={t.tools.needsAttentionDescription}
              action={
                <Button size="sm" variant="secondary" onClick={onOpenSettings}>
                  {t.common.openSettings}
                </Button>
              }
            />
          ) : toolsLoaded && onlyFullTool && projects.length === 0 ? (
            <Banner
              tone="positive"
              title={t.tools.oneToolReadyTitle(t.tools.fullNames[onlyFullTool.id])}
              description={
                onlyFullTool.canMakePictures
                  ? t.tools.oneToolReadyWithPictures
                  : t.tools.oneToolReadyNoPictures
              }
              action={
                <Button size="sm" variant="ghost" onClick={onOpenSettings}>
                  {t.common.openSettings}
                </Button>
              }
            />
          ) : null}

          {photosAccess === "denied" ? (
            <Banner
              tone="warning"
              title={t.newFilm.photosDeniedTitle}
              description={t.newFilm.photosDeniedDescription}
              action={
                <>
                  <Button size="sm" variant="secondary" onClick={onOpenPhotosSettings}>
                    {t.newFilm.openSystemSettings}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={onAddFromDisk}>
                    {t.newFilm.addFromDisk}
                  </Button>
                </>
              }
            />
          ) : photosAccess === "limited" ? (
            <Banner
              tone="neutral"
              title={t.newFilm.photosLimitedTitle}
              description={t.newFilm.photosLimitedDescription}
              action={
                <>
                  <Button size="sm" variant="secondary" onClick={onOpenPhotosSettings}>
                    {t.newFilm.openSystemSettings}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={onAddFromDisk}>
                    {t.newFilm.addFromDisk}
                  </Button>
                </>
              }
            />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {projects.length === 0 ? <LogoMark size={32} /> : null}
              <h1 className="m-0 text-2xl font-semibold text-ink">{t.newFilm.heading}</h1>
            </div>
            <TextField
              value={filmName}
              onValueChange={onFilmNameChange}
              onBlur={onFlushBrief}
              placeholder={t.newFilm.titlePlaceholder}
              ariaLabel={t.newFilm.titleLabel}
              className="w-52"
            />
          </div>

          {/* Prompt card */}
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 transition-colors duration-100 focus-within:border-focus hover:not-focus-within:border-border-strong motion-reduce:transition-none">
            <textarea
              rows={3}
              value={brief.prompt}
              onChange={(event) => onBriefChange({ ...brief, prompt: event.target.value })}
              onBlur={onFlushBrief}
              placeholder={t.newFilm.promptPlaceholder}
              aria-label={t.newFilm.promptAriaLabel}
              className="w-full resize-none border-0 bg-transparent font-sans text-base text-ink outline-none placeholder:text-muted"
            />
            <p className="m-0 text-xs text-muted">{t.newFilm.promptHint}</p>
          </div>

          {/* Footage source summary card */}
          <div className="divide-y divide-border-subtle rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex shrink-0 items-center gap-1">
                  {photosAssets.slice(0, 4).map((asset) => (
                    <div
                      key={asset.id}
                      className="h-thumb-sm-h w-thumb-sm-w overflow-hidden rounded-xs bg-control"
                    >
                      <ThumbnailImage src={thumbnailUrl(asset.id)} />
                    </div>
                  ))}
                  {photosAssets.length === 0 ? (
                    <div className="flex h-thumb-sm-h w-thumb-sm-w items-center justify-center rounded-xs bg-control text-muted">
                      <FilmIcon size={14} />
                    </div>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-md font-medium text-ink">
                    {photosAssets.length > 0
                      ? t.newFilm.photosRowTitle(photosAssets.length)
                      : t.newFilm.photosRowNone}
                  </div>
                  <div className="truncate text-xs text-secondary">
                    {photosAssets.length > 0
                      ? t.newFilm.photosRowSubtitle
                      : t.newFilm.noFootageSummary}
                  </div>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={onOpenPickPhotos}>
                {photosAssets.length > 0 ? t.newFilm.changeSelection : t.newFilm.chooseFromPhotos}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-thumb-sm-h w-thumb-sm-w shrink-0 overflow-hidden rounded-xs bg-control">
                  {diskAssets[0] ? (
                    <ThumbnailImage src={thumbnailUrl(diskAssets[0].id)} />
                  ) : (
                    <div className="flex size-full items-center justify-center text-muted">
                      <FilmIcon size={14} />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-md font-medium text-ink">
                    {diskAssets.length > 0
                      ? t.newFilm.diskRowTitle(diskAssets.length)
                      : t.newFilm.diskRowNone}
                  </div>
                  <div className="truncate text-xs text-secondary">{t.newFilm.diskRowSubtitle}</div>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={onAddFromDisk}>
                {t.newFilm.addFromDisk}
              </Button>
            </div>
          </div>

          {/* 2x2 Brief parameters */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{t.newFilm.lengthLabel}</span>
              <SegmentedControl
                ariaLabel={t.newFilm.lengthLabel}
                value={lengthValue}
                className="self-start"
                onValueChange={(value) => {
                  const { lengthSeconds: _, ...rest } = brief;
                  onBriefChange(
                    value === "auto" ? rest : { ...rest, lengthSeconds: Number(value) },
                  );
                }}
                options={[
                  { value: "auto", label: t.newFilm.lengthOptions.auto },
                  { value: "30", label: t.newFilm.lengthOptions.s30 },
                  { value: "60", label: t.newFilm.lengthOptions.s60 },
                  { value: "90", label: t.newFilm.lengthOptions.s90 },
                  { value: "180", label: t.newFilm.lengthOptions.m3 },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{t.newFilm.aspectLabel}</span>
              <SegmentedControl
                ariaLabel={t.newFilm.aspectLabel}
                value={brief.aspectRatio}
                disabled={hasCut}
                className="self-start"
                onValueChange={(value) => {
                  if (value === "16:9" || value === "9:16" || value === "1:1") {
                    onBriefChange({ ...brief, aspectRatio: value });
                  }
                }}
                options={[
                  { value: "16:9", label: "16:9" },
                  { value: "9:16", label: "9:16" },
                  { value: "1:1", label: "1:1" },
                ]}
              />
              {hasCut ? <span className="text-xs text-muted">{t.newFilm.shapeLocked}</span> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{t.newFilm.paceLabel}</span>
              <SegmentedControl
                ariaLabel={t.newFilm.paceLabel}
                value={brief.pace}
                className="self-start"
                onValueChange={(value) => {
                  if (value === "calm" || value === "dynamic" || value === "onBeat") {
                    onBriefChange({ ...brief, pace: value });
                  }
                }}
                options={[
                  { value: "calm", label: t.newFilm.paceOptions.calm },
                  { value: "dynamic", label: t.newFilm.paceOptions.dynamic },
                  { value: "onBeat", label: t.newFilm.paceOptions.onBeat },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{t.newFilm.voiceLabel}</span>
              <SegmentedControl
                ariaLabel={t.newFilm.voiceLabel}
                value={voiceValue}
                className="self-start"
                onValueChange={(value) => onBriefChange({ ...brief, voiceLanguage: value })}
                options={[
                  { value: "en", label: t.newFilm.voiceOptions.en },
                  { value: "pl", label: t.newFilm.voiceOptions.pl },
                  { value: "none", label: t.newFilm.voiceOptions.none },
                ]}
              />
            </div>
          </div>

          {/* AI tools summary strip */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="grid cursor-pointer grid-cols-2 gap-4 rounded-lg border border-border-subtle bg-transparent px-4 py-3 text-left transition-colors duration-100 hover:bg-card focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none sm:grid-cols-4"
          >
            <div>
              <div className="text-xs text-muted">{t.tools.roles.scriptAndEdit}</div>
              <div className="mt-0.5 text-sm font-semibold text-ink">
                {!toolsLoaded
                  ? t.tools.checking
                  : tools.plan
                    ? t.tools.names[tools.plan.tool]
                    : t.common.off}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">{t.tools.roles.pictures}</div>
              <div className="mt-0.5 text-sm font-semibold text-ink">
                {!toolsLoaded
                  ? t.tools.checking
                  : tools.pictures
                    ? t.tools.names[tools.pictures]
                    : t.common.off}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">{t.tools.roles.voiceOver}</div>
              <div className="mt-0.5 text-sm font-semibold text-ink">
                {brief.voiceLanguage === "none" ? t.common.off : t.tools.macosVoice}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">{t.tools.roles.music}</div>
              <div className="mt-0.5 text-sm font-semibold text-ink">{t.tools.musicFile}</div>
            </div>
          </button>

          {/* Footer CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-4">
            <p className="m-0 max-w-md text-xs text-secondary">
              {busyReason && !primaryBusy
                ? busyReason
                : describeBlock
                  ? t.tools.blockReasons[describeBlock.kind]("describe", describeBlock.toolName)
                  : summaryText}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {busyReason && !primaryBusy ? null : selectedAssets.length === 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={photosAccess === "denied" ? onAddFromDisk : onOpenPickPhotos}
                >
                  {t.newFilm.chooseFootageAction}
                </Button>
              ) : describeBlock ? (
                describeGuideId ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onOpenToolGuide(describeGuideId)}
                  >
                    {t.tools.installGuide}
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={onOpenSettings}>
                    {t.common.openSettings}
                  </Button>
                )
              ) : null}
              <Button
                variant="primary"
                loading={primaryBusy}
                disabled={
                  Boolean(busyReason) ||
                  selectedAssets.length === 0 ||
                  (toDescribeCount > 0 && !canDescribe)
                }
                {...(busyReason ? { title: busyReason } : null)}
                onClick={onPrimaryAction}
              >
                {primaryLabel}
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
