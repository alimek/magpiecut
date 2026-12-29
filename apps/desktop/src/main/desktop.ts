import { toolGuideUrl, toolGuides } from "@magpiecut/ai";
import {
  addMusic,
  addOwnVoice,
  AudioProvider,
  MUSIC_EXTENSIONS,
  recordVoiceOver,
  VOICE_EXTENSIONS,
} from "@magpiecut/audio";
import {
  desktopMethods,
  JobEvent,
  Tools,
  UpdateState,
  ProjectId,
  editCut,
  placeVoice,
  filmFrameRate,
  CutId,
  findVoiceProblems,
  narrationUse,
  filmUse,
  footageResolution,
  setRecording,
  correctVoiceLines,
} from "@magpiecut/core";
import { randomUUID } from "node:crypto";
import { closing } from "./closing";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  Cut,
  AssetId,
  ClipId,
  MenuAction,
  Tool,
  DesktopApi,
  LostFootage,
  Project,
} from "@magpiecut/core";
import { MediaLibrary } from "@magpiecut/photos";
import { ffprobePath } from "@magpiecut/render";
import { Effect, Exit, ManagedRuntime, Schema, Struct, Semaphore } from "effect";
import { app, clipboard, dialog, ipcMain, protocol, shell } from "electron";
import type { BrowserWindow } from "electron";
import { updates } from "./updates";
import { modelServers } from "./models";
import { modelKeys } from "./model-key";
import type { Consent } from "./storage";
import { dimensions, filmChat, filmName } from "./chat";
import { editing } from "./ai";
import { approvedDownloads, films, prepareCut, safeName } from "./film";
import type { ExportOffer } from "./film";
import { exportFolder, shownPath } from "./export-folder";
import { failure, jobs } from "./jobs";
import { removeLeftovers } from "./leftovers";
import { media, visible } from "./media";
import { microphoneAccess, openMicrophoneSettings } from "./microphone";
import {
  aiConsentOptions,
  detectAppLanguage,
  notifyBackgroundJobDone,
  setApplicationMenu,
  showNativeConfirm,
  showNativeContextMenu,
  updateDockProgress,
} from "./native-ui";
import { openLibrary, database } from "./library-db";
import { libraryService } from "./library";
import { io, migrateDescriptions, publicCut, publicProject, storage, usedIds } from "./storage";

type Calls = Pick<DesktopApi, keyof typeof desktopMethods>;
type Handlers = {
  [K in keyof Calls]: (
    ...args: (typeof desktopMethods)[K]["args"]["Type"]
  ) => Effect.Effect<Extract<Awaited<ReturnType<Calls[K]>>, { _tag: "Ok" }>["value"], unknown>;
};

const newVersion = (project: Project, parentVersion: number, instruction: string) => ({
  parentVersion,
  manual: true,
  id: CutId.make(randomUUID()),
  version: Math.max(0, ...project.cuts.map((item) => item.version)) + 1,
  frameRate: project.frameRate,
  instruction,
  createdAt: new Date().toISOString(),
});
const pickSound = (name: string, extensions: ReadonlyArray<string>) =>
  io(() =>
    dialog.showOpenDialog({
      properties: ["openFile"],
      filters: [{ name, extensions: [...extensions] }],
    }),
  ).pipe(Effect.map(({ canceled, filePaths }) => (canceled ? undefined : filePaths[0])));
const withText = (cut: Cut, lineId: ClipId, text: string) =>
  Effect.fromResult(correctVoiceLines(cut.voiceScript ?? [], [{ id: lineId, text }])).pipe(
    Effect.map((voiceScript) => ({ ...cut, voiceScript })),
    Effect.mapError(() => "VoiceLineRejected" as const),
  );
