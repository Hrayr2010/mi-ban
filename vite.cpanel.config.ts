import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const mapboxToken = env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

  return {
    base: "./",
    plugins: [react()],
    define: {
      "process.env.NEXT_PUBLIC_MAPBOX_TOKEN": JSON.stringify(mapboxToken),
      "process.env.NODE_ENV": JSON.stringify(mode === "production" ? "production" : "development"),
    },
    build: {
      outDir: "cpanel-dist",
      emptyOutDir: true,
    },
  };
});
