
import { useEffect } from "react";

import Sidebar from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import CommandPalette from "./CommandPalette.jsx";
import ToastHost from "./ToastHost.jsx";

export default function DashboardLayout({ children }) {
  // Move focus to the main content when navigating through the skip link.
  useEffect(() => {
    const main = document.getElementById("main");

    if (!main) return;

    const handleHashChange = () => {
      if (window.location.hash === "#main") {
        main.focus({ preventScroll: true });
      }
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  return (
    <div className="relative min-h-screen">
      {/* Application background */}
      <div
        className="app-backdrop"
        aria-hidden="true"
      />

      <div
        className="app-glow"
        aria-hidden="true"
      />

      {/* Accessibility: Skip navigation */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
      >
        Skip to content
      </a>

      {/* Main application shell */}
      <div className="relative z-10 flex min-h-screen flex-col">
        <Topbar />

        <div className="flex min-w-0 flex-1">
          <Sidebar />

          <main
            id="main"
            tabIndex={-1}
            className="min-w-0 flex-1 overflow-x-hidden px-3 py-5 outline-none sm:px-6 sm:py-7 lg:px-8"
          >
            {/* Page content */}
            <div className="mx-auto min-h-[60vh] w-full max-w-[1500px]">
              {children}
            </div>

            {/* Application footer */}
            <footer className="mx-auto mt-10 max-w-[1500px] border-t border-line pt-4 text-center">
              <p className="text-[11px] font-medium tracking-[0.16em] text-mute">
                VERISIGHT
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-mute">
                AI-assisted digital image forensics and manipulation analysis.
              </p>

              <p className="mt-1 text-[10px] leading-relaxed text-mute/70">
                Forensic findings are analytical indicators and should be
                interpreted in context.
              </p>
            </footer>
          </main>
        </div>
      </div>

      {/* Global application utilities */}
      <CommandPalette />
      <ToastHost />
    </div>
  );
}
