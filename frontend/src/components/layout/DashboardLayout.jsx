import Sidebar from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import CommandPalette from "./CommandPalette.jsx";
import ToastHost from "./ToastHost.jsx";

export default function DashboardLayout({ children }) {
  return (
    <div className="relative min-h-screen">
      <div className="app-backdrop" aria-hidden="true" />
      <div className="app-glow" aria-hidden="true" />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">
        Skip to content
      </a>
      <div className="relative z-10 flex min-h-screen flex-col">
        <Topbar />
        <div className="flex min-w-0 flex-1">
          <Sidebar />
          <main id="main" className="min-w-0 flex-1 overflow-x-hidden px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
            <div className="mx-auto w-full max-w-[1500px]">{children}</div>
            <footer className="mx-auto mt-10 max-w-[1500px] border-t border-line pt-4 text-center text-[11px] leading-relaxed text-mute">
              VERITAS Lab is a front-end prototype. All detection results are simulated demonstration data — not forensic evidence.
            </footer>
          </main>
        </div>
      </div>
      <CommandPalette />
      <ToastHost />
    </div>
  );
}
