/// <reference types="vitest/config" />
import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Served behind nginx at /tablet/ (and directly at :8080).
export default defineConfig({
  plugins: [react()],
  base: "/",
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { port: 5174, host: true },
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Keep the runner green if every test file is removed later.
    passWithNoTests: true,
  },
});
