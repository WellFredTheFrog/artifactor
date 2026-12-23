import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [react()], build: { target: "es2022", chunkSizeWarningLimit: 900 }, server: { proxy: { "/api": { target: "http://localhost:4400", ws: true }, "/shot": "http://localhost:4400", "/craft": "http://localhost:4400" } } });
