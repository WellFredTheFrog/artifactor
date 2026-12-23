import { defineConfig } from "vitest/config";

// Each file starts its own server on its own port and data folder, so files run side by side.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 40_000, maxWorkers: 4, fileParallelism: true } });
