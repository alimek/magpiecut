import {
  byCell,
  createChange,
  createGridFocus,
  createSelection,
  createVirtualizer,
  definePrimitive,
  selects,
} from "@ui-sdk/core";
import type { GridCell, VirtualItem } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircleIcon, ImageIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { gridCellToIndex, indexToGridCell } from "../rules/selection.ts";
import { MediaThumbnail } from "./media-thumbnail.tsx";

export interface MediaGridItem {
  readonly id: string;
  readonly label: string;
  readonly media?: ReactNode;
  readonly duration?: string;
  readonly badge?: string;
  readonly caption?: string;
  readonly subcaption?: string;
  readonly cloud?: boolean;
  readonly highlighted?: boolean;
  readonly disabled?: boolean;
}

export interface MediaGridProps {
  readonly items: ReadonlyArray<MediaGridItem>;
  readonly selectedIds?: ReadonlyArray<string>;
  readonly defaultSelectedIds?: ReadonlyArray<string>;
  readonly onSelectedIdsChange?: (ids: Array<string>) => void;
  readonly columns?: number;
  readonly rowHeight?: number;
  readonly height?: number | string;
  readonly multiple?: boolean;
  readonly selectable?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly ariaLabel: string;
  readonly className?: string;
}

interface MediaGridPrimitiveOptions {
  value?: Array<string>;
  defaultValue?: Array<string>;
  onValueChange?: (value: Array<string>) => void;
  order: ReadonlyArray<string>;
  disabledSet: ReadonlySet<string>;
  columns: number;
  rowHeight: number;
  multiple: boolean;
}

interface MediaGridPrimitiveState {
  value: Array<string>;
  active: GridCell | null;
  rows: ReadonlyArray<VirtualItem>;
  totalSize: number;
}

