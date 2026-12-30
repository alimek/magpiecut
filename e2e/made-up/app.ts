import { existsSync } from "node:fs";
import { ffprobePath } from "../../packages/render/src/index.ts";
import { musicServer } from "./music.ts";
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, delimiter, join, resolve } from "node:path";
import { test as base } from "@e2e-dev/electron";
import { expect } from "e2e";
import { en } from "../../apps/desktop/src/renderer/i18n/en.ts";
import { knownTools } from "../../packages/ai/src/catalog.ts";
import { claudeOptions } from "../../packages/ai/src/tools/claude.ts";
import { codexFeatures, codexOptions } from "../../packages/ai/src/tools/codex.ts";
import { writeFootage } from "./footage.ts";

const script = (name: string) => resolve("e2e/made-up", name);

/** A program that runs one of our scripts, whatever PATH and HOME it is started with. */
const writeProgram = async (file: string, args: ReadonlyArray<string>) => {
  const command = [process.execPath, ...args].map((arg) => `'${arg}'`).join(" ");
  await writeFile(file, `#!/bin/sh\nexec ${command} "$@"\n`);
  await chmod(file, 0o755);
};

type MadeUp = {
  readonly sound: (available: boolean) => Promise<void>;
  readonly music: Awaited<ReturnType<typeof musicServer>>;
  /** Makes the named AI tool answer every request with an error. */
  readonly breakTool: (tool: "claude" | "codex") => Promise<void>;
  /** Asks for a change to the film on screen. */
  readonly correctFilm: (instruction: string) => Promise<void>;
  /** The user's home folder, which is where films are saved. */
  readonly home: string;
  readonly describe: () => Promise<void>;
  /** Takes the footage from disk to the first version of a film, as a user would. */
  readonly makeFilm: (name: string) => Promise<void>;
  /** Starts the app, or starts it again on what it has saved. */
  readonly start: (language?: "en" | "pl") => Promise<void>;
};

/**
 * The app with everything around it made up: the home folder, the footage, the AI tools and the
 * program that reads Apple Photos.
 */
export const test = base.extend<{ madeUp: MadeUp }>({
  madeUp: async ({ app, screen }, provide) => {
    const folder = await mkdtemp(join(tmpdir(), "magpiecut-e2e-"));
    const home = join(folder, "home");
    const tools = join(folder, "tools");
    const codex = join(home, ".codex");
    const photosHelper = join(tools, "magpie-photos");
    const options = join(tools, "options.txt");
    const brokenFile = (tool: string) => join(tools, `${tool}-is-broken`);
    await Promise.all([home, tools].map((path) => mkdir(path)));
    await mkdir(codex);
    await writeFile(
      join(codex, "models_cache.json"),
      JSON.stringify({
        models: ["Astra", "Luna"].map((family) => ({
          slug: "gpt-6.3-" + family.toLowerCase(),
          display_name: "GPT-6.3-" + family,
          input_modalities: ["image", "text"],
          visibility: "list",
          supported_reasoning_levels: ["low", "medium", "high"].map((effort) => ({ effort })),
        })),
      }),
    );
    // Making an MP4 needs Remotion's browser. The app keeps it with its data, which is new in every
    // test, so all of them share one copy.
    const browsers = resolve("node_modules/.remotion");
    await mkdir(browsers, { recursive: true });
    await symlink(browsers, join(app.userDataDir, ".remotion"));
    const [footage] = await Promise.all([
      writeFootage(join(folder, "footage")),
      writeFile(options, [...claudeOptions, ...codexOptions, ...codexFeatures].join(" ")),
      writeProgram(photosHelper, [script("photos-helper.ts")]),
      ...["claude", "codex"].map((tool) =>
        writeProgram(join(tools, tool), [script("ai-tool.ts"), tool, options, brokenFile(tool)]),
      ),
      // Hides the other tools this computer may have.
      ...knownTools
        .filter(({ id }) => id !== "claude" && id !== "codex")
        .map(({ command }) => writeProgram(join(tools, command), ["--eval", ""])),
    ]);

    const music = await musicServer();
    const audio = join(tools, "magpie-audio");
    const nativeAudio = existsSync("native/audio-helper/.build/release/magpie-audio");
    if (!nativeAudio) {
      await writeProgram(audio, [
        script("audio-helper.ts"),
        join(dirname(ffprobePath()), "ffmpeg"),
      ]);
    }
    const start: MadeUp["start"] = async (language = "en") => {
      await app.open({
        env: {
          // macOS looks for the home folder here, and other systems in HOME.
          CFFIXED_USER_HOME: home,
          HOME: home,
          CODEX_HOME: codex,
          MAGPIECUT_PHOTOS_HELPER: photosHelper,
          MAGPIECUT_TEST_MUSIC_PORT: music.port,
          ...(!nativeAudio && { MAGPIECUT_AUDIO_HELPER: audio }),
          PATH: [tools, process.env["PATH"]].join(delimiter),
        },
        launchArguments: [`--lang=${language}`, "--mute-audio"],
        restart: true,
      });
      // The system's own windows can't be used from a test, so they answer at once: the file window
      // with the footage, and a question with yes.
      await app.evaluate(
        ({ dialog }, filePaths) => {
          dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths });
          dialog.showMessageBox = () => Promise.resolve({ checkboxChecked: false, response: 0 });
        },
        [...footage],
      );
    };

    const describe = async () => {
      await screen.getByRole("button", en.library.addDisk).click();
      await screen.getByRole("button", en.newFilm.describeCta(footage.length)).click();
      await screen.getByRole("tab", en.app.nav.film).click();
      await expect(screen.getByText(en.film.ready(footage.length), { exact: false })).toBeVisible({
        timeout: 20_000,
      });
    };
    try {
      await provide({
        music,
        sound: async (available) => {
          const marker = join(tools, "sound");
          if (available) {
            await writeFile(marker, music.port);
          } else {
            await rm(marker, { force: true });
          }
          await screen.evaluate(() => {
            window.dispatchEvent(new Event("focus"));
          });
        },
        describe,
        breakTool: (tool) => writeFile(brokenFile(tool), ""),
        correctFilm: async (instruction) => {
          await screen.getByRole("textbox", en.edit.promptAriaLabel).fill(instruction);
          await screen.getByRole("button", en.edit.sendLabel).click();
        },
        home,
        makeFilm: async (name) => {
          await describe();
          await screen.getByRole("textbox", en.film.prompt).fill(name);
          await screen.getByRole("button", en.edit.sendLabel).click();
          // The first film starts every tool for the first time, which can be slow on a cold machine.
          await expect(screen.getByRole("button", en.edit.versionLabel(1))).toBeVisible({
            timeout: 20_000,
          });
        },
        start,
      });
    } finally {
      music.close();
    }
    await app.close();
    await rm(folder, { force: true, recursive: true });
  },
});
