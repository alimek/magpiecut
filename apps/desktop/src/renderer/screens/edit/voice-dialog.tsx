import { Badge, Button, Dialog, OptionList, PanelNotice, ScrollArea } from "@magpiecut/ui";
import { useState } from "react";
import type { VoiceOption } from "../../hooks/use-edit-session.ts";
import type { Messages } from "../../i18n/index.ts";

export interface VoiceDialogProps {
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly selectedVoiceId: string;
  readonly onSelect: (voiceId: string) => void;
  readonly onClose: () => void;
  readonly t: Messages;
}

/** Mount it to open it, so that it starts from the voice in use. */
export function VoiceDialog({ voices, selectedVoiceId, onSelect, onClose, t }: VoiceDialogProps) {
  const [picked, setPicked] = useState(selectedVoiceId);
  const text = t.edit.voiceDialog;
  const names: Readonly<Record<string, string>> = { ...t.tools.names, macos: "macOS" };
  const privateOnly = voices.some(
    (voice) => voice.id === picked && voice.source === "macos" && voice.use.allows === "private",
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      size="md"
      title={text.title}
      description={text.description}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSelect(picked);
              onClose();
            }}
          >
            {text.useVoice}
          </Button>
        </>
      }
    >
      <ScrollArea ariaLabel={text.title} className="flex min-h-0 flex-1 flex-col">
        <OptionList
          ariaLabel={text.title}
          value={picked}
          onValueChange={setPicked}
          options={voices.map((voice) => ({
            value: voice.id,
            title: voice.name,
            subtitle: `${names[voice.source] ?? voice.source}, ${t.edit.audioPanel.voiceQuality[voice.quality]}`,
            ...(voice.use.allows !== "anything" && {
              trailing: <Badge>{t.edit.voiceLine.use[voice.use.allows]}</Badge>,
            }),
          }))}
        />
      </ScrollArea>
      {privateOnly ? <PanelNotice>{t.edit.audioPanel.voiceLicenceNotice}</PanelNotice> : null}
    </Dialog>
  );
}
