import { Route, Routes } from "react-router-dom";
import { MainLayout } from "@/layout/MainLayout";
import { OverviewPage } from "@/pages/OverviewPage";
import { BenchmarkAnalyticsPage } from "@/pages/BenchmarkAnalyticsPage";
import { ModeComparisonPage } from "@/pages/ModeComparisonPage";
import { ExecutionExplorerPage } from "@/pages/ExecutionExplorerPage";
import { EscalationAnalysisPage } from "@/pages/EscalationAnalysisPage";
import { CostAnalysisPage } from "@/pages/CostAnalysisPage";
import { ExperimentHistoryPage } from "@/pages/ExperimentHistoryPage";
import { ArchitecturePage } from "@/pages/ArchitecturePage";

export default function App() {
  return (
    <MainLayout>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/benchmark-analytics" element={<BenchmarkAnalyticsPage />} />
        <Route path="/mode-comparison" element={<ModeComparisonPage />} />
        <Route path="/execution-explorer" element={<ExecutionExplorerPage />} />
        <Route path="/escalation-analysis" element={<EscalationAnalysisPage />} />
        <Route path="/cost-analysis" element={<CostAnalysisPage />} />
        <Route path="/experiment-history" element={<ExperimentHistoryPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
      </Routes>
    </MainLayout>
  );
}
