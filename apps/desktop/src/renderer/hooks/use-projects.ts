import type { Cut, DesktopApi, DesktopError, Project, ProjectId } from "@magpiecut/core";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import type { Messages } from "../i18n/index.ts";
import { draftKey } from "./use-chat.ts";

export function useProjects({
  api,
  onError,
  onProjectLoaded,
  t,
}: {
  api: DesktopApi;
  onError: (error: DesktopError) => void;
  onProjectLoaded: (project: Project | null) => void;
  t: Messages;
}) {
  const [projects, setProjects] = useState<ReadonlyArray<Project>>([]);
  const [damagedCount, setDamagedCount] = useState(0);
  const [activeProjectId, setActiveProjectId] = useState<ProjectId | null>(null);
  const [renaming, setRenaming] = useState<Project | null>(null);
  const activeProject = projects.find((item) => item.id === activeProjectId) ?? null;
  const open = useCallback(
    (project: Project | null) => {
      setActiveProjectId(project?.id ?? null);
      onProjectLoaded(project);
    },
    [onProjectLoaded],
  );
  const loadError = useEffectEvent(onError);
  const loaded = useEffectEvent((first: Project) => open(first));
  useEffect(() => {
    let stale = false;
    void api.listProjects().then((reply) => {
      if (stale) {
        return;
      }
      if (reply._tag === "Error") {
        return loadError(reply.error);
      }
      const { projects: list, newerCount, damagedCount: damaged } = reply.value;
      setProjects(list);
      setDamagedCount(damaged);
      if (newerCount) {
        loadError("NewerFile");
      }
      const last = localStorage.getItem("magpiecut.lastFilm");
      const first = list.find((project) => project.id === last) ?? list[0];
      if (first) {
        loaded(first);
      }
    });
    return () => {
      stale = true;
    };
  }, [api]);
  const save = useCallback((project: Project) => {
    setProjects((all) => [project, ...all.filter((item) => item.id !== project.id)]);
  }, []);
  const appendCutToProject = useCallback((id: ProjectId, cut: Cut) => {
    setProjects((all) => {
      const project = all.find((item) => item.id === id);
      if (!project || project.cuts.some((item) => item.id === cut.id)) {
        return all;
      }
      return [
        { ...project, cuts: [...project.cuts, cut], changedAt: cut.createdAt },
        ...all.filter((item) => item.id !== id),
      ];
    });
  }, []);
  function selectProject(id: ProjectId) {
    const item = projects.find((p) => p.id === id);
    if (item) {
      open(item);
    }
  }
  async function rename(name: string) {
    if (!renaming || !name.trim()) {
      return;
    }
    const reply = await api.renameFilm(renaming.id, name.trim());
    if (reply._tag === "Error") {
      return onError(reply.error);
    }
    save(reply.value);
    setRenaming(null);
  }
  async function remove(project: Project) {
    const confirm = await api.confirmAction({
      title: t.film.remove,
      message: t.film.confirm(project.name),
      confirmLabel: t.film.remove,
      cancelLabel: t.common.cancel,
      destructive: true,
    });
    if (confirm._tag === "Error") {
      return onError(confirm.error);
    }
    if (!confirm.value) {
      return;
    }
    const reply = await api.deleteFilm(project.id);
    if (reply._tag === "Error") {
      return onError(reply.error);
    }
    setProjects((all) => all.filter((item) => item.id !== project.id));
    localStorage.removeItem(draftKey(project.id));
    localStorage.removeItem(draftKey(project.id) + ".pending");
    localStorage.removeItem("magpiecut.version." + project.id);
    if (project.id === activeProjectId) {
      localStorage.removeItem("magpiecut.lastFilm");
      open(null);
    }
  }
  return {
    projects,
    activeProject,
    activeProjectId,
    damagedCount,
    appendCutToProject,
    selectProject,
    save,
    open,
    renaming,
    setRenaming,
    rename,
    remove,
  };
}
