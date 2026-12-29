import { thumbnailUrl } from "@magpiecut/core";
import type { AssetDescription, DescribingState, Moment } from "@magpiecut/core";
import {
  Button,
  CloseIcon,
  IconButton,
  MomentStrip,
  ScrollArea,
  ThumbnailImage,
  TimedMoment,
} from "@magpiecut/ui";
import { useEffect, useRef, useState } from "react";
import type { Messages } from "../../i18n/index.ts";
import { formatDurationMs } from "../../rules/edit-rules.ts";
import type { LibraryProps } from "./library-screen.tsx";
import type { Card } from "./use-page.ts";

const time = (ms: number) => {
  const tenths = Math.round(ms / 100);
  return (
    formatDurationMs(Math.floor(tenths / 10) * 1000) + (tenths % 10 ? "." + (tenths % 10) : "")
  );
};
export const range = (m: Moment) =>
  time(m.startMs) + (m.endMs > m.startMs ? "–" + time(m.endMs) : "");
export const label = (m: Moment, t: Messages) =>
  m.kind === "speech" || m.kind === "sound"
    ? t.footage.momentKind[m.kind] + " · " + m.summary
    : m.summary;
const tone = ({ quality }: Moment) =>
  quality === "strong" ? "positive" : quality === "skip" ? "muted" : "normal";

interface Props extends Pick<LibraryProps, "api" | "t" | "onError" | "onUse"> {
  readonly card: Card;
  readonly state: DescribingState;
  readonly onClose: () => void;
  readonly onResume: () => void;
  readonly retryLabel: string;
  readonly onDownload: () => void;
}
export function Inspector({
  api,
  card,
  t,
  state,
  onClose,
  onError,
  onResume,
  retryLabel,
  onDownload,
  onUse,
}: Props) {
  const { item, hit, status } = card;
  const l = t.library;
  const [description, setDescription] = useState<AssetDescription>();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const match = useRef<HTMLDivElement>(null);
  const canPlay = item.kind !== "photo" && item.availability !== "cloudOnly";
  useEffect(() => {
    let active = true;
    void api.read([item.id]).then((reply) => {
      if (!active) {
        return;
      }
      if (reply._tag === "Ok") {
        setDescription(reply.value[0]?.description);
      } else {
        onError(reply.error);
      }
    });
    return () => {
      active = false;
    };
  }, [api, item.id, onError, status]);
  useEffect(() => {
    if (!canPlay) {
      return;
    }
    let active = true;
    void api.libraryVideo(item.id).then((reply) => {
      if (!active) {
        return;
      }
      if (reply._tag === "Ok") {
        setUrl(reply.value);
      } else {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [api, canPlay, item.id]);
  useEffect(() => {
    match.current?.scrollIntoView({ block: "nearest" });
  }, [description]);
  const play = (m: Moment) => {
    const player = video.current;
    if (player) {
      player.currentTime = m.startMs / 1000;
      void player.play().catch(() => setFailed(true));
    }
  };
  const again = async () => {
    const reply = await api.describeAgain(item.id);
    if (reply._tag === "Error") {
      onError(reply.error);
    } else {
      onClose();
    }
  };
  const moments = description?.moments ?? [];
  const scenes = moments.filter((m) => (!m.kind || m.kind === "scene") && m.endMs > m.startMs);
  const title = description?.summary ?? item.filename;
  return (
    <aside
      aria-label={t.footage.inspectorAriaLabel}
      className="flex w-84 shrink-0 flex-col gap-4 border-l border-border-subtle bg-sidebar p-5 xl:w-106"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-md bg-card">
        {url && !failed ? (
          <video
            ref={video}
            className="size-full object-contain"
            controls
            playsInline
            preload="metadata"
            aria-label={item.filename}
            src={url}
            onError={() => setFailed(true)}
            onLoadedMetadata={(event) => {
              if (hit?.startMs) {
                event.currentTarget.currentTime = hit.startMs / 1000;
              }
            }}
          />
        ) : (
          <ThumbnailImage src={thumbnailUrl(item.id)} />
        )}
        <IconButton
          className="absolute top-2 right-2"
          icon={<CloseIcon size={15} />}
          label={t.common.close}
          size="sm"
          onClick={onClose}
        />
      </div>
      {scenes.length > 0 && (
        <MomentStrip
          ariaLabel={scenes
            .map((m) => range(m) + " " + t.footage.momentQuality[m.quality])
            .join(", ")}
          segments={scenes.map((m) => ({ tone: tone(m), duration: m.endMs - m.startMs }))}
        />
      )}
      <ScrollArea ariaLabel={l.moments} className="min-h-0 flex-1">
        <div className="flex flex-col gap-4 wrap-anywhere">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-xs text-muted">
              {[
                item.filename,
                item.durationMs ? formatDurationMs(item.durationMs) : null,
                item.source === "Disk" ? t.common.disk : t.common.photos,
                l.untouched,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {item.kind === "video" && (failed || !canPlay) && (
              <p
                role="status"
                className={canPlay ? "text-sm text-warning-ink" : "text-sm text-secondary"}
              >
                {canPlay ? l.unplayable : l.inCloud}
              </p>
            )}
          </div>
          {moments.length > 0 && (
            <>
              <div className="flex justify-between gap-2">
                <h3 className="text-md font-medium">{l.moments}</h3>
                <span className="text-xs text-muted">
                  {description?.inputQuality === "quick"
                    ? t.pickPhotos.qualityQuick
                    : l.automaticQuality}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                {moments.map((m, i) => {
                  const selected =
                    hit &&
                    m.startMs === hit.startMs &&
                    m.endMs === hit.endMs &&
                    m.summary === hit.summary;
                  return (
                    <div
                      key={i}
                      ref={selected ? match : null}
                      className={selected ? "rounded-sm ring-1 ring-change ring-inset" : ""}
                    >
                      <TimedMoment
                        disabled={!url || failed}
                        current={!!selected}
                        time={range(m)}
                        label={label(m, t)}
                        tone={tone(m)}
                        meta={t.footage.momentQuality[m.quality]}
                        onClick={() => play(m)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {description?.details && <p className="text-sm text-secondary">{description.details}</p>}
          <div className="flex flex-wrap gap-2">
            {description && (
              <Button size="sm" onClick={() => onUse(item, description)}>
                {l.use}
              </Button>
            )}
            {status === "done" && (
              <Button variant="ghost" size="sm" onClick={again}>
                {l.again}
              </Button>
            )}
            {status === "cloud" && (
              <Button size="sm" onClick={onDownload}>
                {t.cloudDescribe.downloadAndDescribe}
              </Button>
            )}
            {status === "failed" && (
              <Button size="sm" onClick={onResume}>
                {retryLabel}
              </Button>
            )}
            {status === "waiting" && (
              <span className="text-sm text-secondary">
                {state.current.includes(item.id) ? l.active : l.waiting}
              </span>
            )}
          </div>
        </div>
      </ScrollArea>
    </aside>
  );
}
