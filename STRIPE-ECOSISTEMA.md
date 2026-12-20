# Stripe — Guía simple (Ecosistema VIAM)

**Una cuenta Stripe** · **Dos webhooks** · **Cuatro productos lógicos**

---

## ¿Qué página usa qué?

| Página | Qué se paga | `producto` en Stripe | Cómo paga el usuario |
|--------|-------------|----------------------|----------------------|
| **CMS** (`index.html`) | Consultas, libros, servicios | `ecosistema_cms_compra` | Botón Stripe → monto del carrito |
| **Obras Literarias** | Novelas/libros | `ecosistema_cms_compra` | “Comprar” → redirige al CMS y paga ahí |
| **Sincronía NEXUS** | Membresía $400/mes o $3,600/año | `sincronia_nexus` | CMS (solo membresía) o enlace desde `/nexus` |
| **Video Diamante / VIAM** | Premium $300/mes o $3,000/año | `video_diamante_premium` | Botones en `/video_diamante` |
| **ContacNeed** | PRO $300/mes o $3,000/año | `contacneed_pro` | Modal Stripe en contacneed.com |
| **Círculo CMS-Plus** | Plata $499 · Oro $899 · Platino $1,499 · Diamante $2,499 (mensual; anual ×10) | `cms_plus` | `/circulo-cms-plus` en ContacNeed (activa PRO + Nexus + Video Diamante) |

---

## Configuración en Stripe (solo 2 pasos)

> Los checkouts del ecosistema no fijan `payment_method_types`: Stripe mostrará métodos dinámicos según lo habilitado en Dashboard → Payment methods.

### Paso 1 — Un webhook para el CMS (VIAM, NEXUS, Obras, Video Diamante)

**Developers → Webhooks → Add destination**

- **URL:** `https://centromultidisciplinarioags.com/.netlify/functions/payment-webhook`
- **Evento:** `checkout.session.completed`
- Copia `whsec_...` → Netlify (sitio CMS) → `STRIPE_WEBHOOK_SECRET`

*(Ya tienes uno activo como `whimsical-wonder` apuntando al mismo sitio Netlify — está bien.)*

### Paso 2 — Un webhook para ContacNeed

- **URL:** `https://contacneed.com/.netlify/functions/stripe-webhook`
- **Evento:** `checkout.session.completed`
- Copia `whsec_...` → Netlify (sitio ContacNeed) → `STRIPE_WEBHOOK_SECRET`

---

## Variables en Netlify

### Sitio `centromultidisciplinarioags.com`

```
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...        # del webhook payment-webhook
VIDEO_DIAMANTE_OWNER_CODES=CMS-XXXXXX  # propietario Video Diamante (permanente)
SINCRONIA_NEXUS_OWNER_CODES=CMS-XXXXXX # propietario Santuario Nexus (permanente)
# Opcional: un solo código para todo el ecosistema
ECOSISTEMA_OWNER_CODES=CMS-XXXXXX

# Seguridad Fase 1 (mismo valor en Netlify y Railway)
ECOSISTEMA_SESSION_SECRET=genera_una_cadena_larga_aleatoria_64_chars
RAILWAY_INTERNAL_SECRET=la_misma_cadena_que_ECOSISTEMA_SESSION_SECRET

# IA Nexus / Órgano piloto
GROQ_API_KEY=...
GROQ_NEXUS_MODELS=openai/gpt-oss-120b,qwen/qwen3.6-27b,openai/gpt-oss-20b

# Unificación Fase 3 (mismo proyecto Supabase que ContacNeed)
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...   # obligatorio para login en CMS
SUPABASE_SERVICE_ROLE_KEY=eyJ...
ECOSISTEMA_OWNER_CODES=CMS-8INFW3
```

Opcional (precios fijos en catálogo Stripe):

