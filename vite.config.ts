import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  esbuild: { drop: ["console", "debugger"], legalComments: "none" },
  base: "./",
  plugins: [react()],
  build: {
    target: "esnext",
    minify: "esbuild",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react-dom")) return "react-dom";
          if (id.includes("node_modules/scheduler")) return "scheduler";
          if (id.includes("node_modules/react")) return "react";
          if (id.includes("node_modules/@firebase") || id.includes("node_modules/firebase")) return "firebase";
        },
      },
    },
  },
});
