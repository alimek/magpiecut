import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("magpie", { platform: process.platform });
