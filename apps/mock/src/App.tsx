import { HashRouter, Navigate, Route, Routes } from "react-router";
import NextShell from "./next/Shell";
import NextStart from "./next/Start";
import NextInsights from "./next/Insights";
import NextCompetitors from "./next/Competitors";
import NextContent from "./next/Content";
import NextAutopilot from "./next/Autopilot";
import NextConnections from "./next/Connections";

// The Search rethink (src/next) is the mock. The earlier mock (CRM, ads, prospects, the first SEO pages) is kept on
// the branch archive/mock-v1. HashRouter keeps the mock deployable as static files anywhere.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/next/start" element={<NextStart />} />
        <Route path="/next" element={<NextShell />}>
          <Route index element={<NextInsights />} />
          <Route path="competitors/:id?" element={<NextCompetitors />} />
          <Route path="content" element={<NextContent />} />
          <Route path="autopilot" element={<NextAutopilot />} />
          <Route path="connections" element={<NextConnections />} />
        </Route>
        <Route path="*" element={<Navigate replace to="/next" />} />
      </Routes>
    </HashRouter>
  );
}
