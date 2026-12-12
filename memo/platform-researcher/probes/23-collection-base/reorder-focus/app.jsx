// #319: does the focused item keep DOM focus when React 19.3.1 reorders a keyed list?
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
function List() {
  const [items, setItems] = useState(["A", "B", "C", "D", "E"]);
  window.__move = (from, to) => flushSync(() => setItems((xs) => { const ys = xs.slice(); const [x] = ys.splice(from, 1); ys.splice(to, 0, x); return ys; }));
  return <ul>{items.map((x) => <li key={x}><button id={x}>{x}</button></li>)}</ul>;
}
createRoot(document.getElementById("root")).render(<List />);
