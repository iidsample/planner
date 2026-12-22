import { useState, type ReactNode } from 'react';

/** Renders the first `limit` items and a "Show all" button, so huge lists don't build thousands of DOM nodes. */
export function CappedList<T>({ items, limit = 150, render }: { items: T[]; limit?: number; render: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      {shown.map(render)}
      {!all && items.length > limit && (
        <button className="btn btn-small btn-ghost show-all" onClick={() => setAll(true)}>
          Show all {items.length}
        </button>
      )}
    </>
  );
}
