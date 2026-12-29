import type {
  ChatEvent,
  Conversation,
  DesktopApi,
  DesktopError,
  JobEvent,
  Project,
  ProjectId,
  Tool,
} from "@magpiecut/core";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createLiveValue } from "./live-value.ts";

type Turn = Conversation[number];
export type ChatFailure = DesktopError | "stopped" | "signedOut" | "limitReached" | "modelGone";
type Running = {
  projectId: ProjectId;
  jobId?: string;
  stopping: boolean;
  tool: Tool | null;
  version?: number;
};
type LiveTurn = { projectId: ProjectId; turn: Turn };
export const draftKey = (id: ProjectId | null) => "magpiecut.chat." + (id ?? "new");

function append(turn: Turn, event: ChatEvent): Turn {
  switch (event._tag) {
    case "Text":
      return { ...turn, reply: turn.reply + event.text };
    case "Question":
      return { ...turn, question: event.question };
    default:
      return { ...turn, steps: [...(turn.steps ?? []), event] };
  }
}

/** Subscribe above the tabs. Only the conversation subscribes to the words of the reply. */
export function useChat(
  api: DesktopApi,
  onSaved: (project: Project, version: number | undefined, from: number | null) => void,
  reloadTools: () => Promise<void>,
) {
  const [live] = useState(() => createLiveValue<LiveTurn | null>(null));
  const active = useRef<Running | null>(null);
  const [working, setWorking] = useState<ProjectId | null>(null);
  const [failure, setFailure] = useState<{ projectId: ProjectId; reason: ChatFailure } | null>(
    null,
  );
  const [announcement, setAnnouncement] = useState<{
    projectId: ProjectId;
    text: string;
    version: number | undefined;
  } | null>(null);

  function finish(reason?: ChatFailure) {
    const current = live.get();
    if (!current) {
      return;
    }
    const { projectId, turn } = current;
    if (reason) {
      const key = draftKey(projectId);
      localStorage.setItem(
        key,
        [turn.request, localStorage.getItem(key)].filter(Boolean).join("\n"),
      );
      setFailure({ projectId, reason });
      if (reason !== "stopped") {
        void reloadTools();
      }
    }
    localStorage.removeItem(draftKey(projectId) + ".pending");
    active.current = null;
    live.set(null);
    setWorking(null);
  }
  const receive = useEffectEvent(async (event: JobEvent) => {
    const job = active.current;
    const current = live.get();
    if (!job || !current || event.kind !== "chat" || (job.jobId && job.jobId !== event.jobId)) {
      return;
    }
    job.jobId = event.jobId;
    switch (event._tag) {
      case "Progress":
      case "Exported":
        break;
      case "Chat":
        live.set({ ...current, turn: append(current.turn, event.event) });
        break;
      case "CutReady":
        job.version = event.cut.version;
        break;
      case "Completed": {
        const result = await api.getProject(job.projectId);
        if (result._tag === "Error") {
          finish(result.error);
          break;
        }
        const saved = result.value.conversation?.at(-1);
        onSaved(result.value, job.version, current.turn.from);
        setAnnouncement({
          projectId: job.projectId,
          version: job.version,
          text: [saved?.reply, saved?.question?.question].filter(Boolean).join(" "),
        });
        finish();
        break;
      }
      case "Cancelled":
        finish("stopped");
        break;
      case "Failed":
        finish(
          event.error === "ConsentRequired"
            ? "stopped"
            : event.reason === "signedOut" || event.reason === "limitReached"
              ? event.reason
              : job.tool === "own" && event.error === "ToolMissing"
                ? "modelGone"
                : event.error,
        );
        break;
    }
  });
  useEffect(() => api.onJobEvent((event) => void receive(event)), [api]);
  async function send(
    projectId: ProjectId,
    from: number | null,
    request: string,
    tool: Tool | null,
  ) {
    if (active.current) {
      return;
    }
    const job: Running = { projectId, stopping: false, tool };
    active.current = job;
    const key = draftKey(projectId);
    localStorage.setItem(key + ".pending", request);
    localStorage.removeItem(key);
    setWorking(projectId);
    setFailure(null);
    setAnnouncement(null);
    live.set({ projectId, turn: { request, from, reply: "" } });
    if (!tool) {
      return finish("ToolMissing");
    }
    // The main process asks for chat permission for the chosen tool before sending.
    const reply = await api.chat(projectId, from, request, tool);
    if (active.current !== job) {
      return;
    }
    if (reply._tag === "Error") {
      return finish(reply.error === "ToolMissing" && tool === "own" ? "modelGone" : reply.error);
    }
    job.jobId = reply.value;
    if (job.stopping) {
      await api.cancelJob(reply.value);
    }
  }
  function stop() {
    const job = active.current;
    if (!job || job.stopping) {
      return;
    }
    job.stopping = true;
    if (job.jobId) {
      void api.cancelJob(job.jobId);
    }
  }
  return { live, working, failure, announcement, send, stop };
}
export type FilmChat = ReturnType<typeof useChat>;
