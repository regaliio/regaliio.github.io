// =============================================================================
// Motor local de demostración (localStorage) — Zero-Knowledge E2EE v2
// Replica exactamente el contrato de Supabase Edge Functions:
// - NO guarda receiver_id en texto plano.
// - NO expone códigos individuales al administrador.
// - NO existe la acción admin_desvelar.
// =============================================================================

import {
  buildDerangement,
  countWishlistItems,
  generateId,
  generateJoinCode,
} from './crypto';
import {
  computeDrawCommitment,
  createParticipantE2EEIdentity,
  encryptAssignmentForGiver,
} from './e2ee';

const DB_KEY = 'regalio_local_db_v2';
const DEMO_ADMIN_KEY = 'regalio2026';
const DEMO_SEED_PIN = '1234';

export const DEMO_ADMIN_KEY_HINT = DEMO_ADMIN_KEY;
export const DEMO_JOIN_CODE = 'NAV26';

let initPromise = null;

async function createSeedDatabase() {
  const drawId = generateId();
  const family = [
    {
      name: 'Abuela Carmen',
      phone: '+34600111001',
      gustos: ['infusiones', 'lectura histórica', 'tejer', 'color granate'],
      ideas: [
        { id: generateId(), title: 'Caja de infusiones artesanales', note: 'Sin cafeína si puede ser', price: '18 €', url: '' },
        { id: generateId(), title: 'Novela de época con letra grande', note: '', price: '22 €', url: '' },
      ],
      tallas: { ropa: 'L', calzado: '38', notas: 'Prefiere tejidos de algodón suave' },
      no_quiero: ['colonias fuertes', 'dulces con azúcar'],
      elf_points: 20,
    },
    {
      name: 'Abuelo Paco',
      phone: '+34600111002',
      gustos: ['café', 'historia', 'paseos por el campo', 'queso curado'],
      ideas: [{ id: generateId(), title: 'Cafetera italiana clásica o café en grano', note: '', price: '25 €', url: '' }],
      tallas: { ropa: 'XL', calzado: '42', notas: '' },
      no_quiero: ['corbatas', 'camisetas con mensajes'],
      elf_points: 10,
    },
    {
      name: 'Elena',
      phone: '+34600111003',
      gustos: ['plantas', 'velas de soja', 'viajar', 'yoga', 'cerámica artesanal'],
      ideas: [
        { id: generateId(), title: 'Maceta artesanal de cerámica mate', note: 'Tonos arena o verde salvia', price: '26 €', url: '' },
        { id: generateId(), title: 'Bolsa de algodón para yoga', note: '', price: '28 €', url: '' },
      ],
      tallas: { ropa: 'M', calzado: '39', notas: '' },
      no_quiero: ['velas de vainilla dulce', 'maquillaje'],
      elf_points: 35,
    },
    {
      name: 'Marcos',
      phone: '+34600111004',
      gustos: ['cocinar', 'café de especialidad', 'cine clásico', 'vinilos'],
      ideas: [{ id: generateId(), title: 'Degustación de cafés', note: '', price: '28 €', url: '' }],
      tallas: { ropa: 'L', calzado: '43', notas: '' },
      no_quiero: ['tazas con frases graciosas'],
      elf_points: 15,
    },
    {
      name: 'Lucía',
      phone: '+34600111005',
      gustos: ['lectura', 'acuarelas', 'música indie', 'papelería bonita'],
      ideas: [{ id: generateId(), title: 'Cuaderno de papel grueso para acuarela', note: 'Tamaño A5', price: '20 €', url: '' }],
      tallas: { ropa: 'S', calzado: '37', notas: '' },
      no_quiero: ['figuras decorativas', 'peluches'],
      elf_points: 25,
    },
    {
      name: 'Javier',
      phone: '+34600111006',
      gustos: ['senderismo', 'montaña', 'fotografía', 'cerveza artesana'],
      ideas: [{ id: generateId(), title: 'Botella térmica para rutas', note: 'Verde oscuro o negro', price: '27 €', url: '' }],
      tallas: { ropa: 'L', calzado: '44', notas: '' },
      no_quiero: ['calcetines de vestir'],
      elf_points: 0,
    },
    {
      name: 'Sofía',
      phone: '+34600111007',
      gustos: ['repostería', 'chocolate negro', 'series de misterio', 'decoración'],
      ideas: [{ id: generateId(), title: 'Molde de cerámica para tartas', note: '', price: '25 €', url: '' }],
      tallas: { ropa: 'M', calzado: '38', notas: '' },
      no_quiero: ['licores', 'aromas cítricos'],
      elf_points: 10,
    },
    {
      name: 'Diego',
      phone: '+34600111008',
      gustos: ['juegos de mesa', 'puzzles', 'correr', 'podcast'],
      ideas: [{ id: generateId(), title: 'Juego de mesa rápido para familia', note: 'Estilo Azul', price: '25 €', url: '' }],
      tallas: { ropa: 'M', calzado: '42', notas: '' },
      no_quiero: ['agendas', 'bufandas'],
      elf_points: 30,
    },
    {
      name: 'Paula',
      phone: '+34600111009',
      gustos: ['viajar', 'escapadas rurales', 'vino tinto', 'fotografía analógica'],
      ideas: [{ id: generateId(), title: 'Carrete de 35mm o álbum de fotos', note: '', price: '24 €', url: '' }],
      tallas: { ropa: 'S', calzado: '38', notas: '' },
      no_quiero: ['llaveros'],
      elf_points: 0,
    },
    {
      name: 'Mateo',
      phone: '+34600111010',
      gustos: ['bici', 'música', 'tecnología', 'café'],
      ideas: [{ id: generateId(), title: 'Luz LED recargable para bici', note: '', price: '25 €', url: '' }],
      tallas: { ropa: 'L', calzado: '43', notas: '' },
      no_quiero: ['perfumes'],
      elf_points: 15,
    },
    {
      name: 'Clara',
      phone: '+34600111011',
      gustos: ['naturaleza', 'jardinería', 'lectura', 'gastronomía'],
      ideas: [{ id: generateId(), title: 'Kit de hierbas aromáticas para cocina', note: '', price: '22 €', url: '' }],
      tallas: { ropa: 'M', calzado: '39', notas: '' },
      no_quiero: ['objetos de plástico'],
      elf_points: 5,
    },
  ];

  // Crear identidades E2EE reales con Web Crypto para los 11 miembros de demo
  const participants = [];
  const wishlists = {};
  for (const f of family) {
    const pId = generateId();
    const idn = await createParticipantE2EEIdentity({
      pin: DEMO_SEED_PIN,
      drawId,
      participantId: pId,
    });
    participants.push({
      id: pId,
      draw_id: drawId,
      name: f.name,
      phone: f.phone,
      is_claimed: true,
      claimed_at: new Date().toISOString(),
      public_key: idn.publicKeyJwk,
      encrypted_private_key: idn.encryptedPrivateKey,
      key_salt: idn.keySalt,
      key_iv: idn.keyIv,
      pin_verifier: idn.pinVerifier,
      has_revealed_assignment: false,
      revealed_at: null,
      elf_points: f.elf_points,
      created_at: new Date().toISOString(),
    });
    wishlists[pId] = {
      gustos: f.gustos,
      ideas: f.ideas,
      tallas: f.tallas,
      no_quiero: f.no_quiero,
      updated_at: new Date().toISOString(),
    };
  }

  // Cifrar asignaciones (NO guardamos receiver_id en ningún sitio)
  const byId = new Map(participants.map((p) => [p.id, p]));
  const pairs = buildDerangement(participants.map((p) => p.id));
  const assignments = [];
  for (const pair of pairs) {
    const giver = byId.get(pair.giver_id);
    const receiver = byId.get(pair.receiver_id);
    const env = await encryptAssignmentForGiver(
      { id: receiver.id, name: receiver.name },
      giver.public_key,
    );
    assignments.push({
      id: generateId(),
      draw_id: drawId,
      giver_id: giver.id,
      ...env,
      created_at: new Date().toISOString(),
    });
  }
  const commitment = await computeDrawCommitment(assignments);

  return {
    draws: [
      {
        id: drawId,
        name: 'Regalio Navidad 2026',
        join_code: DEMO_JOIN_CODE,
        event_date: '2027-01-06',
        budget_text: '25 € - 30 €',
        notes: 'Nos vemos el día de Reyes a las 12:00 en casa de los abuelos. Traed el regalo envuelto sin nombre, ¡solo con una pista divertida!',
        is_drawn: true,
        drawn_at: new Date().toISOString(),
        draw_commitment: commitment,
        created_at: new Date().toISOString(),
      },
    ],
    participants,
    assignments,
    wishlists,
    elfCatches: {},
    sessions: {},
  };
}

