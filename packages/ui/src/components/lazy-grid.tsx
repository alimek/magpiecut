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

/**
 * A list or grid of any length that only draws the rows near the window. Works inside any
 * scrolling element. The next row is always there, so Tab and VoiceOver reach every item in order.
 */
export function LazyGrid<Item extends { readonly id: string }>({
  items,
  children,
  ariaLabel,
  className,
}: LazyGridProps<Item>) {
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
  const rows = Math.ceil(items.length / columns);
  const focused = focusedId === null ? -1 : items.findIndex(({ id }) => id === focusedId);
  return (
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
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusedId(null);
        }
      }}
    >
      {itemsToDraw(items.length, columns, firstRow, lastRow, focused).map((index) => {
        const item = items[index];
        return item ? (
          <li
            key={item.id}
            aria-posinset={index + 1}
            aria-setsize={items.length}
            className="min-w-0"
            style={{
              gridColumnStart: (index % columns) + 1,
              gridRowStart: Math.floor(index / columns) + 1,
            }}
            onFocus={() => setFocusedId(item.id)}
          >
            {children(item)}
          </li>
        ) : null;
      })}
    </ul>
  );
}
