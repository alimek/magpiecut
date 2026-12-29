import { desktopMethods, JobEvent } from "@magpiecut/core";
import type { DesktopApi } from "@magpiecut/core";
import { Schema } from "effect";
import { contextBridge, ipcRenderer } from "electron";

const calls = Object.fromEntries(
  Object.entries(desktopMethods).map(([name, method]) => [
    name,
    async (...args: Array<unknown>) => {
      const input = Schema.decodeUnknownSync(method.args)(args);
      const response: unknown = await ipcRenderer.invoke("magpie:" + name, input);
      return Schema.decodeUnknownSync(method.reply)(response);
    },
  ]),
);
const onJobEvent: DesktopApi["onJobEvent"] = (listener) => {
  const receive = (_: unknown, data: unknown) => listener(Schema.decodeUnknownSync(JobEvent)(data));
  ipcRenderer.on("magpie:event", receive);
  return () => {
    ipcRenderer.off("magpie:event", receive);
  };
};
contextBridge.exposeInMainWorld("magpie", { ...calls, onJobEvent });
