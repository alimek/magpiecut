import { colourValues } from "@magpiecut/core";
import type { Cut, CutEdit, VideoClip } from "@magpiecut/core";
import { Select } from "@magpiecut/ui";
import type { Messages } from "../../i18n/index.ts";

function choices<T extends string>(
  labels: Partial<Readonly<Record<T, string>>>,
  current: T | undefined,
  none: string,
  change: (value: T | null) => void,
) {
  const entries = Object.entries<string | undefined>(labels);
  return {
    value: current ?? "",
    options: [
      { value: "", label: none },
      ...entries.flatMap(([value, label]) => (label ? [{ value, label }] : [])),
    ],
    onValueChange: (value: string) =>
      change(Object.keys(labels).find((key): key is T => key === value) ?? null),
  };
}

const numbers = (value: number, presets: ReadonlyArray<number>, unit: string) =>
  [...new Set([...presets, value])]
    .sort((a, b) => a - b)
    .map((n) => ({ label: n + unit, value: String(n) }));

export function ShotEffects({
  clip,
  cut,
  fps,
  moving,
  disabled,
  onEdit,
  t,
}: {
  clip: VideoClip;
  cut: Cut;
  fps: number;
  moving: boolean;
  disabled: boolean;
  onEdit: (edit: CutEdit) => Promise<boolean>;
  t: Messages;
}) {
  const fx = t.film;
  const { id, colour, movement, speedPercent = 100, sound } = clip;
  const next = cut.video[cut.video.indexOf(clip) + 1];
  const transition = next?.transitionIn;
  const custom = typeof colour === "object";
  const values = colour
    ? colourValues(colour)
    : { brightness: 0, contrast: 0, saturation: 0, warmth: 0 };
  const audio = sound ?? { muted: false, gainDb: 0, fadeInFrames: 0, fadeOutFrames: 0 };
  const frames = (seconds: number) => Math.round(seconds * fps);
  const duration = (
    label: string,
    value: number,
    change: (frames: number) => void,
    canRemove = true,
  ) => (
    <Select
      label={label}
      disabled={disabled}
      value={String(value)}
      options={[
        ...new Set([...(canRemove ? [0] : []), frames(0.25), frames(0.5), fps, 2 * fps, value]),
      ]
        .sort((a, b) => a - b)
        .map((n) => ({ value: String(n), label: n ? Number((n / fps).toFixed(2)) + " s" : fx.no }))}
      onValueChange={(n) => change(Number(n))}
    />
  );
  const fades = { fadeInFrames: cut.fadeInFrames ?? 0, fadeOutFrames: cut.fadeOutFrames ?? 0 };
  return (
    <>
      {moving && (
        <Select
          label={fx.speed}
          disabled={disabled}
          value={String(speedPercent)}
          options={numbers(speedPercent, [25, 50, 75, 100, 125, 150, 200, 300, 400], "%")}
          onValueChange={(value) =>
            void onEdit({ _tag: "SetSpeed", id, speedPercent: Number(value) })
          }
        />
      )}
      <Select
        label={fx.colour}
        disabled={disabled}
        {...choices(
          { ...fx.looks, custom: fx.custom },
          custom ? "custom" : colour,
          fx.default,
          (value) => {
            void onEdit({ _tag: "SetColour", id, colour: value === "custom" ? values : value });
          },
        )}
      />
      {custom &&
        (["brightness", "contrast", "saturation", "warmth"] as const).map((field) => (
          <Select
            key={field}
            disabled={disabled}
            label={fx[field]}
            value={String(values[field])}
            options={numbers(values[field], [-100, -75, -50, -25, -10, 0, 10, 25, 50, 75, 100], "")}
            onValueChange={(n) =>
              void onEdit({ _tag: "SetColour", id, colour: { ...values, [field]: Number(n) } })
            }
          />
        ))}
      {next && (
        <Select
          label={fx.transition}
          disabled={disabled}
          {...choices(
            fx.transitions,
            transition?.kind,
            fx.straight,
            (kind) =>
              void onEdit({
                _tag: "SetTransition",
                id: next.id,
                transitionIn: kind
                  ? { kind, durationFrames: transition?.durationFrames ?? frames(0.5) }
                  : null,
              }),
          )}
        />
      )}
      {next &&
        transition &&
        duration(
          fx.duration,
          transition.durationFrames,
          (durationFrames) =>
            void onEdit({
              _tag: "SetTransition",
              id: next.id,
              transitionIn: { ...transition, durationFrames },
            }),
          false,
        )}
      <Select
        label={fx.movement}
        disabled={disabled}
        {...choices(
          fx.moves,
          movement,
          fx.auto,
          (value) => void onEdit({ _tag: "SetMovement", id, movement: value }),
        )}
      />
      {moving && (
        <Select
          label={fx.sound}
          disabled={disabled}
          value={sound?.muted ? "mute" : String(sound?.gainDb ?? 0)}
          options={[
            { value: "mute", label: fx.mute },
            ...numbers(sound?.gainDb ?? 0, [-60, -30, -18, -12, -6, -3, 0, 3, 6, 12], " dB"),
          ]}
          onValueChange={(value) =>
            void onEdit({
              _tag: "SetSound",
              id,
              sound: {
                ...audio,
                muted: value === "mute",
                gainDb: value === "mute" ? audio.gainDb : Number(value),
              },
            })
          }
        />
      )}
      {moving && !audio.muted && (
        <>
          {duration(
            fx.soundIn,
            audio.fadeInFrames,
            (fadeInFrames) =>
              void onEdit({ _tag: "SetSound", id, sound: { ...audio, fadeInFrames } }),
          )}
          {duration(
            fx.soundOut,
            audio.fadeOutFrames,
            (fadeOutFrames) =>
              void onEdit({ _tag: "SetSound", id, sound: { ...audio, fadeOutFrames } }),
          )}
        </>
      )}
      {clip.startFrame === 0 &&
        duration(
          fx.fadeIn,
          fades.fadeInFrames,
          (fadeInFrames) => void onEdit({ _tag: "SetFilmFades", ...fades, fadeInFrames }),
        )}
      {!next &&
        duration(
          fx.fadeOut,
          fades.fadeOutFrames,
          (fadeOutFrames) => void onEdit({ _tag: "SetFilmFades", ...fades, fadeOutFrames }),
        )}
    </>
  );
}
