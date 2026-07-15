import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";

const MapExperience = lazy(() => import("./MapExperience"));
const AdminPanel = lazy(() => import("./admin/AdminPanel"));

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element not found");
}

const pathname = window.location.pathname;
const content = pathname === "/admin" || pathname.startsWith("/admin/")
  ? <AdminPanel />
  : <MapExperience />;

createRoot(root).render(
  <StrictMode>
    <Suspense fallback={null}>{content}</Suspense>
  </StrictMode>,
);
