import type { MicrophoneAccess } from "@magpiecut/core";
import { Effect } from "effect";
import { session, shell, systemPreferences } from "electron";
import type { WebContents } from "electron";
import { io } from "./storage";

/**
 * Without these handlers Electron gives every page every permission. Our page gets the microphone
 * and nothing else gets anything.
 */
export function allowOnlyMicrophone(page: string, current: () => WebContents | undefined) {
  const allows = (
    contents: WebContents | null,
    permission: string,
    isMainFrame: boolean,
    url: string | undefined,
    media: ReadonlyArray<string | undefined>,
  ) =>
    permission === "media" &&
    contents !== null &&
    contents === current() &&
    isMainFrame &&
    url === page &&
    media.length > 0 &&
    media.every((kind) => kind === "audio");

  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) =>
    allows(contents, permission, details.isMainFrame, details.requestingUrl, [details.mediaType]),
  );
  session.defaultSession.setPermissionRequestHandler((contents, permission, answer, details) => {
    const media = "mediaTypes" in details ? (details.mediaTypes ?? []) : [];
    if (!allows(contents, permission, details.isMainFrame, details.requestingUrl, media)) {
      answer(false);
      return;
    }
    // The window has just started recording. macOS asks the user the first time only.
    systemPreferences.askForMediaAccess("microphone").then(answer, () => answer(false));
  });
}

/** Looks without asking. */
export const microphoneAccess = Effect.sync((): MicrophoneAccess => {
  const status = systemPreferences.getMediaAccessStatus("microphone");
  if (status === "not-determined") {
    return "notDetermined";
  }
  return status === "granted" ? "granted" : "denied";
});

/** macOS asks only once. After a no, the switch in System Settings is the only way. */
export const openMicrophoneSettings = io(() =>
  shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"),
);
