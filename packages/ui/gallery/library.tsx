import { SceneArt } from "./artwork.tsx";
import { useState } from "react";
import {
  Button,
  LibrarySourceRow,
  LibraryProgress,
  MomentStrip,
  TimedMoment,
} from "../src/index.ts";

const moments = [
  { time: "0:00–0:03", label: "The camera settles, a little shaky", tone: "muted", duration: 3 },
  {
    time: "0:03–0:13",
    label: "Stands still while the clouds part",
    tone: "positive",
    duration: 10,
  },
  { time: "0:10", label: "A gust lifts the jacket", tone: "normal", duration: 0 },
  { time: "0:13–0:21", label: "Looks down, adjusts a strap", tone: "normal", duration: 8 },
  { time: "0:16", label: "Speech: “Listen. Nothing at all.”", tone: "positive", duration: 0 },
  { time: "0:21–0:28", label: "Turns towards the camera and smiles", tone: "normal", duration: 7 },
  { time: "0:28–0:36", label: "Walks out of the picture to the left", tone: "normal", duration: 8 },
  { time: "0:36–0:44", label: "The camera drops and shakes", tone: "muted", duration: 8 },
] as const;

export function LibraryGallery({ notify }: { readonly notify: (text: string) => void }) {
  const [paused, setPaused] = useState(false);
  return (
    <section id="library" className="flex scroll-mt-16 flex-col gap-4">
      <h2 className="border-b border-border-subtle pb-2 text-lg font-semibold">
        Library progress and moments
      </h2>
      <div className="rounded-lg border border-border bg-card">
        <LibrarySourceRow
          pictures={[1, 2, 3].map((seed) => (
            <SceneArt key={seed} seed={seed} />
          ))}
          title="Trip to the coast"
          detail="312 files, 41 only in iCloud"
          action={
            <Button size="sm" onClick={() => notify("Remove album")}>
              Remove
            </Button>
          }
        />
      </div>
      <LibraryProgress
        label={paused ? "Paused at 214 of 524 files" : "Describing 214 of 524 files"}
        value={214}
        max={524}
        meta="Claude Code, Haiku"
        detail={
          paused
            ? "What is described stays. Go on whenever you like."
            : "You can start a film when everything here is described. Films you already have can be edited now."
        }
        action={paused ? "Go on" : "Pause"}
        onAction={() => setPaused(!paused)}
      />
      <div className="max-w-dialog-sm rounded-lg bg-sidebar p-4">
        <MomentStrip
          ariaLabel="Six scenes, strongest from 0:03 to 0:13"
          segments={moments.filter((moment) => moment.duration > 0)}
        />
        <div className="mt-4 flex flex-col gap-0.5">
          {moments.map(({ time, label, tone }) => (
            <TimedMoment
              key={time}
              time={time}
              label={label}
              tone={tone}
              meta={{ normal: "Good", positive: "Strong", muted: "Skip" }[tone]}
              onClick={() => notify(`Play from ${time}`)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
