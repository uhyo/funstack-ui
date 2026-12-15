import { hydrateRoot } from "react-dom/client";
import { App } from "./app.jsx";
window.__errors = [];
hydrateRoot(document.getElementById("app"), <App />, {
  onRecoverableError: (e) => window.__errors.push(String(e.message).slice(0, 160)),
});
