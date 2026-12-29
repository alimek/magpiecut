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
  readonly onValueChange?: (value: string) => void;
  readonly ariaLabel: string;
  readonly variant?: "pill" | "underline";
  readonly className?: string;
}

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
      {...(value !== undefined ? { value } : {})}
      {...(defaultValue !== undefined ? { defaultValue } : {})}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next) => {
              if (next !== null) {
                onValueChange(next);
              }
            },
          }
        : {})}
      className={cx("mc-tabs", className)}
    >
      <TabsList aria-label={ariaLabel} data-variant={variant} className="mc-tabs-list">
        {items.map((item) => (
          <TabsTab
            key={item.value}
            value={item.value}
            disabled={item.disabled ?? false}
            className="mc-tabs-tab"
          >
            {item.label}
          </TabsTab>
        ))}
      </TabsList>
      {hasPanels
        ? items.map((item) => (
            <TabsPanel key={item.value} value={item.value} className="mc-tabs-panel">
              {item.content}
            </TabsPanel>
          ))
        : null}
    </SdkTabs>
  );
}
