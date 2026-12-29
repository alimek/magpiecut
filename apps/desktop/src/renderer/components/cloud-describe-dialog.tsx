import { Button, Dialog } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";

export interface CloudDescribeDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly cloudCount: number;
  readonly localCount: number;
  readonly onDownloadAll: () => void;
  readonly onSkipCloud: () => void;
  readonly t: Messages;
}

export function CloudDescribeDialog({
  open,
  onOpenChange,
  cloudCount,
  localCount,
  onDownloadAll,
  onSkipCloud,
  t,
}: CloudDescribeDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.cloudDescribe.title(cloudCount)}
      description={t.cloudDescribe.description(cloudCount, localCount)}
      closeLabel={t.common.close}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          {localCount > 0 ? (
            <Button variant="secondary" onClick={onSkipCloud}>
              {t.cloudDescribe.skipCloud(localCount)}
            </Button>
          ) : null}
          <Button variant="primary" onClick={onDownloadAll}>
            {t.cloudDescribe.downloadAndDescribe(cloudCount)}
          </Button>
        </>
      }
    >
      <div />
    </Dialog>
  );
}
