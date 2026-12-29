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
      className="flex w-full cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent px-2 py-1.5 text-left font-sans text-md text-ink outline-none hover:not-data-disabled:bg-control-hover data-disabled:cursor-not-allowed data-disabled:opacity-40 data-highlighted:bg-control-hover data-danger:text-danger"
    >
      {item.icon}
      <span>{item.label}</span>
      {item.shortcut ? (
        <span className="ml-auto font-mono text-xs text-muted">{item.shortcut}</span>
      ) : null}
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
      <MenuContent
        align={align}
        sideOffset={6}
        className={cx(
          "z-50 m-0 min-w-menu rounded-lg border border-border bg-elevated p-1 text-ink shadow-md outline-none",
          className,
        )}
      >
        {items.map((entry) => {
          if (entry.kind === "separator") {
            return <MenuSeparator key={entry.id} className="mx-2 my-1 h-px bg-border-subtle" />;
          }
          if (entry.kind === "group") {
            return (
              <MenuGroup key={entry.id}>
                <MenuGroupLabel className="px-2 py-1 text-xs font-medium text-muted">
                  {entry.label}
                </MenuGroupLabel>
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
