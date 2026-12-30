import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  Save,
  ShieldCheck,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import Logo from './Logo';
import { demoAdminHint, invokeApi, isDemoMode } from '../lib/api';
import {
  buildGroupLink,
  buildGroupWhatsAppMessage,
  buildReminderWhatsAppMessage,
  buildWhatsAppUrl,
  formatDateTime,
  formatEventDate,
} from '../lib/crypto';

export default function AdminPanel({
  adminToken,
  adminDrawId,
  onLoginSuccess,
  onLogout,
  onClose,
  notify,
}) {
  const [loginKey, setLoginKey] = useState('');
  const [loginDrawId, setLoginDrawId] = useState(adminDrawId || '');
  const [createdAdminSecret, setCreatedAdminSecret] = useState('');
  const [createdClaimCodes, setCreatedClaimCodes] = useState([]);
  const [createdJoinCode, setCreatedJoinCode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [draws, setDraws] = useState([]);
  const [selectedDrawId, setSelectedDrawId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  // Crear sorteo
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDate, setNewDate] = useState('2027-01-06');
  const [newBudget, setNewBudget] = useState('25 € - 30 €');
  const [newNotes, setNewNotes] = useState('');
  const [newParticipants, setNewParticipants] = useState([
    { name: '', phone: '' },
    { name: '', phone: '' },
    { name: '', phone: '' },
  ]);

  // Edición de metadatos del sorteo activo
  const [editMeta, setEditMeta] = useState({ name: '', event_date: '', budget_text: '', notes: '' });
  const [draftParticipants, setDraftParticipants] = useState({});
  const [addPName, setAddPName] = useState('');
  const [addPPhone, setAddPPhone] = useState('');

  // Confirmación de sorteo
  const [confirmDrawModal, setConfirmDrawModal] = useState(false);
  const [drawRunning, setDrawRunning] = useState(false);

  // Doble confirmación de borrado
  const [deleteStep, setDeleteStep] = useState(0);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const loadDraws = useCallback(
    async (preferId = null) => {
      if (!adminToken) return;
      setLoading(true);
      try {
        const res = await invokeApi('admin_list_draws', {}, adminToken);
        setDraws(res.draws || []);
        const nextId = preferId || selectedDrawId || res.draws?.[0]?.id || null;
        if (nextId && (res.draws || []).some((d) => d.id === nextId)) {
          setSelectedDrawId(nextId);
        } else {
          setSelectedDrawId(res.draws?.[0]?.id || null);
        }
      } catch (err) {
        notify(err.message || 'No se pudieron cargar los sorteos.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [adminToken, notify, selectedDrawId],
  );

  const loadDrawDetail = useCallback(
    async (drawId) => {
      if (!adminToken || !drawId) {
        setDetail(null);
        return;
      }
      try {
        const res = await invokeApi('admin_get_draw', { drawId }, adminToken);
        setDetail(res);
        setEditMeta({
          name: res.draw.name || '',
          event_date: res.draw.event_date || '',
          budget_text: res.draw.budget_text || '',
          notes: res.draw.notes || '',
        });
        const map = {};
        for (const p of res.participants || []) {
          map[p.id] = { name: p.name, phone: p.phone || '' };
        }
        setDraftParticipants(map);
      } catch (err) {
        notify(err.message, 'error');
      }
    },
    [adminToken, notify],
  );

  useEffect(() => {
    if (adminToken) {
      loadDraws();
    }
  }, [adminToken]);

  useEffect(() => {
    if (adminToken && selectedDrawId) {
      loadDrawDetail(selectedDrawId);
    }
  }, [adminToken, selectedDrawId, loadDrawDetail]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await invokeApi('admin_login', { adminKey: loginKey, drawId: loginDrawId });
      setLoginKey('');
      onLoginSuccess(res.sessionToken, loginDrawId);
    } catch (err) {
      setLoginError(err.message || 'Clave incorrecta.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleCreateDraw = async (e) => {
    e.preventDefault();
    try {
      const cleanList = newParticipants.filter((p) => p.name.trim().length > 0);
      const res = await invokeApi(
        'admin_create_draw',
        {
          name: newName,
          event_date: newDate,
          budget_text: newBudget,
          notes: newNotes,
          participants: cleanList,
        },
      );
      setCreatedAdminSecret(res.adminSecret || '');
      setCreatedClaimCodes(res.claimCodes || []);
      setCreatedJoinCode(res.joinCode || '');
      onLoginSuccess(res.sessionToken, res.drawId);
      setShowCreate(false);
      setNewName('');
      setNewNotes('');
      setNewParticipants([
        { name: '', phone: '' },
        { name: '', phone: '' },
        { name: '', phone: '' },
      ]);
      notify(`Sorteo creado · Código de grupo: ${res.joinCode}`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSaveMeta = async () => {
    if (!detail) return;
    try {
      await invokeApi('admin_update_draw', { drawId: detail.draw.id, ...editMeta }, adminToken);
      notify('Datos del sorteo actualizados', 'success');
      await loadDraws(detail.draw.id);
      await loadDrawDetail(detail.draw.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAddParticipant = async (e) => {
    e.preventDefault();
    if (!detail || !addPName.trim()) return;
    try {
      const added = await invokeApi(
        'admin_add_participant',
        { drawId: detail.draw.id, name: addPName, phone: addPPhone },
        adminToken,
      );
      setCreatedJoinCode(detail.draw.join_code);
      setCreatedClaimCodes((prev) => [...prev, {
        participantId: added.participant.id,
        name: added.participant.name,
        phone: added.participant.phone || '',
        claimCode: added.claimCode,
      }]);
      setAddPName('');
      setAddPPhone('');
      notify('Participante añadido', 'success');
      await loadDraws(detail.draw.id);
      await loadDrawDetail(detail.draw.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleUpdateParticipant = async (participant) => {
    const draft = draftParticipants[participant.id];
    if (!draft) return;
    try {
      const payload = { participantId: participant.id, phone: draft.phone };
      if (!detail.draw.is_drawn) payload.name = draft.name;
      await invokeApi('admin_update_participant', payload, adminToken);
      notify(`Cambios guardados para ${participant.name}`, 'success');
      await loadDrawDetail(detail.draw.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteParticipant = async (participant) => {
    try {
      await invokeApi('admin_delete_participant', { participantId: participant.id }, adminToken);
      notify(`${participant.name} eliminado`, 'success');
      await loadDraws(detail.draw.id);
      await loadDrawDetail(detail.draw.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleRunDraw = async () => {
    if (!detail) return;
    setDrawRunning(true);
    try {
      await invokeApi('admin_run_draw', { drawId: detail.draw.id }, adminToken);
      setConfirmDrawModal(false);
      notify('¡Sorteo cifrado E2EE realizado! Nadie puede ver las asignaciones.', 'gold');
      await loadDraws(detail.draw.id);
      await loadDrawDetail(detail.draw.id);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setDrawRunning(false);
    }
  };

  const handleConfirmDeleteDraw = async () => {
    if (!detail) return;
    try {
      await invokeApi(
        'admin_delete_draw',
        { drawId: detail.draw.id, confirmName: deleteConfirmText },
        adminToken,
      );
      setDeleteStep(0);
      setDeleteConfirmText('');
      setSelectedDrawId(null);
      setDetail(null);
      notify('Sorteo eliminado definitivamente', 'success');
      await loadDraws();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copiado`, 'success');
    } catch {
      notify('No se pudo copiar automáticamente', 'error');
    }
  };

  // ---------------- LOGIN DE ORGANIZADOR ----------------
  if (!adminToken) {
    return (
      <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
        <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto' }}>
          <div className="modal-head">
            <h2 id="admin-login-title" style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Lock size={19} /> {showCreate ? 'Crear nuevo sorteo' : 'Acceso organizador'}
            </h2>
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
              <X size={20} />
            </button>
          </div>
          {!showCreate ? (
            <>
              <p className="text-muted" style={{ marginBottom: '1rem' }}>
                Cada organizador gestiona exclusivamente su sorteo. Si todavía no tienes uno, puedes crearlo gratis.
              </p>
              <form onSubmit={handleAdminLogin} className="stack-md">
                <div className="field">
                  <label htmlFor="admin-draw-id">Identificador del sorteo</label>
                  <input id="admin-draw-id" className="input" value={loginDrawId} onChange={(e) => setLoginDrawId(e.target.value.trim())} placeholder="Pega el identificador que guardaste" required />
                </div>
                <div className="field">
                  <label htmlFor="admin-key-input">Clave privada del organizador</label>
                  <input id="admin-key-input" type="password" className="input" placeholder="Tu clave privada de este sorteo" value={loginKey} onChange={(e) => setLoginKey(e.target.value)} autoFocus required />
                </div>
                {isDemoMode && demoAdminHint && (
                  <div className="text-xs" style={{ background: 'var(--gold-soft)', padding: '0.55rem 0.75rem', borderRadius: 'var(--r-sm)', color: 'var(--gold-deep)' }}>
                    Clave de vista previa local: <strong>{demoAdminHint}</strong>
                  </div>
                )}
                {loginError && <div className="form-error">{loginError}</div>}
                <button id="admin-login-submit" type="submit" className="btn btn-primary btn-block" disabled={loginBusy}>
                  {loginBusy ? 'Verificando…' : 'Entrar al panel'}
                </button>
              </form>
              <div className="divider-text">o</div>
              <button type="button" className="btn btn-secondary btn-block" onClick={() => { setShowCreate(true); setLoginError(''); }}>
                <Plus size={17} /> Crear un nuevo sorteo
              </button>
            </>
          ) : (
            <form onSubmit={handleCreateDraw} className="stack-md">
              <div className="field">
                <label>Nombre del sorteo</label>
                <input className="input" placeholder="Ej.: Amigo invisible Navidad" value={newName} onChange={(e) => setNewName(e.target.value)} required />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Fecha del evento</label>
                  <input type="date" className="input" value={newDate} onChange={(e) => setNewDate(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Presupuesto</label>
                  <input className="input" placeholder="25 € - 30 €" value={newBudget} onChange={(e) => setNewBudget(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>Información adicional (opcional)</label>
                <textarea className="textarea" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="Hora, lugar o normas del grupo…" />
              </div>
              <div className="stack-sm">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>Participantes</strong>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNewParticipants([...newParticipants, { name: '', phone: '' }])}>
                    <Plus size={14} /> Añadir
                  </button>
                </div>
                {newParticipants.map((row, idx) => (
                  <div key={idx} className="participant-row-inputs">
                    <input className="input" placeholder={`Nombre ${idx + 1}`} value={row.name} onChange={(e) => { const next = [...newParticipants]; next[idx] = { ...row, name: e.target.value }; setNewParticipants(next); }} />
                    <input className="input" placeholder="Teléfono (opcional)" value={row.phone} onChange={(e) => { const next = [...newParticipants]; next[idx] = { ...row, phone: e.target.value }; setNewParticipants(next); }} />
                    <button type="button" className="btn-icon btn-icon--danger" disabled={newParticipants.length <= 1} onClick={() => setNewParticipants(newParticipants.filter((_, i) => i !== idx))}><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
              {loginError && <div className="form-error">{loginError}</div>}
              <button type="submit" className="btn btn-primary btn-block">Crear sorteo y obtener mis claves</button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setShowCreate(false)}>Volver al acceso organizador</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const groupLink = detail ? buildGroupLink(detail.draw.join_code) : '';
  const groupMessage = detail
    ? buildGroupWhatsAppMessage({
        drawName: detail.draw.name,
        budget: detail.draw.budget_text,
        joinCode: detail.draw.join_code,
        link: groupLink,
      })
    : '';
  const claimedCount = detail ? detail.participants.filter((p) => p.isClaimed).length : 0;
  const totalCount = detail ? detail.participants.length : 0;
  const canRunDraw = totalCount >= 3 && claimedCount === totalCount && !detail?.draw?.is_drawn;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner" style={{ maxWidth: 'var(--admin-max)' }}>
          <div className="row-wrap" style={{ gap: '0.6rem' }}>
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Volver al inicio">
              <ArrowLeft size={20} />
            </button>
            <Logo />
            <span className="status-pill status-pill--pending">Organizador</span>
            {isDemoMode && <span className="status-pill status-pill--demo">Vista previa</span>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
            <LogOut size={16} />
            Cerrar sesión
          </button>
        </div>
      </header>

      <main className="admin-page">
        {createdAdminSecret && (
          <section className="card" style={{ borderColor: 'var(--gold)', marginBottom: '1rem' }}>
            <h2 className="card-title">Guarda tus datos de organizador</h2>
            <p className="text-sm">Guarda el identificador y la clave privada. La clave no se puede recuperar y solo sirve para este sorteo.</p>
            <p className="text-xs">Identificador del sorteo</p>
            <div className="row-wrap"><code style={{ overflowWrap: 'anywhere' }}>{adminDrawId}</code><button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(adminDrawId).then(() => notify('Identificador copiado', 'success'))}><Copy size={14}/> Copiar</button></div>
            <p className="text-xs">Clave privada</p>
            <div className="row-wrap"><code style={{ overflowWrap: 'anywhere' }}>{createdAdminSecret}</code><button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(createdAdminSecret).then(() => notify('Clave privada copiada', 'success'))}><Copy size={14}/> Copiar</button></div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreatedAdminSecret('')}>Ya la he guardado</button>
          </section>
        )}
        {createdClaimCodes.length > 0 && (
          <section className="card" style={{ borderColor: 'var(--gold)', marginBottom: '1rem' }}>
            <h2 className="card-title">Códigos personales para compartir</h2>
            <p className="text-sm">Envía a cada persona su código junto con el enlace del grupo. Cada código solo sirve para activar ese perfil y se muestra una sola vez.</p>
            {createdClaimCodes.map((person) => {
              const message = `Hola ${person.name}! Entra en Regalio desde ${buildGroupLink(createdJoinCode || detail?.draw?.join_code || '')} y elige tu nombre. Tu código personal es: ${person.claimCode}. Después crea tu PIN privado.`;
              return (
                <div key={person.participantId} className="row-wrap" style={{ justifyContent: 'space-between', padding: '0.55rem 0', borderTop: '1px solid var(--border)' }}>
                  <div><strong>{person.name}</strong><div className="text-xs">Código: <code>{person.claimCode}</code></div></div>
                  <div className="row-wrap">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(person.claimCode).then(() => notify('Código personal copiado', 'success'))}><Copy size={14}/> Copiar</button>
                    {person.phone && <a className="btn btn-whatsapp btn-sm" href={buildWhatsAppUrl(person.phone, message)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14}/> WhatsApp</a>}
                  </div>
                </div>
              );
            })}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreatedClaimCodes([])}>Ya he compartido los códigos</button>
          </section>
        )}
        <div className="admin-banner">
          <div>
            <h1 style={{ fontSize: '1.65rem' }}>Gestión de sorteos</h1>
            <p className="text-muted">
              Arquitectura de conocimiento cero: ningún código privado ni asignación pasa por este panel ni por tu WhatsApp.
            </p>
          </div>
          <button
            id="open-create-draw-btn"
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate(true)}
          >
            <Plus size={18} />
            Nuevo sorteo
          </button>
        </div>

        {draws.length > 0 && (
          <div className="draw-tabs" role="tablist" aria-label="Sorteos">
            {draws.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`draw-chip ${selectedDrawId === d.id ? 'is-active' : ''}`}
                onClick={() => setSelectedDrawId(d.id)}
              >
                {d.name}
                <span style={{ opacity: 0.72, fontWeight: 600 }}>({d.participantCount})</span>
              </button>
            ))}
          </div>
        )}

        {loading && !detail && <div className="card empty-state">Cargando sorteos…</div>}

        {!loading && draws.length === 0 && (
          <div className="card empty-state">
            <p>Aún no has creado ningún sorteo.</p>
            <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
              Crear mi primer sorteo
            </button>
          </div>
        )}

        {detail && (
          <div className="stack-md">
            {/* GARANTÍA DE PRIVACIDAD ZERO-KNOWLEDGE */}
            <section
              className="card"
              style={{ background: 'var(--sage-soft)', borderColor: 'rgba(44,94,80,0.22)' }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem' }}>
                <ShieldCheck size={22} color="var(--sage)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong style={{ color: 'var(--sage)', fontSize: '0.96rem' }}>
                    Imposible ver asignaciones (cifrado E2EE)
                  </strong>
                  <p className="text-xs" style={{ color: 'var(--ink-soft)', marginTop: '0.2rem', fontSize: '0.86rem' }}>
                    Cada participante crea su propio PIN y clave pública en su móvil. Al sortear, los sobres se cifran con ECDH P-256 y no existe ningún botón «Desvelar» ni columna de destinatarios en la base de datos.
                  </p>
                </div>
              </div>
            </section>

            {/* ENLACE ÚNICO DEL GRUPO (SIN SECRETOS INDIVIDUALES) */}
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Enlace único del grupo</h2>
                  <p className="text-xs" style={{ marginTop: '0.2rem' }}>
                    Compártelo una sola vez en el grupo de WhatsApp familiar. No contiene claves privadas.
                  </p>
                </div>
                <span className="code-chip">{detail.draw.join_code}</span>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  id="copy-group-link-btn"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(groupLink, 'Enlace del grupo')}
                >
                  <Copy size={14} /> Copiar enlace
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(groupMessage, 'Mensaje del grupo')}
                >
                  <Copy size={14} /> Copiar texto
                </button>
                <a
                  href={buildWhatsAppUrl('', groupMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-whatsapp btn-sm"
                >
                  <MessageCircle size={15} /> Enviar al grupo
                </a>
              </div>
            </section>

            {/* DATOS DEL SORTEO */}
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{detail.draw.name}</h2>
                  <p className="text-xs" style={{ marginTop: '0.2rem' }}>
                    {formatEventDate(detail.draw.event_date)} · {detail.draw.budget_text || 'Sin presupuesto'}
                  </p>
                </div>
                <span className={`status-pill ${detail.draw.is_drawn ? 'status-pill--drawn' : 'status-pill--pending'}`}>
                  {detail.draw.is_drawn ? 'Sorteo cifrado realizado' : `${claimedCount}/${totalCount} listos`}
                </span>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label>Nombre del sorteo</label>
                  <input
                    className="input"
                    value={editMeta.name}
                    onChange={(e) => setEditMeta({ ...editMeta, name: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    className="input"
                    value={editMeta.event_date}
                    onChange={(e) => setEditMeta({ ...editMeta, event_date: e.target.value })}
                  />
                </div>
              </div>
              <div className="field" style={{ marginTop: '0.7rem' }}>
                <label>Presupuesto orientativo</label>
                <input
                  className="input"
                  placeholder="25 € - 30 €"
                  value={editMeta.budget_text}
                  onChange={(e) => setEditMeta({ ...editMeta, budget_text: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginTop: '0.7rem' }}>
                <label>Información adicional</label>
                <textarea
                  className="textarea"
                  rows={2}
                  style={{ minHeight: '70px' }}
                  placeholder="Lugar, hora o pista de entrega"
                  value={editMeta.notes}
                  onChange={(e) => setEditMeta({ ...editMeta, notes: e.target.value })}
                />
              </div>

              <div className="row-wrap" style={{ justifyContent: 'space-between', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleSaveMeta}>
                  <Save size={15} /> Guardar datos
                </button>
                {!detail.draw.is_drawn && (
                  <button
                    id="run-draw-trigger-btn"
                    type="button"
                    className="btn btn-sage"
                    disabled={!canRunDraw}
                    onClick={() => setConfirmDrawModal(true)}
                  >
                    <Shuffle size={17} />
                    Realizar sorteo cifrado ({claimedCount}/{totalCount})
                  </button>
                )}
              </div>
              {!detail.draw.is_drawn && !canRunDraw && (
                <p className="text-xs" style={{ marginTop: '0.45rem', color: 'var(--primary)' }}>
                  {totalCount < 3
                    ? 'Añade al menos 3 participantes.'
                    : `Faltan ${totalCount - claimedCount} persona(s) por entrar con el enlace del grupo y activar su clave privada antes de sortear.`}
                </p>
              )}
              {detail.draw.draw_commitment && (
                <p className="text-xs" style={{ marginTop: '0.6rem', fontFamily: 'ui-monospace, monospace' }}>
                  Huella de integridad del sorteo: {detail.draw.draw_commitment.slice(0, 20)}…
                </p>
              )}
            </section>

            {/* PARTICIPANTES (SIN CÓDIGOS SECRETOS) */}
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Participantes ({totalCount})</h2>
                {detail.draw.is_drawn && (
                  <span className="text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700, color: 'var(--sage)' }}>
                    <Lock size={13} /> Nombres bloqueados · Teléfonos editables
                  </span>
                )}
              </div>

              {!detail.draw.is_drawn && (
                <form
                  onSubmit={handleAddParticipant}
                  className="stack-sm"
                  style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border)' }}
                >
                  <div className="participant-row-inputs">
                    <input
                      className="input"
                      placeholder="Nombre del participante"
                      value={addPName}
                      onChange={(e) => setAddPName(e.target.value)}
                      required
                    />
                    <input
                      className="input"
                      placeholder="Teléfono (opcional, para recordatorios)"
                      value={addPPhone}
                      onChange={(e) => setAddPPhone(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      <Plus size={16} /> Añadir
                    </button>
                  </div>
                </form>
              )}

              <div>
                {detail.participants.map((p) => {
                  const draft = draftParticipants[p.id] || { name: p.name, phone: p.phone || '' };
                  const reminderMsg = buildReminderWhatsAppMessage({
                    participantName: p.name,
                    drawName: detail.draw.name,
                    isDrawn: detail.draw.is_drawn,
                    joinCode: detail.draw.join_code,
                    link: groupLink,
                  });

                  return (
                    <div key={p.id} className="participant-row">
                      <div className="participant-row-inputs">
                        <input
                          className="input"
                          value={draft.name}
                          disabled={detail.draw.is_drawn}
                          onChange={(e) =>
                            setDraftParticipants((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, name: e.target.value },
                            }))
                          }
                          aria-label={`Nombre de ${p.name}`}
                        />
                        <input
                          className="input"
                          placeholder="Teléfono"
                          value={draft.phone}
                          onChange={(e) =>
                            setDraftParticipants((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, phone: e.target.value },
                            }))
                          }
                          aria-label={`Teléfono de ${p.name}`}
                        />
                        <div className="row-wrap" style={{ flexWrap: 'nowrap', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleUpdateParticipant(p)}
                          >
                            <Check size={15} /> Guardar
                          </button>
                          {!detail.draw.is_drawn && (
                            <button
                              type="button"
                              className="btn-icon btn-icon--danger"
                              aria-label={`Eliminar a ${p.name}`}
                              onClick={() => handleDeleteParticipant(p)}
                            >
                              <Trash2 size={17} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="participant-row-top">
                        <div className="row-wrap" style={{ gap: '0.45rem' }}>
                          {p.isClaimed ? (
                            <span className="status-pill status-pill--drawn" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={12} /> Clave propia activa
                            </span>
                          ) : (
                            <span className="status-pill status-pill--pending" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> Pendiente de activar
                            </span>
                          )}
                          {detail.draw.is_drawn && (
                            <span className="text-xs">
                              {p.hasRevealed ? `Abierto (${formatDateTime(p.revealedAt)})` : 'Sobre aún cerrado'}
                            </span>
                          )}
                        </div>
                        <a
                          href={buildWhatsAppUrl(draft.phone || p.phone, reminderMsg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-whatsapp btn-sm"
                        >
                          <MessageCircle size={15} /> Recordatorio
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ELIMINAR SORTEO (DOBLE CONFIRMACIÓN) */}
            <section className="card">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ fontSize: '1.05rem', color: 'var(--danger)' }}>Eliminar sorteo</h3>
                  <p className="text-xs">Requiere doble confirmación. Borra participantes, sobres cifrados, listas y puntos.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => {
                    setDeleteStep(1);
                    setDeleteConfirmText('');
                  }}
                >
                  <Trash2 size={15} /> Eliminar
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* MODAL: CREAR NUEVO SORTEO */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)} role="dialog" aria-modal="true">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
            <div className="modal-head">
              <h2 style={{ fontSize: '1.35rem' }}>Crear nuevo sorteo</h2>
              <button type="button" className="btn-icon" onClick={() => setShowCreate(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateDraw} className="stack-md">
              <div className="field">
                <label>Nombre del sorteo</label>
                <input
                  className="input"
                  placeholder="Ej.: Regalio Navidad 2026"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Fecha del evento</label>
                  <input
                    type="date"
                    className="input"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Presupuesto orientativo</label>
                  <input
                    className="input"
                    placeholder="25 € - 30 €"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Información adicional (opcional)</label>
                <textarea
                  className="textarea"
                  placeholder="Hora, lugar o normas divertidas del grupo…"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                />
              </div>

              <div>
                <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.9rem', fontWeight: 700 }}>Participantes</label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setNewParticipants([...newParticipants, { name: '', phone: '' }])}
                  >
                    <Plus size={14} /> Añadir fila
                  </button>
                </div>
                <div className="stack-sm">
                  {newParticipants.map((row, idx) => (
                    <div key={idx} className="participant-row-inputs">
                      <input
                        className="input"
                        placeholder={`Nombre ${idx + 1}`}
                        value={row.name}
                        onChange={(e) => {
                          const next = [...newParticipants];
                          next[idx] = { ...row, name: e.target.value };
                          setNewParticipants(next);
                        }}
                      />
                      <input
                        className="input"
                        placeholder="Teléfono (opcional)"
                        value={row.phone}
                        onChange={(e) => {
                          const next = [...newParticipants];
                          next[idx] = { ...row, phone: e.target.value };
                          setNewParticipants(next);
                        }}
                      />
                      <button
                        type="button"
                        className="btn-icon btn-icon--danger"
                        disabled={newParticipants.length <= 1}
                        onClick={() => setNewParticipants(newParticipants.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-block">
                Crear sorteo y obtener enlace del grupo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR REALIZAR SORTEO */}
      {confirmDrawModal && detail && (
        <div className="modal-backdrop" onClick={() => setConfirmDrawModal(false)} role="dialog" aria-modal="true">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-head">
              <h2 style={{ fontSize: '1.3rem' }}>¿Lanzar el sorteo cifrado?</h2>
              <button type="button" className="btn-icon" onClick={() => setConfirmDrawModal(false)}>
                <X size={20} />
              </button>
            </div>
            <p className="text-muted" style={{ marginBottom: '1rem' }}>
              Cada una de las {totalCount} asignaciones se cifrará con la clave pública del participante correspondiente.
              <br /><br />
              <strong>Nadie podrá revertir ni consultar los emparejamientos</strong> y los nombres quedarán bloqueados.
            </p>
            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDrawModal(false)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-sage" disabled={drawRunning} onClick={handleRunDraw}>
                <Shuffle size={17} /> {drawRunning ? 'Cifrando…' : 'Sí, lanzar sorteo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DOBLE CONFIRMACIÓN ELIMINAR SORTEO */}
      {deleteStep > 0 && detail && (
        <div className="modal-backdrop" onClick={() => setDeleteStep(0)} role="dialog" aria-modal="true">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-head">
              <h2 style={{ fontSize: '1.3rem', color: 'var(--danger)' }}>
                {deleteStep === 1 ? 'Primera confirmación' : 'Confirmación final'}
              </h2>
              <button type="button" className="btn-icon" onClick={() => setDeleteStep(0)}>
                <X size={20} />
              </button>
            </div>

            {deleteStep === 1 ? (
              <div className="stack-md">
                <p className="text-muted">
                  Vas a eliminar <strong>{detail.draw.name}</strong> junto con sus participantes, sobres cifrados y listas de deseos. Esta acción no se puede deshacer.
                </p>
                <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setDeleteStep(0)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => setDeleteStep(2)}>
                    Continuar
                  </button>
                </div>
              </div>
            ) : (
              <div className="stack-md">
                <p className="text-muted">
                  Escribe exactamente <strong>{detail.draw.name}</strong> para confirmar la eliminación definitiva:
                </p>
                <input
                  className="input"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={detail.draw.name}
                  autoFocus
                />
                <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setDeleteStep(0)}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={deleteConfirmText.trim().toLowerCase() !== detail.draw.name.trim().toLowerCase()}
                    onClick={handleConfirmDeleteDraw}
                  >
                    Eliminar definitivamente
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
