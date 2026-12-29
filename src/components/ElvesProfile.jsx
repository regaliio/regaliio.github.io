import React from 'react';
import { X } from 'lucide-react';

export const TOTAL_AVAILABLE_ELVES = 4;

export default function ElvesProfile({ open, onClose, myPoints, caughtElves, ranking }) {
  if (!open) return null;

  const getRankBadge = (idx) => {
    if (idx === 0) return '🎅';
    if (idx === 1) return '🤶';
    if (idx === 2) return '🧝';
    return `${idx + 1}`;
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="elves-modal-title">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="elves-modal-title" style={{ fontSize: '1.45rem' }}>
            Mis elfos traviesos
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar perfil">
            <X size={20} />
          </button>
        </div>

        <div className="elf-score-banner">
          <div>
            <div style={{ fontSize: '0.84rem', opacity: 0.85, fontWeight: 700 }}>
              Tu puntuación acumulada
            </div>
            <div className="elf-score-big">{myPoints} pts</div>
            <div style={{ fontSize: '0.84rem', opacity: 0.9, marginTop: '0.25rem' }}>
              {caughtElves.length} de {TOTAL_AVAILABLE_ELVES} sorpresas descubiertas
            </div>
          </div>
          <div style={{ fontSize: '3rem', lineHeight: 1 }} aria-hidden="true">
            🎅
          </div>
        </div>

        <p className="text-muted" style={{ marginBottom: '0.9rem' }}>
          Explora las pestañas para encontrar elfos y Papá Noeles escondidos. Solo es para reírse un rato: <strong>nunca</strong> afecta al sorteo.
        </p>

        <h3 style={{ fontSize: '1.08rem', marginBottom: '0.6rem' }}>
          Ranking de la familia
        </h3>

        <div className="ranking-list">
          {ranking.map((entry, idx) => (
            <div key={entry.participantId} className={`ranking-row ${entry.isMe ? 'is-me' : ''}`}>
              <span className="ranking-left">
                <span className="ranking-medal" aria-hidden="true">{getRankBadge(idx)}</span>
                <span>
                  {entry.name} {entry.isMe && <span className="text-xs">(tú)</span>}
                </span>
              </span>
              <span className="ranking-pts">{entry.elfPoints} pts</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
