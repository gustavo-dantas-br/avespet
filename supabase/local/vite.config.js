import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import baseConfig from "../../vite.config.js";

const frontendOrigins = new Set(["http://127.0.0.1:5174", "http://localhost:5174"]);
const backend = "http://127.0.0.1:54321";

export default defineConfig(mergeConfig(baseConfig, {
  envDir: fileURLToPath(new URL("../../.avespet-local/", import.meta.url)),
  define: {
    "import.meta.env.VITE_SUPABASE_URL": "window.location.origin",
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    proxy: {
      "^/(auth|rest|storage|functions|realtime)/v1(?:/|$)": {
        target: backend,
        ws: true,
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyReq", (request, incoming) => {
            if (frontendOrigins.has(incoming.headers.origin)) request.removeHeader("origin");
          });
        },
      },
    },
  },
}));
