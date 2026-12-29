import type { DesktopApi } from "@magpiecut/core";

declare module "*.css";

declare global {
  interface Window {
    magpie?: DesktopApi;
  }
}
