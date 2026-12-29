import { basename, dirname, join } from "node:path";

/** Every made-up picture and video has this size. */
export const picture = { height: 720, width: 1280 };

/** The picture that the made-up Photos helper gives as the preview of a file. */
export const stillOf = (file: string) => join(dirname(file), "stills", `${basename(file)}.jpg`);
