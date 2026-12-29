import { createGridFocus, definePrimitive } from "@ui-sdk/core";
import type { GridCell } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";
import { itemsToDraw } from "../rules/lazy-grid.ts";

export interface LazyGridProps<Item> {
  readonly items: ReadonlyArray<Item>;
  /** Draws one item. All of them have to be equally high. */
  readonly children: (item: Item) => ReactNode;
  readonly ariaLabel: string;
  /** Sets the columns and the gap, such as `grid-cols-3 gap-4`. */
  readonly className: string;
}

interface PagedGridProps {
  readonly count: number;
  readonly ariaLabel: string;
  readonly className: string;
  readonly onRangeChange: (first: number, last: number) => void;
  readonly onSelect: (index: number) => void;
  readonly children: (index: number) => ReactNode;
}

interface GridOptions {
  columns: number;
  count: number;
  reveal: (index: number) => void;
}
const gridFocus = definePrimitive({
  name: "paged-grid",
  options: { columns: "number", count: "number", reveal: "callback" },
  state: (_options: GridOptions): { active: GridCell | null } => ({ active: null }),
  api: (context) => {
    const index = ({ row, col }: GridCell) => row * context.options().columns + col;
    return {
      grid: createGridFocus(context, {
        key: "active",
        rows: () => Math.ceil(context.options().count / context.options().columns),
        cols: () => context.options().columns,
        disabled: (cell) => index(cell) >= context.options().count,
        reveal: (cell) => context.options().reveal(index(cell)),
      }),
    };
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({}) }),
    cell: slot<{ value: string; row: number; col: number }>({
      props: { value: "string", row: "number", col: "number" },
      focus: "roving",
      attrs: (state, { api, props }) => ({ tabindex: api.grid.tabIndex(state, props) }),
      on: {
        keydown: (event, { api }) => api.grid.keydown(event),
        pointerdown: (event, { api, props }) =>
          api.grid.focus(props, { reason: "item-press", event }),
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
});
const Grid = createParts(gridFocus, { cell: "button" });

/**
 * A list or grid of any length that only draws the rows near the window. Works inside any
 * scrolling element. The next row is always there, so Tab and VoiceOver reach every item in order.
 */
export function LazyGrid<Item extends { readonly id: string }>(
  props: LazyGridProps<Item>,
): ReactNode;
export function LazyGrid(props: PagedGridProps): ReactNode;
export function LazyGrid<Item extends { readonly id: string }>(
  props: LazyGridProps<Item> | PagedGridProps,
) {
  const { ariaLabel, className } = props;
  const paged = "count" in props;
  const count = paged ? props.count : props.items.length;
  const onRangeChange = paged ? props.onRangeChange : undefined;
  const [active, setActive] = useState(0);
  const gridRef = useRef<HTMLUListElement>(null);
  const [view, setView] = useState({ columns: 1, firstRow: 0, lastRow: 0, rowHeight: 0, gap: 0 });
  const [focusedId, setFocusedId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) {
      return;
    }
    const update = () => {
      const item = grid.firstElementChild?.firstElementChild;
      if (!item) {
        return;
      }
      const style = getComputedStyle(grid);
      const gap = Number.parseFloat(style.rowGap) || 0;
      // Ignore transient 0px implicit columns left over when shrinking to fewer columns.
      const tracks = style.gridTemplateColumns
        .split(" ")
        .filter((track) => Number.parseFloat(track) > 1);
      const columns = Math.max(1, tracks.length);
      const rowHeight = Number.parseFloat(getComputedStyle(item).height);
      if (!(rowHeight > 0)) {
        return;
      }
      const top = grid.getBoundingClientRect().top;
      const firstRow = Math.floor(-top / (rowHeight + gap));
      const lastRow = Math.floor((window.innerHeight - top) / (rowHeight + gap));
      setView((old) =>
        old.columns === columns &&
        old.firstRow === firstRow &&
        old.lastRow === lastRow &&
        old.rowHeight === rowHeight &&
        old.gap === gap
          ? old
          : { columns, firstRow, lastRow, rowHeight, gap },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    // Scrolling doesn't bubble, but on its way down it passes here, whichever element scrolls.
    document.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, []);

  const { columns, firstRow, lastRow, rowHeight, gap } = view;
  const rows = Math.ceil(count / columns);
  const focused = paged
    ? Math.min(active, count - 1)
    : focusedId === null
      ? -1
      : props.items.findIndex(({ id }) => id === focusedId);
  const inView = itemsToDraw(count, columns, firstRow, lastRow, -1);
  const start = inView[0] ?? 0;
  const end = inView.at(-1) ?? start;
  useLayoutEffect(() => onRangeChange?.(start, end), [start, end, onRangeChange]);
  const list = (
    <ul
      ref={gridRef}
      aria-label={ariaLabel}
      className={cx("m-0 grid list-none content-start p-0", className)}
      style={
        rowHeight > 0
          ? {
              gridAutoColumns: 0,
              gridAutoRows: rowHeight,
              height: rows * (rowHeight + gap) - gap,
            }
          : { gridAutoColumns: 0 }
      }
      onBlur={(event) => {
        // On the way to a neighbour the focused item is still needed: it keeps that one drawn.
        if (!paged && !event.currentTarget.contains(event.relatedTarget)) {
          setFocusedId(null);
        }
      }}
    >
      {itemsToDraw(count, columns, firstRow, lastRow, focused).map((index) => {
        const item = paged ? undefined : props.items[index];
        return (
          <li
            key={item?.id ?? index}
            aria-posinset={index + 1}
            aria-setsize={count}
            className="min-w-0"
            style={{
              gridColumnStart: (index % columns) + 1,
              gridRowStart: Math.floor(index / columns) + 1,
            }}
            onFocus={() => (item ? setFocusedId(item.id) : setActive(index))}
          >
            {paged ? (
              <Grid.Cell
                type="button"
                value={String(index)}
                row={Math.floor(index / columns)}
                col={index % columns}
                onClick={() => props.onSelect(index)}
                className="block w-full cursor-pointer rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {props.children(index)}
              </Grid.Cell>
            ) : (
              item && props.children(item)
            )}
          </li>
        );
      })}
    </ul>
  );
  return paged ? (
    <Grid.Root columns={columns} count={count} reveal={setActive}>
      {list}
    </Grid.Root>
  ) : (
    list
  );
}
