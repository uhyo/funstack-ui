import { hydrateRoot } from "react-dom/client";
import { Document2 } from "./app2.js";
const which = document.documentElement.dataset.app as "values" | "browser";
(window as any).__errors = [];
// Record whether #bo was ever in the document without its inline value.
(window as any).__boUnstyled = false;
new MutationObserver(() => {
  const bo = document.getElementById("bo");
  if (bo && bo.style.getPropertyValue("--v") === "") (window as any).__boUnstyled = true;
}).observe(document, { subtree: true, childList: true });
hydrateRoot(document, <Document2 which={which} />, {
  onRecoverableError: (e) => (window as any).__errors.push(String(e)),
});
(window as any).__hydrated = true;
