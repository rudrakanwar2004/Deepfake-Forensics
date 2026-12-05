import { AppProvider, useApp } from "./context/AppContext.jsx";
import DashboardLayout from "./components/layout/DashboardLayout.jsx";

import Overview from "./pages/Overview.jsx";
import NewAnalysis from "./pages/NewAnalysis.jsx";
import AnalysisHistory from "./pages/AnalysisHistory.jsx";
import ForensicFindings from "./pages/ForensicFindings.jsx";
import ContextVerification from "./pages/ContextVerification.jsx";
import Settings from "./pages/Settings.jsx";

const PAGES = {
  overview: Overview,
  new: NewAnalysis,
  history: AnalysisHistory,
  findings: ForensicFindings,
  context: ContextVerification,
  settings: Settings,
};

function Shell() {
  const { route } = useApp();
  const Page = PAGES[route.path] || Overview;

  return (
    <DashboardLayout>
      <Page key={route.path} />
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}