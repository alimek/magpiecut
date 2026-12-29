import type { DesktopApi, DesktopError } from "@magpiecut/core";
import { Button, ConnectionCard, ExternalLinkIcon, TextField } from "@magpiecut/ui";
import { useEffect, useRef, useState } from "react";
import type { Messages } from "../i18n/index.ts";

export interface MusicKeyProps {
  readonly saved: boolean;
  readonly onChange: (saved: boolean) => void;
  readonly focus: boolean;
}

export function MusicKeyCard({
  api,
  t,
  saved,
  onChange,
  focus,
}: MusicKeyProps & { api: DesktopApi; t: Messages }) {
  const text = t.settings.music;
  const input = useRef<HTMLInputElement>(null);
  const [entered, setEntered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DesktopError | null>(null);
  const [unchecked, setUnchecked] = useState(false);
  useEffect(() => {
    if (focus) {
      const frame = requestAnimationFrame(() => {
        input.current?.focus();
        input.current?.scrollIntoView({ block: "center" });
      });
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [focus]);

  async function change() {
    const field = input.current;
    if (!field || busy) {
      return;
    }
    const value = field.value.trim();
    const saving = !!value;
    const reply = saving ? api.saveMusicKey(value) : api.removeMusicKey();
    setEntered(false);
    setBusy(true);
    const result = await reply;
    setBusy(false);
    if (result._tag === "Error") {
      setError(result.error === "InvalidRequest" ? "MusicKeyRefused" : result.error);
      return;
    }
    setError(null);
    setUnchecked(result.value === false);
    onChange(saving);
  }
  return (
    <ConnectionCard
      title={t.edit.audioPanel.musicHeading}
      hint={text.hint}
      status={error ? t.errors[error] : saved ? (unchecked ? text.unchecked : text.saved) : ""}
      tone={error ? "danger" : unchecked ? "warning" : "positive"}
      action={
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            trailingIcon={<ExternalLinkIcon size={13} />}
            onClick={async () => {
              const result = await api.openToolGuide("lyria");
              if (result._tag === "Error") {
                setError(result.error);
              }
            }}
          >
            {text.get}
          </Button>
          <Button
            size="sm"
            loading={busy}
            disabled={busy || (!entered && !saved)}
            onClick={() => void change()}
          >
            {saved && !entered ? text.remove : text.save}
          </Button>
        </div>
      }
    >
      <TextField
        key={busy ? "cleared" : "ready"}
        className="col-span-2"
        inputRef={input}
        label={text.key}
        placeholder={t.settings.server.kept}
        type="password"
        disabled={busy}
        onValueChange={(value) => {
          setError(null);
          setEntered(!!value.trim());
        }}
      />
      <p className="col-span-2 m-0 text-xs text-muted">{text.billing}</p>
    </ConnectionCard>
  );
}
