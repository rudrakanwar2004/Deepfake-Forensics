
import { useEffect } from "react";

import Sidebar from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import CommandPalette from "./CommandPalette.jsx";
import ToastHost from "./ToastHost.jsx";

export default function DashboardLayout({ children }) {
  // Preserve keyboard skip-navigation functionality.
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
    <div className="relative min-h-screen overflow-x-hidden">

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

        {/* Existing topbar */}
        <Topbar />

        {/* Sidebar and page content */}
        <div className="flex min-w-0 flex-1 items-start gap-4 px-3 pb-5 pt-3 sm:gap-5 sm:px-5 sm:pt-4 lg:gap-6 lg:px-7 xl:px-8">

          {/* Floating sidebar */}
          <Sidebar />

          {/* Main page */}
          <main
            id="main"
            tabIndex={-1}
            className="min-w-0 flex-1 overflow-x-hidden px-0 py-2 outline-none sm:py-3"
          >
            {/* Page content */}
            <div className="mx-auto min-h-[60vh] w-full max-w-[1600px]">
              {children}
            </div>

            {/* Application footer */}
            <footer className="mx-auto mt-12 max-w-[1600px] border-t border-white/10 pt-5 text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-slate-400">
                VERISIGHT
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                AI-assisted digital image forensics and manipulation analysis.
              </p>

              <p className="mt-1 text-[10px] leading-relaxed text-slate-600">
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
