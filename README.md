# REGALIO

Regalio es una plataforma web abierta y mobile-first para organizar amigos invisibles con familia y amigos. No requiere que los participantes creen una cuenta.

## Cómo funciona

1. El organizador crea un sorteo con nombre, fecha, presupuesto y participantes.
2. Regalio genera un enlace y un código corto para el grupo.
3. Cada participante elige su nombre, introduce su código personal de cinco caracteres y crea un PIN privado.
4. Cada participante añade sus gustos, ideas de regalo, tallas y cosas que prefiere no recibir.
5. El grupo puede consultar las listas de deseos de los demás.
6. Cuando todos han activado su perfil, el organizador puede realizar el sorteo.
7. Cada persona descubre su asignación desde su propio dispositivo.

El organizador puede gestionar únicamente el sorteo que creó. No puede consultar las asignaciones.

## Privacidad y seguridad

- Las asignaciones se cifran con ECDH P-256, HKDF-SHA256 y AES-GCM.
- La base de datos almacena sobres cifrados; no existe una columna `receiver_id` en texto plano.
- El PIN nunca se envía al servidor.
- El código personal se guarda como hash y se invalida al activar el perfil.
- Cada sorteo tiene una clave privada de organizador independiente. Se muestra una sola vez al crearlo.
- La sesión de cada organizador queda limitada al identificador de su sorteo.
- Las tablas tienen RLS activado y forzado. El acceso a datos se realiza desde Edge Functions del servidor; no se conceden permisos directos a los roles públicos `anon` y `authenticated`.
- La clave `service_role` permanece exclusivamente en el entorno de servidor y nunca forma parte del frontend.

## Estructura de datos

| Tabla | Uso |
| --- | --- |
| `draws` | Sorteos, código de grupo, fecha, presupuesto y hash de la clave privada del organizador. |
| `participants` | Participantes, teléfono, estado de activación y hash del código personal. |
| `assignments` | Sobres cifrados por participante. |
| `wishlists` | Gustos, ideas, tallas y cosas que no se quieren recibir. |
| `sessions` | Sesiones opacas almacenadas como hash. |
| `login_attempts` | Protección frente a intentos repetidos. |
| `elf_catches` | Puntos de elfos (función secundaria). |

## Supabase

Proyecto independiente de Regalio. La API utiliza estos secretos de servidor:

- `REGALIO_MASTER_ADMIN_KEY`: secreto reservado para el acceso maestro de métricas agregadas.
- `REGALIO_AUTH_SALT`: salt privado para hashes y sesiones.
- `ALLOWED_ORIGIN`: origen web permitido; por defecto, `https://regaliio.github.io`.
- `GEMINI_API_KEY`: opcional; las sugerencias de regalo disponen de alternativa local.

Las migraciones se encuentran en `supabase/migrations/`. Se aplican en orden cronológico. No se debe ejecutar de nuevo una migración ya aplicada en el proyecto.

Las Edge Functions están en `supabase/functions/`:

- `regalio-api`: operaciones de grupos, participantes, listas, sorteo y administración.
- `gift-ideas`: sugerencias de regalo opcionales.

## GitHub Pages

El workflow `.github/workflows/deploy.yml` instala dependencias, ejecuta las pruebas de seguridad, compila la aplicación y publica `dist/` en GitHub Pages al actualizar `main`.

La URL y la clave pública `anon` de Supabase se inyectan durante la compilación. La clave pública no concede acceso directo a las tablas.

## Desarrollo y pruebas

```bash
npm ci
npm test
npm run dev
npm run build
```

- `npm run test:draw`: pruebas de sorteos y cifrado E2EE.
- `npm run test:security`: comprobaciones de aislamiento administrativo y códigos personales.
