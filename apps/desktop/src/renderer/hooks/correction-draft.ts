import type { Cut } from "@magpiecut/core";

// Keep the submitted request separate so a new draft typed during a job also survives.
export function correctionDraft(cut: Cut) {
  const draft = "magpiecut.draft." + cut.id;
  const sent = "magpiecut.request." + cut.id;
  const read = () => localStorage.getItem(draft) ?? "";
  const clearRequest = () => localStorage.removeItem(sent);
  const write = (value: string) => {
    if (value) {
      localStorage.setItem(draft, value);
    } else {
      localStorage.removeItem(draft);
    }
  };
  return {
    read,
    clearRequest,
    write,
    // After a restart there's no job in this window. Offer the request for editing again.
    recover: () => [localStorage.getItem(sent), read()].filter(Boolean).join("\n"),
    submit: (text: string) => {
      const current = read();
      const recovered = [localStorage.getItem(sent), current].filter(Boolean).join("\n");
      if (current.trim() === text || recovered.trim() === text) {
        write("");
      }
      localStorage.setItem(sent, text);
    },
    restore: (text: string) => {
      write([text, read()].filter(Boolean).join("\n"));
      clearRequest();
    },
  };
}
