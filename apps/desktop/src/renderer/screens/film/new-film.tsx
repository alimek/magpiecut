import { thumbnailUrl } from "@magpiecut/core";
import type { Project, ProjectId } from "@magpiecut/core";
import {
  Banner,
  Button,
  FilmIcon,
  MessageField,
  PlusIcon,
  ScrollArea,
  Select,
  SidebarRow,
  ThumbnailImage,
} from "@magpiecut/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLibrary } from "../../hooks/use-library.ts";
import { draftKey } from "../../hooks/use-chat.ts";
import { cutDurationFrames, formatFramesShort } from "../../rules/edit-rules.ts";
import { Model } from "./model.tsx";
import type { ModelProps } from "./model.tsx";

export function NewFilm({
  projects,

  damagedCount,
  onOpen,
  onContext,
  onCreate,
  onLibrary,
  busy,
  notice,
  ...model
}: ModelProps & {
  projects: ReadonlyArray<Project>;

  damagedCount: number;
  onOpen: (id: ProjectId) => void;
  onContext: (id: ProjectId) => void;
  onCreate: (project: Project, request: string) => void;
  onLibrary: () => void;
  busy: boolean;
  notice?: ReactNode;
}) {
  const { t, api, tools, onError } = model;
  const { sources, state } = useLibrary(api, onError);
  const ready = state?.done ?? 0;
  const key = draftKey(null);
  const [value, setValue] = useState(() => localStorage.getItem(key) ?? "");
  const [source, setSource] = useState(() => localStorage.getItem(key + ".source") ?? "");
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const [scope, setScope] = useState<{ id: string; count: number } | null>(null);
  const selected = sources.find((item) => item.id === source);
  const unavailable = !!(state && source && (!selected || selected.unavailable));
  const count = unavailable ? 0 : source ? (scope?.id === source ? scope.count : 0) : ready;
  useEffect(() => {
    if (!source || !selected || unavailable) {
      return;
    }
    let cancelled = false;
    void api.libraryCounts({ sourceId: source }).then((result) => {
      if (cancelled) {
        return;
      }
      if (result._tag === "Ok") {
        setScope({ id: source, count: result.value.done });
      } else {
        onError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [api, source, selected, unavailable, onError]);
  function write(text: string) {
    localStorage.setItem(key, text);
    setValue(text);
  }
  function fill(text: string) {
    write(text);
    input.current?.focus();
  }
  function choose(id: string) {
    localStorage.setItem(key + ".source", id);
    setSource(id);
  }
  async function send(request: string) {
    if (saving || busy || !count || !tools.plan || model.choosingModel || request.length > 4000) {
      return;
    }
    setSaving(true);
    const result = await api.createFilm(request, source || null);
    setSaving(false);
    if (result._tag === "Error") {
      return onError(result.error);
    }
    localStorage.removeItem(key);
    localStorage.removeItem(key + ".source");
    onCreate(result.value, request);
  }
  return (
    <div className="flex min-h-0 flex-1 bg-canvas">
      <aside className="flex w-64 shrink-0 flex-col gap-3 border-r border-border-subtle bg-sidebar p-3">
        <div className="flex items-center justify-between pl-2">
          <h2 className="text-sm font-medium text-secondary">{t.newFilm.sidebarHeading}</h2>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={<PlusIcon size={14} />}
            onClick={() => {
              choose("");
              fill("");
            }}
          >
            {t.newFilm.newFilmButton}
          </Button>
        </div>
        <ScrollArea ariaLabel={t.newFilm.sidebarHeading} className="min-h-0 flex-1">
          <div className="flex flex-col gap-1">
            {projects.map((project) => {
              const latest = project.cuts.at(-1);
              const cover = latest?.video[0]?.assetId ?? project.assetIds[0];
              const subtitle = latest
                ? formatFramesShort(
                    cutDurationFrames(latest),
                    project.frameRate.numerator / project.frameRate.denominator,
                  )
                : t.newFilm.noCutYet;
              return (
                <div
                  key={project.id}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onContext(project.id);
                  }}
                >
                  <SidebarRow
                    title={project.name}
                    subtitle={
                      latest && project.changedAt && Number.isFinite(Date.parse(project.changedAt))
                        ? subtitle + ", " + t.history.changed(project.changedAt)
                        : subtitle
                    }
                    onClick={() => onOpen(project.id)}
                    thumbnail={
                      cover ? <ThumbnailImage src={thumbnailUrl(cover)} /> : <FilmIcon size={16} />
                    }
                  />
                </div>
              );
            })}
            {!projects.length ? (
              <p className="p-2 text-sm text-muted">{t.newFilm.emptyLibraryTitle}</p>
            ) : null}
            {damagedCount > 0 ? (
              <Banner
                tone="warning"
                title={t.newFilm.damagedProjectsTitle(damagedCount)}
                description={t.newFilm.damagedProjectsDescription}
              />
            ) : null}
          </div>
        </ScrollArea>
        {notice}
      </aside>
      <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
        <div className="flex w-full max-w-180 flex-col gap-6">
          <h1 className="text-center text-2xl font-semibold text-ink">{t.film.title}</h1>
          <MessageField
            inputRef={input}
            ariaLabel={t.film.prompt}
            size="start"
            value={value}
            onValueChange={write}
            placeholder={t.film.prompt}
            sendLabel={t.edit.sendLabel}
            onSend={(text) => void send(text)}
            sendDisabled={
              !count ||
              saving ||
              busy ||
              !tools.plan ||
              model.choosingModel ||
              value.trim().length > 4000
            }
            model={<Model {...model} />}
            source={
              <Select
                embedded
                className="w-44"
                ariaLabel={t.film.source}
                options={[
                  { value: "", label: t.film.all },
                  ...(source && !selected
                    ? [
                        {
                          value: source,
                          label: state ? t.film.source : t.common.loading,
                          disabled: true,
                        },
                      ]
                    : []),
                  ...sources.map((item) => ({
                    value: item.id,
                    label: item.kind === "Photos" ? t.library.photos : item.name,
                    disabled: item.unavailable,
                  })),
                ]}
                value={source}
                onValueChange={choose}
              />
            }
          />
          <div className="flex flex-wrap justify-center gap-2">
            {t.film.examples.map((example) => (
              <Button key={example} onClick={() => fill(example)}>
                {example}
              </Button>
            ))}
          </div>
          <div role="status" className="flex flex-col items-center gap-2 text-sm text-muted">
            {value.trim().length > 4000 ? t.film.long : null}
            {!state || (source && !unavailable && scope?.id !== source) ? (
              t.common.loading
            ) : count > 0 ? (
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-positive" />
                {t.film.ready(count)}
              </span>
            ) : (
              <>
                {unavailable ? t.film.unavailable : sources.length ? t.film.waiting : t.film.empty}
                <Button size="sm" onClick={onLibrary}>
                  {t.film.library}
                </Button>
              </>
            )}
            {model.toolsLoaded && !tools.plan ? (
              <>
                {t.film.missing}
                <Button size="sm" onClick={model.onSettings}>
                  {t.common.openSettings}
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
