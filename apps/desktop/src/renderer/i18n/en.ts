import { libraryEn } from "./library.ts";
import { pluralEn } from "../rules/edit-rules.ts";
import type { Messages } from "./types.ts";

import { historyDates } from "./history.ts";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const joinEn = new Intl.ListFormat("en");
const regionsEn = new Intl.DisplayNames("en", { type: "region" });

export const en: Messages = {
  app: {
    name: "MagpieCut",
    savedLocally: "Saved on this Mac",
    navAriaLabel: "Film workflow",
    settingsLabel: "Settings",
    versionLabel: (version) => `Version ${version}`,
    nav: {
      library: "Library",
      film: "Film",
      footage: "Footage",
      edit: "Edit",
      export: "Export",
    },
    bridgeUnavailableTitle: "Desktop process is not connected",
    bridgeUnavailableDescription:
      "Open MagpieCut as a desktop app so it can read footage, run AI tools, and export.",
  },
  common: {
    dateTime: (iso) => dateTime.format(new Date(iso)),
    cancel: "Cancel",
    close: "Close",
    retry: "Try again",
    done: "Done",
    copy: "Copy",
    copied: "Copied",
    save: "Save",
    openSettings: "Open settings",
    dismiss: "Dismiss",
    notifications: "Notifications",
    working: "Working…",
    loading: "Loading…",
    busyReason: (stageLabel) => `Wait until "${stageLabel}" finishes or cancel it.`,
    cancelled: "Work cancelled.",
    off: "Off",
    local: "On this Mac",
    cloudOnly: "In iCloud",
    photos: "Photos",
    disk: "Disk",
    livePhoto: "Live",
    photo: "Photo",
  },
  contextMenu: {
    openFilm: "Open film",
    newFilm: "New film",
    inspectClip: "Show details",
    describeClip: "Describe this clip",
    removeFromFilm: "Remove from film",
    jumpToClip: "Jump to clip",
    trimShorter: "Trim 1 s shorter",
    trimLonger: "Extend 1 s longer",
    removeClip: "Remove clip from cut",
    confirmRemoveTitle: "Remove clip from cut?",
    confirmRemoveMessage: (label) =>
      `"${label}" will be removed in a new cut version. Your original file stays untouched.`,
    confirmRemoveAction: "Remove clip",
  },
  cloudDescribe: {
    title: (count) => `${count} ${pluralEn(count, "file is", "files are")} only in iCloud`,
    description: (count, localCount) =>
      `${count} selected ${pluralEn(count, "item needs", "items need")} to download from iCloud before AI can describe ${pluralEn(count, "it", "them")}.${localCount > 0 ? ` ${localCount} ${pluralEn(localCount, "file is", "files are")} already on this Mac.` : ""} Nothing downloads until you choose.`,
    downloadAndDescribe: "Download and describe all",
    skipCloud: "Only files on this Mac",
  },
  updates: {
    downloadingTitle: (version) => `Downloading MagpieCut ${version}`,
    readyTitle: (version) => `MagpieCut ${version} is ready`,
    whatsNew: "What's new",
    restartAndInstall: "Restart and Install",
    later: "Later",
    installingTitle: "Installing update…",
    failedTitle: "Update failed",
    busyNote: "Restart is available after the current task finishes.",
    reasons: {
      Offline: "Check your internet connection and try again.",
      ReadOnly: "Move MagpieCut to Applications and open it there.",
      DamagedDownload: "The download could not be verified. Download it again.",
      NoRelease: "No release is available yet. Try again later.",
      Unavailable: "Could not check or install this update. Try again later.",
    },
  },
  tools: {
    names: {
      own: "Your model",
      claude: "Claude",
      codex: "Codex",
      antigravity: "Antigravity",
    },
    fullNames: {
      own: "Your model",
      claude: "Claude Code",
      codex: "Codex",
      antigravity: "Antigravity",
    },
    guideDescriptions: {
      own: "Your model",
      claude: "Describes footage and plans cuts",
      codex: "Describes footage, plans cuts and generates pictures",
      antigravity: "Describes footage, plans cuts and generates pictures",
    },
    checking: "Checking…",
    noneInstalledTitle: "No AI tool found on this Mac",
    noneInstalledDescription:
      "Install and sign in to one of these tools so MagpieCut can describe footage and plan cuts.",
    guideFooterNote: "Switch back to MagpieCut after installing. It checks again by itself.",
    installGuide: "Install guide",
    oneToolReadyTitle: (toolName) => `${toolName} is ready`,
    oneToolReadyWithPictures: "Handles footage descriptions, cuts and generated pictures.",
    oneToolReadyNoPictures:
      "Handles footage descriptions and cuts. Install Codex or Antigravity to generate pictures too.",
    needsAttentionTitle: "AI tool needs attention",
    needsAttentionDescription:
      "An installed AI tool can't run right now. Open Settings to see what's wrong.",
    blockReasons: {
      turnedOff: (role) =>
        role === "describe"
          ? "Describing is turned off in Settings."
          : "Planning is turned off in Settings.",
      roleUnsupported: (role) =>
        role === "describe"
          ? "Installed AI tools can't describe footage."
          : "Installed AI tools can't plan cuts.",
      missingAll: (role) =>
        role === "describe"
          ? "Install an AI tool to describe footage."
          : "Install an AI tool to plan a cut.",
      missingChoice: (_role, toolName) =>
        toolName
          ? `${toolName} is not installed. Pick another tool in Settings.`
          : "Chosen AI tool is not installed.",
      incompatible: (_role, toolName) =>
        toolName
          ? `${toolName} needs an update before it can run.`
          : "Chosen AI tool needs an update.",
      signedOut: (_role, toolName) =>
        toolName ? `${toolName} is signed out.` : "The AI tool is signed out.",
      limitReached: (_role, toolName) =>
        toolName ? `${toolName} reached its limit.` : "The AI tool reached its limit.",
      perUse: (_role, toolName) =>
        toolName
          ? `${toolName} is billed per use, so Automatic skips it.`
          : "Billed per use, so Automatic skips it.",
      checkAccount: (_role, toolName) =>
        toolName
          ? `Check ${toolName}'s account in Settings.`
          : "Check your AI tool account in Settings.",
      failed: (_role, toolName) =>
        toolName ? `${toolName} stopped last time.` : "The AI tool stopped last time.",
    },
    toolLine: {
      checking: "Checking installed AI tools…",
      describe: (count, renew, quality, toolName) => {
        const pictures = quality === "high" ? "as larger pictures" : "as small pictures";
        const newCount = Math.max(0, count - renew);
        if (renew === 0) {
          return `${count} new ${pluralEn(count, "file", "files")}, ${pictures}, to ${toolName}.`;
        }
        if (newCount === 0) {
          return `${renew} ${pluralEn(renew, "file", "files")} again, ${pictures}, to ${toolName}.`;
        }
        return `${count} ${pluralEn(count, "file", "files")} (${renew} again), ${pictures}, to ${toolName}.`;
      },
      plan: (describedCount, toolName) =>
        `${describedCount === 1 ? "Description of 1 file" : `Descriptions of ${describedCount} files`}, as text, to ${toolName}.`,
      revise: (toolName) => `Goes to ${toolName} as text.`,
      cost: {
        subscription: "Uses your subscription.",
        free: "Free on this Mac.",
        perUse: "Paid per use.",
      },
    },
  },
  settings: {
    title: "Settings",
    description: "Choose who does which job.",
    languageLabel: "Language",
    languageEn: "English",
    languagePl: "Polski",
    toolsHeading: "Models",
    describeRole: "Watch and describe the library",
    planRole: "Make and edit films",
    picturesRole: "Make pictures",
    speechRole: "Speak the voice-over",
    automaticOption: "Automatic",
    offOption: "Off",
    chosenAutomatic: (toolName) => `Auto · ${toolName}`,
    chosenUnavailable: "Not available",
    noCompatibleModel: "Test a compatible model below",
    hints: {
      describe: "Many files, so a fast model is best",
      plan: "The model you talk to",
      pictures: "Only when you ask for one",
      speech: "On this Mac",
    },
    server: {
      title: "Your own model",
      hint: "Any server with an OpenAI or Anthropic compatible API, also on this Mac",
      api: "Server API",
      address: "Address",
      model: "Model",
      modelHint: "Type a name or test to see models",
      pick: "Choose a model from the server",
      key: "Key, if the server needs one",
      optional: "Optional",
      kept: "Kept in the macOS Keychain",
      remove: "Remove",
      removing: "Test to remove the key",
      keep: "Keep",
      context: "Context size (tokens)",
      contextHint:
        "Match the server’s context size. A local server silently drops anything that doesn’t fit.",
      test: "Test",
      again: "Test again",
      loading: "Reading settings…",
      saving: "Saving settings…",
      listing: "Getting the list of models…",
      checking: "Testing pictures and the timeline. Loading a model can take a few minutes.",
      both: "Connected. It sees pictures and can use the timeline.",
      describe: "Connected. It can describe the library but can’t edit films.",
      edit: "Connected. It can edit films from descriptions but can’t see pictures.",
      neither: "This model can’t see pictures or use the timeline. Try another model.",
      local: "Nothing leaves this Mac.",
      errors: {
        https: "Use HTTPS for a server outside your local network.",
        name: "Enter the model name used by the server, then test again.",
        cancelled: "Test cancelled.",
        StorageFailed: "Check access to the macOS Keychain and try saving the server again.",
        InvalidRequest: "Check the key for spaces or unsupported characters and try again.",
        ConsentRequired: "Test cancelled. The server settings haven’t changed.",
        ToolFailed: "Check the API and model name, then try the test again.",
      },
    },
    optionDisabledReason: {
      missing: "not installed",
      incompatible: "update needed",
      signedOut: "signed out",
      limitReached: "limit reached",
      perUse: "billed per use",
      checkAccount: "check account",
      noVoices: "no voices",
      failed: "failed",
    },
    jobProblems: {
      missingAll: (role) =>
        role === "pictures"
          ? "No picture tool installed. Install Codex or Antigravity, or turn pictures off."
          : role === "speech"
            ? "macOS voice helper is not available on this Mac."
            : "No AI tool installed. Install Claude Code, Codex or Antigravity.",
      missingChoice: (toolName, hasAlternative) =>
        hasAlternative
          ? `${toolName} is not installed. Install it or choose another tool.`
          : `${toolName} is not installed. Install it to use this job.`,
      incompatible: (toolName, hasAlternative) =>
        hasAlternative
          ? `${toolName} needs an update. Update it or choose another tool.`
          : `${toolName} needs an update to work with MagpieCut.`,
      signedOut: (toolName, command, hasAlternative) =>
        hasAlternative
          ? `${toolName} is signed out. Sign in with "${command}" or choose another tool.`
          : `${toolName} is signed out. Sign in with "${command}", then return to MagpieCut.`,
      limitReached: (toolName, hasAlternative) =>
        hasAlternative
          ? `${toolName} reached its limit. Wait for a reset or choose another tool.`
          : `${toolName} reached its limit. Wait for it to reset.`,
      perUse: (toolName, hasAlternative) =>
        hasAlternative
          ? `${toolName} is billed per use, so Automatic skips it. Sign in with a subscription or choose another tool.`
          : `${toolName} is billed per use, so Automatic won't pick it. Sign in with a subscription.`,
      checkAccount: (toolName, command, hasAlternative) =>
        hasAlternative
          ? `Could not verify ${toolName}'s account. Check "${command}" or choose another tool.`
          : `Could not verify ${toolName}'s account. Check "${command}" and return to MagpieCut.`,
      noVoices:
        "No macOS voices are installed. Download a voice in System Settings → Accessibility → Spoken Content.",
      failed: (toolName, hasAlternative) =>
        hasAlternative
          ? `${toolName} failed last time. Try again or choose another tool.`
          : `${toolName} failed last time. Try again when ready.`,
    },
    installGuideAction: "Install guide",
    voiceGuideAction: "Voice guide",
  },
  closeNarration: {
    title: "Close and lose voice-over changes?",
    message: "Some words or a recording of the voice-over aren't in the film yet.",
    confirmLabel: "Close Anyway",
    cancelLabel: "Keep Open",
  },
  closeUnsaved: {
    title: "Close without saving?",
    message: "Your last changes to this film could not be saved.",
    confirmLabel: "Close Anyway",
    cancelLabel: "Keep Open",
  },
  newFilm: {
    shapeLocked: "Set by the first cut",
    sidebarHeading: "Your films",
    newFilmButton: "New film",
    noCutYet: "New, no cut yet",
    emptyLibraryTitle: "No films yet",
    emptyLibraryDescription: "Describe your idea and pick footage from Photos or disk to begin.",
    damagedProjectsTitle: (count) =>
      `${count} ${pluralEn(count, "project file could not be read", "project files could not be read")}`,
    damagedProjectsDescription:
      "Damaged files were left untouched on disk. Restore them from backup if you need them.",
    saveFailedTitle: "Could not save your changes",
    saveFailedDescription:
      "Your title and description are still kept here. Try saving again before leaving this film.",
    heading: "What film are we making?",
    titlePlaceholder: "Film title",
    titleLabel: "Film title",
    promptPlaceholder: "Describe the story, mood, and pacing you want for this film.",
    promptHint: "You can also paste a ready voice-over script.",
    promptAriaLabel: "Film description",
    photosRowTitle: (count) =>
      `Photos: ${count} ${pluralEn(count, "file selected", "files selected")}`,
    photosRowNone: "Photos: no files selected",
    photosRowSubtitle: "Thumbnails stay local; nothing in Photos is changed",
    changeSelection: "Change selection",
    chooseFromPhotos: "Pick from Photos",
    diskRowTitle: (count) => `Disk: ${count} ${pluralEn(count, "clip", "clips")}`,
    diskRowNone: "Disk: no files added",
    diskRowSubtitle: "Originals stay in place until copied for a film",
    addFromDisk: "Add from disk",
    chosenFilesHeading: (count) => `${count} chosen ${pluralEn(count, "file", "files")}`,
    chosenFilesListLabel: "Chosen files",
    removeAll: "Remove all",
    removeFileAriaLabel: (filename) => `Remove ${filename} from film`,
    removedFileStatus: (filename) => `Removed ${filename}.`,
    removedAllStatus: (count) => `Removed ${count} ${pluralEn(count, "file", "files")}.`,
    undo: "Undo",
    originalsStay: "The originals stay where they are.",
    lengthLabel: "Length",
    lengthOptions: {
      auto: "Auto",
      s30: "30 s",
      s60: "60 s",
      s90: "90 s",
      m3: "3 min",
    },
    aspectLabel: "Format",
    paceLabel: "Edit style",
    paceOptions: {
      calm: "Calm",
      dynamic: "Dynamic",
      onBeat: "On beat",
    },
    voiceLabel: "Voice-over",
    voiceOptions: {
      en: "English",
      pl: "Polish",
      none: "No voice-over",
    },
    allDescribedSummary: (count) =>
      `All ${count} selected ${pluralEn(count, "file is", "files are")} already described. Ready to review footage or build a cut.`,
    noFootageSummary: "Pick footage from Photos or add files from disk to start.",
    describeCta: (count) => `Describe ${count} ${pluralEn(count, "file", "files")}`,
    openFootageCta: "Review footage",
    buildFilmCta: "Build film",
    chooseFootageAction: "Choose footage",
    photosDeniedTitle: "No access to Apple Photos",
    photosDeniedDescription:
      "Allow Photos access in System Settings, or add clips directly from disk.",
    photosLimitedTitle: "Limited Photos access",
    photosLimitedDescription:
      "MagpieCut can only see the items you selected. Open System Settings to allow more, or add files from disk.",
    openSystemSettings: "Open System Settings",
    unusableFilesToast: (count) =>
      `${count} ${pluralEn(count, "file was", "files were")} skipped because the format is unsupported.`,
  },
  library: libraryEn,
  pickPhotos: {
    title: "What from Photos goes into the film?",
    searchPlaceholder: "Search album or date",
    searchAriaLabel: "Search albums",
    inThisFilm: "In this film",
    otherAlbums: "Other albums",
    albumCount: (selected, total) => `${selected} of ${total}`,
    albumSelectedSummary: (selected, total) => `${selected} of ${total} selected`,
    loadingAlbum: "Loading album…",
    openAlbumHint: "Click an album on the left to browse its items.",
    deselectAlbum: "Deselect album",
    selectAlbum: "Select album",
    describedBadge: "Described",
    filters: {
      all: "All",
      videos: "Videos",
      livePhotos: "Live Photos",
      photos: "Photos",
      undescribed: "To describe",
    },
    nothingSelected: "Nothing selected",
    filesLeaveFilm: (count) =>
      `${count} ${count === 1 ? "file" : "files"} will leave the film. The originals stay in Photos.`,
    footerSelected: (selected, count, renew) =>
      `${selected} selected, ${count} to describe${renew ? ` (${renew} again)` : ""}`,
    footerDetails: (alreadyDescribed, cloudOnly) =>
      `${alreadyDescribed} already described.${cloudOnly ? ` ${cloudOnly} of those loaded only in iCloud.` : ""}`,
    qualityLabel: "Description quality",
    qualityQuick: "Quick",
    qualityAuto: "Automatic",
    qualityHigh: "High",
    qualityHint: "Quick samples every 5 seconds. High sends larger frames.",
    useSelected: (count) => `Use ${count} selected`,
    removeFromFilm: "Remove from film",
    clearSelection: "Clear selection",
    emptyTitle: "No matching items",
    emptyDescription: "Choose another album or clear the active filter.",
    accessNeededTitle: "Allow access to Apple Photos",
    accessNeededDescription:
      "MagpieCut reads thumbnails and only downloads originals for shots used in your film. Nothing in Photos is changed.",
    allowPhotos: "Allow Photos access",
    accessDeniedTitle: "No access to Apple Photos",
    accessDeniedDescription:
      "Photos access is turned off in System Settings. Turn it on and return to MagpieCut, or add files from disk.",
    openSystemSettings: "Open System Settings",
    addFromDisk: "Add from disk",
    limitedNoticeTitle: "Limited Photos access",
    limitedNoticeDescription:
      "Only the items you allowed appear here. Open System Settings to allow more.",
  },
  footage: {
    searchPlaceholder: "Search descriptions",
    searchAriaLabel: "Search footage descriptions",
    filters: {
      all: "All",
      videos: "Videos",
      photos: "Photos",
      skipped: "Skipped",
    },
    describedProgress: (done, total) => `Described ${done} of ${total}`,
    describingProgress: (done, total) =>
      !Number.isInteger(done)
        ? "Describing " + Math.floor((100 * done) / total) + "%…"
        : `Describing ${done} of ${total}…`,
    addFootage: "Add footage",
    describeRemaining: (count, renew) =>
      "Describe " + count + (renew ? " (" + renew + " again)" : ""),
    nothingDescribedTitle: "Nothing described yet",
    nothingDescribedDescription:
      "Describe the selected files so MagpieCut can find strong moments and plan the film.",
    remainingBannerTitle: (count) =>
      `${count} ${pluralEn(count, "file still needs", "files still need")} a description`,
    remainingBannerDescription:
      "Describe the remaining files so AI can include them in the next cut.",
    emptyTitle: "No footage matches",
    emptyDescription: "Clear your search or add more clips to this film.",
    inspectorAriaLabel: "Clip details",
    inspectorEmpty: "Select a clip to inspect its description and moments.",
    notDescribedYet: "Not described yet",
    removeFromFilm: "Remove from film",
    removeOriginalsNote: "Originals stay where they are.",
    removeUsedInVersionsNote: (versions) =>
      `Used in ${pluralEn(versions.length, "version", "versions")} ${joinEn.format(versions.map(String))}. Removing it leaves existing versions and the original untouched.`,
    removedToast: "Removed from film. Original stays where it is.",
    momentsHeading: "Moments in this shot",
    momentKind: { scene: "Scene", event: "Event", speech: "Speech", sound: "Sound" },
    momentQuality: {
      strong: "Strong",
      good: "Good",
      skip: "Skip",
    },
    meta: {
      recorded: "Recorded",
      fileId: "File name",
      source: "Source",
      original: "Original",
      inCloud: "In iCloud",
      onThisMac: "On this Mac",
    },
    buildFilm: "Build film",
    buildingFilm: "Building film…",
    buildNeedsFootage: "Add footage to this film before building a cut.",
    buildNeedsDescriptions: "Describe at least one clip before building a film.",
    paused: {
      bannerTitle: "Describing is paused",
      bannerDescription: (toolName, reason, done, total) =>
        `${toolName}: ${reason}. ${done} of ${total} kept. Nothing was sent to another tool.`,
      chooseWhatsNext: "Choose what's next",
      dialogTitle: "Describing is paused",
      dialogDescription: (toolName, reason, done, remaining) =>
        `${toolName}: ${reason}. ${done} ${pluralEn(done, "description is", "descriptions are")} kept and ${remaining} ${pluralEn(remaining, "file is", "files are")} left. Nothing moves to another company unless you continue with it.`,
      toolsGroupLabel: "Tools that can describe footage",
      stoppedHereBadge: "Stopped here",
      costSubscription: "Included in your plan",
      costSubscriptionQuota: "Uses your account allowance",
      costPerUse: "Paid per use, never automatic",
      costFree: "Free on this Mac",
      copies: {
        local: "Stays on this Mac",
        images: "Retains image copies",
        conversationsAndImages: "Retains conversations and images",
        noSession: "Does not keep this session",
        provider: "Subject to provider terms",
      },
      reasons: {
        missing: "Not installed",
        incompatible: "Needs an update",
        signedOut: "Signed out",
        limitReached: "Reached its limit",
        checkAccount: "Could not verify the account",
        unverified: "Not verified for this job",
        noVoices: "No system voices installed",
        failed: "Stopped with an error",
        perUse: "Billed per use, so Automatic skips it",
      },
      continueWith: (toolName) => `Continue with ${toolName}`,
      tryAgainWith: (toolName) => `Try again with ${toolName}`,
      keepWhatsDone: "Keep what's done",
      noReadyToolsNote:
        "No tool is ready right now. Sign in, wait for a reset or install a tool, then return to MagpieCut.",
    },
  },
  history: {
    ...historyDates("en"),
    count: (done, total) =>
      !Number.isInteger(done) ? Math.floor((100 * done) / total) + "%" : done + " of " + total,
    from: (n) => ", from version " + n,
    failureTitle: "The correction didn’t work",
    unchangedFilm: "The film hasn’t changed.",
    stopped: (name) => name + " stopped before it answered.",

    title: "Versions",
    search: "Search versions",
    empty: "No matching versions",
    edit: "Edit",
    revising: "Revising cut",
    pictures: "Making pictures",
    failed: "The AI tool stopped with an error.",
    invalidCut: "The tool couldn’t make a playable cut.",
    paused: "Your correction is paused",
    skipped: "Your film is ready, but a picture was skipped",
    unchanged: (version) => "Version " + version + " stays as it is.",
    choose: "Choose what’s next",
    another: "Choose another tool",
    planTitle: "What should make the change?",
    pictureTitle: "What should make the picture?",
    safe: "Nothing was sent to another tool.",
    later: "Not now",
  },
  edit: {
    tabs: {
      script: "Script",
      footage: "Footage",
      audio: "Audio",
    },
    noCutTitle: "No cut yet",
    noCutDescription: "Describe your footage and build the first cut to start editing.",
    previewMeta: (height, fps) => `Preview ${height}p, ${fps} fps`,
    prevScene: "Previous scene",
    nextScene: "Next scene",
    play: "Play",
    pause: "Pause",
    mute: "Mute preview",
    unmute: "Unmute preview",
    lostTitle: (count) => `${count} ${pluralEn(count, "file", "files")} can't be found`,
    lostDescription: (names) =>
      `${names} Shots from moved, deleted or changed files are empty. Put the files back, or ask for a change and AI will use other footage.`,
    cloudMissingTitle: (count) =>
      `${count} ${pluralEn(count, "shot is", "shots are")} still in iCloud`,
    cloudMissingDescription:
      "Showing stills for cloud-only shots. Download originals for smooth video playback.",
    downloadOriginals: "Download originals",
    downloadingOriginals: "Downloading…",
    voiceWarningTitle: "A voice-over line runs past the end of the film",
    voiceWarningDescription: (seconds) =>
      `A line overflows by ${seconds} s and will stop mid-sentence. Shorten the text or extend the last shot.`,
    shortenLine: "Shorten text",
    extendLastShot: "Extend last shot",
    conversationTitle: "About this film",
    versionLabel: (version) => `Version ${version}`,
    versionReady: (version, duration, detail) => `Version ${version} ready: ${duration}, ${detail}`,
    versionShorter: (seconds) => `${seconds} s shorter`,
    versionLonger: (seconds) => `${seconds} s longer`,
    versionScenesAndShots: (scenes, shots) =>
      `${scenes} ${pluralEn(scenes, "scene", "scenes")}, ${shots} ${pluralEn(shots, "shot", "shots")}`,
    revertToVersion: (version) => `Back to version ${version}`,
    promptPlaceholder: "Describe what to change",
    promptAriaLabel: "Ask for an edit change",
    sendLabel: "Send revision",
    thinkingLabel: "Revising cut…",
    suggestions: {
      shortenScene: (name) => `Shorten "${name}"`,
      shorterOverall: "Make the whole film shorter",
      fasterPace: "Faster cuts",
      slowerPace: "Slower, calmer pacing",
    },
    recordScriptLaneInvite: "Voice-over script ready — click to pick a voice and record",
    tracks: {
      captions: "Captions",
      video: "Video",
      graphics: "Graphics",
      voiceover: "Voice-over",
      music: "Music",
    },
    timelineAriaLabel: "Film timeline",
    manualChanges: {
      Insert: "Insert shot",
      ResizeScene: "Change scene length",
      pictures: "Add artwork",
      Move: "Move shot",
      Trim: "Trim shot",
      Remove: "Remove shot",
      Replace: "Change shot or framing",
      voice: "Change the voice-over",
      music: "Change the music",
    },
    fitTimeline: "Fit",
    lastShot: "You can’t remove the last shot. A film needs at least one shot.",
    timeline: {
      instructions:
        "Press Space or Enter to pick up, Left or Right to move, then Space or Enter to drop. Escape cancels. Shift and an arrow trim the end. Backspace removes the shot.",
      grab: (label, position, total) => `Picked up ${label}, position ${position} of ${total}.`,
      position: (label, position, total) => `${label}, position ${position} of ${total}.`,
      moved: (label, position, total) => `Moved ${label} to position ${position} of ${total}.`,
      canceled: (label) => `Canceled the edit to ${label}.`,
      removed: (label) => `Removed ${label}.`,
      trimmed: (label, duration) => `Trimmed ${label} to ${duration}.`,
    },
    zoomIn: "Zoom in timeline",
    zoomOut: "Zoom out timeline",
    playheadLabel: "Playhead position",
    audioPanel: {
      voiceHeading: "Voice-over",
      voiceLicenceNotice:
        "macOS voices may be used only for private films, not published or commercial ones (Apple licence).",
      onlyBasicNotice:
        "Only basic system voices are installed. Download Enhanced or Premium voices in System Settings → Accessibility → Spoken Content.",
      voicePickerLabel: "Voice",
      voiceQuality: {
        premium: "Premium",
        enhanced: "Enhanced",
        standard: "Standard",
      },
      linesHeading: "Lines",
      rerecordVoice: "Record voice-over",
      recordingVoice: "Recording…",
      noVoiceLines: "This cut has no voice-over lines.",
      musicHeading: "Music",
      currentMusic: "Current track",
      noMusicSelected: "No music file chosen yet.",
      pickMusicFile: "Choose music file",
      suggestedKeywords: "Suggested search words",
      ownVoiceNotice: "You speak every line, so the voice-over can be published.",
      removeMusic: "Remove music",
      musicTooShort: "This music is shorter than 3 seconds. Choose a longer file.",
    },
    voiceLine: {
      lineLabel: (number) => `Line ${number}`,
      fieldLabel: (number, time) => `Line ${number}, at ${time}`,
      changed: "Changed",
      changedOwnVoice: "Applying removes your recording of the old words.",
      apply: "Apply",
      discardWords: "Discard",
      use: { private: "Private films only", nonCommercial: "Non-commercial only" },
      noRecording: "No recording",
      yourVoice: "Your voice",
      anotherVoice: "Another voice",
      record: "Record",
      recordYourself: "Record it yourself",
      recordAgain: "Record again",
      listen: "Listen",
      more: "More",
      importFile: "Import file…",
      removeRecording: "Remove recording",
      askMicrophone: "macOS will ask for the microphone. The recording stays on this Mac.",
      continue: "Continue",
      notNow: "Not now",
      microphoneDenied: "MagpieCut can't use the microphone. Turn it on in System Settings.",
      openSettings: "Open Settings",
      starting: "Waiting for the microphone…",
      recording: "Recording",
      stop: "Stop",
      discardRecording: "Discard recording",
      saving: "Preparing your recording…",
      busy: "The app is busy",
      notSaved: "Not saved yet",
      rejected: (reason) => {
        switch (reason) {
          case "empty":
          case "nothingSpoken":
            return "We can't hear anything in this recording.";
          case "tooLong":
            return "A line can be up to 5 minutes long.";
          case "unsupportedType":
            return "Choose an mp3, m4a, wav, aiff or flac file.";
          case "noMicrophone":
            return "No microphone was found. Connect one and try again.";
          case "unreadable":
            return "This file can't be read.";
          default:
            return "This recording can't be used.";
        }
      },
      cutOff: (seconds) => `The end of the film cuts off ${seconds}\u{A0}s`,
      leftOut: "Starts after the end of the film",
    },
    voiceDialog: {
      title: "Choose a voice",
      description: "Lines you recorded yourself stay as they are.",
      useVoice: "Use this voice",
      region: (code) => regionsEn.of(code) ?? code,
    },
    framing: {
      sectionLabel: (shot) => `Selected shot: ${shot}`,
      heading: "Picture in the frame",
      fill: "Fill",
      whole: "Show the whole picture",
      pictureFills: "The picture fills the frame",
      pictureWhole: "The whole picture in the frame",
      reason: (reason, mode) => {
        switch (reason) {
          case "chosen":
            return mode === "fill"
              ? "Chosen for this shot. The picture is cropped around its subject."
              : "Chosen for this shot. Nothing is cropped.";
          case "readableText":
            return "Chosen by MagpieCut, because this picture has text to read.";
          case "losesTooMuch":
            return "Chosen by MagpieCut, because filling the frame would cut away too much of the picture.";
          case "similarShape":
            return "Chosen by MagpieCut, because the picture has nearly the shape of the film.";
        }
      },
      letAppChoose: "Let MagpieCut choose",
    },
  },
  exportDialog: {
    title: (filmName, version) => `Export: ${filmName}, version ${version}`,
    checkingFiles: "Checking files for this version…",
    lookupFailedTitle: "Could not check files for export",
    cloudNotice: (count) =>
      `First we will download ${count} ${pluralEn(count, "original", "originals")} from iCloud.`,
    localNotice: (count) =>
      `All ${count} used ${pluralEn(count, "clip is", "clips are")} ready on this Mac.`,
    voiceWarningTitle: "Voice-over line will be cut off",
    voiceWarningDescription:
      "At least one line extends past the end of the film. Go back to edit to shorten it or extend the last shot.",
    backToFix: "Back to edit",
    filmTitle: "Finished film",
    filmDescription: (quality, contents) => {
      const parts: Array<string> = [];
      if (quality) {
        const { codec, likeFootage, resolution } = quality;
        if (resolution === "2160p") {
          parts.push(likeFootage ? "4K, like most of your footage." : "4K.");
        } else {
          parts.push(likeFootage ? "1080p, because most of your footage is below 4K." : "1080p.");
        }
        if (codec === "h265") {
          parts.push("H.265 codec.");
        }
      }
      const extras: Array<string> = [];
      if (contents.hasMusic) {
        extras.push("music");
      }
      if (contents.hasVoice) {
        extras.push("voice-over");
      }
      if (contents.hasTitles) {
        extras.push("captions");
      }
      if (extras.length > 0) {
        parts.push(`With ${joinEn.format(extras)}.`);
      }
      return parts.join(" ");
    },
    moreOptions: "More options",
    codecNote: "H.264 plays everywhere. H.265 makes a smaller file.",
    projectTitle: "Project to finish in another app",
    projectDescription:
      "A timeline for DaVinci Resolve or Final Cut Pro, with copies of the shots used. Only the MP4 includes colour adjustments, blurred margins, sound crossfades and ducking. Check transitions and keyframes after import.",
    editorLabel: "For",
    saveIn: "Save in",
    changeFolder: "Change…",
    changeFolderLabel: "Change the folder for exports",
    resolutionLabel: "Resolution",
    codecLabel: "Codec",
    includedHeading: "Included in the project",
    includedItems: (contents) => {
      const items: Array<string> = ["Full-quality shots"];
      if (contents.hasVoice && contents.hasMusic) {
        items.push("Voice-over and music on separate tracks");
      } else if (contents.hasVoice) {
        items.push("Voice-over on a separate track");
      } else if (contents.hasMusic) {
        items.push("Music on a separate track");
      }
      if (contents.hasGraphics && contents.hasTitles) {
        items.push("Graphics and captions as video layers");
      } else if (contents.hasGraphics) {
        items.push("Graphics as video layers");
      } else if (contents.hasTitles) {
        items.push("Captions as video layers");
      }
      return items;
    },
    finishHeading: "Finish by hand there",
    finishItems: ["Color grading", "Effects and transitions", "Final render"],
    exportButton: "Export",
    exportAnywayButton: "Export anyway",
  },
  filmUse: {
    title: {
      private: "This film is for private use only",
      nonCommercial: "You can publish this film, but not earn from it",
    },
    reason: ({ allows, everyLine, lines, macOSVoice, pictures }) => {
      const films = allows === "private" ? "private films only" : "non-commercial films";
      const one = lines.length === 1;
      const sentences: Array<string> = [];
      if (lines.length > 0) {
        const who = everyLine
          ? "All lines use"
          : one
            ? `Line ${lines.join("")} uses`
            : `Lines ${joinEn.format(lines.map(String))} use`;
        sentences.push(`${who} ${macOSVoice ? "a macOS voice" : `a voice for ${films}`}.`);
        if (allows === "private") {
          sentences.push(`Record ${one ? "it" : "them"} yourself to publish the film.`);
        }
      }
      if (pictures.length > 0) {
        const names = joinEn.format(pictures.map((name) => `“${name}”`));
        sentences.push(
          `${pluralEn(pictures.length, "Picture", "Pictures")} ${names} ${pluralEn(pictures.length, "is", "are")} for ${films}.`,
        );
      }
      return sentences.join(" ");
    },
    showLines: (count) => pluralEn(count, "Show the line", "Show the lines"),
    creditLabel: "Put this next to the film when you publish it",
  },
  exportedDialog: {
    filmReady: "Your film is ready",
    projectReady: "Your project is ready",
    filmAndProjectReady: "Film and project are ready",
    savedTo: (folder) => `Saved to ${folder}`,
    readyFilm: (duration) => `Ready film, ${duration}`,
    davinciTimeline: "DaVinci Resolve timeline",
    finalcutTimeline: "Final Cut Pro timeline",
    footageRow: "Footage",
    footageDetail: (count) =>
      `Copies of ${count} ${pluralEn(count, "shot", "shots")} used in the film`,
    audioRow: "Audio",
    audioDetail: (contents) =>
      contents.hasVoice && contents.hasMusic
        ? "Voice-over and music as separate files"
        : contents.hasVoice
          ? "Voice-over as a separate file"
          : "Music as a separate file",
    graphicsRow: "Graphics",
    graphicsDetail: "Pictures as separate files",
    howToOpen: {
      davinci: {
        heading: "How to open it in DaVinci Resolve",
        body: "Choose File → Import → Timeline and pick the .fcpxml file. Keep the whole folder: the project uses the files in it.",
      },
      finalcut: {
        heading: "How to open it in Final Cut Pro",
        body: "Choose File → Import → XML and pick the .fcpxml file. Keep the whole folder: the project uses the files in it.",
      },
    },
    showInFinder: "Show in Finder",
    backToEdit: "Back to edit",
  },
  jobStages: {
    describing: "Describing footage",
    planning: "Planning cut",
    downloading: "Downloading from iCloud",
    recording: "Recording voice-over",
    music: "Preparing music",
    copying: "Copying originals",
    browser: "Downloading render browser",
    preparing: "Preparing media",
    rendering: "Rendering frames",
    encoding: "Encoding video",
    muxing: "Combining audio and video",
    timeline: "Writing timeline",
  },
  errors: {
    InvalidRequest: "The request was not valid.",
    InvalidEdit: "That edit could not be applied to this cut.",
    MissingHandle:
      "This transition needs more spare footage on either side of the cut. Try a shorter transition or trim the shots.",
    InvalidVideo: "That change would leave the video timeline invalid.",
    VoiceMissing: "The chosen system voice is not available on this Mac.",
    NothingSpoken: "The voice-over recording produced no speech.",
    VoiceFileUnusable:
      "That recording could not be used. Choose an MP3, M4A, WAV, AIFF or FLAC file of up to 5 minutes.",
    VoiceSourceFailed: "The tool that speaks this voice stopped. Try again or pick another voice.",
    VoiceLineRejected: "One of the voice-over lines could not be spoken.",
    NoVoiceScript: "This cut has no voice-over script to record.",
    MusicUnusable: "That music file could not be used. Try an MP3, M4A, WAV, or AIFF file.",
    Busy: "Another task is already running. Wait for it to finish or cancel it.",
    StorageFailed: "Could not save project data on disk.",
    NewerFile: "A newer version of MagpieCut saved this file. Update to open it.",
    MediaChanged:
      "A file has changed. Choose it again to use it in a new cut, or restore the original.",
    ShapeLocked: "Start a new film to change the shape after the first cut.",
    DamagedFile: "A project or description file is damaged and could not be read.",
    ProjectMissing: "This film could not be found.",
    CutMissing: "That cut version could not be found.",
    ConsentRequired: "Allow this tool for this task before continuing.",
    ToolMissing: "No AI tool is configured for this step.",
    ToolFailed: "The AI tool stopped with an error. Try again or pick another tool in Settings.",
    ServerUnavailable: "Can’t reach the server. Start it and check the address and port.",
    WrongAddress: "Check the API address and path, then test again.",
    KeyRefused: "The server refused the key. Enter a valid key and test again.",
    ModelNotFound: "Model not found. Check the name and API or choose a listed model.",
    ToolTimedOut: "The AI tool took too long to reply. Try again.",
    FootageNotDescribed: "Describe your footage before building a cut.",
    CutNotPlanned: "Build a cut before revising or exporting.",
    NoPhotosAccess: "Apple Photos access is turned off.",
    MediaGone: "One of the selected files is no longer available.",
    NotOnThisMac: "This shot is still in iCloud and needs to be downloaded first.",
    DownloadFailed: "Could not download the original from iCloud.",
    MediaUnreadable: "One of the media files could not be read.",
    WriteFailed: "Could not write the output files. Check free disk space.",
    HelperFailed: "The Apple Photos helper stopped unexpectedly.",
    HelperMissing: "The Apple Photos helper is missing from this build.",
    ExportFolderGone:
      "The folder for exports is gone or its disk is not connected. Connect the disk or choose another folder.",
    ExportFolderReadOnly:
      "MagpieCut can't save in this folder. Change its permissions or choose another one.",
    BrowserFailed: "Could not prepare the render browser. Check your internet connection.",
    RenderFailed: "Rendering the MP4 failed.",
    TimelineFailed: "Could not write the timeline file.",
    Unexpected: "Something unexpected went wrong.",
  },
  unreadableFiles: {
    title: (filenames) => {
      const names = filenames.slice(0, 3).map((name) => `“${name}”`);
      const rest = filenames.length - names.length;
      const list = joinEn.format(rest > 0 ? [...names, `${rest} more`] : names);
      return `${list} ${pluralEn(filenames.length, "is", "are")} damaged or incomplete.`;
    },
    description: (count) =>
      `Remove or replace the shots from ${pluralEn(count, "this file", "these files")}, then try again. You can choose the ${pluralEn(count, "file", "files")} again once you have a whole copy.`,
  },
};
