import { Banner, Button, Dialog, SegmentedControl } from "@magpiecut/ui";
import type { SegmentedOption } from "@magpiecut/ui";
import type { Language, ToolId, ToolRole, Tools } from "../api/contract.ts";
import type { Messages } from "../i18n/index.ts";

export interface SettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
  readonly tools: Tools;
  readonly onChooseTool: (role: ToolRole, toolId: ToolId | null) => void;
  readonly t: Messages;
}

export function SettingsDialog({
  open,
  onOpenChange,
  language,
  onLanguageChange,
  tools,
  onChooseTool,
  t,
}: SettingsDialogProps) {
  const describeOptions: ReadonlyArray<SegmentedOption> = [
    ...tools.installed
      .filter((item) => item.canLookAtPictures)
      .map((item) => ({ value: item.id, label: t.tools.names[item.id] })),
    { value: "off", label: t.common.off },
  ];

  const planOptions: ReadonlyArray<SegmentedOption> = [
    ...tools.installed
      .filter((item) => item.canAnswerAsJson)
      .map((item) => ({ value: item.id, label: t.tools.names[item.id] })),
    { value: "off", label: t.common.off },
  ];

  const pictureOptions: ReadonlyArray<SegmentedOption> = [
    ...tools.installed
      .filter((item) => item.canMakePictures)
      .map((item) => ({ value: item.id, label: t.tools.names[item.id] })),
    { value: "off", label: t.common.off },
  ];

  const handleRole = (role: ToolRole, value: string) => {
    if (value === "off") {
      onChooseTool(role, null);
    } else if (value === "claude" || value === "codex" || value === "antigravity") {
      onChooseTool(role, value);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.settings.title}
      description={t.settings.description}
      closeLabel={t.common.close}
      size="md"
      footer={
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          {t.common.done}
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-card p-3">
        <span className="text-md font-medium text-ink">{t.settings.languageLabel}</span>
        <SegmentedControl
          ariaLabel={t.settings.languageLabel}
          value={language}
          onValueChange={(value) => {
            if (value === "en" || value === "pl") {
              onLanguageChange(value);
            }
          }}
          options={[
            { value: "en", label: t.settings.languageEn },
            { value: "pl", label: t.settings.languagePl },
          ]}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-card p-3">
        <h3 className="m-0 text-sm font-medium text-secondary">{t.settings.toolsHeading}</h3>

        {tools.installed.length === 0 ? (
          <Banner
            tone="warning"
            title={t.tools.noneInstalledTitle}
            description={t.settings.noToolsInstalled}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-md text-ink">{t.settings.describeRole}</span>
              <SegmentedControl
                ariaLabel={t.settings.describeRole}
                value={tools.describe?.tool ?? "off"}
                onValueChange={(value) => handleRole("describe", value)}
                options={describeOptions}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-md text-ink">{t.settings.planRole}</span>
              <SegmentedControl
                ariaLabel={t.settings.planRole}
                value={tools.plan?.tool ?? "off"}
                onValueChange={(value) => handleRole("plan", value)}
                options={planOptions}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-md text-ink">{t.settings.picturesRole}</span>
              <SegmentedControl
                ariaLabel={t.settings.picturesRole}
                value={tools.pictures ?? "off"}
                onValueChange={(value) => handleRole("pictures", value)}
                options={pictureOptions}
              />
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
