import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative addresses, so the site works under any path.
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    // Styles and pictures stay files: the content security policy allows nothing inline.
    assetsInlineLimit: 0,
    sourcemap: true,
  },
  server: {
    // `golden-flows serve` in a project gives the data while the viewer is worked on.
    proxy: { "/data": "http://127.0.0.1:4400" },
  },
});
