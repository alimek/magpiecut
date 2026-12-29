import type { DesktopError, ExportFormat, JobEvent, Tool } from "@magpiecut/core";
import type { CutContents, FilmLimit, RevisionSuggestionTemplates } from "../rules/edit-rules.ts";

export type JobStage = Extract<JobEvent, { _tag: "Progress" }>["stage"];

export interface Messages {
  readonly app: {
    readonly name: string;
    readonly savedLocally: string;
    readonly navAriaLabel: string;
    readonly settingsLabel: string;
    readonly versionLabel: (version: string) => string;
    readonly nav: {
      readonly film: string;
      readonly footage: string;
      readonly edit: string;
      readonly export: string;
    };
    readonly bridgeUnavailableTitle: string;
    readonly bridgeUnavailableDescription: string;
  };
  readonly common: {
    /** A moment in the user's own time zone. */
    readonly dateTime: (iso: string) => string;
    readonly cancel: string;
    readonly close: string;
    readonly retry: string;
    readonly done: string;
    readonly copy: string;
    readonly copied: string;
    readonly save: string;
    readonly openSettings: string;
    readonly dismiss: string;
    readonly notifications: string;
    readonly working: string;
    readonly loading: string;
    readonly busyReason: (stageLabel: string) => string;
    readonly cancelled: string;
    readonly off: string;
    readonly local: string;
    readonly cloudOnly: string;
    readonly photos: string;
    readonly disk: string;
    readonly livePhoto: string;
    readonly photo: string;
  };
  readonly contextMenu: {
    readonly openFilm: string;
    readonly newFilm: string;
    readonly inspectClip: string;
    readonly describeClip: string;
    readonly jumpToClip: string;
    readonly trimShorter: string;
    readonly trimLonger: string;
    readonly removeClip: string;
    readonly confirmRemoveTitle: string;
    readonly confirmRemoveMessage: (label: string) => string;
    readonly confirmRemoveAction: string;
  };
  readonly cloudDescribe: {
    readonly title: (count: number) => string;
    readonly description: (count: number, localCount: number) => string;
    readonly downloadAndDescribe: string;
    readonly skipCloud: string;
  };
  readonly tools: {
    readonly names: Record<Tool, string>;
    readonly roles: {
      readonly scriptAndEdit: string;
      readonly describe: string;
      readonly pictures: string;
      readonly voiceOver: string;
      readonly music: string;
    };
    readonly macosVoice: string;
    readonly musicFile: string;
    readonly checking: string;
    readonly noneInstalledTitle: string;
    readonly noneInstalledDescription: string;
    readonly oneToolNote: (toolName: string) => string;
  };
  readonly settings: {
    readonly title: string;
    readonly description: string;
    readonly languageLabel: string;
    readonly languageEn: string;
    readonly languagePl: string;
    readonly toolsHeading: string;
    readonly describeRole: string;
    readonly planRole: string;
    readonly picturesRole: string;
    readonly noToolsInstalled: string;
  };
  readonly closeUnsaved: {
    readonly title: string;
    readonly message: string;
    readonly confirmLabel: string;
    readonly cancelLabel: string;
  };
  readonly newFilm: {
    readonly shapeLocked: string;
    readonly sidebarHeading: string;
    readonly newFilmButton: string;
    readonly noCutYet: string;
    readonly emptyLibraryTitle: string;
    readonly emptyLibraryDescription: string;
    readonly damagedProjectsTitle: (count: number) => string;
    readonly damagedProjectsDescription: string;
    readonly saveFailedTitle: string;
    readonly saveFailedDescription: string;
    readonly heading: string;
    readonly titlePlaceholder: string;
    readonly titleLabel: string;
    readonly promptPlaceholder: string;
    readonly promptHint: string;
    readonly promptAriaLabel: string;
    readonly photosRowTitle: (count: number) => string;
    readonly photosRowNone: string;
    readonly photosRowSubtitle: string;
    readonly changeSelection: string;
    readonly chooseFromPhotos: string;
    readonly diskRowTitle: (count: number) => string;
    readonly diskRowNone: string;
    readonly diskRowSubtitle: string;
    readonly addFromDisk: string;
    readonly lengthLabel: string;
    readonly lengthOptions: {
      readonly auto: string;
      readonly s30: string;
      readonly s60: string;
      readonly s90: string;
      readonly m3: string;
    };
    readonly aspectLabel: string;
    readonly paceLabel: string;
    readonly paceOptions: {
      readonly calm: string;
      readonly dynamic: string;
      readonly onBeat: string;
    };
    readonly voiceLabel: string;
    readonly voiceOptions: {
      readonly en: string;
      readonly pl: string;
      readonly none: string;
    };
    readonly describeSummary: (toDescribe: number, reused: number, renew: number) => string;
    readonly allDescribedSummary: (count: number) => string;
    readonly noFootageSummary: string;
    readonly describeCta: (count: number) => string;
    readonly openFootageCta: string;
    readonly buildFilmCta: string;
    readonly photosDeniedTitle: string;
    readonly photosDeniedDescription: string;
    readonly photosLimitedTitle: string;
    readonly photosLimitedDescription: string;
    readonly grantPhotosAccess: string;
    readonly unusableFilesToast: (count: number) => string;
  };
  readonly pickPhotos: {
    readonly title: string;
    readonly searchPlaceholder: string;
    readonly searchAriaLabel: string;
    readonly inThisFilm: string;
    readonly otherAlbums: string;
    readonly albumCount: (selected: number, total: number) => string;
    readonly albumSelectedSummary: (selected: number, total: number) => string;
    readonly loadingAlbum: string;
    readonly openAlbumHint: string;
    readonly deselectAlbum: string;
    readonly selectAlbum: string;
    readonly describedBadge: string;
    readonly filters: {
      readonly all: string;
      readonly videos: string;
      readonly livePhotos: string;
      readonly photos: string;
      readonly undescribed: string;
    };
    readonly footerSelected: (selected: number, toDescribe: number, renew: number) => string;
    readonly footerDetails: (alreadyDescribed: number, cloudOnly: number) => string;
    readonly qualityLabel: string;
    readonly qualityAuto: string;
    readonly qualityHigh: string;
    readonly qualityHint: string;
    readonly useSelected: (count: number) => string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly accessNeededTitle: string;
    readonly accessNeededDescription: string;
    readonly allowPhotos: string;
  };
  readonly footage: {
    readonly searchPlaceholder: string;
    readonly searchAriaLabel: string;
    readonly filters: {
      readonly all: string;
      readonly videos: string;
      readonly photos: string;
      readonly skipped: string;
    };
    readonly describedProgress: (done: number, total: number) => string;
    readonly describingProgress: (done: number, total: number) => string;
    readonly addFootage: string;
    readonly describeRemaining: (count: number, renew: number) => string;
    readonly nothingDescribedTitle: string;
    readonly nothingDescribedDescription: string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly inspectorAriaLabel: string;
    readonly inspectorEmpty: string;
    readonly notDescribedYet: string;
    readonly momentsHeading: string;
    readonly momentQuality: {
      readonly strong: string;
      readonly good: string;
      readonly skip: string;
    };
    readonly meta: {
      readonly recorded: string;
      readonly fileId: string;
      readonly source: string;
      readonly original: string;
      readonly inCloud: string;
      readonly onThisMac: string;
    };
    readonly footerNote: string;
    readonly buildFilm: string;
    readonly buildingFilm: string;
  };
  readonly edit: {
    readonly tabs: {
      readonly script: string;
      readonly footage: string;
      readonly audio: string;
    };
    readonly noCutTitle: string;
    readonly noCutDescription: string;
    readonly previewMeta: (height: number, fps: number) => string;
    readonly prevScene: string;
    readonly nextScene: string;
    readonly play: string;
    readonly pause: string;
    readonly mute: string;
    readonly unmute: string;
    readonly lostTitle: (count: number) => string;
    readonly lostDescription: (names: string) => string;
    readonly cloudMissingTitle: (count: number) => string;
    readonly cloudMissingDescription: string;
    readonly downloadOriginals: string;
    readonly downloadingOriginals: string;
    readonly voiceWarningTitle: string;
    readonly voiceWarningDescription: (seconds: string) => string;
    readonly shortenLine: string;
    readonly extendLastShot: string;
    readonly conversationTitle: string;
    readonly versionLabel: (version: number) => string;
    readonly versionReady: (version: number, duration: string, detail: string) => string;
    readonly versionShorter: (seconds: number) => string;
    readonly versionLonger: (seconds: number) => string;
    readonly versionScenesAndShots: (scenes: number, shots: number) => string;
    readonly revertToVersion: (version: number) => string;
    readonly promptPlaceholder: string;
    readonly promptAriaLabel: string;
    readonly sendLabel: string;
    readonly thinkingLabel: string;
    readonly thinkingWithElapsed: (elapsed: string) => string;
    readonly suggestions: RevisionSuggestionTemplates;
    readonly recordScriptLaneInvite: string;
    readonly tracks: {
      readonly captions: string;
      readonly video: string;
      readonly graphics: string;
      readonly voiceover: string;
      readonly music: string;
    };
    readonly timelineAriaLabel: string;
    readonly zoomIn: string;
    readonly zoomOut: string;
    readonly playheadLabel: string;
    readonly audioPanel: {
      readonly voiceHeading: string;
      readonly voiceLicenceNotice: string;
      readonly onlyBasicNotice: string;
      readonly voicePickerLabel: string;
      readonly voiceQuality: {
        readonly premium: string;
        readonly enhanced: string;
        readonly standard: string;
      };
      readonly linesHeading: string;
      readonly rerecordVoice: string;
      readonly recordingVoice: string;
      readonly noVoiceLines: string;
      readonly musicHeading: string;
      readonly currentMusic: string;
      readonly noMusicSelected: string;
      readonly pickMusicFile: string;
      readonly suggestedKeywords: string;
    };
  };
  readonly exportDialog: {
    readonly title: (filmName: string, version: number) => string;
    readonly checkingFiles: string;
    readonly lookupFailedTitle: string;
    readonly cloudNotice: (count: number) => string;
    readonly localNotice: (count: number) => string;
    readonly voiceWarningTitle: string;
    readonly voiceWarningDescription: string;
    readonly backToFix: string;
    readonly mp4Title: string;
    readonly mp4Description: (resolution: string, codec: string, contents: CutContents) => string;
    readonly davinciTitle: string;
    readonly davinciDescription: string;
    readonly finalcutTitle: string;
    readonly finalcutDescription: string;
    readonly resolutionLabel: string;
    readonly codecLabel: string;
    readonly includedHeading: string;
    readonly includedItems: (contents: CutContents) => ReadonlyArray<string>;
    readonly finishHeading: string;
    readonly finishItems: readonly [string, string, string];
    readonly exportButton: string;
    readonly exportAnywayButton: string;
    readonly destinationHint: (filmName: string) => string;
  };
  readonly filmUse: {
    readonly title: Record<FilmLimit["allows"], string>;
    readonly reason: (limit: FilmLimit) => string;
    readonly creditLabel: string;
  };
  readonly exportedDialog: {
    readonly filmReady: string;
    readonly projectReady: string;
    readonly filmAndProjectReady: string;
    readonly savedTo: (folder: string) => string;
    readonly readyFilm: (duration: string) => string;
    readonly davinciTimeline: string;
    readonly finalcutTimeline: string;
    readonly footageRow: string;
    readonly footageDetail: (count: number) => string;
    readonly audioRow: string;
    readonly audioDetail: (contents: CutContents) => string;
    readonly graphicsRow: string;
    readonly graphicsDetail: string;
    readonly howToOpen: Record<
      Exclude<ExportFormat, "mp4">,
      { readonly heading: string; readonly body: string }
    >;
    readonly showInFinder: string;
    readonly backToEdit: string;
  };
  readonly jobStages: Record<JobStage, string>;
  readonly errors: Record<DesktopError, string>;
}
