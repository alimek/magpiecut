import type { DesktopError, MusicBrief, MusicSource } from "@magpiecut/core";
import { Button, PanelNotice, Progress, Select, TextArea } from "@magpiecut/ui";
import { useState } from "react";
import type { Messages } from "../../i18n/index.ts";

export interface MusicControls {
  readonly source: MusicSource | null;
  readonly both: boolean;
  readonly choose: (value: MusicSource) => void;
  readonly disabled: boolean;
  readonly making: boolean;
  readonly description?: string;
  readonly error?: DesktopError;
  readonly create: (description: string) => void;
  readonly cancel: () => void;
  readonly setup: () => void;
}

export function MusicMaker({
  music,
  brief,
  t,
}: {
  music: MusicControls;
  brief: MusicBrief | undefined;
  t: Messages;
}) {
  const text = t.edit.audioPanel;
  const [draft, setDraft] = useState(
    music.description ??
      (brief ? brief.description + (brief.tempoBpm ? `, ${brief.tempoBpm} BPM` : "") : ""),
  );
  if (!music.source && !music.making) {
    return (
      <>
        <p className="m-0 text-xs text-muted">{text.noKey}</p>
        <Button size="sm" onClick={music.setup}>
          {text.setup}
        </Button>
      </>
    );
  }
  const chatgpt = music.source === "chatgpt";
  const error =
    music.error && ((chatgpt ? text.soundErrors[music.error] : undefined) ?? t.errors[music.error]);
  return (
    <>
      {music.both ? (
        <Select
          label={text.source}
          disabled={music.making}
          value={music.source ?? ""}
          options={[
            { value: "chatgpt", label: "ChatGPT" },
            { value: "google", label: "Google Lyria" },
          ]}
          onValueChange={(value) => {
            if (value === "chatgpt" || value === "google") {
              music.choose(value);
            }
          }}
        />
      ) : null}
      <TextArea
        label={text.description}
        placeholder={text.placeholder}
        disabled={music.making}
        value={music.making ? (music.description ?? draft) : draft}
        onValueChange={setDraft}
      />
      {music.making ? (
        <>
          <Progress value={null} label={text.making} valueLabel="" tone="accent" />
          <Button size="sm" variant="ghost" className="self-start" onClick={music.cancel}>
            {t.common.cancel}
          </Button>
          <p className="m-0 text-xs text-muted">{chatgpt ? text.soundCancel : text.cancelNote}</p>
        </>
      ) : (
        <>
          {music.error && draft.trim() === music.description ? (
            <div role="alert">
              <PanelNotice tone="warning">{error}</PanelNotice>
              {music.error === "MusicKeyRefused" ? (
                <Button variant="ghost" size="sm" onClick={music.setup}>
                  {text.setup}
                </Button>
              ) : null}
            </div>
          ) : null}
          <Button
            size="sm"
            disabled={music.disabled || !draft.trim()}
            onClick={() => music.create(draft.trim())}
          >
            {text.create}
          </Button>
          <p className="m-0 text-xs text-muted">{chatgpt ? text.soundCost : text.cost}</p>
        </>
      )}
    </>
  );
}