async function ensureDb() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      // recreate below
    }
  }
  if (!initPromise) {
    initPromise = createSeedDatabase().then((seeded) => {
      localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      return seeded;
    });
  }
  return initPromise;
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function buildParticipantPayload(db, participantId, drawId) {
  const draw = db.draws.find((d) => d.id === drawId);
  if (!draw) throw new Error('El sorteo ya no existe.');

  const drawParticipants = db.participants
    .filter((p) => p.draw_id === drawId)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const me = drawParticipants.find((p) => p.id === participantId);
  if (!me) throw new Error('Participante no encontrado.');

  const emptyWl = {
    gustos: [],
    ideas: [],
    tallas: { ropa: '', calzado: '', notas: '' },
    no_quiero: [],
    updated_at: null,
  };
  const myWishlist = db.wishlists[participantId] || emptyWl;

  const othersWishlists = drawParticipants
    .filter((p) => p.id !== participantId)
    .map((p) => {
      const wl = db.wishlists[p.id] || emptyWl;
      return {
        participantId: p.id,
        name: p.name,
        itemCount: countWishlistItems(wl),
        wishlist: wl,
      };
    });

  const ranking = [...drawParticipants]
    .sort((a, b) => b.elf_points - a.elf_points || a.name.localeCompare(b.name, 'es'))
    .map((p) => ({
      participantId: p.id,
      name: p.name,
      elfPoints: p.elf_points,
      isMe: p.id === participantId,
    }));

  const assignment = {
    hasAssignment: false,
    revealed: Boolean(me.has_revealed_assignment),
    revealedAt: me.revealed_at,
  };

  if (draw.is_drawn) {
    const env = db.assignments.find((a) => a.draw_id === drawId && a.giver_id === participantId);
    if (env) {
      assignment.hasAssignment = true;
      if (me.has_revealed_assignment) {
        assignment.envelope = {
          ephemeral_public_key: env.ephemeral_public_key,
          iv: env.iv,
          ciphertext: env.ciphertext,
        };
      }
    }
  }

  return {
    draw: {
      id: draw.id,
      name: draw.name,
      join_code: draw.join_code,
      event_date: draw.event_date,
      budget_text: draw.budget_text,
      notes: draw.notes,
      is_drawn: draw.is_drawn,
      drawn_at: draw.drawn_at,
      draw_commitment: draw.draw_commitment,
    },
    me: {
      id: me.id,
      name: me.name,
      elfPoints: me.elf_points,
      hasRevealedAssignment: me.has_revealed_assignment,
      revealedAt: me.revealed_at,
    },
    assignment,
    myWishlist,
    othersWishlists,
    ranking,
    caughtElves: db.elfCatches[participantId] || [],
    participantCount: drawParticipants.length,
  };
}

