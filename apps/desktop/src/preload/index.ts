import { desktopMethods, JobEvent, MenuAction, UpdateState, Tools } from "@magpiecut/core";
import { Schema } from "effect";
import { contextBridge, ipcRenderer } from "electron";

const calls = Object.fromEntries(
  Object.entries(desktopMethods).map(([name, method]) => [
    name,
    async (...args: Array<unknown>) => {
      // A thrown schema error can include the input, including a new server key.
      const input = Schema.decodeUnknownOption(method.args)(args);
      if (input._tag === "None") {
        return { _tag: "Error", error: "InvalidRequest" };
      }
      const response: unknown = await ipcRenderer.invoke("magpie:" + name, input.value);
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
  onCloseRequested: subscribe("magpie:close", Schema.Null),
  onJobEvent: subscribe("magpie:event", JobEvent),
  onMenuAction: subscribe("magpie:menu", MenuAction),
  onLibraryChanged: subscribe("magpie:library", Schema.Null),
  onToolsChanged: subscribe("magpie:tools", Tools),
  onUpdateState: subscribe("magpie:update", UpdateState),
});
