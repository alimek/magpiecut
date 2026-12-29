import type { Tool, ToolRole, Tools } from "@magpiecut/core";
import { Banner, Button, Dialog, LogoMark, SegmentedControl } from "@magpiecut/ui";
import type { SegmentedOption } from "@magpiecut/ui";
import type { Language, Messages } from "../i18n/index.ts";

export interface SettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly appVersion: string;
  readonly onChooseTool: (role: ToolRole, toolId: Tool) => void;
  readonly t: Messages;
}

export function SettingsDialog({
  open,
  onOpenChange,
  language,
  onLanguageChange,
  tools,
  toolsLoaded,
  appVersion,
  onChooseTool,
  t,
}: SettingsDialogProps) {
  const describeOptions: ReadonlyArray<SegmentedOption> = tools.installed
    .filter((item) => item.canLookAtPictures)
    .map((item) => ({ value: item.id, label: t.tools.names[item.id] }));

  const planOptions: ReadonlyArray<SegmentedOption> = tools.installed
    .filter((item) => item.canAnswerAsJson)
    .map((item) => ({ value: item.id, label: t.tools.names[item.id] }));

  const pictureOptions: ReadonlyArray<SegmentedOption> = tools.installed
    .filter((item) => item.canMakePictures)
    .map((item) => ({ value: item.id, label: t.tools.names[item.id] }));

  const handleRole = (role: ToolRole, value: string) => {
    if (value === "claude" || value === "codex" || value === "antigravity") {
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
        <div className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <LogoMark size={20} />
            <span>
              {t.app.name}
              {appVersion ? ` · ${t.app.versionLabel(appVersion)}` : ""}
            </span>
          </div>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            {t.common.done}
          </Button>
        </div>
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

        {!toolsLoaded ? (
          <p className="m-0 text-sm text-secondary">{t.tools.checking}</p>
        ) : tools.installed.length === 0 ? (
          <Banner
            tone="warning"
            title={t.tools.noneInstalledTitle}
            description={t.settings.noToolsInstalled}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {describeOptions.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-md text-ink">{t.settings.describeRole}</span>
                <SegmentedControl
                  ariaLabel={t.settings.describeRole}
                  value={tools.describe?.tool ?? ""}
                  onValueChange={(value) => handleRole("describe", value)}
                  options={describeOptions}
                />
              </div>
            ) : null}

            {planOptions.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-md text-ink">{t.settings.planRole}</span>
                <SegmentedControl
                  ariaLabel={t.settings.planRole}
                  value={tools.plan?.tool ?? ""}
                  onValueChange={(value) => handleRole("plan", value)}
                  options={planOptions}
                />
              </div>
            ) : null}

            {pictureOptions.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-md text-ink">{t.settings.picturesRole}</span>
                <SegmentedControl
                  ariaLabel={t.settings.picturesRole}
                  value={tools.pictures ?? ""}
                  onValueChange={(value) => handleRole("pictures", value)}
                  options={pictureOptions}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Dialog>
  );
}
