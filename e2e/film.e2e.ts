import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "e2e";
import { en } from "../apps/desktop/src/renderer/i18n/en.ts";
import { test } from "./made-up/app.ts";

test("a film and its versions are still there after a restart", async ({ madeUp, screen }) => {
  const version = (number: number) =>
    screen.getByRole("button", en.edit.versionLabel(number), { exact: true });

  await madeUp.start();
  await madeUp.makeFilm("Vertical");
  await madeUp.correctFilm("Wait for me");
  await expect(screen.getByText("Waiting for a change.")).toBeVisible();
  await screen.getByRole("button", en.film.stop).click();
  await expect(screen.getByText(en.film.stopped)).toBeVisible();
  await expect(screen.getByRole("textbox", en.edit.promptAriaLabel)).toHaveValue("Wait for me");
  await madeUp.correctFilm("Make it shorter");
  await expect(version(2)).toBeVisible();

  await madeUp.start();
  await expect(version(2)).toBeVisible();
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();
  await expect(screen.getByText("Make it shorter")).toBeVisible();
  await version(2).click();
  await screen.getByRole("option", /Version 1/u).click();
  await expect(version(1)).toBeVisible();
  await madeUp.start();
  await expect(version(1)).toBeVisible();
  await screen.getByRole("button", en.film.looks.sunset).click();
  await screen.getByRole("button", en.film.find).click();
  await screen.getByRole("searchbox", en.film.find).fill("colours move");
  await screen.getByRole("button", en.film.insert).first().click();
  await expect(version(3)).toBeVisible();
  await screen.getByRole("button", en.edit.revertToVersion(1)).last().click();
  await expect(version(1)).toBeVisible();
});

test("an exported film is where the app says it is", async ({ madeUp, screen }) => {
  await madeUp.start();
  await madeUp.makeFilm("Colours");
  // A film of a few seconds takes a moment to render.
  await madeUp.correctFilm("Make it shorter");
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();

  await screen.getByRole("tab", en.app.nav.export).click();
  await screen.getByRole("checkbox", new RegExp(en.exportDialog.projectTitle, "u")).click();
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
  await madeUp.makeFilm("Square");

  await madeUp.breakTool("claude");
  await madeUp.correctFilm("Make it shorter");
  await expect(screen.getByText(en.film.limit)).toBeVisible();
  await expect(screen.getByRole("textbox", en.edit.promptAriaLabel)).toHaveValue("Make it shorter");
  await expect(screen.getByRole("heading", /version 1/iu)).toBeVisible();
  await screen.getByRole("button", /Model, Claude Code/u).click();
  await screen.getByRole("combobox", en.settings.tool).selectOption({ label: "Codex" });
  await expect(screen.getByRole("combobox", en.film.model)).toHaveValue("gpt-6.3-astra");
  await screen.getByRole("combobox", en.film.model).selectOption({ label: "Luna 6.3" });
  const thinking = screen.getByRole("combobox", en.settings.thinking);
  await thinking.selectOption({ label: en.settings.levels.high });
  const editor = screen.getByRole("button", /Codex · Luna 6.3 · High/u);
  await expect(editor).toBeVisible();
  await thinking.press("Escape");
  await expect
    .poll(() => screen.evaluate(() => document.activeElement?.getAttribute("aria-expanded")))
    .toBe("false");
  await screen.getByRole("button", en.edit.sendLabel).click();
  await expect(screen.getByRole("heading", /version 2/iu)).toBeVisible();
  await expect(
    screen.getByText('Each shot now lasts one second. gpt-6.3-luna model_reasoning_effort="high"', {
      exact: true,
    }),
  ).toBeVisible();
});
