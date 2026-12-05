import { HashRouter, Navigate, Route, Routes } from "react-router";
import Shell from "./app/Shell";
import Start from "./app/Start";
import Dashboard from "./app/Dashboard";
import { ApproveOne } from "./app/Approve";
import Activity from "./app/Activity";
import Competitors from "./app/Competitors";
import CompetitorOne from "./app/CompetitorOne";
import Reviews from "./app/Reviews";
import { PlayList, PlayOne } from "./app/Plays";
import Business from "./app/Business";
import Settings from "./app/Settings";
import Tracking, { MapsOne } from "./app/TrackingPages";

// The mock (src/app): local SEO done for the owner by plays. The earlier mocks are in git history (the Search rethink,
// src/next) and on the branch archive/mock-v1. HashRouter keeps it deployable as static files anywhere.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/start" element={<Start />} />
        <Route element={<Shell />}>
          <Route index element={<Dashboard />} />
          <Route path="approve/:id" element={<ApproveOne />} />
          <Route path="activity/:tab?" element={<Activity />} />
          <Route path="competitors" element={<Competitors />} />
          <Route path="competitors/:id" element={<CompetitorOne />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="tracking/maps/:id" element={<MapsOne />} />
          <Route path="tracking/:tab?" element={<Tracking />} />
          <Route path="plays" element={<PlayList />} />
          <Route path="plays/:id" element={<PlayOne />} />
          <Route path="business" element={<Business />} />
          <Route path="settings/:section?" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </HashRouter>
  );
}
