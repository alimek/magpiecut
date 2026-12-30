import type { DesktopApi, DesktopError, Tools } from "@magpiecut/core";
import type { ModelChoice } from "../rules/model-steps.ts";
import { useCallback, useRef, useState } from "react";

const NO_TOOLS: Tools = { installed: [], describe: null, plan: null, pictures: null };

/** The AI tools and the model chosen for each job. */
export function useTools(api: DesktopApi, onError: (error: DesktopError) => void) {
  const [tools, setTools] = useState(NO_TOOLS);
  const [toolsLoaded, setToolsLoaded] = useState(false);
  const [choosingModel, setChoosingModel] = useState(false);
  const choices = useRef(0);
  const saves = useRef(0);

  const changeTools = useCallback((next: Tools) => {
    choices.current += 1;
    setTools(next);
  }, []);

  const reloadTools = useCallback(async () => {
    const before = choices.current;
    const reply = await api.getTools();
    // A choice made in the meantime is newer than this answer.
    if (reply._tag === "Ok" && before === choices.current) {
      setTools(reply.value);
    }
    setToolsLoaded(true);
  }, [api]);

  /** A message sent before this ends would go to the previous model. */
  const chooseEditor = useCallback(
    async ({ tool, model, thinking }: ModelChoice) => {
      saves.current += 1;
      const mine = saves.current;
      setChoosingModel(true);
      const reply = await api.chooseModel("plan", tool, model, thinking);
      if (reply._tag === "Ok") {
        changeTools(reply.value);
      } else {
        onError(reply.error);
      }
      if (mine === saves.current) {
        setChoosingModel(false);
      }
    },
    [api, changeTools, onError],
  );

  return { tools, toolsLoaded, choosingModel, changeTools, reloadTools, chooseEditor };
}
