import fs from 'node:fs';
import assert from 'node:assert/strict';

const api = fs.readFileSync(new URL('../supabase/functions/regalio-api/index.ts', import.meta.url), 'utf8');
const schema = fs.readFileSync(new URL('../supabase/migrations/20261230125724_admin_session_scope.sql', import.meta.url), 'utf8');
const panel = fs.readFileSync(new URL('../src/components/AdminPanel.jsx', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const entry = fs.readFileSync(new URL('../src/components/CodeEntry.jsx', import.meta.url), 'utf8');

assert.match(api, /action === 'admin_master_login'/, 'El backend debe conservar el acceso maestro');
assert.match(api, /action === 'admin_metrics'[\s\S]*?getSession\(req, 'master_admin'\)/, 'Las métricas globales deben exigir sesión maestra');
assert.match(api, /action === 'admin_login'[\s\S]*?admin_token_hash/, 'El login organizador debe validar el hash privado del sorteo');
assert.match(api, /createSession\('admin', undefined, drawId\)/, 'La sesión de organizador debe quedar vinculada a un sorteo');
assert.match(api, /const adminSession = await getSession\(req, 'admin'\)/, 'Las acciones de organizador deben exigir sesión de organizador');
assert.ok((api.match(/drawId !== adminSession\.draw_id/g) ?? []).length >= 5, 'Las operaciones de sorteo deben comprobar el draw_id de la sesión');
assert.match(api, /existing\.draw_id !== adminSession\.draw_id/g, 'Las operaciones por participante deben comprobar el sorteo propietario');
assert.match(api, /admin_token_hash: adminTokenHash/, 'La clave privada debe almacenarse únicamente como hash');
assert.doesNotMatch(api, /Deno\.env\.get\('REGALIO_ADMIN_KEY'\)/, 'No debe existir la clave global de administración heredada');
assert.match(api, /await clearFailedAttempts\(createBucket\)/, 'Los límites de creación deben reiniciarse tras una creación correcta');
assert.match(api, /const ttlMs = role === 'participant'[\s\S]*?12 \* 60 \* 60_000/, 'Las sesiones administrativas deben caducar en 12 horas');
assert.match(schema, /role IN \('participant', 'admin', 'master_admin'\)/, 'El esquema debe admitir los roles de sesión');
assert.match(schema, /role = 'master_admin' AND participant_id IS NULL AND draw_id IS NULL/, 'La sesión maestra no debe quedar vinculada a sorteos');
assert.match(panel, /drawId: loginDrawId/, 'El organizador debe identificarse con el sorteo que administra');
assert.match(panel, /createdAdminSecret/, 'El panel debe mostrar la clave privada generada al crear el sorteo');
assert.match(panel, /createdClaimCodes/, 'El organizador debe poder compartir códigos personales');
assert.match(panel, /buildWhatsAppUrl\(person\.phone, message\)/, 'El organizador debe poder enviar códigos individuales por WhatsApp');
assert.match(api, /hashParticipantCode/, 'Los códigos personales deben almacenarse como hash');
assert.match(api, /claim_code_hash: null/, 'El código personal debe invalidarse tras activar el perfil');
assert.match(api, /claimCode/, 'La activación del perfil debe exigir un código personal');
assert.match(entry, /Código personal \(5 caracteres\)/, 'La interfaz debe pedir el código personal al activar el perfil');
assert.match(app, /claimCode,/, 'La aplicación debe enviar el código personal al backend');

console.log('✅ Seguridad administrativa: separación maestro/organizador, aislamiento por sorteo y códigos personales verificados.');
