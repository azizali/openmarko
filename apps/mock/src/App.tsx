import { HashRouter, Navigate, Route, Routes } from "react-router";
import Shell from "./app/Shell";
import Start from "./app/Start";
import Dashboard from "./app/Dashboard";
import { ApproveOne } from "./app/Approve";
import Activity from "./app/Activity";
import Content from "./app/ContentPages";
import CompetitorOne from "./app/CompetitorOne";
import Reviews from "./app/Reviews";
import { PlaybookOne } from "./app/Playbooks";
import Settings from "./app/Settings";
import Tracking, { MapsOne } from "./app/TrackingPages";
import Write from "./app/Write";

// The mock (src/app): local SEO done for the owner by playbooks. The earlier mocks are in git history (the Search rethink,
// src/next) and on the branch archive/mock-v1. HashRouter keeps it deployable as static files anywhere.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/start" element={<Start />} />
        {/* Writing fills the screen: no sidebar beside it. */}
        <Route path="/write/:id?" element={<Write />} />
        <Route element={<Shell />}>
          <Route index element={<Dashboard />} />
          <Route path="approve/:id" element={<ApproveOne />} />
          <Route path="activity/:tab?" element={<Activity />} />
          <Route path="content/:tab?" element={<Content />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="tracking/maps/:id" element={<MapsOne />} />
          <Route path="tracking/competitors/:id" element={<CompetitorOne />} />
          <Route path="tracking/:tab?" element={<Tracking />} />
          {/* Playbooks and the business profile are sections of Settings; a playbook's own page stays here. */}
          <Route path="playbooks" element={<Navigate replace to="/settings/playbooks" />} />
          <Route path="playbooks/:id" element={<PlaybookOne />} />
          <Route path="business" element={<Navigate replace to="/settings/business" />} />
          <Route path="settings/:section?" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </HashRouter>
  );
}
