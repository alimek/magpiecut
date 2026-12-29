import type { libraryEn } from "./library.ts";
import type {
  DescriptionQuality,
  DesktopError,
  ExportFormat,
  ExportOptions,
  FramingReason,
  JobEvent,
  Tool,
  ToolBlock,
  UpdateFailure,
} from "@magpiecut/core";
import type { TimelineProps } from "@magpiecut/ui";
import type { VoiceRejection } from "../hooks/use-own-voice.ts";
import type { CutContents, FilmLimit, RevisionSuggestionTemplates } from "../rules/edit-rules.ts";
import type { JobBlockReasonKind, SettingsJobRole, ToolLineCost } from "../rules/tool-rules.ts";

export type JobStage = Extract<JobEvent, { _tag: "Progress" }>["stage"];

interface ExportQuality {
  readonly resolution: ExportOptions["resolution"];
  readonly codec: ExportOptions["codec"];
  /** The resolution is the one most of the footage has, not one the user chose. */
  readonly likeFootage: boolean;
}

export interface Messages {
  readonly app: {
    readonly name: string;
    readonly savedLocally: string;
    readonly navAriaLabel: string;
    readonly settingsLabel: string;
    readonly versionLabel: (version: string) => string;
    readonly nav: {
      readonly library: string;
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
    readonly removeFromFilm: string;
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
  readonly updates: {
    readonly downloadingTitle: (version: string) => string;
    readonly readyTitle: (version: string) => string;
    readonly whatsNew: string;
    readonly restartAndInstall: string;
    readonly later: string;
    readonly installingTitle: string;
    readonly failedTitle: string;
    readonly busyNote: string;
    readonly reasons: Record<UpdateFailure, string>;
  };
  readonly tools: {
    readonly names: Record<Tool, string>;
    readonly fullNames: Record<Tool, string>;
    readonly guideDescriptions: Record<Tool, string>;
    readonly checking: string;
    readonly noneInstalledTitle: string;
    readonly noneInstalledDescription: string;
    readonly guideFooterNote: string;
    readonly installGuide: string;
    readonly oneToolReadyTitle: (toolName: string) => string;
    readonly oneToolReadyWithPictures: string;
    readonly oneToolReadyNoPictures: string;
    readonly needsAttentionTitle: string;
    readonly needsAttentionDescription: string;
    readonly blockReasons: Record<
      JobBlockReasonKind,
      (role: "describe" | "plan", toolName?: string) => string
    >;
    readonly toolLine: {
      readonly checking: string;
      readonly describe: (
        count: number,
        renew: number,
        quality: DescriptionQuality,
        toolName: string,
      ) => string;
      readonly plan: (describedCount: number, toolName: string) => string;
      readonly revise: (toolName: string) => string;
      readonly cost: Record<Exclude<ToolLineCost, "unknown">, string>;
    };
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
    readonly speechRole: string;
    readonly automaticOption: string;
    readonly offOption: string;
    readonly chosenAutomatic: (toolName: string) => string;
    readonly noCompatibleModel: string;
    readonly hints: Record<SettingsJobRole, string>;
    readonly server: {
      readonly title: string;
      readonly hint: string;
      readonly api: string;
      readonly address: string;
      readonly model: string;
      readonly modelHint: string;
      readonly pick: string;
      readonly key: string;
      readonly optional: string;
      readonly kept: string;
      readonly remove: string;
      readonly removing: string;
      readonly keep: string;
      readonly context: string;
      readonly contextHint: string;
      readonly test: string;
      readonly again: string;
      readonly loading: string;
      readonly saving: string;
      readonly listing: string;
      readonly checking: string;
      readonly both: string;
      readonly describe: string;
      readonly edit: string;
      readonly neither: string;
      readonly local: string;
      readonly errors: {
        readonly https: string;
        readonly name: string;
        readonly cancelled: string;
        readonly StorageFailed: string;
        readonly InvalidRequest: string;
        readonly ConsentRequired: string;
        readonly ToolFailed: string;
      };
    };
    readonly chosenUnavailable: string;
    readonly optionDisabledReason: {
      readonly missing: string;
      readonly incompatible: string;
      readonly signedOut: string;
      readonly limitReached: string;
      readonly perUse: string;
      readonly checkAccount: string;
      readonly noVoices: string;
      readonly failed: string;
    };
    readonly jobProblems: {
      readonly missingAll: (role: SettingsJobRole) => string;
      readonly missingChoice: (toolName: string, hasAlternative: boolean) => string;
      readonly incompatible: (toolName: string, hasAlternative: boolean) => string;
      readonly signedOut: (toolName: string, command: string, hasAlternative: boolean) => string;
      readonly limitReached: (toolName: string, hasAlternative: boolean) => string;
      readonly perUse: (toolName: string, hasAlternative: boolean) => string;
      readonly checkAccount: (toolName: string, command: string, hasAlternative: boolean) => string;
      readonly noVoices: string;
      readonly failed: (toolName: string, hasAlternative: boolean) => string;
    };
    readonly installGuideAction: string;
    readonly voiceGuideAction: string;
  };
  /** Words or a recording of the voice-over that aren't in the film yet. */
  readonly closeNarration: Messages["closeUnsaved"];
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
    readonly chosenFilesHeading: (count: number) => string;
    readonly chosenFilesListLabel: string;
    readonly removeAll: string;
    readonly removeFileAriaLabel: (filename: string) => string;
    readonly removedFileStatus: (filename: string) => string;
    readonly removedAllStatus: (count: number) => string;
    readonly undo: string;
    readonly originalsStay: string;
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
    readonly allDescribedSummary: (count: number) => string;
    readonly noFootageSummary: string;
    readonly describeCta: (count: number) => string;
    readonly openFootageCta: string;
    readonly buildFilmCta: string;
    readonly chooseFootageAction: string;
    readonly photosDeniedTitle: string;
    readonly photosDeniedDescription: string;
    readonly photosLimitedTitle: string;
    readonly photosLimitedDescription: string;
    readonly openSystemSettings: string;
    readonly unusableFilesToast: (count: number) => string;
  };
  readonly library: typeof libraryEn;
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
    readonly nothingSelected: string;
    readonly filesLeaveFilm: (count: number) => string;
    readonly footerSelected: (selected: number, toDescribe: number, renew: number) => string;
    readonly footerDetails: (alreadyDescribed: number, cloudOnly: number) => string;
    readonly qualityLabel: string;
    readonly qualityQuick: string;
    readonly qualityAuto: string;
    readonly qualityHigh: string;
    readonly qualityHint: string;
    readonly useSelected: (count: number) => string;
    readonly removeFromFilm: string;
    readonly clearSelection: string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly accessNeededTitle: string;
    readonly accessNeededDescription: string;
    readonly allowPhotos: string;
    readonly accessDeniedTitle: string;
    readonly accessDeniedDescription: string;
    readonly openSystemSettings: string;
    readonly addFromDisk: string;
    readonly limitedNoticeTitle: string;
    readonly limitedNoticeDescription: string;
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
    readonly remainingBannerTitle: (count: number) => string;
    readonly remainingBannerDescription: string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly inspectorAriaLabel: string;
    readonly inspectorEmpty: string;
    readonly notDescribedYet: string;
    readonly removeFromFilm: string;
    readonly removeOriginalsNote: string;
    readonly removeUsedInVersionsNote: (versions: ReadonlyArray<number>) => string;
    readonly removedToast: string;
    readonly momentsHeading: string;
    readonly momentKind: Readonly<Record<"scene" | "event" | "speech" | "sound", string>>;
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
    readonly buildFilm: string;
    readonly buildingFilm: string;
    readonly buildNeedsFootage: string;
    readonly buildNeedsDescriptions: string;
    readonly paused: {
      readonly bannerTitle: string;
      readonly bannerDescription: (
        toolName: string,
        reason: string,
        done: number,
        total: number,
      ) => string;
      readonly chooseWhatsNext: string;
      readonly dialogTitle: string;
      readonly dialogDescription: (
        toolName: string,
        reason: string,
        done: number,
        remaining: number,
      ) => string;
      readonly toolsGroupLabel: string;
      readonly stoppedHereBadge: string;
      readonly costSubscription: string;
      readonly costSubscriptionQuota: string;
      readonly costPerUse: string;
      readonly costFree: string;
      readonly copies: {
        readonly local: string;
        readonly images: string;
        readonly conversationsAndImages: string;
        readonly noSession: string;
        readonly provider: string;
      };
      readonly reasons: Record<ToolBlock | "perUse", string>;
      readonly continueWith: (toolName: string) => string;
      readonly tryAgainWith: (toolName: string) => string;
      readonly keepWhatsDone: string;
      readonly noReadyToolsNote: string;
    };
  };
  readonly history: {
    readonly from: (n: number) => string;
    readonly count: (done: number, total: number) => string;
    readonly failureTitle: string;
    readonly unchangedFilm: string;
    readonly stopped: (name: string) => string;
    readonly changed: (iso: string) => string;
    readonly title: string;
    readonly search: string;
    readonly empty: string;
    readonly edit: string;
    readonly revising: string;
    readonly pictures: string;
    readonly failed: string;
    readonly invalidCut: string;
    readonly paused: string;
    readonly skipped: string;
    readonly unchanged: (version: number) => string;
    readonly choose: string;
    readonly another: string;
    readonly planTitle: string;
    readonly pictureTitle: string;
    readonly safe: string;
    readonly later: string;
    readonly dateTime: (iso: string) => string;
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
    readonly manualChanges: Readonly<
      Record<
        | "Insert"
        | "ResizeScene"
        | "pictures"
        | "Move"
        | "Trim"
        | "Remove"
        | "Replace"
        | "voice"
        | "music",
        string
      >
    >;
    readonly fitTimeline: string;
    readonly lastShot: string;
    readonly timeline: NonNullable<TimelineProps["sequence"]>["messages"];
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
      readonly ownVoiceNotice: string;
      readonly removeMusic: string;
      readonly musicTooShort: string;
    };
    readonly voiceLine: {
      readonly lineLabel: (number: number) => string;
      readonly fieldLabel: (number: number, time: string) => string;
      readonly changed: string;
      readonly changedOwnVoice: string;
      readonly apply: string;
      readonly discardWords: string;
      readonly use: { readonly private: string; readonly nonCommercial: string };
      readonly noRecording: string;
      readonly yourVoice: string;
      readonly anotherVoice: string;
      readonly record: string;
      readonly recordYourself: string;
      readonly recordAgain: string;
      readonly listen: string;
      readonly more: string;
      readonly importFile: string;
      readonly removeRecording: string;
      readonly askMicrophone: string;
      readonly continue: string;
      readonly notNow: string;
      readonly microphoneDenied: string;
      readonly openSettings: string;
      readonly starting: string;
      readonly recording: string;
      readonly stop: string;
      readonly discardRecording: string;
      readonly saving: string;
      readonly busy: string;
      readonly notSaved: string;
      readonly rejected: (reason: VoiceRejection | null) => string;
      readonly cutOff: (seconds: string) => string;
      readonly leftOut: string;
    };
    readonly voiceDialog: {
      readonly title: string;
      readonly description: string;
      readonly useVoice: string;
      /** Name of a region from its code, such as `GB`. */
      readonly region: (code: string) => string;
    };
    readonly framing: {
      readonly sectionLabel: (shot: string) => string;
      readonly heading: string;
      readonly fill: string;
      readonly whole: string;
      readonly pictureFills: string;
      readonly pictureWhole: string;
      readonly reason: (reason: FramingReason, mode: "fill" | "fit") => string;
      readonly letAppChoose: string;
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
    readonly filmTitle: string;
    /** Null while the footage is being checked. */
    readonly filmDescription: (quality: ExportQuality | null, contents: CutContents) => string;
    readonly moreOptions: string;
    readonly codecNote: string;
    readonly projectTitle: string;
    readonly projectDescription: string;
    readonly editorLabel: string;
    readonly saveIn: string;
    readonly changeFolder: string;
    readonly changeFolderLabel: string;
    readonly resolutionLabel: string;
    readonly codecLabel: string;
    readonly includedHeading: string;
    readonly includedItems: (contents: CutContents) => ReadonlyArray<string>;
    readonly finishHeading: string;
    readonly finishItems: readonly [string, string, string];
    readonly exportButton: string;
    readonly exportAnywayButton: string;
  };
  readonly filmUse: {
    readonly title: Record<FilmLimit["allows"], string>;
    readonly reason: (limit: FilmLimit) => string;
    readonly showLines: (count: number) => string;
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
  readonly unreadableFiles: {
    readonly title: (filenames: ReadonlyArray<string>) => string;
    readonly description: (count: number) => string;
  };
}