const mediaGridPrimitive = definePrimitive({
  name: "media-grid",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    order: "value",
    disabledSet: "value",
    columns: "number",
    rowHeight: "number",
    multiple: "boolean",
  },
  controlled: ["value"],
  state: (options: MediaGridPrimitiveOptions): MediaGridPrimitiveState => ({
    value: options.value ?? options.defaultValue ?? [],
    active: null,
    rows: [],
    totalSize: Math.ceil(options.order.length / Math.max(1, options.columns)) * options.rowHeight,
  }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    const getColumns = () => Math.max(1, context.options().columns);
    const getRowCount = () => Math.ceil(context.options().order.length / getColumns());

    const virtual = createVirtualizer({
      count: () => getRowCount(),
      estimate: () => context.options().rowHeight,
      overscan: 3,
      keep: () => {
        const active = context.store.get().active;
        return active ? [active.row] : [];
      },
    });

    const selection = createSelection(context, {
      key: "value",
      set: (value, details) => change("value", value, details),
      order: () => context.options().order,
      multiple: () => context.options().multiple,
      selectable: (key) => !context.options().disabledSet.has(key),
    });

    const grid = createGridFocus(context, {
      key: "active",
      rows: () => getRowCount(),
      cols: () => getColumns(),
      pageSize: () => 5,
      disabled: (cell) => {
        const opts = context.options();
        const index = gridCellToIndex(cell.row, cell.col, getColumns(), opts.order.length);
        if (index === null) {
          return true;
        }
        const key = opts.order[index];
        return key === undefined || opts.disabledSet.has(key);
      },
      reveal: (cell) => {
        virtual.scrollToIndex(cell.row, { align: "auto" });
      },
      onMove: (cell, details) => {
        const opts = context.options();
        const index = gridCellToIndex(cell.row, cell.col, getColumns(), opts.order.length);
        if (index === null) {
          return;
        }
        const key = opts.order[index];
        if (key === undefined) {
          return;
        }
        if (details.shift && opts.multiple) {
          const fromIndex = details.from
            ? gridCellToIndex(details.from.row, details.from.col, getColumns(), opts.order.length)
            : null;
          const fromKey = fromIndex !== null ? (opts.order[fromIndex] ?? null) : null;
          selection.extend(key, {
            from: fromKey,
            reason: "list-navigation",
            ...(details.event !== undefined ? { event: details.event } : null),
          });
        } else if (!details.shift && details.reason === "list-navigation") {
          selection.setAnchor(key);
        }
      },
    });

    context.onDestroy(
      virtual.subscribe(() => {
        context.store.set({
          rows: virtual.items(),
          totalSize: virtual.size(),
        });
      }),
    );

    const pressItem = (event: MouseEvent, key: string, row: number, col: number) => {
      const opts = context.options();
      if (opts.disabledSet.has(key)) {
        return;
      }
      grid.focus({ row, col }, { reason: "item-press", event, shift: event.shiftKey });
      const details = { reason: "item-press" as const, event };
      if (event.shiftKey && opts.multiple) {
        const active = context.store.get().active;
        const fromIndex = active
          ? gridCellToIndex(active.row, active.col, getColumns(), opts.order.length)
          : null;
        const fromKey = fromIndex !== null ? (opts.order[fromIndex] ?? null) : null;
        selection.extend(key, { ...details, from: fromKey });
      } else if ((event.metaKey || event.ctrlKey) && opts.multiple) {
        selection.toggle(key, details);
      } else {
        selection.choose(key, details);
      }
    };

    const handleKeydown = (event: KeyboardEvent, key: string) => {
      const opts = context.options();
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a" && opts.multiple) {
        event.preventDefault();
        selection.toggleAll({ reason: "list-navigation", event });
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        change("value", [], { reason: "escape-key", event });
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (opts.multiple) {
          selection.toggle(key, { reason: "item-press", event });
        } else {
          selection.choose(key, { reason: "item-press", event });
        }
        return;
      }
      grid.keydown(event);
    };

    return {
      virtual,
      grid,
      selection,
      pressItem,
      handleKeydown,
      refresh: () => virtual.refresh(),
    };
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => state,
      attrs: () => ({
        role: "grid",
        "aria-multiselectable": "true",
      }),
      bind: (el, { api }) => api.virtual.connect(el),
    }),
    cell: slot<{ id: string; row: number; col: number; itemKey: string }>({
      focus: "roving",
      props: { id: "string", row: "number", col: "number", itemKey: "string" },
      selects: selects({ active: byCell }),
      attrs: (state, { props, api }) => ({
        role: "gridcell",
        tabindex: api.grid.tabIndex(state, props),
        "aria-selected": String(state.value.includes(props.itemKey)),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
      }),
      on: {
        click: (event, { api, props }) => api.pressItem(event, props.itemKey, props.row, props.col),
        keydown: (event, { api, props }) => api.handleKeydown(event, props.itemKey),
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
});

const MediaGridParts = createParts(mediaGridPrimitive, {
  root: "div",
  cell: "div",
});

/**
 * A picture that left the page still loads. Without its address it stops, so the pictures on screen
 * don't wait for the ones scrolled past.
 */
const stopPicturesWhenGone = (row: HTMLDivElement) => () =>
  queueMicrotask(() => {
    if (!row.isConnected) {
      for (const picture of row.querySelectorAll("img")) {
        picture.removeAttribute("src");
      }
    }
  });

export function MediaGrid({
  items,
  selectedIds,
  defaultSelectedIds,
  onSelectedIdsChange,
  columns: fixedColumns,
  rowHeight = 166,
  height = 460,
  multiple = true,
  selectable = true,
  loading = false,
  error,
  emptyTitle = "No items to show",
  emptyDescription = "Adjust your filters or add media to get started.",
  ariaLabel,
  className,
}: MediaGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [measuredColumns, setMeasuredColumns] = useState(fixedColumns ?? 4);

  useEffect(() => {
    if (fixedColumns !== undefined) {
      return;
    }
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    const update = (width: number) => {
      const next = Math.max(2, Math.floor((width - 24) / 210));
      setMeasuredColumns(next);
    };
    update(element.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        update(entry.contentRect.width);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fixedColumns]);

  const columns = fixedColumns ?? measuredColumns;
  const order = useMemo(() => items.map((item) => item.id), [items]);
  const disabledSet = useMemo(
    () => new Set(items.filter((item) => item.disabled).map((item) => item.id)),
    [items],
  );
  const rowCount = Math.ceil(items.length / Math.max(1, columns));

  if (loading) {
    return (
      <div
        className={cx(
          "relative overflow-auto rounded-lg border border-border-subtle bg-panel p-3",
          className,
        )}
        style={{ height }}
        aria-busy="true"
        aria-label={ariaLabel}
      >
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns * 2 }, (_, idx) => (
            <MediaThumbnail key={idx} loading caption="" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={cx(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-danger bg-panel px-4 py-8 text-center text-danger-ink",
          className,
        )}
        role="alert"
      >
        <AlertCircleIcon size={20} />
        <p className="m-0 text-base font-medium text-ink">{error}</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        className={cx(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-panel px-4 py-8 text-center text-secondary",
          className,
        )}
        role="status"
      >
        <ImageIcon size={22} />
        <p className="m-0 text-base font-medium text-ink">{emptyTitle}</p>
        <p className="m-0 max-w-md text-sm text-secondary">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={className}>
      <MediaGridParts.Root
        order={order}
        disabledSet={disabledSet}
        columns={columns}
        rowHeight={rowHeight}
        multiple={multiple}
        {...(selectedIds !== undefined ? { value: [...selectedIds] } : null)}
        {...(defaultSelectedIds !== undefined ? { defaultValue: [...defaultSelectedIds] } : null)}
        {...(onSelectedIdsChange !== undefined ? { onValueChange: onSelectedIdsChange } : null)}
        aria-label={ariaLabel}
        aria-rowcount={rowCount}
        aria-colcount={columns}
        className="relative overflow-auto rounded-lg border border-border-subtle bg-panel p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
        style={{ height }}
      >
        {(state) => {
          const selectedSet = new Set(state.value);
          const visibleRows =
            state.rows.length > 0
              ? state.rows
              : Array.from({ length: Math.min(rowCount, 4) }, (_, index) => ({
                  index,
                  key: index,
                  start: index * rowHeight,
                  size: rowHeight,
                  end: (index + 1) * rowHeight,
                  lane: 0,
                }));

          return (
            <div
              className="relative w-full"
              style={{ height: Math.max(state.totalSize, rowCount * rowHeight) }}
            >
              {visibleRows.map((virtualRow) => {
                const startIdx = virtualRow.index * columns;
                const rowItems = items.slice(startIdx, startIdx + columns);
                return (
                  <div
                    key={virtualRow.index}
                    ref={stopPicturesWhenGone}
                    role="row"
                    aria-rowindex={virtualRow.index + 1}
                    className="absolute inset-x-0 top-0 grid gap-3"
                    style={{
                      transform: `translateY(${virtualRow.start}px)`,
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    }}
                  >
                    {rowItems.map((item, offset) => {
                      const flatIndex = startIdx + offset;
                      const cell = indexToGridCell(flatIndex, columns);
                      const isSelected = selectedSet.has(item.id);
                      return (
                        <MediaGridParts.Cell
                          key={item.id}
                          id={`${cell.row}:${cell.col}`}
                          row={cell.row}
                          col={cell.col}
                          itemKey={item.id}
                          aria-label={item.label}
                          className="rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <MediaThumbnail
                            media={item.media}
                            {...(item.duration !== undefined ? { duration: item.duration } : null)}
                            {...(item.badge !== undefined ? { badge: item.badge } : null)}
                            {...(item.caption !== undefined ? { caption: item.caption } : null)}
                            {...(item.subcaption !== undefined
                              ? { subcaption: item.subcaption }
                              : null)}
                            cloud={item.cloud ?? false}
                            selectable={selectable}
                            selected={isSelected}
                            highlighted={item.highlighted ?? false}
                            dimmed={selectable && selectedSet.size > 0 && !isSelected}
                            disabled={item.disabled ?? false}
                          />
                        </MediaGridParts.Cell>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        }}
      </MediaGridParts.Root>
    </div>
  );
}
