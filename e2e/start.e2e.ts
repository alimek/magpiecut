import { copyFile, mkdir, rm } from "node:fs/promises";
import { test } from "@e2e-dev/electron";
import { expect } from "e2e";

const pictures = ".e2e/screens";

const languages = [
  {
    firstTitle: "What film are we making?",
    language: "en",
    settingsButton: "Settings",
    settingsTitle: "Settings",
  },
  {
    firstTitle: "Jaki film robimy?",
    language: "pl",
    settingsButton: "Ustawienia",
    settingsTitle: "Ustawienia",
  },
];

test("the app starts and shows its screens", async ({ app, screen }) => {
  const shows = (title: string) => expect(screen.getByRole("heading", title)).toBeVisible();

  await rm(pictures, { force: true, recursive: true });
  await mkdir(pictures, { recursive: true });

  for (const { firstTitle, language, settingsButton, settingsTitle } of languages) {
    // The screens to keep pictures of. Each one opens from the one before it.
    const screens = [
      { name: "projects", open: () => shows(firstTitle) },
      {
        name: "settings",
        open: async () => {
          await screen.getByRole("button", settingsButton).click();
          await shows(settingsTitle);
        },
      },
    ];

    await app.open({
      launchArguments: [`--lang=${language}`, "--mute-audio"],
      restart: true,
    });
    // Linux adds a region: "en-US" for "en".
    const [shown] = await screen.evaluate(() => navigator.language.split("-"));
    expect(shown).toBe(language);
    for (const { name, open } of screens) {
      await open();
      await copyFile(await screen.screenshot(name), `${pictures}/${name}-${language}.png`);
    }
  }
});
