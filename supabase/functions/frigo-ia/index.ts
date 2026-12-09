// Función de IA de Mi Frigo: escáner de fotos/tickets, recetas y menú semanal.
// Usa Google Gemini (plan gratis) si existe el secreto GEMINI_API_KEY.
// (Opcional: ANTHROPIC_API_KEY, de pago, si algún día se prefiere Claude.)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function gemini(key: string, prompt: string, image?: string, mime?: string) {
  const parts: unknown[] = [];
  if (image) parts.push({ inline_data: { mime_type: mime || "image/jpeg", data: image } });
  parts.push({ text: prompt });
  const modelos = [Deno.env.get("FRIGO_GEMINI_MODELO"), "gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest"].filter(Boolean) as string[];
  let last = 0;
  for (const m of modelos) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: 4000, responseMimeType: "application/json" } }),
    });
    last = r.status;
    if (r.ok) {
      const d = await r.json();
      return { text: (d.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("") };
    }
    console.error("Gemini", m, r.status, await r.text());
    if (r.status === 429) return { error: "limite" };
    if (r.status !== 404 && r.status !== 400) break; // 404/400: probar el siguiente modelo
  }
  return { error: last === 429 ? "limite" : "ia" };
}

async function claude(key: string, prompt: string, image?: string, mime?: string) {
  const content: unknown[] = [];
  if (image) content.push({ type: "image", source: { type: "base64", media_type: mime || "image/jpeg", data: image } });
  content.push({ type: "text", text: prompt });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("FRIGO_MODELO") || "claude-haiku-5-5", max_tokens: 3000, messages: [{ role: "user", content }] }),
  });
  if (!r.ok) { console.error("Anthropic", r.status, await r.text()); return { error: r.status === 429 ? "limite" : "ia" }; }
  const d = await r.json();
  return { text: (d.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo" }, 405);

  // Solo usuarios con sesión iniciada (no basta la clave pública de la app)
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (p.role !== "authenticated" || !p.sub || p.is_anonymous) return json({ error: "sesion" }, 401);
  } catch { return json({ error: "sesion" }, 401); }

  const gKey = Deno.env.get("GEMINI_API_KEY");
  const aKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!gKey && !aKey) return json({ error: "sin_clave" });

  let body: { prompt?: string; image?: string; media_type?: string };
  try { body = await req.json(); } catch { return json({ error: "peticion" }, 400); }
  const prompt = String(body.prompt || "").slice(0, 8000);
  if (!prompt) return json({ error: "peticion" }, 400);
  if (body.image && body.image.length > 6_000_000) return json({ error: "imagen_grande" }, 400);

  const out = gKey ? await gemini(gKey, prompt, body.image, body.media_type) : await claude(aKey!, prompt, body.image, body.media_type);
  return json(out);
});
