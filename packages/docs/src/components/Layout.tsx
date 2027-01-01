import { Outlet } from "@funstack/router";
import { AppRoot } from "../examples/AppRoot.js";
import { Header } from "./Header.js";
import { Footer } from "./Footer.js";
import { PageCommit } from "./PageCommit.js";

// AppRoot is an example too: the live examples of every page report their failed actions to it.
//
// No <Suspense> around the page. Router renders again right after hydration, while the page's own
// payload can still be loading, and React then replaces the prerendered page with the fallback: the
// scroll position, and the section that the URL names, are lost. A boundary also moves the page to
// a hidden element at the end of the HTML.
export function Layout() {
  return (
    <AppRoot>
      <div className="layout">
        <Header />
        <main className="main">
          <Outlet />
          <PageCommit />
        </main>
        <Footer />
      </div>
    </AppRoot>
  );
}