```
STRIPE_PRICE_VIDEO_DIAMANTE_MONTHLY=price_...
STRIPE_PRICE_VIDEO_DIAMANTE_ANNUAL=price_...
STRIPE_PRICE_NEXUS_MONTHLY=price_...
STRIPE_PRICE_NEXUS_ANNUAL=price_...
```

### Dónde conseguir credenciales privadas y dónde pegarlas

| Servicio | Link para obtenerlo | Dónde introducirlo |
|----------|---------------------|--------------------|
| **Stripe secret/restricted key** | https://dashboard.stripe.com/apikeys | Netlify → sitio CMS/ContacNeed → **Site configuration → Environment variables** → `STRIPE_SECRET_KEY` |
| **Stripe webhook secret CMS** | https://dashboard.stripe.com/webhooks → endpoint CMS → **Signing secret** | Netlify CMS → `STRIPE_WEBHOOK_SECRET` |
| **Stripe webhook secret ContacNeed** | https://dashboard.stripe.com/webhooks → endpoint ContacNeed → **Signing secret** | Netlify ContacNeed → `STRIPE_WEBHOOK_SECRET` |
| **Stripe Price IDs** | https://dashboard.stripe.com/products → producto/precio → `price_...` | Netlify CMS/ContacNeed → variables `STRIPE_PRICE_*` correspondientes |
| **Netlify token** | https://app.netlify.com/user/applications#personal-access-tokens | Netlify env o Cursor Cloud env → `NETLIFY_AUTH_TOKEN` |
| **Netlify Site ID** | Netlify → sitio → **Site configuration → General → Site details → Site ID** | Netlify env o Cursor Cloud env → `NETLIFY_SITE_ID_CMS` para CMS; también se aceptan `NETLIFY_SITE_ID` / `SITE_ID` |
| **Supabase URL y anon key** | https://supabase.com/dashboard/project/_/settings/api | Netlify CMS/ContacNeed → `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Supabase service role key** | https://supabase.com/dashboard/project/_/settings/api → Project API keys | Netlify server env únicamente → `SUPABASE_SERVICE_ROLE_KEY` |
| **Cloudinary credentials** | https://console.cloudinary.com/settings/api-keys | Netlify/Railway env → `CLOUDINARY_URL` o `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| **Railway token** | https://railway.com/account/tokens | Cursor Cloud env o Railway variables → `RAILWAY_TOKEN` |
| **Railway project/service variables** | https://railway.com/dashboard | Railway project → servicio → **Variables** |
| **GitHub Actions secrets** | https://github.com/FcoV75/EcosistemaCMSVIAM/settings/secrets/actions | GitHub repo → **Settings → Secrets and variables → Actions** |

Para que este agente pueda auditar paneles privados desde Cursor Cloud, agrega las variables necesarias al entorno de Cursor/Cloud Agent o pásalas como variables de entorno seguras; nunca las pegues en archivos del repo.

### Servicio Railway (`EcosistemaCMSVIAM`)

```
GROQ_API_KEY=...
GEMINI_API_KEY=...
RAILWAY_INTERNAL_SECRET=la_misma_cadena_que_ECOSISTEMA_SESSION_SECRET_en_Netlify
```

*(Si `RAILWAY_INTERNAL_SECRET` no está configurado, Railway sigue aceptando peticiones directas — configúralo en producción.)*

### Descargas de libros (Fase 2)

- Los 6 PDF de libros viven en `netlify/private-libros/` (fuera de la carpeta pública). `/Assets/Docs/<libro>.pdf` redirige a `download-libro` y exige token firmado.
- La cotización `Cotizacion_IAVIAMMusicPublicidad.pdf` sigue pública (`PUBLIC_ALLOWED`).
- Tras pagar (sitio o Payment Link), `/obras?session_id=cs_...` llama a `obra-descarga-sesion` y entrega la obra más el código `CMS-XXXXXX` acotado a lo pagado.
- El código `CMS-XXXXXX` se valida en `verify-comprobante` antes de descargar.
- Muestra gratuita de 5 min en Obras Literarias vía `libro-muestra` (límite por IP); el token `modo: muestra` solo permite vista `inline`.

