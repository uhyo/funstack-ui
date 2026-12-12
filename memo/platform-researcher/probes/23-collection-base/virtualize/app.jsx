// #319 virtualization probe app (bundled by run.mjs with esbuild, React 19.3.1 production).
// ?mode=plain | cv | window ; ?n=10000
import { memo, useState, useLayoutEffect, useRef, startTransition } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

const params = new URLSearchParams(location.search);
const mode = params.get("mode");
const N = Number(params.get("n") || 10000);
const ROW = 32;
const rows = Array.from({ length: N }, (_, i) => ({ id: i, name: `Row ${i}`, email: `user${i}@example.com`, amount: (i * 37) % 1000 }));

const Row = memo(function Row({ row, selected, index, style }) {
  return (
    <div role="row" aria-rowindex={index + 2} aria-selected={selected} className="row" style={style} tabIndex={-1} data-id={row.id}>
      <div role="gridcell">{row.name}</div>
      <div role="gridcell">{row.email}</div>
      <div role="gridcell">{row.amount}</div>
    </div>
  );
});

function Grid() {
  const [selected, setSelected] = useState(-1);
  const [scrollTop, setScrollTop] = useState(0);
  window.__select = (i) => flushSync(() => setSelected(i));
  const ref = useRef(null);
  let body;
  if (mode === "window") {
    const start = Math.max(0, Math.floor(scrollTop / ROW) - 5);
    const end = Math.min(N, Math.ceil((scrollTop + 400) / ROW) + 5);
    const items = [];
    for (let i = start; i < end; i++) items.push(<Row key={i} row={rows[i]} index={i} selected={i === selected} style={{ position: "absolute", top: i * ROW, left: 0, right: 0 }} />);
    body = <div role="rowgroup" style={{ position: "relative", height: N * ROW }}>{items}</div>;
  } else {
    body = <div role="rowgroup">{rows.map((r, i) => <Row key={i} row={r} index={i} selected={i === selected} />)}</div>;
  }
  return (
    <div id="grid" role="grid" aria-label="People" aria-rowcount={N + 1} ref={ref} className={mode}
      onScroll={mode === "window" ? (e) => flushSync(() => setScrollTop(e.currentTarget.scrollTop)) : undefined}>
      <div role="rowgroup"><div role="row" aria-rowindex={1}><div role="columnheader">Name</div><div role="columnheader">Email</div><div role="columnheader">Amount</div></div></div>
      {body}
    </div>
  );
}

const t0 = performance.now();
const root = createRoot(document.getElementById("root"));
flushSync(() => root.render(<Grid />));
const tCommit = performance.now();
requestAnimationFrame(() => requestAnimationFrame(() => {
  window.__mount = { commit: tCommit - t0, painted: performance.now() - t0, nodes: document.getElementsByTagName("*").length };
}));
