import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "e2e";
import { en } from "../apps/desktop/src/renderer/i18n/en.ts";
import { test } from "./made-up/app.ts";

test("a film and its versions are still there after a restart", async ({ madeUp, screen }) => {
  const version = (number: number) =>
    screen.getByRole("button", en.edit.versionLabel(number), { exact: true });

  await madeUp.start();
  await madeUp.makeFilm("Colours");
  await madeUp.correctFilm("Make it shorter");
  await expect(version(2)).toBeVisible();

  await madeUp.start();
  await expect(screen.getByRole("textbox", en.newFilm.titleLabel)).toHaveValue("Colours");
  await screen.getByRole("tab", en.app.nav.edit).click();
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();
  await expect(screen.getByText("Make it shorter")).toBeVisible();
  await version(1).click();
  await expect(screen.getByRole("heading", /version 1/iu)).toBeVisible();
});

test("an exported film is where the app says it is", async ({ madeUp, screen }) => {
  await madeUp.start();
  await madeUp.makeFilm("Colours");
  // A film of a few seconds takes a moment to render.
  await madeUp.correctFilm("Make it shorter");
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();

  await screen.getByRole("tab", en.app.nav.export).click();
  await screen.getByRole("radio", "1080p").click();
  await screen.getByRole("radio", "H.264").click();
  await screen.getByRole("button", en.exportDialog.exportButton).click();
  const exported = screen.getByRole("dialog", en.exportedDialog.filmAndProjectReady);
  // An error message disappears after a while, so don't wait past it.
  const problem = screen.getByRole("region", en.common.notifications).getByRole("listitem");
  await expect(exported.or(problem)).toBeVisible({ timeout: 60_000 });
  await expect(problem).toBeHidden();

  const savedTo = en.exportedDialog.savedTo("~");
  const place = await exported.getByText(savedTo, { exact: false }).textContent();
  const folder = place?.replace(savedTo, madeUp.home) ?? "";
  const names = await exported.getByText(/\.(?:mp4|fcpxml)$/u).allTextContents();
  expect(names).toHaveLength(2);
  for (const name of names) {
    const file = await stat(join(folder, name));
    expect(file.size).toBeGreaterThan(0);
  }
  // Every shot comes with a copy of its footage, so the project opens on its own.
  expect(await readdir(join(folder, "Media"))).toHaveLength(3);
});

test("a film can be worked on after an AI tool fails", async ({ madeUp, screen }) => {
  await madeUp.start();
  await madeUp.makeFilm("Colours");

  await madeUp.breakTool("claude");
  await madeUp.correctFilm("Make it shorter");
  await expect(
    screen.getByRole("listitem").filter({ hasText: en.errors.ToolFailed }),
  ).toBeVisible();
  await expect(screen.getByRole("heading", /version 1/iu)).toBeVisible();

  await screen.getByRole("button", en.app.settingsLabel).click();
  await screen
    .getByRole("radiogroup", en.settings.planRole)
    .getByRole("radio", en.tools.names.codex)
    .click();
  await screen.getByRole("button", en.common.done).click();
  await madeUp.correctFilm("Make it shorter");
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();
});
