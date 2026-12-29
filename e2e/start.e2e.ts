import { copyFile, mkdir, rm } from "node:fs/promises";
import { test } from "@e2e-dev/electron";
import { expect } from "e2e";

const pictures = ".e2e/screens";

const languages = [
  { firstTitle: "What film are we making?", language: "en" },
  // The app has no Polish texts yet (#7).
  { firstTitle: "What film are we making?", language: "pl" },
];

test("the app starts and shows its first screen", async ({ app, electron, screen }) => {
  const shows = (title: string) => expect(screen.getByRole("heading", title)).toBeVisible();

  await rm(pictures, { force: true, recursive: true });
  await mkdir(pictures, { recursive: true });

  for (const { firstTitle, language } of languages) {
    // The screens to keep pictures of. Each one opens from the one before it.
    const screens = [{ name: "projects", open: () => shows(firstTitle) }];

    await electron.launch({ launchArguments: [`--lang=${language}`] });
    // Linux adds a region: "en-US" for "en".
    const [shown] = await electron.activeWindow().evaluate(() => navigator.language.split("-"));
    expect(shown).toBe(language);
    for (const { name, open } of screens) {
      await open();
      await copyFile(await app.screenshot(name), `${pictures}/${name}-${language}.png`);
    }
  }
});
