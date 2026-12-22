/** Google-Calendar-style column layout for overlapping blocks in one day. Units: minutes from midnight. */
export interface Span {
  start: number;
  end: number;
}

export interface Placed<T> {
  item: T;
  col: number;
  cols: number;
}

export function layoutColumns<T extends Span>(items: T[], minLength = 20): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const out: Placed<T>[] = [];
  let cluster: { item: T; col: number }[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    for (const c of cluster) out.push({ item: c.item, col: c.col, cols: colEnds.length });
    cluster = [];
    colEnds = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    const end = Math.max(item.end, item.start + minLength);
    if (cluster.length && item.start >= clusterEnd) flush();
    let col = colEnds.findIndex((e) => e <= item.start);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(end);
    } else {
      colEnds[col] = end;
    }
    cluster.push({ item, col });
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return out;
}
