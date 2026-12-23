import http from "node:http";
import type { AddressInfo } from "node:net";

/** Stands in for the Messages API: answers each request with the next reply it was given, streamed in small pieces. */
export type Block = { say: string } | { use: string; input: object };
export interface Script { blocks: Block[]; stop?: string; slow?: number }
export async function model(script: Script[]) {
  const asked: any[] = [], keys: string[] = [];
  const s = http.createServer((q, a) => {
    let raw = "";
    q.on("data", (d) => (raw += d));
    q.on("end", async () => {
      const body = JSON.parse(raw || "{}");
      asked.push(body); keys.push(String(q.headers["x-api-key"] ?? q.headers.authorization?.replace("Bearer ", "")));
      const next = script.shift();
      if (!next) { a.writeHead(401, { "content-type": "application/json" }); return a.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } })); }
      a.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type: string, x: object) => a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`), wait = () => new Promise((r) => setTimeout(r, next.slow ?? 1));
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
      for (const [index, b] of next.blocks.entries()) {
        const text = "say" in b ? b.say : JSON.stringify(b.input), size = Math.max(1, Math.ceil(text.length / 12));
        send("content_block_start", { index, content_block: "say" in b ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${asked.length}_${index}`, name: b.use, input: {} } });
        for (let i = 0; i < text.length; i += size) { send("content_block_delta", { index, delta: "say" in b ? { type: "text_delta", text: text.slice(i, i + size) } : { type: "input_json_delta", partial_json: text.slice(i, i + size) } }); await wait(); }
        send("content_block_stop", { index });
      }
      send("message_delta", { delta: { stop_reason: next.stop ?? (next.blocks.some((b) => "use" in b) ? "tool_use" : "end_turn"), stop_sequence: null }, usage: { output_tokens: 20 } });
      send("message_stop", {});
      a.end();
    });
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => s.once("listening", ok));
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, asked, keys, script, stop: () => { s.closeAllConnections(); s.close(); } };
}
