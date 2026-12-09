# Mi Frigo 🧊

App web para llevar tu frigo en el móvil y compartirlo con tu casa.

- **Frigo virtual 3D** con los alimentos en sus baldas (se gira con el dedo).
- **Escáner** con foto del frigo, de la compra o del **ticket** del súper (IA).
- **Añadir a mano** con icono y balda automáticos.
- **Recetas fáciles** con lo que tienes, en dos apartados: **Normal** y **Sano**.
- **Menú de la semana** (desayuno, comida y cena), con propuesta automática.
- **Lista de la compra**: «Por comprar» y «Compra hecha», que pasa todo al frigo.
- **Frigos compartidos**: cada persona tiene su cuenta y se une a un frigo con un código. Todo se sincroniza en directo.

## Cómo está hecha

| Parte | Dónde |
|---|---|
| Web (HTML + JS) | `index.html`, `app.js` — publicada en Render como sitio estático |
| Base de datos y cuentas | Supabase (tablas `frigo_*`), ver `supabase/schema.sql` |
| IA | Función de Supabase `frigo-ia` (`supabase/functions/frigo-ia`) |

## Activar la IA (gratis)

La IA usa Google Gemini con su plan gratuito. Funciona cuando existe el secreto
`GEMINI_API_KEY` en Supabase (Edge Functions → Secrets). La clave se crea gratis en
https://aistudio.google.com/apikey. Sin ella, la app funciona igual en modo manual.
