import { banner, serve } from "./node.ts";

const s = await serve();
console.log(banner());
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, async () => { if (stopping) process.exit(1); stopping = true; await s.close(); process.exit(0); });
