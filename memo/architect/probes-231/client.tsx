import { hydrateRoot } from "react-dom/client";
import { Document } from "./app.js";
const which = document.documentElement.dataset.app as "raw" | "library";
(window as any).__errors = [];
hydrateRoot(document, <Document which={which} />, {
  onRecoverableError: (e) => (window as any).__errors.push(String(e)),
});
(window as any).__hydrated = true;
