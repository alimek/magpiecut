import type { DesktopError, MusicBrief } from "@magpiecut/core";
import { Button, PanelNotice, Progress, TextArea } from "@magpiecut/ui";
import { useState } from "react";
import type { Messages } from "../../i18n/index.ts";

export interface MusicControls {
  readonly saved: boolean;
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
  if (!music.saved && !music.making) {
    return (
      <>
        <p className="m-0 text-xs text-muted">{text.noKey}</p>
        <Button size="sm" onClick={music.setup}>
          {text.setup}
        </Button>
      </>
    );
  }
  return (
    <>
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
          <p className="m-0 text-xs text-muted">{text.cancelNote}</p>
        </>
      ) : (
        <>
          {music.error && draft.trim() === music.description ? (
            <div role="alert">
              <PanelNotice tone="warning">{t.errors[music.error]}</PanelNotice>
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
          <p className="m-0 text-xs text-muted">{text.cost}</p>
        </>
      )}
    </>
  );
}
