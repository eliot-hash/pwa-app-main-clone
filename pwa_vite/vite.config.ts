import { defineConfig } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import react from "@vitejs/plugin-react";
import preload from "vite-plugin-preload";
import tailwindcss from "@tailwindcss/vite";

import { getPWAData } from "./src/helpers/getPWAData";
import { isIconAccessible } from "./src/helpers/isIconAccessible";

import viteCompression from "vite-plugin-compression";
import { createHtmlPlugin } from "vite-plugin-html";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig(async () => {
  const pwaIcon = getPWAData("iconUrl");

  const iconExists = await isIconAccessible(pwaIcon);
  const finalIcon = iconExists ? (pwaIcon as string) : "/placeholder.webp";

  const pwaName = getPWAData("name");
  const pwaDescription = getPWAData("description");

  const settings = {
    url: "https://domain.com",
    lang: getPWAData("lang") || "en",

    title: pwaName || "Default Title",
    description: pwaDescription || "Default Description",

    themeColor: "#1a1a1a",
    backgroundColor: "#000000",

    icon: finalIcon,
    screenshot: "/screenshot.webp",
    screenshotMobile: "/screenshot-mobile.webp",
  };

  return {
    base: "./",

    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },

    build: {
      target: "esnext",
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes("node_modules")) {
              if (id.includes("firebase")) return "vendor-firebase";
              if (id.includes("smartlook")) return "vendor-smartlook";
              if (id.includes("react") || id.includes("react-router")) return "vendor-core";

              return "vendor-utils";
            }
          },
        },
      },
    },

    plugins: [
      tailwindcss(),
      react(),
      preload(),

      viteCompression({ algorithm: "gzip", ext: ".gz" }),
      viteCompression({ algorithm: "brotliCompress", ext: ".br" }),

      createHtmlPlugin({
        inject: {
          data: {
            url: settings.url,
            lang: settings.lang,

            title: settings.title,
            description: settings.description,

            favicon: settings.icon,
            ogImage: settings.icon,
            themeColor: settings.themeColor,

            appleIcon: `<link rel="apple-touch-icon" href="${settings.icon}">`,
          },
        },
      }),

      VitePWA({
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        registerType: "autoUpdate",
        injectRegister: null,
        includeAssets: ["app_icon.webp", "screenshot.webp", "robots.txt"],
        scope: "/",

        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",

        devOptions: {
          enabled: true,
          type: "module",
        },

        injectManifest: {
          swSrc: "src/sw.ts",
          swDest: "dist/sw.js",
          globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"],
        },

        manifest: {
          name: settings.title,
          short_name: settings.title,
          description: settings.description,

          start_url: "/",
          display: "standalone",
          orientation: "portrait",

          theme_color: settings.themeColor,
          background_color: settings.backgroundColor,

          icons: [
            {
              src: settings.icon,
              type: "image/webp",
              sizes: "512x512",
              purpose: "any",
            },

            {
              src: settings.icon,
              type: "image/webp",
              sizes: "512x512",
              purpose: "maskable",
            },
          ],

          protocol_handlers: [
            {
              protocol: "web+myapp",
              url: "/?data=%s",
            },
          ],
        },
      }),
    ],
  };
});
