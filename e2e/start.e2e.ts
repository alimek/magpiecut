import { copyFile, mkdir, rm } from "node:fs/promises";
import { expect } from "e2e";
import { en } from "../apps/desktop/src/renderer/i18n/en.ts";
import { pl } from "../apps/desktop/src/renderer/i18n/pl.ts";
import { test } from "./made-up/app.ts";

const pictures = ".e2e/screens";

test("the app starts and shows its screens", async ({ madeUp, screen }) => {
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
  await expect(screen.getByText(pl.library.speech, { exact: false })).toBeVisible();
  await keepPicture("start-pl");
  await madeUp.start("en");
  await shows(en.library.title);
  await expect(screen.getByText(en.library.speech, { exact: false })).toBeVisible();
  await keepPicture("start-en");
  await madeUp.makeFilm("Colours");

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
          if (language === "en") {
            await screen.getByRole("button", t.library.addDisk).click();
            await screen.getByRole("button", t.library.browse).click();
          }
          await says(t.library.everything);
          await expect(screen.getByText("Made-up footage", { exact: false }).first()).toBeVisible();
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
          await says(t.newFilm.diskRowTitle(3));
          await says(t.newFilm.chosenFilesHeading(3));
        },
      },
      {
        name: "footage",
        open: async () => {
          await openTab(t.app.nav.footage);
          await shows(t.footage.momentsHeading);
          await expect(
            screen.getByText(t.tools.toolLine.plan(3, t.tools.fullNames.claude), { exact: false }),
          ).toBeVisible();
        },
      },
      {
        name: "edit",
        open: async () => {
          await openTab(t.app.nav.edit);
          await shows(t.edit.conversationTitle);
          await expect(
            screen.getByText(t.tools.toolLine.revise(t.tools.fullNames.claude), { exact: false }),
          ).toBeVisible();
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
          await screen.getByRole("button", t.app.settingsLabel).click();
          await shows(t.settings.title);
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
  }
});
