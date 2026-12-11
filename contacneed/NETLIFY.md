# Despliegue de ContacNeed en Netlify

Este proyecto vive dentro del monorepo `EcosistemaCMSVIAM`. **contacneed.com** debe desplegarse como sitio Netlify separado (o con base directory), sin romper el sitio estático del ecosistema CMS VIAM en la raíz del repo.

## Configuración en Netlify (Build & deploy)

En **Site configuration → Build & deploy → Continuous deployment → Build settings**:

| Campo | Valor |
|-------|-------|
| **Repository** | `FcoV75/EcosistemaCMSVIAM` |
| **Branch** | `main` |
| **Base directory** | `contacneed` |
| **Build command** | `npm run build` |
| **Publish directory** | `dist/client` |
| **Functions directory** | `netlify/functions` |

**Importante (nov 2026):** la carpeta del proyecto se renombró de  
`ContacNeed - Arquitectura Modular Diamante Estabilizada` → `contacneed`  
(sin espacios) porque Netlify fallaba al subir la función SSR `server` (HTTP 500).  
Tras merge, en Netlify UI actualiza el **Base directory** a exactamente `contacneed` y vuelve a desplegar.

Netlify leerá el `netlify.toml` de esta carpeta cuando el **Base directory** esté configurado.

## Dominio

En **Domain management**, conecta:

- `contacneed.com`
- `www.contacneed.com` (redirect a apex si prefieres)

## Variables de entorno (Site configuration → Environment variables)

Copia desde `.env.example` y pega valores reales (nunca en Git):

```
DATABASE_URL=
DIRECT_URL=
SUPABASE_URL=
SUPABASE_ANON_KEY=
STRIPE_SECRET_KEY=
STRIPE_PRICE_MONTHLY=          # price_... ContacNeed PRO mensual
STRIPE_PRICE_ANNUAL=           # price_... ContacNeed PRO anual
# Opcional Círculo CMS-Plus (si faltan, Checkout usa price_data MXN):
# STRIPE_PRICE_CMS_PLUS_PLATA_MONTHLY / _ANNUAL
# STRIPE_PRICE_CMS_PLUS_ORO_MONTHLY / _ANNUAL
# STRIPE_PRICE_CMS_PLUS_PLATINO_MONTHLY / _ANNUAL
# STRIPE_PRICE_CMS_PLUS_DIAMANTE_MONTHLY / _ANNUAL
# CMS_PLUS_CHECKOUT_IMAGE_URL=https://.../Gracias_Pago_CMS.png  # imagen en panel izquierdo de Stripe Checkout
STRIPE_WEBHOOK_SECRET=         # whsec_... del endpoint stripe-webhook (distinto al de VIAM)
GEMINI_API_KEY=
GEMINI_TEXT_MODELS=gemini-3.8-flash,gemini-3.7-flash,gemini-flash-latest,gemini-3.6-flash
GROQ_API_KEY=
GROQ_CHAT_MODELS=openai/gpt-oss-120b,qwen/qwen3.6-27b,openai/gpt-oss-20b
URL=https://contacneed.com
VITE_SITE_URL=https://contacneed.com
VITE_SUPABASE_URL=          # obligatorio: el feed lee publicaciones desde el cliente
VITE_SUPABASE_ANON_KEY=     # obligatorio: sin estas dos el feed no carga
VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=
SUPABASE_SERVICE_ROLE_KEY=     # OBLIGATORIO: guardar posts, perfil, tienda y comentarios
RESEND_API_KEY=                # recomendado: registro, recuperación y códigos CMS al otorgar privilegios
RESEND_FROM=ContacNeed <noreply@contacneed.com>
GOOGLE_MAPS_API_KEY=           # opcional: geocodifica dirección de tienda PRO (si no, usa Nominatim)
VITE_GOOGLE_MAPS_API_KEY=      # opcional, misma key si la usas en el cliente
VIDA_CORTESIAS_SECRET=         # panel /admin → Vida Diaria (mismo valor que CORTESIAS_SECRET en Supabase)
# VIDA_CORTESIAS_URL=          # opcional si la función no es .../functions/v1/cortesias
```

## SQL pendiente (Supabase)

Para likes/comentarios/compartidos/solicitudes/notificaciones en tiempo real, ejecuta en el SQL Editor:

`contacneed/supabase/migrations/011_realtime_social.sql`

Para **Círculo CMS-Plus Membresías** (créditos, círculo de cuidado y PRO desde `cms_plus`), ejecuta:

`contacneed/supabase/migrations/016_cms_plus_membresias.sql`

