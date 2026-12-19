import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { appConfig } from "../../app.config.ts";

// VITE_APP_URL points "Sign in" and every call to action at the web app (the Vercel project for apps/web).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: appConfig.ports.site, strictPort: true },
});
