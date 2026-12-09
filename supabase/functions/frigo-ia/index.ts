// Función de IA de Mi Frigo: escáner de fotos/tickets, recetas y menú semanal.
// Solo funciona si en Supabase hay un secreto llamado ANTHROPIC_API_KEY.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo" }, 405);

  // Solo usuarios con sesión iniciada (no basta la clave pública de la app)
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (p.role !== "authenticated" || !p.sub) return json({ error: "sesion" }, 401);
  } catch { return json({ error: "sesion" }, 401); }

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "sin_clave" });

  let body: { prompt?: string; image?: string; media_type?: string };
  try { body = await req.json(); } catch { return json({ error: "peticion" }, 400); }
  const prompt = String(body.prompt || "").slice(0, 8000);
  if (!prompt) return json({ error: "peticion" }, 400);

  const content: unknown[] = [];
  if (body.image) {
    if (body.image.length > 6_000_000) return json({ error: "imagen_grande" }, 400);
    content.push({ type: "image", source: { type: "base64", media_type: body.media_type || "image/jpeg", data: body.image } });
  }
  content.push({ type: "text", text: prompt });

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("FRIGO_MODELO") || "claude-haiku-5-5",
      max_tokens: 3000,
      messages: [{ role: "user", content }],
    }),
  });
  if (!r.ok) {
    console.error("Anthropic", r.status, await r.text());
    return json({ error: r.status === 429 ? "limite" : "ia" }, 502);
  }
  const data = await r.json();
  const text = (data.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  return json({ text });
});
