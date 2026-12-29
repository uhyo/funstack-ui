import { Suspense } from "react";
import { Outlet } from "@funstack/router";
import { AppRoot } from "../examples/AppRoot.js";
import { Header } from "./Header.js";
import { Footer } from "./Footer.js";

// AppRoot is an example too: the live examples of every page report their failed actions to it.
export function Layout() {
  return (
    <AppRoot>
      <div className="layout">
        <Header />
        <main className="main">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>
        <Footer />
      </div>
    </AppRoot>
  );
}
