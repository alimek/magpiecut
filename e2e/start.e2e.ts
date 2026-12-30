import { randomUUID } from "node:crypto";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { expect } from "e2e";
import { en } from "../apps/desktop/src/renderer/i18n/en.ts";
import { pl } from "../apps/desktop/src/renderer/i18n/pl.ts";
import { test } from "./made-up/app.ts";

const pictures = ".e2e/screens";

test("the app starts and shows its screens", async ({ madeUp, screen, app }) => {
  const shows = (title: string) => expect(screen.getByRole("heading", title)).toBeVisible();
  const says = (text: string) => expect(screen.getByText(text)).toBeVisible();
  const keepPicture = async (name: string) => {
    // A screen can be there before its footage is.
    const footageShows = () =>
      screen.evaluate(
        () =>
          [...document.images].every(({ naturalWidth }) => naturalWidth > 0) &&
          [...document.querySelectorAll("video")].every(({ readyState }) => readyState > 1),
      );
    await expect.poll(footageShows).toBe(true);
    await copyFile(await screen.screenshot(name), `${pictures}/${name}.png`);
  };

  await rm(pictures, { force: true, recursive: true });
  await mkdir(pictures, { recursive: true });

  await madeUp.start("pl");
  await shows(pl.library.title);
  expect(
    await screen.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      window.scrollTo(0, 500);
      return {
        bodyOverflowY: body.overflowY,
        bodyOverscrollY: body.overscrollBehaviorY,
        rootOverflowY: root.overflowY,
        rootOverscrollY: root.overscrollBehaviorY,
        scrollY: window.scrollY,
      };
    }),
  ).toEqual({
    bodyOverflowY: "hidden",
    bodyOverscrollY: "none",
    rootOverflowY: "hidden",
    rootOverscrollY: "none",
    scrollY: 0,
  });
  await expect(screen.getByRole("combobox", pl.film.model)).toHaveValue("haiku");
  await keepPicture("start-pl");
  await madeUp.start("en");
  await shows(en.library.title);
  await expect(screen.getByRole("combobox", en.film.model)).toHaveValue("haiku");
  await keepPicture("start-en");
  await madeUp.describe();
  await shows(en.film.title);
  await madeUp.start("pl");
  await screen.getByRole("tab", pl.app.nav.film).click();
  await shows(pl.film.title);
  await expect(screen.getByRole("button", /Claude Code · Opus/u)).toBeVisible();
  await keepPicture("new-film-pl");
  await madeUp.start("en");
  await screen.getByRole("tab", en.app.nav.film).click();
  await screen.getByRole("button", en.film.examples[0] ?? "").click();
  await expect(screen.getByRole("textbox", en.film.prompt)).toHaveValue(en.film.examples[0] ?? "");
  await expect(screen.getByRole("button", /Claude Code · Opus/u)).toBeVisible();
  await keepPicture("new-film-en");
  await screen.getByRole("textbox", en.film.prompt).fill("Help me choose");
  await screen.getByRole("button", en.edit.sendLabel).click();
  await says(en.film.preview);
  await expect(screen.getByRole("button", en.film.decide)).toBeVisible();
  await keepPicture("question-en");
  await madeUp.start("pl");
  await expect(screen.getByRole("button", pl.film.decide)).toBeVisible();
  await keepPicture("question-pl");
  await madeUp.start("en");
  await screen.getByRole("button", en.film.decide).click();
  await shows(en.film.readyVersion(1, "0:09"));

  for (const { language, t } of [
    { language: "en", t: en },
    { language: "pl", t: pl },
  ] as const) {
    const openTab = (name: string) => screen.getByRole("tab", name).click();
    // The screens to keep pictures of. Each one opens from the one before it.
    const screens = [
      {
        name: "library",
        open: async () => {
          await openTab(t.app.nav.library);
          await says(t.library.everything);
        },
      },
      {
        name: "moments",
        open: async () => {
          await screen.getByRole("searchbox", t.library.search).fill("colours move");
          await screen
            .getByRole("button", /The colours move/u)
            .first()
            .click();
          await shows(t.library.moments);
          await screen
            .getByRole("button", /The colours move/u)
            .last()
            .click();
          await expect
            .poll(() =>
              screen.evaluate(() => (document.querySelector("video")?.currentTime ?? 0) >= 1),
            )
            .toBe(true);
        },
      },
      {
        name: "film",
        open: async () => {
          await openTab(t.app.nav.film);
          await shows(t.film.readyVersion(1, "0:09"));
        },
      },
      {
        name: "model",
        open: async () => {
          await screen.getByRole("button", /Claude Code · Opus/u).press("Enter");
          await expect(screen.getByRole("combobox", t.settings.tool)).toHaveValue("claude");
        },
      },
      {
        name: "shot",
        open: async () => {
          await screen.getByRole("combobox", t.settings.tool).press("Escape");
          await screen.getByRole("button", t.film.looks.sunset).click();
          await shows(t.film.shot);
        },
      },
      {
        name: "sound",
        open: async () => {
          await screen.getByRole("button", t.film.looks.sunset).press("Escape");
          await expect(screen.getByRole("heading", t.film.shot)).toBeHidden();
          await screen.getByRole("button", t.edit.tracks.music, { exact: true }).click();
          await shows(t.edit.tabs.audio);
        },
      },
      {
        name: "chatgpt-only",
        open: async () => {
          await madeUp.sound(true);
          await says(t.edit.audioPanel.soundCost);
          await expect(screen.getByRole("combobox", t.edit.audioPanel.source)).toBeHidden();
        },
      },
      {
        name: "music-key",
        open: async () => {
          await madeUp.sound(false);
          await screen.getByRole("button", t.edit.audioPanel.setup).click();
          await screen.getByLabel(t.settings.music.key).fill(randomUUID());
          await screen.getByRole("button", t.settings.music.save).click();
          await says(t.settings.music.saved);
        },
      },
      {
        name: "create-music",
        open: async () => {
          await screen.getByRole("button", t.common.done).click();
          await expect(screen.getByRole("textbox", t.edit.audioPanel.description)).toHaveValue(
            "Warm folk guitar, slowly building, 72 BPM",
          );
        },
      },
      {
        name: "chatgpt-music",
        open: async () => {
          await madeUp.sound(true);
          const picker = screen.getByRole("combobox", t.edit.audioPanel.source);
          // The second launch should remember the explicit switch at the end of the first.
          await expect(picker).toHaveValue(language === "en" ? "chatgpt" : "google");
          if (language === "pl") {
            await picker.selectOption({ label: "ChatGPT" });
          }
          await says(t.edit.audioPanel.soundCost);
        },
      },
      {
        name: "making-music",
        open: async () => {
          await screen.getByRole("button", t.edit.audioPanel.create).click();
          await says(t.edit.audioPanel.soundCancel);
          await expect.poll(madeUp.music.soundRequests).toBe(language === "en" ? 1 : 2);
        },
      },
      {
        name: "music-limit",
        open: async () => {
          madeUp.music.reachLimit();
          await says(t.edit.audioPanel.soundErrors.MusicQuota);
          expect(madeUp.music.requests()).toBe(0);
        },
      },
      {
        name: "google-music",
        open: async () => {
          const source = screen.getByRole("combobox", t.edit.audioPanel.source);
          await source.selectOption({ label: "Google Lyria" });
          await says(t.edit.audioPanel.cost);
        },
      },
      {
        name: "export",
        open: async () => {
          await openTab(t.app.nav.export);
          await shows(t.exportDialog.title("Colours", 1));
          await says(t.exportDialog.localNotice(3));
        },
      },
      {
        name: "settings",
        open: async () => {
          await screen.getByRole("button", t.common.cancel).click();
          await screen.getByRole("button", /Claude Code · Opus/u).click();
          await screen.getByRole("button", t.common.openSettings).click();
          await shows(t.settings.title);
          for (const role of [t.settings.describeRole, t.settings.planRole]) {
            const row = screen.getByRole("group", role);
            await row.getByRole("combobox", t.settings.tool).selectOption({ label: "Claude Code" });
            await expect(row.getByRole("combobox", t.settings.thinking)).toBeVisible();
          }
        },
      },
    ];

    await madeUp.start(language);
    // Linux adds a region: "en-US" for "en".
    const [shown] = await screen.evaluate(() => navigator.language.split("-"));
    expect(shown).toBe(language);
    for (const { name, open } of screens) {
      await open();
      await keepPicture(`${name}-${language}`);
    }

    if (language === "en") {
      await madeUp.sound(false);
    } else {
      await screen.getByRole("button", t.common.done).click();
      expect(madeUp.music.requests()).toBe(0);
      await screen.getByRole("button", t.edit.audioPanel.create).click();
      await expect.poll(madeUp.music.requests).toBe(1);
      await screen.getByRole("textbox", t.edit.promptAriaLabel).fill("Make it shorter");
      await screen.getByRole("button", t.edit.sendLabel).click();
      await expect(
        screen.getByRole("button", t.edit.versionLabel(2), { exact: true }),
      ).toBeVisible();
      madeUp.music.finish();
      await expect(
        screen.getByRole("button", t.edit.versionLabel(3), { exact: true }),
      ).toBeVisible();
      await expect(
        screen.getByText("Warm folk guitar, slowly building, 72 BPM").first(),
      ).toBeVisible();
      expect(madeUp.music.requests()).toBe(1);
      await screen.getByRole("button", t.edit.tracks.music, { exact: true }).click();
      await app.evaluate(({ Menu }) => {
        const undo = Menu.getApplicationMenu()
          ?.items.flatMap((item) => item.submenu?.items ?? [])
          .find((item) => item.accelerator === "CmdOrCtrl+Z");
        undo?.click();
      });
      await expect(
        screen.getByRole("button", t.edit.versionLabel(2), { exact: true }),
      ).toBeVisible();
      await says(t.edit.audioPanel.noMusicSelected);
    }
  }
});
