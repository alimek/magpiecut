import { Button, Dialog, TextField } from "@magpiecut/ui";
import { useState } from "react";
import type { Messages } from "../../i18n/index.ts";

export function RenameFilm({
  name,
  onSave,
  onClose,
  t,
}: {
  name: string;
  onSave: (name: string) => void;
  onClose: () => void;
  t: Messages;
}) {
  const [value, setValue] = useState(name);
  return (
    <Dialog
      size="sm"
      open
      title={t.film.rename}
      closeLabel={t.common.close}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(value);
        }}
      >
        <TextField label={t.film.name} value={value} onValueChange={setValue} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary" disabled={!value.trim()}>
            {t.common.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
