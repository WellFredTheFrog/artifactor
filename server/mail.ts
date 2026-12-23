import { MAIL_FROM } from "./config.ts";

/** Mail over HTTP, for hosts without SMTP. The body is what Resend accepts, and several others copy: {from, to, subject, text}. */
export function httpMail(env: Record<string, string | undefined>): ((to: string, subject: string, text: string) => Promise<void>) | null {
  const key = env.RESEND_API_KEY ?? env.MAIL_API_KEY, url = env.MAIL_API_URL ?? (env.RESEND_API_KEY ? "https://api.resend.com/emails" : "");
  if (!key || !url) return null;
  return async (to, subject, text) => {
    const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ from: MAIL_FROM, to, subject, text }), signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`The mail service answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  };
}