### Unificación Fase 3A (Supabase entitlements)

1. Ejecuta en Supabase SQL Editor el archivo `supabase/migrations/008_ecosistema_entitlements.sql`.
2. Asegura `SUPABASE_ANON_KEY` en Netlify CMS (además de URL y SERVICE_ROLE).
3. Tras deploy, semilla propietario (una vez):

```bash
curl -X POST https://centromultidisciplinarioags.com/.netlify/functions/ecosistema-seed \
  -H "Authorization: Bearer TU_ECOSISTEMA_SESSION_SECRET" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"CMS-8INFW3\"}"
```

4. Panel unificado: `/mi-ecosistema` (misma cuenta que ContacNeed).

### Unificación Fase 3C (sesión o código)

- **Nexus** `/nexus` → «Entrar al Santuario» con sesión ContacNeed; `/miembro/` acepta Bearer sin código.
- **Video Diamante** — Premium por sesión o `CMS-XXXXXX`; checkout Stripe incluye `userId` en metadata si hay sesión.
- **Descargas libros** — `verify-comprobante` con Bearer; auto-verificación al abrir modal si hay sesión.
- **ContacNeed webhook** — escribe `contacneed_pro` en `ecosistema_entitlements` además de `perfiles.es_pro`.

### Unificación Fase 3D (cierre legacy)

1. Ejecuta en Supabase SQL Editor: `supabase/migrations/009_pro_desde_entitlements.sql` (vista PRO pública + backfill).
2. **ContacNeed PRO** se lee desde `ecosistema_entitlements` (`src/lib/ecosistema-entitlements.ts` + `auth.ts`).
3. **Panel Fundador** CMS: `/panel-fundador` (propietario con plan `propietario` o código `CMS-8INFW3`).
4. **Blobs legacy**: respaldo opcional; desactiva con `ECOSISTEMA_LEGACY_BLOB_FALLBACK=false` en Netlify CMS.
5. El código `CMS-XXXXXX` queda como **comprobante**; la cuenta unificada es la llave principal.
6. **Blobs legacy desactivados** por defecto (`ECOSISTEMA_LEGACY_BLOB_FALLBACK=false`).
7. Ejecuta `010_gamificacion_ecosistema.sql` para ranking, estrellas, referidos y puntos en ContacNeed.

### Sitio `contacneed.com`

```
STRIPE_SECRET_KEY=sk_live_...          # misma cuenta
STRIPE_WEBHOOK_SECRET=whsec_...        # del webhook stripe-webhook (otro whsec)
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
STRIPE_PRICE_MONTHLY=price_...         # o STRIPE_PRICE_CONTACNEED_MONTHLY
STRIPE_PRICE_ANNUAL=price_...
```

---

## Productos en catálogo Stripe (opcional pero ordenado)

Crea **4 productos** con un precio mensual y uno anual cada uno (donde aplique):

1. Ecosistema CMS — Servicios (solo pagos únicos variables)
2. Sincronía NEXUS — $400 / $3,600 MXN
3. Video Diamante Premium — $300 / $3,000 MXN
4. ContacNeed PRO — $300 / $3,000 MXN

Si no creas precios fijos, el código los genera automáticamente al cobrar.

---

## Después del pago

| Producto | Qué hace el sistema |
|----------|---------------------|
| CMS / Obras | Código `CMS-XXXX` para comprobante y descargas |
| Sincronía NEXUS | Código `CMS-XXXX` → área `/miembro` |
| Video Diamante | Código `CMS-XXXX` → Premium en el generador |
| ContacNeed | Activa `es_pro` en Supabase (sin código manual) |

---

## Cuenta actual

- **ID:** `acct_1T1bdSQm8x71IzJI`
- **Webhook CMS:** activo → `payment-webhook`
- **Webhook ContacNeed:** pendiente de crear en Dashboard
