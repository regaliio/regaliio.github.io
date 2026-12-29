# REGALIO (v2 — Conocimiento Cero E2EE)

**REGALIO** es una plataforma web *mobile-first* para organizar el amigo invisible en familia y con amigos con **privacidad criptográfica real**: **ninguna persona —ni el organizador, ni WhatsApp, ni la base de datos— puede consultar a quién regala cada participante**.

---

## Arquitectura Zero-Knowledge (¿Cómo funciona?)

```text
1. El organizador crea el sorteo y comparte UN ÚNICO enlace de grupo (#/g/NAV26)
   por WhatsApp. Nunca recibe códigos ni credenciales individuales.

2. Cada participante pulsa su nombre y crea su propio PIN secreto en su móvil:
   ├── Web Crypto deriva 2 claves independientes con PBKDF2-SHA256 (120.000 iter.):
   │     ├── pinVerifier → se envía al servidor (nunca el PIN en texto plano)
   │     └── wrapKey     → NUNCA sale del móvil; cifra su clave privada (AES-GCM)
   └── Se genera un par ECDH P-256. Solo la clave pública + copia cifrada suben a BD.

3. Cuando todos han activado su clave privada, el organizador pulsa «Realizar sorteo cifrado»:
   ├── La Edge Function ejecuta un derangement CSPRNG estrictamente en memoria.
   ├── Cifra cada asignación ({ id, name }) con la clave pública del regalador
   │   usando un par efímero ECDH P-256 + HKDF-SHA256 + AES-GCM.
   ├── Guarda únicamente el sobre cifrado (NO existe columna receiver_id).
   └── Calcula y publica la huella SHA-256 de integridad (draw_commitment).

4. Al pulsar «Descubrir a quién regalo»:
   └── Solo el móvil titular descifra el sobre con su clave privada local
       y muestra la fecha/hora exacta de primera apertura.
```

---

## Tablas PostgreSQL (`supabase/migrations/001_regalio_schema.sql`)

| Tabla | Propósito |
| --- | --- |
| `draws` | Sorteos independientes, `join_code` público del grupo y `draw_commitment` SHA-256. |
| `participants` | Nombre, teléfono editable, `is_claimed`, `public_key` (ECDH P-256), `encrypted_private_key`, `key_salt`, `key_iv`, `pin_verifier_hash`, fecha de apertura y `elf_points`. |
| `assignments` | Sobres cifrados (`giver_id`, `ephemeral_public_key`, `iv`, `ciphertext`). **Sin `receiver_id`**. Inmutable por trigger. |
| `wishlists` | Lista de deseos en 4 categorías (`gustos`, `ideas`, `tallas`, `no_quiero`). |
| `elf_catches` | Registro único de elfos atrapados por participante. |
| `sessions` | Tokens de sesión opacos almacenados como hash SHA-256 con salt independiente. |
| `login_attempts` | Protección *rate limiting* contra fuerza bruta en PIN y login de administrador. |

---

## Cambios de seguridad aplicados tras la auditoría

- **Eliminación total de códigos individuales y envío de secretos por WhatsApp**: el organizador comparte un solo enlace de grupo y recordatorios sin credenciales.
- **Eliminación total de «Desvelar»** en frontend, backend y base de datos.
- **Cifrado de extremo a extremo (ECDH P-256 + HKDF + AES-GCM)** con ausencia física de `receiver_id` en PostgreSQL.
- **Rate limiting** (`login_attempts`: bloqueo de 15 min tras 8 intentos fallidos en 10 min).
- **CORS restringible** mediante `ALLOWED_ORIGIN` en Supabase Secrets.
- **Separación obligatoria de secretos**: `REGALIO_ADMIN_KEY` y `REGALIO_AUTH_SALT` independientes.
- **Visibilidad de apertura**: cada participante ve la fecha/hora exacta de primera apertura de su sobre.
- **Huella pública de integridad** (`draw_commitment`) en la pestaña **Evento**.

---

## Despliegue en Supabase

1. Ejecuta `supabase/migrations/001_regalio_schema.sql` en **SQL Editor**.
2. *(Opcional)* Ejecuta `supabase/seed.sql` para cargar **Regalio Navidad 2026** (código de grupo `NAV26`, 11 participantes).
3. Configura los secretos en Supabase:
   ```bash
   supabase secrets set REGALIO_ADMIN_KEY="clave-admin-muy-segura"
   supabase secrets set REGALIO_AUTH_SALT="otra-frase-aleatoria-larga"
   supabase secrets set ALLOWED_ORIGIN="https://tu-usuario.github.io"
   supabase secrets set GEMINI_API_KEY="tu-clave-gemini-opcional"
   ```
4. Despliega las Edge Functions:
   ```bash
   supabase functions deploy regalio-api
   supabase functions deploy gift-ideas
   ```

---

## Despliegue en GitHub Pages

1. Añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Settings → Secrets and variables → Actions**.
2. Activa **Settings → Pages → Source: GitHub Actions**.
3. Cada push a `main` ejecuta `.github/workflows/deploy.yml` y publica `dist/`.

---

## Pruebas y desarrollo local

```bash
npm install
npm run dev          # Vista previa local (grupo demo: NAV26, PIN demo: 1234, admin demo: regalio2026)
npm run test:draw    # Verifica 1.000 sorteos, E2EE ECDH P-256, rechazo PIN/clave ajena, tamper GCM y privacidad IA
npm run build        # Genera dist/ para producción
```
