import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import MapExperience from "./MapExperience";
import "./globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element not found");
}

createRoot(root).render(
  <StrictMode>
    <MapExperience />
  </StrictMode>,
);
