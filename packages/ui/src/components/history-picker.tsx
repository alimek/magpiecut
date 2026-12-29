import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { cx } from "../internal/cx.ts";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "../icons.tsx";
import { Button } from "./button.tsx";
import { TextField } from "./text-field.tsx";

interface Entry {
  readonly value: number;
  readonly title: string;
  readonly description: string;
  readonly time: string;
  readonly detail: string;
}

interface Props {
  readonly keepVisible: RefObject<HTMLElement | null>;
  readonly entries: ReadonlyArray<Entry>;
  readonly value: number;
  readonly label: string;
  readonly title: string;
  readonly search: string;
  readonly empty: string;
  readonly onSelect: (value: number) => void;
}

export function HistoryPicker({
  keepVisible,
  entries,
  value,
  label,
  title,
  search,
  empty,
  onSelect,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const [height, setHeight] = useState("max-h-48");
  // The number of tracks and the draft's height both affect the space below the trigger.
  useLayoutEffect(() => {
    const field = keepVisible.current;
    const button = trigger.current;
    if (!open || !button || !field) {
      return;
    }
    const measure = () => {
      const room = field.getBoundingClientRect().top - button.getBoundingClientRect().bottom - 24;
      setHeight(
        room >= 384
          ? "max-h-96"
          : room >= 320
            ? "max-h-80"
            : room >= 256
              ? "max-h-64"
              : room >= 192
                ? "max-h-48"
                : room >= 144
                  ? "max-h-36"
                  : "max-h-24",
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [open, keepVisible]);
  const term = query.trim().toLowerCase();
  const matches = term
    ? entries.filter((item) =>
        [item.title, item.description, item.time, item.detail].some((text) =>
          text.toLowerCase().includes(term),
        ),
      )
    : entries;
  const choose = (next: number | null) => {
    setOpen(false);
    if (next !== null && next !== value) {
      onSelect(next);
    }
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery("");
      }}
    >
      <PopoverTrigger
        ref={trigger}
        render={
          <Button size="sm" variant="secondary" trailingIcon={<ChevronDownIcon size={13} />}>
            {label}
          </Button>
        }
      />
      <PopoverContent
        align="end"
        sideOffset={6}
        finalFocus="trigger"
        className={cx(
          "z-50 m-0 flex w-90 flex-col gap-2 rounded-lg border border-border bg-elevated p-1 text-ink shadow-lg",
          height,
        )}
      >
        <PopoverTitle className="sr-only">{title}</PopoverTitle>
        {entries.length > 10 && (
          <TextField
            type="search"
            ariaLabel={search}
            placeholder={search}
            leadingIcon={<SearchIcon size={14} />}
            value={query}
            onValueChange={setQuery}
          />
        )}
        {matches.length ? (
          <Listbox
            aria-label={title}
            activation="manual"
            value={value}
            deselectable
            onValueChange={choose}
            className="min-h-0 overflow-y-auto"
          >
            {matches.map((item) => (
              <ListboxItem
                key={item.value}
                value={item.value}
                className="flex cursor-pointer items-start gap-2 rounded-md p-2 hover:bg-control-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus data-selected:bg-control"
              >
                <span className="mt-0.5 w-4 shrink-0">
                  {value === item.value && <CheckIcon size={15} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-xs text-secondary">
                    <span className="text-md font-medium text-ink">{item.title}</span>
                    <span className="ml-auto font-mono">{item.detail}</span>
                  </span>
                  <span className="truncate text-sm text-secondary" title={item.description}>
                    {item.description}
                  </span>
                  <span className="text-xs text-muted">{item.time}</span>
                </span>
              </ListboxItem>
            ))}
          </Listbox>
        ) : (
          <p role="status" className="m-2 text-sm text-secondary">
            {empty}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
