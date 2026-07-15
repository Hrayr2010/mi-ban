import react from "@vitejs/plugin-react";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const mapboxToken = env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

  return {
    base: "/",
    plugins: [
      react(),
      {
        name: "cpanel-local-storage",
        closeBundle() {
          const source = resolve(process.cwd(), "local-data");
          const destination = resolve(process.cwd(), "cpanel-dist", "local-data");
          if (!existsSync(source)) return;
          mkdirSync(destination, { recursive: true });
          cpSync(source, destination, { recursive: true });
        },
      },
    ],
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
