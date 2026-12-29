import { desktopMethods, JobEvent, UpdateState, Tools } from "@magpiecut/core";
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
const subscribe =
  <A, I>(channel: string, schema: Schema.Codec<A, I>) =>
  (listener: (value: A) => void) => {
    const receive = (_: unknown, data: unknown) => listener(Schema.decodeUnknownSync(schema)(data));
    ipcRenderer.on(channel, receive);
    return () => {
      ipcRenderer.off(channel, receive);
    };
  };
contextBridge.exposeInMainWorld("magpie", {
  ...calls,
  onJobEvent: subscribe("magpie:event", JobEvent),
  onToolsChanged: subscribe("magpie:tools", Tools),
  onUpdateState: subscribe("magpie:update", UpdateState),
});