export async function localInvoke(action, body = {}, sessionToken = '') {
  const db = await ensureDb();

  // -------------------- GRUPO & PARTICIPANTE --------------------
  if (action === 'get_group_by_join_code') {
    const joinCode = String(body.joinCode || '').trim().toUpperCase();
    const draw = db.draws.find((d) => d.join_code === joinCode);
    if (!draw) throw new Error('No existe ningún sorteo con ese código de grupo.');
    const participants = db.participants
      .filter((p) => p.draw_id === draw.id)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .map((p) => ({ id: p.id, name: p.name, is_claimed: Boolean(p.is_claimed) }));
    return {
      draw: {
        id: draw.id,
        name: draw.name,
        join_code: draw.join_code,
        event_date: draw.event_date,
        budget_text: draw.budget_text,
        is_drawn: draw.is_drawn,
      },
      participants,
    };
  }

  if (action === 'participant_claim') {
    const p = db.participants.find(
      (item) => item.id === body.participantId && item.draw_id === body.drawId,
    );
    if (!p) throw new Error('Participante no encontrado.');
    if (p.is_claimed) throw new Error('Este perfil ya fue activado con una clave privada.');
    p.is_claimed = true;
    p.claimed_at = new Date().toISOString();
    p.public_key = body.publicKey;
    p.encrypted_private_key = body.encryptedPrivateKey;
    p.key_salt = body.keySalt;
    p.key_iv = body.keyIv;
    p.pin_verifier = body.pinVerifier;
    const token = `local-p-${generateId()}`;
    db.sessions[token] = { role: 'participant', participantId: p.id, drawId: p.draw_id };
    saveDb(db);
    return { sessionToken: token, data: buildParticipantPayload(db, p.id, p.draw_id) };
  }

  if (action === 'participant_get_key_bundle') {
    const p = db.participants.find(
      (item) => item.id === body.participantId && item.draw_id === body.drawId,
    );
    if (!p || !p.is_claimed) throw new Error('Este participante aún no ha creado su clave.');
    return {
      encryptedPrivateKey: p.encrypted_private_key,
      keySalt: p.key_salt,
      keyIv: p.key_iv,
    };
  }

  if (action === 'participant_login_pin') {
    const p = db.participants.find(
      (item) => item.id === body.participantId && item.draw_id === body.drawId,
    );
    if (!p || !p.is_claimed || p.pin_verifier !== body.pinVerifier) {
      throw new Error('PIN incorrecto.');
    }
    const token = `local-p-${generateId()}`;
    db.sessions[token] = { role: 'participant', participantId: p.id, drawId: p.draw_id };
    saveDb(db);
    return { sessionToken: token, data: buildParticipantPayload(db, p.id, p.draw_id) };
  }

  if (action === 'participant_bootstrap') {
    const s = db.sessions[sessionToken];
    if (!s || s.role !== 'participant') throw new Error('Sesión caducada o no válida.');
    return { data: buildParticipantPayload(db, s.participantId, s.drawId) };
  }

  if (action === 'participant_reveal_assignment') {
    const s = db.sessions[sessionToken];
    if (!s || s.role !== 'participant') throw new Error('Sesión no autorizada.');
    const env = db.assignments.find((a) => a.draw_id === s.drawId && a.giver_id === s.participantId);
    if (!env) throw new Error('El sorteo todavía no se ha realizado.');
    const me = db.participants.find((p) => p.id === s.participantId);
    const revealedAt = me.revealed_at || new Date().toISOString();
    me.has_revealed_assignment = true;
    me.revealed_at = revealedAt;
    saveDb(db);
    return {
      assignment: {
        hasAssignment: true,
        revealed: true,
        revealedAt,
        envelope: {
          ephemeral_public_key: env.ephemeral_public_key,
          iv: env.iv,
          ciphertext: env.ciphertext,
        },
      },
    };
  }

  if (action === 'participant_save_wishlist') {
    const s = db.sessions[sessionToken];
    if (!s || s.role !== 'participant') throw new Error('Sesión no autorizada.');
    const raw = body.wishlist || {};
    const saved = {
      gustos: Array.isArray(raw.gustos) ? raw.gustos.map((g) => String(g).trim()).filter(Boolean) : [],
      ideas: Array.isArray(raw.ideas) ? raw.ideas.filter((i) => i && String(i.title || '').trim()) : [],
      tallas: {
        ropa: String(raw.tallas?.ropa || '').trim(),
        calzado: String(raw.tallas?.calzado || '').trim(),
        notas: String(raw.tallas?.notas || '').trim(),
      },
      no_quiero: Array.isArray(raw.no_quiero) ? raw.no_quiero.map((g) => String(g).trim()).filter(Boolean) : [],
      updated_at: new Date().toISOString(),
    };
    db.wishlists[s.participantId] = saved;
    saveDb(db);
    return { myWishlist: saved };
  }

  if (action === 'participant_catch_elf') {
    const s = db.sessions[sessionToken];
    if (!s || s.role !== 'participant') throw new Error('Sesión no autorizada.');
    const elfKey = String(body.elfKey || '');
    const points = Math.min(Math.max(Number(body.points) || 10, 5), 25);
    const caught = db.elfCatches[s.participantId] || [];
    if (caught.includes(elfKey)) return { alreadyCaught: true };
    caught.push(elfKey);
    db.elfCatches[s.participantId] = caught;
    const me = db.participants.find((p) => p.id === s.participantId);
    me.elf_points = (me.elf_points || 0) + points;
    saveDb(db);

    const ranking = db.participants
      .filter((p) => p.draw_id === s.drawId)
      .sort((a, b) => b.elf_points - a.elf_points || a.name.localeCompare(b.name, 'es'))
      .map((p) => ({
        participantId: p.id,
        name: p.name,
        elfPoints: p.elf_points,
        isMe: p.id === s.participantId,
      }));
    return { alreadyCaught: false, awarded: points, elfPoints: me.elf_points, ranking };
  }

  if (action === 'logout') {
    delete db.sessions[sessionToken];
    saveDb(db);
    return { ok: true };
  }

  // -------------------- ADMINISTRADOR (ZERO-KNOWLEDGE) --------------------
  if (action === 'admin_login') {
    if (String(body.adminKey || '') !== DEMO_ADMIN_KEY) {
      throw new Error('Clave de administrador incorrecta.');
    }
    const token = `local-a-${generateId()}`;
    db.sessions[token] = { role: 'admin' };
    saveDb(db);
    return { sessionToken: token };
  }

  const adminSession = db.sessions[sessionToken];
  if (!adminSession || adminSession.role !== 'admin') {
    throw new Error('Acceso de administrador no autorizado.');
  }

  if (action === 'admin_list_draws') {
    const draws = [...db.draws]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((d) => {
        const ps = db.participants.filter((p) => p.draw_id === d.id);
        return {
          ...d,
          participantCount: ps.length,
          claimedCount: ps.filter((p) => p.is_claimed).length,
        };
      });
    return { draws };
  }

  if (action === 'admin_create_draw') {
    const name = String(body.name || '').trim();
    const event_date = String(body.event_date || '').trim();
    if (name.length < 2) throw new Error('Introduce un nombre para el sorteo.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date)) throw new Error('Fecha no válida.');

    let join_code = generateJoinCode(6);
    while (db.draws.some((d) => d.join_code === join_code)) {
      join_code = generateJoinCode(6);
    }

    const drawId = generateId();
    db.draws.unshift({
      id: drawId,
      name,
      join_code,
      event_date,
      budget_text: String(body.budget_text || '').trim(),
      notes: String(body.notes || '').trim(),
      is_drawn: false,
      drawn_at: null,
      draw_commitment: null,
      created_at: new Date().toISOString(),
    });

    const list = Array.isArray(body.participants) ? body.participants : [];
    for (const rawP of list) {
      const pName = String(rawP.name || '').trim();
      if (!pName) continue;
      const pId = generateId();
      db.participants.push({
        id: pId,
        draw_id: drawId,
        name: pName,
        phone: String(rawP.phone || '').trim(),
        is_claimed: false,
        claimed_at: null,
        public_key: null,
        encrypted_private_key: null,
        key_salt: null,
        key_iv: null,
        pin_verifier: null,
        has_revealed_assignment: false,
        revealed_at: null,
        elf_points: 0,
        created_at: new Date().toISOString(),
      });
      db.wishlists[pId] = {
        gustos: [],
        ideas: [],
        tallas: { ropa: '', calzado: '', notas: '' },
        no_quiero: [],
        updated_at: new Date().toISOString(),
      };
    }

    saveDb(db);
    return { drawId, joinCode: join_code };
  }

  if (action === 'admin_get_draw') {
    const draw = db.draws.find((d) => d.id === body.drawId);
    if (!draw) throw new Error('Sorteo no encontrado.');
    // PRIVACIDAD TOTAL: ni códigos, ni claves, ni sobres cifrados, ni destinatarios.
    const participants = db.participants
      .filter((p) => p.draw_id === draw.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        phone: p.phone,
        isClaimed: Boolean(p.is_claimed),
        claimedAt: p.claimed_at,
        hasRevealed: Boolean(p.has_revealed_assignment),
        revealedAt: p.revealed_at,
        elfPoints: p.elf_points,
      }));
    return { draw, participants };
  }

  if (action === 'admin_update_draw') {
    const draw = db.draws.find((d) => d.id === body.drawId);
    if (!draw) throw new Error('Sorteo no encontrado.');
    if (body.name !== undefined) draw.name = String(body.name).trim();
    if (body.event_date !== undefined) draw.event_date = String(body.event_date).trim();
    if (body.budget_text !== undefined) draw.budget_text = String(body.budget_text).trim();
    if (body.notes !== undefined) draw.notes = String(body.notes).trim();
    saveDb(db);
    return { ok: true };
  }

  if (action === 'admin_add_participant') {
    const draw = db.draws.find((d) => d.id === body.drawId);
    if (!draw) throw new Error('Sorteo no encontrado.');
    if (draw.is_drawn) throw new Error('Los participantes están bloqueados tras realizar el sorteo.');
    const name = String(body.name || '').trim();
    if (!name) throw new Error('El nombre es obligatorio.');
    const pId = generateId();
    const participant = {
      id: pId,
      draw_id: draw.id,
      name,
      phone: String(body.phone || '').trim(),
      is_claimed: false,
      claimed_at: null,
      public_key: null,
      encrypted_private_key: null,
      key_salt: null,
      key_iv: null,
      pin_verifier: null,
      has_revealed_assignment: false,
      revealed_at: null,
      elf_points: 0,
      created_at: new Date().toISOString(),
    };
    db.participants.push(participant);
    db.wishlists[pId] = {
      gustos: [],
      ideas: [],
      tallas: { ropa: '', calzado: '', notas: '' },
      no_quiero: [],
      updated_at: new Date().toISOString(),
    };
    saveDb(db);
    return { participant };
  }

  if (action === 'admin_update_participant') {
    const p = db.participants.find((item) => item.id === body.participantId);
    if (!p) throw new Error('Participante no encontrado.');
    const draw = db.draws.find((d) => d.id === p.draw_id);
    if (body.phone !== undefined) p.phone = String(body.phone).trim();
    if (body.name !== undefined) {
      const nextName = String(body.name).trim();
      if (!nextName) throw new Error('El nombre no puede estar vacío.');
      if (draw?.is_drawn && nextName !== p.name) {
        throw new Error('El nombre está bloqueado tras realizar el sorteo. Solo puedes editar el teléfono.');
      }
      p.name = nextName;
    }
    saveDb(db);
    return { ok: true };
  }

  if (action === 'admin_delete_participant') {
    const p = db.participants.find((item) => item.id === body.participantId);
    if (!p) throw new Error('Participante no encontrado.');
    const draw = db.draws.find((d) => d.id === p.draw_id);
    if (draw?.is_drawn) throw new Error('No puedes eliminar participantes después de realizar el sorteo.');
    db.participants = db.participants.filter((item) => item.id !== p.id);
    delete db.wishlists[p.id];
    saveDb(db);
    return { ok: true };
  }

  if (action === 'admin_run_draw') {
    const draw = db.draws.find((d) => d.id === body.drawId);
    if (!draw) throw new Error('Sorteo no encontrado.');
    if (draw.is_drawn) throw new Error('Este sorteo ya se ha realizado y está bloqueado.');

    const list = db.participants.filter((p) => p.draw_id === draw.id);
    if (list.length < 3) throw new Error('Se necesitan al menos 3 participantes para realizar el sorteo.');
    const pending = list.filter((p) => !p.is_claimed || !p.public_key);
    if (pending.length > 0) {
      throw new Error(
        `Aún faltan ${pending.length} participante(s) por entrar con el enlace del grupo y crear su clave privada (${pending.map((p) => p.name).join(', ')}).`,
      );
    }

    const byId = new Map(list.map((p) => [p.id, p]));
    const pairs = buildDerangement(list.map((p) => p.id));
    const envelopes = [];
    for (const pair of pairs) {
      const giver = byId.get(pair.giver_id);
      const receiver = byId.get(pair.receiver_id);
      const env = await encryptAssignmentForGiver(
        { id: receiver.id, name: receiver.name },
        giver.public_key,
      );
      envelopes.push({
        id: generateId(),
        draw_id: draw.id,
        giver_id: giver.id,
        ...env,
        created_at: new Date().toISOString(),
      });
    }

    const commitment = await computeDrawCommitment(envelopes);
    db.assignments.push(...envelopes);
    draw.is_drawn = true;
    draw.drawn_at = new Date().toISOString();
    draw.draw_commitment = commitment;
    saveDb(db);
    return { ok: true, count: list.length, commitment };
  }

  if (action === 'admin_delete_draw') {
    const draw = db.draws.find((d) => d.id === body.drawId);
    if (!draw) throw new Error('Sorteo no encontrado.');
    if (String(body.confirmName || '').trim().toLowerCase() !== draw.name.trim().toLowerCase()) {
      throw new Error('El nombre de confirmación no coincide con el sorteo.');
    }
    const removedIds = new Set(db.participants.filter((p) => p.draw_id === draw.id).map((p) => p.id));
    db.draws = db.draws.filter((d) => d.id !== draw.id);
    db.participants = db.participants.filter((p) => p.draw_id !== draw.id);
    db.assignments = db.assignments.filter((a) => a.draw_id !== draw.id);
    for (const id of removedIds) {
      delete db.wishlists[id];
      delete db.elfCatches[id];
    }
    saveDb(db);
    return { ok: true };
  }

  throw new Error(`Acción desconocida o eliminada por privacidad: ${action}`);
}
