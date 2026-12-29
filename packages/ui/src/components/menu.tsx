import {
  Menu as SdkMenu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem as SdkMenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import type { ReactElement, ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export interface MenuActionItem {
  readonly kind: "item";
  readonly value: string;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly shortcut?: string;
  readonly tone?: "default" | "danger";
  readonly disabled?: boolean;
}

export interface MenuSeparatorItem {
  readonly kind: "separator";
  readonly id: string;
}

export interface MenuGroupItem {
  readonly kind: "group";
  readonly id: string;
  readonly label: string;
  readonly items: ReadonlyArray<MenuActionItem>;
}

export type MenuEntry = MenuActionItem | MenuSeparatorItem | MenuGroupItem;

export interface MenuProps {
  readonly trigger: ReactElement;
  readonly items: ReadonlyArray<MenuEntry>;
  readonly onAction?: (value: string) => void;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly align?: "start" | "center" | "end";
  readonly className?: string;
}

function renderMenuAction(item: MenuActionItem) {
  return (
    <SdkMenuItem
      key={item.value}
      value={item.value}
      disabled={item.disabled ?? false}
      data-tone={item.tone === "danger" ? "danger" : undefined}
      className="mc-menu-item"
    >
      {item.icon}
      <span>{item.label}</span>
      {item.shortcut ? <span className="mc-menu-shortcut">{item.shortcut}</span> : null}
    </SdkMenuItem>
  );
}

export function Menu({
  trigger,
  items,
  onAction,
  open,
  onOpenChange,
  align = "start",
  className,
}: MenuProps) {
  return (
    <SdkMenu
      {...(open !== undefined ? { open } : null)}
      {...(onOpenChange !== undefined ? { onOpenChange: (next) => onOpenChange(next) } : null)}
      {...(onAction !== undefined ? { onAction: (value) => onAction(value) } : null)}
    >
      <MenuTrigger render={trigger} />
      <MenuContent align={align} sideOffset={6} className={cx("mc-menu-content", className)}>
        {items.map((entry) => {
          if (entry.kind === "separator") {
            return <MenuSeparator key={entry.id} className="mc-menu-separator" />;
          }
          if (entry.kind === "group") {
            return (
              <MenuGroup key={entry.id}>
                <MenuGroupLabel className="mc-menu-group-label">{entry.label}</MenuGroupLabel>
                {entry.items.map(renderMenuAction)}
              </MenuGroup>
            );
          }
          return renderMenuAction(entry);
        })}
      </MenuContent>
    </SdkMenu>
  );
}
