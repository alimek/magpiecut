import type { Cut, CutEdit, DesktopApi, DesktopError, Preview, Project } from "@magpiecut/core";
import { useCallback, useEffect, useMemo, useState } from "react";

type VoiceListResult = Extract<
  Awaited<ReturnType<DesktopApi["listVoices"]>>,
  { _tag: "Ok" }
>["value"];
export type VoiceOption = VoiceListResult["voices"][number];

/** How loud each sound of a version is, by its path in the cut. */
export type SoundLevels = Extract<
  Awaited<ReturnType<DesktopApi["getSoundLevels"]>>,
  { _tag: "Ok" }
>["value"];

export interface UseEditSessionOptions {
  readonly api: DesktopApi;
  readonly activeProject: Project | null;
  readonly voiceLanguage: string;
  readonly onCutCreated: (projectId: Project["id"], cut: Cut, from: Cut) => void;
  readonly onError: (code: DesktopError) => void;
}

export function useEditSession({
  api,
  activeProject,
  voiceLanguage,
  onCutCreated,
  onError,
}: UseEditSessionOptions) {
  const [activeCutVersion, setActiveCutVersion] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [soundLevels, setSoundLevels] = useState<SoundLevels>({});
  const [voices, setVoices] = useState<ReadonlyArray<VoiceOption>>([]);
  const [onlyBasicVoices, setOnlyBasicVoices] = useState(false);
  const [selectedVoiceId, setSelectedVoiceId] = useState("");
  const [previewRevision, setPreviewRevision] = useState(0);

  const activeCut: Cut | null = useMemo(() => {
    if (!activeProject || activeProject.cuts.length === 0) {
      return null;
    }
    if (activeCutVersion !== null) {
      return (
        activeProject.cuts.find((c) => c.version === activeCutVersion) ??
        activeProject.cuts.at(-1) ??
        null
      );
    }
    return activeProject.cuts.at(-1) ?? null;
  }, [activeProject, activeCutVersion]);

  const previousCut: Cut | undefined = useMemo(() => {
    if (!activeProject || !activeCut) {
      return undefined;
    }
    const idx = activeProject.cuts.findIndex((c) => c.id === activeCut.id);
    return idx > 0 ? activeProject.cuts[idx - 1] : undefined;
  }, [activeProject, activeCut]);

  // A version never changes, so other changes to the film, such as its brief, need no new preview.
  const projectId = activeProject?.id;
  const version = activeCut?.version;
  useEffect(() => {
    if (projectId === undefined || version === undefined) {
      return;
    }
    let cancelled = false;
    void api.getPreview(projectId, version).then((reply) => {
      if (cancelled) {
        return;
      }
      if (reply._tag === "Ok") {
        setPreview(reply.value);
      } else {
        setPreview(null);
        onError(reply.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [api, projectId, version, previewRevision, onError]);

  useEffect(() => {
    if (projectId === undefined || version === undefined) {
      return;
    }
    let cancelled = false;
    void api.getSoundLevels(projectId, version).then((reply) => {
      // Without them the timeline draws plain bars.
      if (!cancelled) {
        setSoundLevels(reply._tag === "Ok" ? reply.value : {});
      }
    });
    return () => {
      cancelled = true;
    };
  }, [api, projectId, version]);

  const activePreview =
    activeProject && activeCut && preview?.cut.id === activeCut.id ? preview : null;

  useEffect(() => {
    const lang = voiceLanguage === "pl" ? "pl" : "en";
    let cancelled = false;
    void api.listVoices(lang).then((reply) => {
      if (cancelled || reply._tag !== "Ok") {
        return;
      }
      setVoices(reply.value.voices);
      setOnlyBasicVoices(reply.value.onlyBasic);
      setSelectedVoiceId((prev) =>
        reply.value.voices.some((v) => v.id === prev) ? prev : (reply.value.voices[0]?.id ?? ""),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [api, voiceLanguage]);

  /** Shows the version that `request` makes from the one on screen. */
  const applyChange = useCallback(
    async (request: (id: Project["id"], version: number) => ReturnType<DesktopApi["editCut"]>) => {
      if (!activeProject || !activeCut) {
        return false;
      }
      const reply = await request(activeProject.id, activeCut.version);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      onCutCreated(activeProject.id, reply.value, activeCut);
      setActiveCutVersion(reply.value.version);
      return true;
    },
    [activeProject, activeCut, onCutCreated, onError],
  );

  const applyManualEdit = useCallback(
    (edit: CutEdit) => applyChange((id, from) => api.editCut(id, from, edit)),
    [api, applyChange],
  );

  const refreshPreview = useCallback(() => {
    setPreviewRevision((n) => n + 1);
  }, []);

  return {
    activeCutVersion,
    setActiveCutVersion,
    activeCut,
    previousCut,
    activePreview,
    soundLevels,
    voices,
    onlyBasicVoices,
    selectedVoiceId,
    setSelectedVoiceId,
    applyChange,
    applyManualEdit,
    refreshPreview,
  };
}