export async function desktop(
  resources: string,
  helperPath: string,
  page: string,
  currentWindow: () => BrowserWindow | undefined,
) {
  const current = () => currentWindow()?.webContents;
  let menuLanguage: "en" | "pl" = detectAppLanguage();
  const home = app.getPath("userData");
  await mkdir(home, { recursive: true });
  // Remotion locates the browser cache relative to cwd. Finder may start us in /.
  process.chdir(home);
  // Only one app instance owns this cache. Clear leftovers from a forced exit.
  const cache = join(home, "previews");
  await Promise.all([rm(cache, { recursive: true, force: true }), removeLeftovers(home)]);
  await mkdir(cache, { recursive: true });
  const scratch = await mkdtemp(join(cache, "session-"));
  const probe = ffprobePath().replace("/app.asar/", "/app.asar.unpacked/");
  const runtime = ManagedRuntime.make(MediaLibrary.layer({ ffprobePath: probe, helperPath }));
  const library = await runtime.runPromise(MediaLibrary);
  const db = await Effect.runPromise(openLibrary(home));
  await Effect.runPromise(migrateDescriptions(home, db));
  const store = storage(home, db);
  const source = media(store, library, scratch);
  const audioHelper = app.isPackaged
    ? join(resources, "magpie-audio")
    : join(resources, "../../native/audio-helper/.build/release/magpie-audio");
  const ask = (consent: Consent) =>
    io(async () => {
      const window = currentWindow();
      return (
        !!window &&
        !window.isDestroyed() &&
        showNativeConfirm(window, aiConsentOptions(menuLanguage, consent), true)
      );
    });
  const servers = modelServers(store, modelKeys, ask);
  const ai = editing(store, library, scratch, audioHelper, servers, ask);
  const folder = exportFolder(home, app.getPath("videos"));
  const film = films(
    library,
    scratch,
    resources,
    home,
    folder,
    dirname(probe),
    source,
    store.checkFile,
  );
  const audio = AudioProvider.macOS({ helperPath: audioHelper });
  const speech = Effect.gen(function* () {
    const { selected, sources } = yield* ai.speech;
    const provider = AudioProvider.macOS({ helperPath: audioHelper, sources });
    return { selected, provider };
  });
  const send = (channel: string, value: unknown) => {
    const target = current();
    if (target && !target.isDestroyed() && target.getURL() === page) {
      target.send(channel, value);
    }
  };
  const shared = libraryService(store, library, ai, () => send("magpie:library", null));
  const sendMenuAction = (action: MenuAction) => send("magpie:menu", action);
  const updater = updates((state) =>
    send("magpie:update", Schema.decodeUnknownSync(UpdateState)(state)),
  );
  setApplicationMenu(menuLanguage, false, sendMenuAction, updater.checkFromMenu);
  const job = jobs((event) => {
    const win = currentWindow();
    updateDockProgress(win, event);
    notifyBackgroundJobDone(win, event, menuLanguage);
    if (event._tag === "Described") {
      shared.notify();
    }
    send("magpie:event", Schema.decodeUnknownSync(JobEvent)(event));
  }, updater);
  const lock = Semaphore.makeUnsafe(1);
  const assets = Effect.fnUntraced(function* (
    ids: ReadonlyArray<AssetId>,
    refresh: boolean = false,
  ) {
    const found = yield* source.get(ids, refresh);
    if (found.length !== new Set(ids).size) {
      return yield* Effect.fail("MediaGone" as const);
    }
    return found;
  });
  /** A film stays usable without some of its footage, so it can be watched and corrected. */
  const usable = Effect.fnUntraced(function* (
    ids: ReadonlyArray<AssetId>,
    refresh: boolean = false,
  ) {
    const found = yield* source.metadata(yield* store.intact([...new Set(ids)]), refresh);
    const known = new Set(found.map((asset) => asset.id));
    const lost = [...new Set(ids)].flatMap((assetId): ReadonlyArray<LostFootage> => {
      if (known.has(assetId)) {
        return [];
      }
      const filename = store.assets.get(assetId)?.filename;
      return [{ assetId, ...(filename !== undefined && { filename }) }];
    });
    return { assets: found, lost };
  });
  const versionOf = Effect.fnUntraced(function* (id: ProjectId, version: number) {
    const project = yield* store.get(id);
    const cut = project.cuts.find((item) => item.version === version);
    if (!cut) {
      return yield* Effect.fail("CutMissing" as const);
    }
    return {
      project,
      cut,

      directory: store.directory(id),
    };
  });
  const select = Effect.fnUntraced(function* (
    id: ProjectId,
    version: number,
    refresh: boolean = false,
  ) {
    const base = yield* versionOf(id, version);
    return { ...base, assets: yield* assets(usedIds(base.cut), refresh) };
  });
  const saveCut = Effect.fnUntraced(function* (project: Project, cut: Cut) {
    yield* store.write({ ...project, cuts: [...project.cuts, cut] });
    return publicCut(cut);
  });
  const plan = (id: ProjectId, revision?: { version: number; instruction: string; tool: Tool }) =>
    job.start(revision ? "revise" : "plan", (report, publish) =>
      Effect.gen(function* () {
        const project = yield* store.get(id);
        const from = project.cuts.find((cut) => cut.version === revision?.version);
        // A correction can replace the shots of a lost file. A new film needs what was picked.
        const items = from
          ? (yield* usable([...project.assetIds, ...usedIds(from)])).assets
          : yield* assets(project.assetIds);
        yield* ai.plan(project, items, report, publish, revision);
      }).pipe(Semaphore.withPermit(lock)),
    );
  const ownVoice = (
    id: ProjectId,
    version: number,
    lineId: ClipId,
    take: string | Uint8Array,
    text: string | null,
  ) =>
    job.start("voice", (report, publish) =>
      Effect.gen(function* () {
        report("recording", 0, 1);
        const { cut, project, directory } = yield* versionOf(id, version);
        const result = yield* addOwnVoice({
          cut: text === null ? cut : yield* withText(cut, lineId, text),
          lineId,
          newVersion: newVersion(project, version, "voice"),
          projectFolder: directory,
          take,
        });
        publish({
          _tag: "CutReady",
          changes: [],
          cut: yield* saveCut(project, result.cut),
          voiceProblems: result.problems,
        });
        report("recording", 1, 1);
      }).pipe(Effect.provide(audio), Semaphore.withPermit(lock)),
    );
  const close = closing(currentWindow, () => send("magpie:close", null));
  const showFolder = Effect.fnUntraced(function* (id: ProjectId) {
    const { name } = yield* store.get(id);
    const target = yield* folder.current;
    const problem = yield* folder.check(target).pipe(
      Effect.as(undefined),
      Effect.catch((error) => Effect.succeed(error)),
    );
    return {
      path: shownPath(join(target, safeName(name))),
      ...(problem && problem !== "WriteFailed" && { problem }),
    };
  });
  // Only the exact set counted for this cut can be downloaded by the export dialog.
  let exportOffer: ExportOffer | undefined;
  const handlers: Handlers = {
    getModelServer: () => servers.get,
    configureModelServer: (server, key) =>
      servers.configure(server, key).pipe(Semaphore.withPermit(lock)),
    listModels: () => servers.list.pipe(Semaphore.withPermit(lock)),
    cancelModelTest: () => servers.cancel,
    checkModel: (model) => servers.check(model).pipe(Semaphore.withPermit(lock)),
    chooseModel: (role, tool, model) =>
      ai.chooseTool(role, tool, model).pipe(Semaphore.withPermit(lock)),
    listSources: () => database(() => db.sources().map(({ info }) => info)),
    addPhotosSource: (source) => shared.add([source]),
    pickDiskSources: () =>
      Effect.gen(function* () {
        const picked = yield* io(() =>
          dialog.showOpenDialog({ properties: ["openFile", "openDirectory", "multiSelections"] }),
        );
        if (!picked.canceled) {
          const sources = yield* io(() =>
            Promise.all(
              picked.filePaths.map(async (path) => ({
                _tag: (await stat(path)).isDirectory() ? ("Folder" as const) : ("File" as const),
                path,
              })),
            ),
          );
          yield* shared.add(sources);
        }
      }),
    removeSource: shared.remove,
    libraryCounts: (scope) => database(() => db.counts(scope)),
    countMatches: (query) => database(() => db.countMatches(query)),
    libraryVideo: (id) =>
      Effect.gen(function* () {
        const [asset] = yield* source.get([id]);
        const url = asset && asset.kind !== "photo" && film.libraryVideo(asset);
        return url || (yield* Effect.fail("MediaGone" as const));
      }),
    offerDownloads: (quality) => database(() => db.offerDownloads(quality)),
    acceptDownloads: shared.acceptDownloads,
    describeAgain: shared.describeAgain,
    listLibrary: (page) => database(() => db.list(page)),
    search: (query) => database(() => db.search(query)),
    read: (ids) => database(() => db.read(ids)),
    describingState: () => shared.state,
    pauseDescribing: () => shared.pause,
    resumeDescribing: (options) =>
      ai.refreshTools.pipe(Effect.andThen(shared.resume(options).pipe(Semaphore.withPermit(lock)))),
    approveDownloads: shared.approve,
    requestAiConsent: (role, tool) =>
      ai.requestConsent(role, tool).pipe(Semaphore.withPermit(lock)),
    chooseTool: (role, id) => ai.chooseTool(role, id).pipe(Semaphore.withPermit(lock)),
    listVoices: (language) =>
      Effect.gen(function* () {
        const { selected, provider } = yield* speech;
        if (!selected) {
          return { onlyBasic: true, voices: [] };
        }
        const result = yield* Effect.flatMap(AudioProvider, (service) =>
          service.listVoices(language),
        ).pipe(Effect.provide(provider));
        return { ...result, voices: result.voices.filter((voice) => voice.source === selected) };
      }),
    prepareMedia: (id, version) =>
      job.start("prepare", (report) =>
        // A lost file must not keep the shots in iCloud from coming.
        Effect.gen(function* () {
          const base = yield* versionOf(id, version);
          const { assets: items } = yield* usable(usedIds(base.cut), true);
          yield* film.prepare({ ...base, assets: items }, report);
        }),
      ),
    getRecordingUrl: (id, version, lineId) =>
      Effect.gen(function* () {
        const { cut, directory } = yield* versionOf(id, version);
        const path =
          cut.voiceScript?.find((line) => line.id === lineId)?.recording?.path ??
          cut.voice.find((line) => line.id === lineId)?.path;
        if (!path) {
          return yield* Effect.fail("MediaGone" as const);
        }
        return yield* film.recording(directory, path);
      }),
    editCut: (id, version, edit) =>
      Effect.gen(function* () {
        const { cut, project } = yield* versionOf(id, version);
        const items = yield* source.get([...project.assetIds, ...usedIds(cut)]);
        const next = newVersion(project, version, edit._tag);
        const result = yield* Effect.fromResult(
          editCut(cut, edit, { ...next, assets: new Map(items.map((item) => [item.id, item])) }),
        );
        let edited = { ...result, version: next.version };
        if (edited.voiceScript?.some((line) => line.recording)) {
          edited = placeVoice(edited, edited.voiceScript, next);
        }
        return yield* saveCut(project, edited);
      }).pipe(Semaphore.withPermit(lock)),
    recordVoiceOver: (id, version, voiceId, corrections) =>
      job.start("voice", (report, publish) =>
        Effect.gen(function* () {
          const { cut, project, directory } = yield* versionOf(id, version);
          const { selected, provider } = yield* speech;
          if (
            !selected ||
            (selected === "macos" ? voiceId.includes(":") : !voiceId.startsWith(selected + ":"))
          ) {
            return yield* Effect.fail("VoiceMissing" as const);
          }
          const result = yield* recordVoiceOver({
            cut,
            newVersion: newVersion(project, version, "voice"),
            voiceId,
            corrections,
            projectFolder: directory,
            onProgress: ({ done, total }) => report("recording", done, total),
          }).pipe(Effect.provide(provider));
          publish({
            _tag: "CutReady",
            changes: [],
            cut: yield* saveCut(project, result.cut),
            voiceProblems: result.problems,
          });
        }).pipe(Semaphore.withPermit(lock)),
      ),
    recordVoiceLine: ownVoice,
    importVoiceLine: (id, version, lineId, text) =>
      Effect.gen(function* () {
        const file = yield* pickSound("Audio", VOICE_EXTENSIONS);
        return file ? yield* ownVoice(id, version, lineId, file, text) : null;
      }),
    correctVoiceLine: (id, version, lineId, text) =>
      Effect.gen(function* () {
        const { cut, project } = yield* versionOf(id, version);
        const { voiceScript } = yield* withText(cut, lineId, text);
        return yield* saveCut(
          project,
          placeVoice(cut, voiceScript, newVersion(project, version, "voice")),
        );
      }).pipe(Semaphore.withPermit(lock)),
    removeRecording: (id, version, lineId) =>
      Effect.gen(function* () {
        const { cut, project } = yield* versionOf(id, version);
        const script = setRecording(cut.voiceScript ?? [], lineId);
        if (!script) {
          return yield* Effect.fail("VoiceLineRejected" as const);
        }
        return yield* saveCut(
          project,
          placeVoice(cut, script, newVersion(project, version, "voice")),
        );
      }).pipe(Semaphore.withPermit(lock)),
    microphoneAccess: () => microphoneAccess,
    openMicrophoneSettings: () => openMicrophoneSettings,
    pickMusic: (id, version) =>
      Effect.gen(function* () {
        const file = yield* pickSound("Music", MUSIC_EXTENSIONS);
        if (!file) {
          return null;
        }
        return yield* job.start("music", (report, publish) =>
          Effect.gen(function* () {
            report("music", 0, 1);
            const { cut, project, directory } = yield* versionOf(id, version);
            const mixed = yield* addMusic({
              cut,
              file,
              newVersion: newVersion(project, version, "music"),
              projectFolder: directory,
            });
            publish({
              _tag: "CutReady",
              changes: [],
              cut: yield* saveCut(project, mixed),
              voiceProblems: findVoiceProblems(mixed, project.frameRate),
            });
            report("music", 1, 1);
          }).pipe(Effect.provide(audio), Semaphore.withPermit(lock)),
        );
      }),
    removeMusic: (id, version) =>
      Effect.gen(function* () {
        const { cut, project } = yield* versionOf(id, version);
        const { frameRate: _, ...next } = newVersion(project, version, "music");
        return yield* saveCut(project, { ...cut, ...next, music: [] });
      }).pipe(Semaphore.withPermit(lock)),
    photosAccess: () => library.photosAccess,
    requestPhotosAccess: () => library.requestPhotosAccess,
    openPhotosSettings: () =>
      io(() =>
        shell.openExternal(
          "x-apple.systempreferences:com.apple.preference.security?Privacy_Photos",
        ),
      ),
    listAlbums: () =>
      library.listAlbums.pipe(
        Effect.map((albums) =>
          albums.map((album) =>
            album.coverAssetId
              ? { ...album, coverAssetId: store.remember(album.coverAssetId) }
              : album,
          ),
        ),
      ),
    listAssets: (id) =>
      library.listAssets(id).pipe(Effect.map((items) => items.map(store.register).map(visible))),
    pickFilesFromDisk: () =>
      Effect.gen(function* () {
        const picked = yield* io(() =>
          dialog.showOpenDialog({ properties: ["openFile", "multiSelections"] }),
        );
        const files = yield* library.openFiles(picked.filePaths);
        const { picked: items, replaced } = yield* store.registerFiles(files.assets);
        return {
          assets: items.map(visible),
          replaced,
          unusableCount: files.unusablePaths.length,
        };
      }),
    getAssets: (ids) => source.metadata(ids).pipe(Effect.map((items) => items.map(visible))),
    listProjects: () => store.listProjects,
    getProject: (id) => store.get(id).pipe(Effect.map(publicProject)),
    createFilm: (request, sourceId) =>
      Effect.gen(function* () {
        const name = filmName(request);
        if (!name || (sourceId !== null && !(yield* database(() => db.hasSource(sourceId))))) {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        return yield* store.write({
          schemaVersion: 1,
          id: ProjectId.make(randomUUID()),
          sourceId,
          name,
          automaticName: true,
          brief: { prompt: request, aspectRatio: "16:9", voiceLanguage: "none", pace: "calm" },
          assetIds: [],
          cuts: [],
          frameRate: filmFrameRate([]),
          ...dimensions("16:9"),
        });
      }),
    renameFilm: (id, name) =>
      Effect.gen(function* () {
        if (!name.trim()) {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        const project = yield* store.get(id);
        return yield* store.write({ ...project, name: name.trim(), automaticName: false });
      }).pipe(Semaphore.withPermit(lock)),
    deleteFilm: (id) =>
      Effect.gen(function* () {
        yield* store.get(id);
        yield* io(() => shell.trashItem(store.directory(id)));
      }).pipe(Semaphore.withPermit(lock)),
    createProject: (name, brief, ids) => {
      const project: Project = {
        schemaVersion: 1,
        id: ProjectId.make(randomUUID()),
        name,
        brief,
        assetIds: [...new Set(ids)],
        cuts: [],
        // The first cut sets it from the footage.
        frameRate: filmFrameRate([]),
        ...dimensions(brief.aspectRatio),
      };
      return store.write(project);
    },
    updateProject: (id, update) =>
      Effect.gen(function* () {
        const project = yield* store.get(id);
        if (project.cuts.length && project.brief.aspectRatio !== update.brief.aspectRatio) {
          return yield* Effect.fail("ShapeLocked" as const);
        }
        const dims =
          project.cuts.length === 0
            ? dimensions(update.brief.aspectRatio)
            : { width: project.width, height: project.height };
        return yield* store.write({
          ...project,
          ...dims,
          name: update.name,
          ...(update.name !== project.name && { automaticName: false }),
          brief: update.brief,
        });
      }).pipe(Semaphore.withPermit(lock)),
    setFootage: (id, ids) =>
      Effect.gen(function* () {
        const project = yield* store.get(id);
        return yield* store.write({ ...project, assetIds: [...new Set(ids)] });
      }).pipe(Semaphore.withPermit(lock)),
    getUpdateState: () => Effect.sync(updater.state),
    checkForUpdates: () => Effect.sync(updater.check),
    installUpdate: () => updater.install,
    getToolGuides: () => Effect.succeed(toolGuides),
    openToolGuide: (id) =>
      Effect.gen(function* () {
        const url = toolGuideUrl(id);
        if (!url) {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        yield* io(() => shell.openExternal(url));
      }),
    getTools: () => ai.getTools,
    getDescriptions: (ids) =>
      store.descriptions(ids).pipe(Effect.map((found) => [...found.values()])),
    describe: (ids, quality, language, downloads) =>
      job.start("describe", (report, publish) =>
        Effect.gen(function* () {
          yield* ai.describe(
            yield* assets(ids),
            quality,
            language,
            report,
            publish,
            new Set(downloads),
          );
        }),
      ),
    chat: (id, version, request, tool) =>
      job.start("chat", (_, publish, beginCommit) =>
        Effect.gen(function* () {
          const project = yield* store.get(id);
          yield* filmChat({
            beginCommit,
            store,
            library,
            scratch,
            project,
            resolve: (ids) =>
              usable(ids, true).pipe(
                Effect.catchTag("NoPhotosAccess", () => usable(ids.filter(store.isDisk))),
                Effect.map((result) => result.assets),
              ),
            version,
            request,
            tool,
            publish,
            editor: ai.editor,
          });
        }).pipe(Semaphore.withPermit(lock)),
      ),
    planCut: (id) => plan(id),
    reviseCut: (id, version, instruction, tool) => plan(id, { version, instruction, tool }),
    retryPictures: (id, version, tool) =>
      job.start("pictures", (report, publish) =>
        Effect.gen(function* () {
          const { project, cut } = yield* versionOf(id, version);
          const { frameRate: _, ...next } = newVersion(project, version, "pictures");
          yield* ai.retryPictures(project, cut, { ...cut, ...next }, tool, report, publish);
        }).pipe(Semaphore.withPermit(lock)),
      ),
    getPreview: (id, version) =>
      Effect.gen(function* () {
        const base = yield* versionOf(id, version);
        const { assets: items, lost } = yield* usable(usedIds(base.cut));
        return yield* film.preview({ ...base, assets: items }, lost);
      }),
    getSoundLevels: (id, version) =>
      versionOf(id, version).pipe(Effect.flatMap(film.soundLevels), Effect.provide(audio)),
    getExportInfo: (id, version) =>
      select(id, version, true).pipe(
        Effect.map(({ assets: items, cut, project }) => {
          const downloads = new Set(
            items.filter((item) => item.availability === "cloudOnly").map((item) => item.id),
          );
          const token = randomUUID();
          exportOffer = { id, version, token, downloads };
          return {
            usedItems: items.length,
            resolution: footageResolution(
              cut,
              new Map(items.map((item) => [item.id, item])),
              project,
            ),
            downloadToken: token,
            cloudItems: downloads.size,
            truncatedVoiceIds: cut.voiceScript?.some((line) => line.recording)
              ? findVoiceProblems(cut, project.frameRate).map((problem) => problem.lineId)
              : prepareCut(cut).truncatedVoiceIds,
            narration: narrationUse(prepareCut(cut).cut),
            use: filmUse(prepareCut(cut).cut),
          };
        }),
      ),
    exportCut: (id, version, formats) =>
      job.start("export", (report, publish) =>
        Effect.gen(function* () {
          const downloads = approvedDownloads(exportOffer, id, version, formats.downloadToken);
          const selected = yield* select(id, version, true);
          if (
            selected.assets.some(
              (asset) => asset.availability === "cloudOnly" && !downloads?.has(asset.id),
            )
          ) {
            return yield* Effect.fail("NotOnThisMac" as const);
          }
          const target = yield* folder.current;
          yield* film.run(selected, target, formats, report, publish, downloads).pipe(
            // A disk can go away while the film is being made.
            Effect.catch((error) =>
              folder.check(target).pipe(Effect.andThen(() => Effect.fail(error))),
            ),
          );
        }),
      ),
    getExportFolder: showFolder,
    chooseExportFolder: (id) =>
      Effect.gen(function* () {
        const defaultPath = yield* folder.current;
        const { canceled, filePaths } = yield* io(() =>
          dialog.showOpenDialog({ defaultPath, properties: ["openDirectory", "createDirectory"] }),
        );
        const [chosen] = filePaths;
        if (!canceled && chosen) {
          yield* folder.choose(chosen);
        }
        return yield* showFolder(id);
      }),
    showInFinder: (id) =>
      Effect.gen(function* () {
        const folder = film.folders.get(id);
        if (!folder) {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        shell.showItemInFolder(folder);
      }),
    copyText: (text) => Effect.sync(() => clipboard.writeText(text)),
    cancelJob: job.cancel,
    setUnsaved: (unsaved) => Effect.sync(() => close.setUnsaved(unsaved)),
    answerClose: (agreed) => Effect.sync(() => close.answer(agreed)),
    getAppVersion: () => Effect.succeed(app.getVersion()),
    setMenuState: ({ language, canExport, ...history }) =>
      Effect.sync(() => {
        menuLanguage = language;
        setApplicationMenu(language, canExport, sendMenuAction, updater.checkFromMenu, history);
      }),
    showContextMenu: (items) =>
      Effect.gen(function* () {
        const win = currentWindow();
        if (!win || win.isDestroyed()) {
          return null;
        }
        return yield* io(() => showNativeContextMenu(win, items));
      }),
    confirmAction: (options) =>
      Effect.gen(function* () {
        const win = currentWindow();
        if (!win || win.isDestroyed()) {
          return false;
        }
        return yield* io(() => showNativeConfirm(win, options));
      }),
  };
  const controller = new AbortController();
  const pending = new Set<Promise<unknown>>();
  function track<A>(promise: Promise<A>) {
    pending.add(promise);
    return promise.finally(() => pending.delete(promise));
  }
  protocol.handle("magpie-media", (request) =>
    track(source.handle(request, controller.signal, track)),
  );
  function register<K extends keyof Calls>(name: K) {
    const method = desktopMethods[name];
    const decode = Schema.decodeUnknownSync(method.reply);
    ipcMain.handle("magpie:" + name, async (event, data: unknown) => {
      const target = current();
      if (
        controller.signal.aborted ||
        event.sender !== target ||
        event.senderFrame !== target.mainFrame ||
        event.senderFrame.url !== page
      ) {
        return decode({ _tag: "Error", error: "InvalidRequest" });
      }
      try {
        const args = Schema.decodeUnknownOption(method.args)(data);
        if (args._tag === "None") {
          return decode({ _tag: "Error", error: "InvalidRequest" });
        }
        const run = handlers[name];
        const result = await track(
          Effect.runPromiseExit(run(...args.value), { signal: controller.signal }),
        );
        return decode(
          Exit.isSuccess(result)
            ? { _tag: "Ok", value: result.value }
            : { _tag: "Error", error: failure(result.cause) },
        );
      } catch {
        return decode({ _tag: "Error", error: "InvalidRequest" });
      }
    });
  }
  // Runs beside a long plan or recording, so it takes no lock and never queues up.
  let lookingForTools = false;
  let lastTools = "";
  const refreshTools = () => {
    if (lookingForTools) {
      return;
    }
    lookingForTools = true;
    const refresh = ai.refreshTools.pipe(
      Effect.tap((found) =>
        Effect.sync(() => {
          const tools = Schema.decodeUnknownSync(Tools)(found);
          const text = JSON.stringify(tools);
          if (text !== lastTools) {
            lastTools = text;
            send("magpie:tools", tools);
          }
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          lookingForTools = false;
        }),
      ),
    );
    void track(Effect.runPromiseExit(refresh, { signal: controller.signal }));
  };
  Struct.keys(desktopMethods).forEach(register);
  return {
    close,
    start: () => {
      app.on("browser-window-focus", refreshTools);
      app.on("browser-window-focus", shared.refresh);
      shared.refresh();
      updater.start();
    },
    stop: async () => {
      app.off("browser-window-focus", refreshTools);
      app.off("browser-window-focus", shared.refresh);
      updater.stop();
      controller.abort();
      await Promise.allSettled(pending);
      await Effect.runPromise(job.stop());
      await Effect.runPromise(shared.stop);
      db.close();
      await runtime.dispose();
      await rm(scratch, { recursive: true, force: true });
    },
  };
}
