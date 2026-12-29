import type { Cut, CutEdit, DesktopApi, DesktopError, Preview, Project } from "@magpiecut/core";
import { useCallback, useEffect, useMemo, useState } from "react";

type VoiceListResult = Extract<
  Awaited<ReturnType<DesktopApi["listVoices"]>>,
  { _tag: "Ok" }
>["value"];
export type VoiceOption = VoiceListResult["voices"][number];

export interface UseEditSessionOptions {
  readonly api: DesktopApi;
  readonly activeProject: Project | null;
  readonly voiceLanguage: string;
  readonly onCutCreated: (projectId: Project["id"], cut: Cut) => void;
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

  useEffect(() => {
    if (!activeProject || !activeCut) {
      return;
    }
    let cancelled = false;
    void api.getPreview(activeProject.id, activeCut.version).then((reply) => {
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
  }, [api, activeProject, activeCut, previewRevision, onError]);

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

  const applyManualEdit = useCallback(
    async (edit: CutEdit) => {
      if (!activeProject || !activeCut) {
        return;
      }
      const reply = await api.editCut(activeProject.id, activeCut.version, edit);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return;
      }
      onCutCreated(activeProject.id, reply.value);
      setActiveCutVersion(reply.value.version);
    },
    [api, activeProject, activeCut, onCutCreated, onError],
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
    voices,
    onlyBasicVoices,
    selectedVoiceId,
    setSelectedVoiceId,
    applyManualEdit,
    refreshPreview,
  };
}
