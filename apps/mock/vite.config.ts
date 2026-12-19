import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { appConfig } from "../../app.config.ts";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Its own port (app.config.ts): the app and the site are the product, and must not be displaced by the mock.
  server: { port: appConfig.ports.mock, strictPort: true },
});
