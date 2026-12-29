import { Button, Dialog, ShieldIcon } from "@magpiecut/ui";
import type { Tools } from "../api/contract.ts";
import type { Messages } from "../i18n/index.ts";

export interface ConsentDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tools: Tools;
  readonly onConfirm: () => void;
  readonly onOpenSettings: () => void;
  readonly t: Messages;
}

export function ConsentDialog({
  open,
  onOpenChange,
  tools,
  onConfirm,
  onOpenSettings,
  t,
}: ConsentDialogProps) {
  const describeName = tools.describe ? t.tools.names[tools.describe.tool] : t.common.off;
  const planName = tools.plan ? t.tools.names[tools.plan.tool] : t.common.off;
  const picturesName = tools.pictures ? t.tools.names[tools.pictures] : t.common.off;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.consent.title}
      description={t.consent.description}
      closeLabel={t.common.close}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onOpenSettings}>
            {t.consent.changeTools}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            {t.consent.confirm}
          </Button>
        </>
      }
    >
      <div className="rounded-lg border border-border-subtle bg-card p-3">
        <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted">
          <ShieldIcon size={14} />
          <span>{t.consent.whoGetsWhatHeading}</span>
        </div>
        <dl className="m-0 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">{t.tools.roles.describe}</dt>
            <dd className="m-0 mt-0.5 font-medium text-ink">{describeName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.tools.roles.scriptAndEdit}</dt>
            <dd className="m-0 mt-0.5 font-medium text-ink">{planName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.tools.roles.pictures}</dt>
            <dd className="m-0 mt-0.5 font-medium text-ink">{picturesName}</dd>
          </div>
        </dl>
      </div>

      <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-sm text-secondary">
        <li>{t.consent.dataSentBullet}</li>
        <li>{t.consent.copiesNoticeBullet}</li>
        <li>{t.consent.originalsUntouchedBullet}</li>
      </ul>
    </Dialog>
  );
}