Para **Mis Favoritos** (corazón en perfiles públicos + pestaña en `/profile?tab=favoritos`), ejecuta:

`contacneed/supabase/migrations/026_favoritos_perfil.sql`

## Correos (registro, recuperación y privilegios)

Con `RESEND_API_KEY`, ContacNeed envía por Resend (mismo remitente unificado):

- Confirmación de cuenta al registrarse
- Recuperación de contraseña (“¿Olvidaste tu contraseña?”)
- Aviso de privilegios + código unificado `CMS-XXXXXX` al otorgar PRO, Nexus, Video Diamante o Curso de Promotores

Supabase **no envía correos a usuarios externos** con el email por defecto. Necesitas **una** de estas opciones:

### Opción A — Resend (recomendada en ContacNeed)

1. Crea cuenta en [resend.com](https://resend.com) y verifica el dominio `contacneed.com` (DNS).
2. En Netlify → Environment variables agrega `RESEND_API_KEY` y `RESEND_FROM` (ej. `ContacNeed <noreply@contacneed.com>`).
3. En Supabase → Authentication → URL Configuration:
   - **Site URL:** `https://contacneed.com`
   - **Redirect URLs**:
     - `https://contacneed.com/auth/confirm`
     - `https://contacneed.com/auth/reset`
     - `https://contacneed.com/auth/callback` *(Google OAuth)*
     - (opcionales local) `http://localhost:3000/auth/confirm`, `/auth/reset`, `/auth/callback`

## Google Sign-In (registro rápido)

1. En [Google Cloud Console](https://console.cloud.google.com/) crea OAuth Client ID (tipo Web) con:
   - Authorized redirect URI: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
2. Supabase → **Authentication → Providers → Google**: pega Client ID y Secret; activa el proveedor.
3. Supabase → **Authentication → URL Configuration**: agrega `https://contacneed.com/auth/callback` a Redirect URLs.
4. Ejecuta en SQL Editor: `supabase/migrations/015_google_onboarding.sql`
5. (Recomendado) Authentication → Providers → **Enable automatic linking** si quieres vincular el mismo correo Google con una cuenta email/contraseña ya existente.

Flujo: el usuario entra con Google → llega a `/auth/callback` → si aún no eligió Observador/Oficio/Profesión/Especialidad, aparece el modal de onboarding (posponible 1–2 veces). Estudiantes sin cédula usan **Oficio** y reciben recordatorio de cédula.

### Opción B — SMTP en Supabase

1. Supabase → Authentication → SMTP → activa Custom SMTP (Resend, SendGrid, etc.).
2. Mismas URLs de redirect que arriba.
3. Sin `RESEND_API_KEY` en Netlify: el registro/recuperación usan el SMTP de Supabase; los correos de privilegios/código CMS **sí requieren** `RESEND_API_KEY`.

## Webhook Stripe

Función Netlify (ESM): `netlify/functions/stripe-webhook.mjs`  
URL pública (no cambies el path en Stripe):

```
https://contacneed.com/.netlify/functions/stripe-webhook
```

Requiere en Netlify ContacNeed: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (`whsec_...` de este endpoint, distinto al de VIAM) y `SUPABASE_SERVICE_ROLE_KEY`.

Eventos recomendados en el endpoint ContacNeed:

- `checkout.session.completed` — activa membresía
- `invoice.paid` / `invoice.payment_succeeded` — renueva solo con pago exitoso
- `invoice.payment_failed` — marca past_due; no extiende vigencia
- `customer.subscription.updated` — respeta `cancel_at_period_end` (acceso hasta fin de periodo pagado)
- `customer.subscription.deleted` — cancela sin dejar PRO sticky; si el periodo pagado sigue vigente, respeta esa fecha

La vigencia la define `ecosistema_entitlements` (`expires_at` / permanente). `perfiles.es_pro` se sincroniza desde ahí; no debe quedar activo sin pago.

## Admin en Supabase

Marca tu usuario como administrador:

```sql
UPDATE perfiles SET is_admin = true WHERE email = 'tu@correo.com';
```

## Deploy manual desde tu PC

```powershell
cd "C:\Users\Gamer\OneDrive\Escritorio\EcosistemaCMSVIAM\contacneed"
npm install
npm run build
npx netlify deploy --prod
```

## Notas

- El sitio raíz del repo (`index.html`, `musica.html`, etc.) sigue siendo el ecosistema CMS VIAM.
- ContacNeed usa TanStack Start + preset Netlify (`app.config.ts`).
- Los archivos con credenciales (`SupaB.txt`, `VITE_CLOUDINARY.txt`) están en `.gitignore` a propósito.
