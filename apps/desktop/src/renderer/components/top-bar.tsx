import { IconButton, Menu, SettingsIcon, SlidersIcon, Tabs } from "@magpiecut/ui";
import type { MenuEntry, TabItem } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";

export type ScreenTab = "film" | "footage" | "edit" | "export";

export interface TopBarProps {
  readonly filmTitle: string;
  readonly activeTab: ScreenTab;
  readonly canOpenFootage: boolean;
  readonly canOpenEdit: boolean;
  readonly canOpenExport: boolean;
  readonly onSelectTab: (tab: ScreenTab) => void;
  readonly onOpenSettings: () => void;
  readonly isDevMock: boolean;
  readonly devScenario?: string;
  readonly onSelectDevScenario?: (scenario: string) => void;
  readonly t: Messages;
}

const DEV_SCENARIOS: ReadonlyArray<{ readonly id: string; readonly label: string }> = [
  { id: "default", label: "Default (full library)" },
  { id: "emptyLibrary", label: "Empty library" },
  { id: "noPhotosAccess", label: "No Photos access" },
  { id: "limitedPhotosAccess", label: "Limited Photos access" },
  { id: "noAiTool", label: "No AI tool installed" },
  { id: "oneAiTool", label: "One AI tool only (Claude)" },
  { id: "damagedProjects", label: "Damaged projects (2)" },
  { id: "cloudOnlyAndVoiceWarning", label: "Cloud-only + voice warning" },
  { id: "failNextJob", label: "Fail next job" },
  { id: "slowWork", label: "Slow work (3x)" },
];

export function TopBar({
  filmTitle,
  activeTab,
  canOpenFootage,
  canOpenEdit,
  canOpenExport,
  onSelectTab,
  onOpenSettings,
  isDevMock,
  devScenario,
  onSelectDevScenario,
  t,
}: TopBarProps) {
  const navItems: ReadonlyArray<TabItem> = [
    { value: "film", label: t.app.nav.film },
    { value: "footage", label: t.app.nav.footage, disabled: !canOpenFootage },
    { value: "edit", label: t.app.nav.edit, disabled: !canOpenEdit },
    { value: "export", label: t.app.nav.export, disabled: !canOpenExport },
  ];

  const devMenuItems: ReadonlyArray<MenuEntry> = [
    {
      kind: "group",
      id: "dev-scenarios",
      label: t.app.devScenarioLabel,
      items: DEV_SCENARIOS.map((item) => ({
        kind: "item",
        value: item.id,
        label: item.id === devScenario ? `✓ ${item.label}` : item.label,
      })),
    },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-sidebar px-4 pl-20 select-none">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-md font-semibold text-ink">{filmTitle || t.app.name}</span>
      </div>

      <nav aria-label={t.app.navAriaLabel} className="shrink-0">
        <Tabs
          ariaLabel={t.app.navAriaLabel}
          items={navItems}
          value={activeTab}
          onValueChange={(value) => {
            if (value === "film" || value === "footage" || value === "edit" || value === "export") {
              onSelectTab(value);
            }
          }}
          variant="pill"
        />
      </nav>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <span className="hidden text-xs text-muted md:inline">{t.app.savedLocally}</span>
        {isDevMock && onSelectDevScenario ? (
          <Menu
            align="end"
            items={devMenuItems}
            onAction={onSelectDevScenario}
            trigger={
              <IconButton
                icon={<SlidersIcon size={15} />}
                label={t.app.devScenarioLabel}
                size="sm"
                variant="ghost"
              />
            }
          />
        ) : null}
        <IconButton
          icon={<SettingsIcon size={15} />}
          label={t.app.settingsLabel}
          size="sm"
          variant="ghost"
          onClick={onOpenSettings}
        />
      </div>
    </header>
  );
}
