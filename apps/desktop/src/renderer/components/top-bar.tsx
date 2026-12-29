import { IconButton, SettingsIcon, Tabs } from "@magpiecut/ui";
import type { TabItem } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";

export type ScreenTab = "library" | "film" | "footage" | "edit" | "export";

export interface TopBarProps {
  readonly status?: React.ReactNode;
  readonly filmTitle: string;
  readonly activeTab: ScreenTab;
  readonly canOpenFootage: boolean;
  readonly canOpenEdit: boolean;
  readonly canOpenExport: boolean;
  readonly onSelectTab: (tab: ScreenTab, reason?: string) => void;
  readonly onOpenSettings: () => void;
  readonly t: Messages;
}

export function TopBar({
  filmTitle,
  status,
  activeTab,
  canOpenFootage,
  canOpenEdit,
  canOpenExport,
  onSelectTab,
  onOpenSettings,
  t,
}: TopBarProps) {
  const navItems: ReadonlyArray<TabItem> = [
    { value: "library", label: t.app.nav.library },
    { value: "film", label: t.app.nav.film },
    { value: "footage", label: t.app.nav.footage, disabled: !canOpenFootage },
    { value: "edit", label: t.app.nav.edit, disabled: !canOpenEdit },
    { value: "export", label: t.app.nav.export, disabled: !canOpenExport },
  ];

  return (
    <header
      data-window-drag=""
      className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-sidebar px-4 pl-20 select-none"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-md font-semibold text-ink">{filmTitle || t.app.name}</span>
      </div>

      <nav aria-label={t.app.navAriaLabel} className="shrink-0">
        <Tabs
          ariaLabel={t.app.navAriaLabel}
          items={navItems}
          value={activeTab}
          onValueChange={(value, reason) => {
            if (
              value === "library" ||
              value === "film" ||
              value === "footage" ||
              value === "edit" ||
              value === "export"
            ) {
              onSelectTab(value, reason);
            }
          }}
          variant="pill"
        />
      </nav>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {status ?? (
          <span className="hidden text-xs text-muted md:inline">{t.app.savedLocally}</span>
        )}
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
