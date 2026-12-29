import React from 'react';
import { CalendarDays, Clock, ShieldCheck, StickyNote, Users, Wallet } from 'lucide-react';
import { formatEventDate, getDaysUntil } from '../lib/crypto';
import MischievousElf from './MischievousElf';

export default function EventInfo({ draw, participantCount, elfProps, onOpenElves }) {
  const daysLeft = getDaysUntil(draw?.event_date);

  let countdownText = '';
  if (daysLeft !== null) {
    if (daysLeft > 1) countdownText = `Faltan ${daysLeft} días`;
    else if (daysLeft === 1) countdownText = '¡Es mañana!';
    else if (daysLeft === 0) countdownText = '¡Es hoy!';
    else countdownText = 'Evento celebrado';
  }

  return (
    <div className="stack-md">
      <section className="event-hero">
        <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span className="greeting-eyebrow" style={{ display: 'block', marginBottom: '0.25rem' }}>
              Información del evento
            </span>
            <h2 style={{ fontSize: 'clamp(1.5rem, 5vw, 1.9rem)' }}>{draw?.name}</h2>
          </div>
          {countdownText && (
            <span className="status-pill status-pill--drawn" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <Clock size={12} /> {countdownText}
            </span>
          )}
        </div>

        <div className="event-facts">
          <div className="fact-tile">
            <div className="fact-icon">
              <CalendarDays size={20} />
            </div>
            <div>
              <div className="fact-label">Fecha</div>
              <div className="fact-value">{formatEventDate(draw?.event_date)}</div>
            </div>
          </div>

          <div className="fact-tile">
            <div className="fact-icon fact-icon--sage">
              <Wallet size={20} />
            </div>
            <div>
              <div className="fact-label">Presupuesto</div>
              <div className="fact-value">{draw?.budget_text || 'Libre'}</div>
            </div>
          </div>

          <div className="fact-tile">
            <div className="fact-icon">
              <Users size={20} />
            </div>
            <div>
              <div className="fact-label">Participantes</div>
              <div className="fact-value">{participantCount} personas</div>
            </div>
          </div>
        </div>

        {draw?.notes && (
          <div className="event-notes">
            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--sage)' }}>
              <StickyNote size={15} /> Notas del organizador
            </div>
            <p>{draw.notes}</p>
          </div>
        )}
      </section>

      {/* Garantía pública de integridad criptográfica */}
      <section className="card" style={{ background: 'var(--sage-soft)', borderColor: 'rgba(44,94,80,0.22)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem' }}>
          <ShieldCheck size={22} color="var(--sage)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong style={{ fontSize: '0.96rem', color: 'var(--sage)' }}>
              Privacidad de conocimiento cero activa
            </strong>
            <p className="text-xs" style={{ color: 'var(--ink-soft)', marginTop: '0.2rem', fontSize: '0.86rem' }}>
              Las asignaciones están cifradas de extremo a extremo (ECDH P-256). <strong>Nadie</strong> —ni el organizador ni la base de datos— puede consultar a quién regala otra persona.
            </p>
            {draw?.draw_commitment && (
              <p className="text-xs" style={{ marginTop: '0.35rem', fontFamily: 'ui-monospace, monospace' }}>
                Huella de integridad: {draw.draw_commitment.slice(0, 16)}…
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '0.15rem' }}>🎅 Mis elfos traviesos</h3>
          <p className="text-muted">Atrapa pequeños elfos escondidos y sube en el ranking familiar.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenElves}>
          Ver mi perfil
        </button>
      </section>

      {elfProps && (
        <div style={{ textAlign: 'center' }}>
          <MischievousElf {...elfProps} variant="inline" />
        </div>
      )}
    </div>
  );
}
