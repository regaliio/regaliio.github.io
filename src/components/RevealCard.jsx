import React, { useState } from 'react';
import { EyeOff, Gift, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { formatDateTime } from '../lib/crypto';

const CONFETTI_COLORS = ['#F4D27A', '#D94E3B', '#2C5E50', '#FFFDF9', '#E6A23C', '#E87362'];

function makeBurstPieces() {
  return Array.from({ length: 24 }, (_, idx) => {
    const angle = (Math.PI * 2 * idx) / 24 + (Math.random() - 0.5) * 0.25;
    const dist = 75 + Math.random() * 95;
    return {
      id: idx,
      dx: `${Math.round(Math.cos(angle) * dist)}px`,
      dy: `${Math.round(Math.sin(angle) * dist - 18)}px`,
      rot: `${Math.round(Math.random() * 480 - 240)}deg`,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      delay: `${(Math.random() * 0.14).toFixed(2)}s`,
    };
  });
}

export default function RevealCard({
  assignment,
  decryptedRecipient,
  isDrawn,
  onReveal,
  onViewRecipientList,
}) {
  const [isPeeking, setIsPeeking] = useState(Boolean(assignment?.revealed));
  const [loading, setLoading] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [pieces, setPieces] = useState([]);

  const showBack = Boolean(assignment?.revealed && decryptedRecipient && isPeeking);

  const handleOpen = async () => {
    if (!isDrawn || loading) return;

    if (assignment?.revealed && decryptedRecipient) {
      setIsPeeking(true);
      return;
    }

    setLoading(true);
    try {
      await onReveal();
      setPieces(makeBurstPieces());
      setBurstKey((k) => k + 1);
      setIsPeeking(true);
    } finally {
      setLoading(false);
    }
  };

  if (!isDrawn) {
    return (
      <section className="reveal-stage" aria-label="Estado del sorteo">
        <div className="reveal-face reveal-front reveal-front--pending">
          <div
            className="reveal-front-badge"
            style={{ background: 'var(--gold-soft)', color: 'var(--gold-deep)', animation: 'none' }}
          >
            <Gift size={26} />
          </div>
          <div className="reveal-front-title" style={{ color: 'var(--ink)' }}>
            El sorteo está casi listo
          </div>
          <p className="reveal-front-sub" style={{ color: 'var(--ink-muted)' }}>
            Tu clave privada ya está activada. Cuando todos estén listos, el organizador lanzará el sorteo cifrado.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="reveal-stage" aria-label="Descubrir a quién regalo">
      {burstKey > 0 && (
        <div key={burstKey} className="confetti-layer" aria-hidden="true">
          {pieces.map((p) => (
            <span
              key={p.id}
              className="confetti-piece"
              style={{
                backgroundColor: p.color,
                '--dx': p.dx,
                '--dy': p.dy,
                '--rot': p.rot,
                animationDelay: p.delay,
              }}
            />
          ))}
        </div>
      )}

      <div className={`reveal-flipper ${showBack ? 'is-revealed' : ''}`}>
        <button
          id="discover-recipient-btn"
          type="button"
          className="reveal-face reveal-front"
          onClick={handleOpen}
          disabled={loading}
          aria-expanded={showBack}
        >
          <div className="reveal-front-badge">
            <Gift size={28} />
          </div>
          <div className="reveal-front-title">
            {loading ? 'Descifrando en tu móvil…' : 'Descubrir a quién regalo'}
          </div>
          <p className="reveal-front-sub">
            {assignment?.revealed
              ? `Abierto el ${formatDateTime(assignment.revealedAt)}. Toca para verlo en privado.`
              : 'Tu sobre está cifrado solo para ti. Toca cuando nadie mire tu pantalla.'}
          </p>
        </button>

        <div className="reveal-face reveal-back" aria-live="polite">
          <span className="reveal-back-label">
            <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: '5px' }} />
            Te ha tocado regalar a
          </span>
          <div id="revealed-recipient-name" className="reveal-recipient-name">
            {decryptedRecipient?.name || '—'}
          </div>
          {assignment?.revealedAt && (
            <span style={{ fontSize: '0.76rem', color: 'rgba(43,29,4,0.72)', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <ShieldCheck size={12} />
              Descifrado en tu móvil · Abierto: {formatDateTime(assignment.revealedAt)}
            </span>
          )}
          <div className="reveal-back-actions">
            {decryptedRecipient?.id && (
              <button
                type="button"
                id="view-recipient-wishlist-btn"
                className="btn-gold-dark"
                onClick={() => onViewRecipientList(decryptedRecipient.id)}
              >
                <HeartHandshake size={16} />
                Ver su lista
              </button>
            )}
            <button
              type="button"
              id="hide-recipient-btn"
              className="btn-gold-ghost"
              onClick={() => setIsPeeking(false)}
            >
              <EyeOff size={15} />
              Ocultar
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
