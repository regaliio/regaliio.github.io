import React, { useEffect, useState } from 'react';
import {
  Ban,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  Lightbulb,
  Ruler,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { fetchGiftIdeas } from '../lib/api';
import { buildGoogleSearchUrl } from '../lib/giftSuggestions';
import MischievousElf from './MischievousElf';

function getInitials(name) {
  return String(name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export default function OtherWishlists({
  others,
  budget,
  initialOpenId,
  onClearInitialOpen,
  elfProps,
}) {
  const [openId, setOpenId] = useState(null);
  const [aiResults, setAiResults] = useState({});
  const [aiLoading, setAiLoading] = useState({});

  useEffect(() => {
    if (initialOpenId) {
      setOpenId(initialOpenId);
      onClearInitialOpen?.();
    }
  }, [initialOpenId, onClearInitialOpen]);

  const handleGenerateIdeas = async (entry) => {
    const id = entry.participantId;
    setAiLoading((prev) => ({ ...prev, [id]: true }));
    try {
      const result = await fetchGiftIdeas({
        wishlist: entry.wishlist,
        budget,
      });
      setAiResults((prev) => ({ ...prev, [id]: result }));
    } finally {
      setAiLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  if (!others.length) {
    return (
      <div className="card empty-state">
        <p>Todavía no hay más participantes en este sorteo.</p>
      </div>
    );
  }

  return (
    <div>
      <p className="card-desc" style={{ marginBottom: '0.9rem' }}>
        Pulsa sobre cualquier nombre para consultar sus preferencias. Tu propia lista está en la pestaña «Mi lista».
      </p>

      <div className="accordion-list">
        {others.map((entry) => {
          const isOpen = openId === entry.participantId;
          const wl = entry.wishlist || {};
          const tallas = wl.tallas || {};
          const hasTallas = Boolean(tallas.ropa || tallas.calzado || tallas.notas);
          const aiData = aiResults[entry.participantId];
          const isAiBusy = Boolean(aiLoading[entry.participantId]);

          return (
            <article
              key={entry.participantId}
              className={`accordion-item ${isOpen ? 'is-open' : ''}`}
            >
              <button
                type="button"
                className="accordion-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : entry.participantId)}
              >
                <span className="accordion-name">
                  <span className="avatar-circle" aria-hidden="true">
                    {getInitials(entry.name)}
                  </span>
                  {entry.name}
                </span>
                <span className="row-wrap" style={{ flexWrap: 'nowrap', gap: '0.4rem' }}>
                  <span
                    className={`count-badge ${entry.itemCount > 0 ? 'count-badge--filled' : ''}`}
                  >
                    {entry.itemCount} {entry.itemCount === 1 ? 'pista' : 'pistas'}
                  </span>
                  {isOpen ? <ChevronUp size={19} color="var(--ink-muted)" /> : <ChevronDown size={19} color="var(--ink-muted)" />}
                </span>
              </button>

              {isOpen && (
                <div className="accordion-body">
                  {entry.itemCount === 0 && (
                    <p className="text-muted" style={{ marginTop: '0.85rem' }}>
                      Aún no ha añadido pistas a su lista de deseos. ¡Puedes pedir ideas de regalo igualmente!
                    </p>
                  )}

                  {wl.gustos?.length > 0 && (
                    <div>
                      <div className="wl-section-label">
                        <Heart size={13} /> Gustos
                      </div>
                      <div className="tag-list" style={{ marginTop: 0 }}>
                        {wl.gustos.map((g, i) => (
                          <span key={i} className="tag">{g}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {wl.ideas?.length > 0 && (
                    <div>
                      <div className="wl-section-label">
                        <Lightbulb size={13} /> Ideas
                      </div>
                      {wl.ideas.map((idea) => (
                        <div key={idea.id || idea.title} className="idea-item">
                          <div>
                            <div className="idea-title">{idea.title}</div>
                            {(idea.price || idea.note) && (
                              <div className="idea-meta">
                                {idea.price || ''}
                                {idea.price && idea.note ? ' · ' : ''}
                                {idea.note || ''}
                              </div>
                            )}
                            {idea.url && (
                              <a
                                href={idea.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="idea-link"
                              >
                                Abrir enlace <ExternalLink size={13} />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {hasTallas && (
                    <div>
                      <div className="wl-section-label">
                        <Ruler size={13} /> Tallas
                      </div>
                      <div className="tag-list" style={{ marginTop: 0 }}>
                        {tallas.ropa && <span className="tag tag--neutral">Ropa: {tallas.ropa}</span>}
                        {tallas.calzado && <span className="tag tag--neutral">Calzado: {tallas.calzado}</span>}
                      </div>
                      {tallas.notas && (
                        <p className="text-muted" style={{ marginTop: '0.4rem' }}>{tallas.notas}</p>
                      )}
                    </div>
                  )}

                  {wl.no_quiero?.length > 0 && (
                    <div>
                      <div className="wl-section-label">
                        <Ban size={13} /> Mejor evitar
                      </div>
                      <div className="tag-list" style={{ marginTop: 0 }}>
                        {wl.no_quiero.map((item, i) => (
                          <span key={i} className="tag tag--avoid">{item}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* IDEAS DE REGALO CON IA (PRIVACIDAD ESTRICTA) */}
                  <div className="ai-box">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <strong style={{ fontSize: '0.94rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Sparkles size={16} color="var(--gold-deep)" />
                        ¿Necesitas inspiración?
                      </strong>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={isAiBusy}
                        onClick={() => handleGenerateIdeas(entry)}
                      >
                        <Sparkles size={14} />
                        {isAiBusy ? 'Pensando…' : aiData ? 'Otras ideas' : 'Ideas con IA'}
                      </button>
                    </div>
                    <div className="ai-privacy-note">
                      <ShieldCheck size={13} color="var(--sage)" />
                      Solo enviamos gustos, presupuesto y cosas a evitar. Nunca nombres ni teléfonos.
                    </div>

                    {aiData?.ideas?.length > 0 && (
                      <div style={{ marginTop: '0.4rem' }}>
                        <div className="text-xs" style={{ marginTop: '0.35rem' }}>
                          {aiData.source === 'gemini'
                            ? 'Sugerencias generadas con Gemini según sus gustos.'
                            : 'Sugerencias inteligentes adaptadas al presupuesto (conecta GEMINI_API_KEY en Supabase para IA en vivo).'}
                        </div>
                        {aiData.ideas.map((suggestion, idx) => (
                          <div key={idx} className="ai-idea-card">
                            <div className="ai-idea-head">
                              <strong style={{ fontSize: '0.94rem' }}>{suggestion.title}</strong>
                              <span className="price-chip">{suggestion.price}</span>
                            </div>
                            <p className="text-xs" style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
                              {suggestion.reason}
                            </p>
                            <div>
                              <a
                                href={buildGoogleSearchUrl(suggestion.searchQuery || suggestion.title)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-sm btn-secondary"
                                style={{ marginTop: '0.2rem', minHeight: '34px' }}
                              >
                                <Search size={14} />
                                Buscar en Google
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {elfProps && (
        <div style={{ textAlign: 'center', marginTop: '0.9rem' }}>
          <MischievousElf {...elfProps} variant="inline" />
        </div>
      )}
    </div>
  );
}
