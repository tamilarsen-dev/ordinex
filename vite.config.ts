import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/web",
      filename: "sw.ts",
      injectRegister: "auto",
      registerType: "autoUpdate",
      manifest: {
        name: "ORDINEX",
        short_name: "ORDINEX",
        description: "Habits, evening check-ins and reminders.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#F7FAF8",
        theme_color: "#F7FAF8",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // Icons and the manifest are added by the plugin itself (includeManifestIcons).
      injectManifest: { globPatterns: ["**/*.{js,css,html,woff2}"] },
    }),
  ],
});
