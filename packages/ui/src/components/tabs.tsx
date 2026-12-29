import { Tabs as SdkTabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export interface TabItem {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
  readonly content?: ReactNode;
}

export interface TabsProps {
  readonly items: ReadonlyArray<TabItem>;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string, reason?: string) => void;
  readonly ariaLabel: string;
  readonly variant?: "pill" | "underline";
  readonly className?: string;
}

const TAB_LIST_VARIANTS = {
  pill: "inline-flex items-center gap-1",
  underline: "inline-flex items-center gap-4 border-b border-border-subtle",
} as const;

const TAB_ITEM_VARIANTS = {
  pill: "rounded-md px-3 hover:not-data-disabled:not-data-selected:bg-control data-selected:bg-control-hover",
  underline:
    "-mb-px rounded-none border-b-2 border-transparent px-1 data-selected:border-primary data-selected:bg-transparent",
} as const;

export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  ariaLabel,
  variant = "pill",
  className,
}: TabsProps) {
  const hasPanels = items.some((item) => item.content !== undefined);

  return (
    <SdkTabs
      {...(value !== undefined ? { value } : null)}
      {...(defaultValue !== undefined ? { defaultValue } : null)}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next, details) => {
              if (next !== null) {
                onValueChange(next, details.reason);
              }
            },
          }
        : null)}
      className={cx("flex flex-col gap-3", className)}
    >
      <TabsList aria-label={ariaLabel} className={TAB_LIST_VARIANTS[variant]}>
        {items.map((item) => (
          <TabsTab
            key={item.value}
            value={item.value}
            disabled={item.disabled ?? false}
            className={cx(
              "inline-flex h-tab cursor-pointer items-center gap-2 border-0 bg-transparent font-sans text-md font-medium text-secondary transition-colors duration-100 hover:not-data-disabled:not-data-selected:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-disabled:cursor-not-allowed data-disabled:opacity-40 data-selected:text-ink motion-reduce:transition-none",
              TAB_ITEM_VARIANTS[variant],
            )}
          >
            {item.label}
          </TabsTab>
        ))}
      </TabsList>
      {hasPanels
        ? items.map((item) => (
            <TabsPanel
              key={item.value}
              value={item.value}
              className="text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {item.content}
            </TabsPanel>
          ))
        : null}
    </SdkTabs>
  );
}
