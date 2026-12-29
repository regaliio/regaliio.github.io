import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ExternalLink,
  Heart,
  Lightbulb,
  Plus,
  Ruler,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { generateId } from '../lib/crypto';
import MischievousElf from './MischievousElf';

export default function WishlistEditor({ wishlist, onSave, elfProps }) {
  const [gustos, setGustos] = useState(wishlist?.gustos || []);
  const [ideas, setIdeas] = useState(wishlist?.ideas || []);
  const [tallas, setTallas] = useState(wishlist?.tallas || { ropa: '', calzado: '', notas: '' });
  const [noQuiero, setNoQuiero] = useState(wishlist?.no_quiero || []);

  const [newGusto, setNewGusto] = useState('');
  const [newNoQuiero, setNewNoQuiero] = useState('');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaPrice, setIdeaPrice] = useState('');
  const [ideaNote, setIdeaNote] = useState('');
  const [ideaUrl, setIdeaUrl] = useState('');
  const [showIdeaForm, setShowIdeaForm] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setGustos(wishlist?.gustos || []);
    setIdeas(wishlist?.ideas || []);
    setTallas(wishlist?.tallas || { ropa: '', calzado: '', notas: '' });
    setNoQuiero(wishlist?.no_quiero || []);
    setDirty(false);
  }, [wishlist]);

  const addTag = (value, list, setList, clearFn) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      setList([...list, clean]);
      setDirty(true);
    }
    clearFn('');
  };

  const removeTag = (index, list, setList) => {
    setList(list.filter((_, idx) => idx !== index));
    setDirty(true);
  };

  const handleAddIdea = (e) => {
    e.preventDefault();
    const title = ideaTitle.trim();
    if (!title) return;
    const safeUrl = /^https?:\/\//i.test(ideaUrl.trim()) ? ideaUrl.trim() : '';
    setIdeas([
      ...ideas,
      {
        id: generateId(),
        title,
        price: ideaPrice.trim(),
        note: ideaNote.trim(),
        url: safeUrl,
      },
    ]);
    setIdeaTitle('');
    setIdeaPrice('');
    setIdeaNote('');
    setIdeaUrl('');
    setShowIdeaForm(false);
    setDirty(true);
  };

  const handleRemoveIdea = (id) => {
    setIdeas(ideas.filter((i) => i.id !== id));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        gustos,
        ideas,
        tallas,
        no_quiero: noQuiero,
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* 1. GUSTOS (ETIQUETAS) */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Heart size={19} color="var(--sage)" />
            Gustos
          </h2>
          <span className="count-badge">{gustos.length}</span>
        </div>
        <p className="card-desc">
          Aficiones, colores favoritos, estilos, marcas o cosas que te encantan.
        </p>

        <form
          className="inline-add-row"
          onSubmit={(e) => {
            e.preventDefault();
            addTag(newGusto, gustos, setGustos, setNewGusto);
          }}
        >
          <input
            id="add-gusto-input"
            type="text"
            className="input"
            placeholder="Ej.: café, lectura, color verde…"
            value={newGusto}
            onChange={(e) => setNewGusto(e.target.value)}
          />
          <button id="add-gusto-btn" type="submit" className="btn btn-sage">
            <Plus size={18} />
            Añadir
          </button>
        </form>

        {gustos.length > 0 && (
          <div className="tag-list">
            {gustos.map((tag, idx) => (
              <span key={`${tag}-${idx}`} className="tag">
                {tag}
                <button
                  type="button"
                  className="tag-remove"
                  aria-label={`Quitar gusto ${tag}`}
                  onClick={() => removeTag(idx, gustos, setGustos)}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 2. IDEAS CONCRETAS */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Lightbulb size={19} color="var(--gold)" />
            Ideas
          </h2>
          <button
            type="button"
            id="toggle-add-idea-btn"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowIdeaForm((v) => !v)}
          >
            {showIdeaForm ? <X size={15} /> : <Plus size={15} />}
            {showIdeaForm ? 'Cerrar' : 'Nueva idea'}
          </button>
        </div>
        <p className="card-desc">
          Regalos concretos, enlaces o referencias de distintos presupuestos.
        </p>

        {showIdeaForm && (
          <form onSubmit={handleAddIdea} className="stack-sm" style={{ marginBottom: '1rem' }}>
            <input
              id="idea-title-input"
              type="text"
              className="input"
              placeholder="¿Qué te gustaría recibir?"
              value={ideaTitle}
              onChange={(e) => setIdeaTitle(e.target.value)}
              required
            />
            <div className="form-grid-2">
              <input
                type="text"
                className="input"
                placeholder="Precio aprox. (ej.: 25 €)"
                value={ideaPrice}
                onChange={(e) => setIdeaPrice(e.target.value)}
              />
              <input
                type="url"
                className="input"
                placeholder="Enlace opcional (https://...)"
                value={ideaUrl}
                onChange={(e) => setIdeaUrl(e.target.value)}
              />
            </div>
            <input
              type="text"
              className="input"
              placeholder="Color, detalle o nota opcional"
              value={ideaNote}
              onChange={(e) => setIdeaNote(e.target.value)}
            />
            <button id="save-new-idea-btn" type="submit" className="btn btn-primary btn-sm">
              Añadir idea a mi lista
            </button>
          </form>
        )}

        {ideas.length === 0 ? (
          <div className="text-muted">Todavía no has añadido ideas concretas.</div>
        ) : (
          <div>
            {ideas.map((idea) => (
              <div key={idea.id} className="idea-item">
                <div>
                  <div className="idea-title">{idea.title}</div>
                  {(idea.price || idea.note) && (
                    <div className="idea-meta">
                      {idea.price ? `${idea.price}` : ''}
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
                      Ver referencia <ExternalLink size={13} />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-icon btn-icon--danger"
                  aria-label={`Eliminar idea ${idea.title}`}
                  onClick={() => handleRemoveIdea(idea.id)}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. TALLAS */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Ruler size={19} color="var(--primary)" />
            Tallas
          </h2>
        </div>
        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="size-ropa-input">Talla de ropa</label>
            <input
              id="size-ropa-input"
              type="text"
              className="input"
              placeholder="Ej.: M, L, 40…"
              value={tallas.ropa || ''}
              onChange={(e) => {
                setTallas({ ...tallas, ropa: e.target.value });
                setDirty(true);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="size-calzado-input">Talla de calzado</label>
            <input
              id="size-calzado-input"
              type="text"
              className="input"
              placeholder="Ej.: 39, 42…"
              value={tallas.calzado || ''}
              onChange={(e) => {
                setTallas({ ...tallas, calzado: e.target.value });
                setDirty(true);
              }}
            />
          </div>
        </div>
        <div className="field" style={{ marginTop: '0.8rem' }}>
          <label htmlFor="size-notas-input">Otras indicaciones</label>
          <input
            id="size-notas-input"
            type="text"
            className="input"
            placeholder="Ej.: prefiero prendas holgadas o algodón"
            value={tallas.notas || ''}
            onChange={(e) => {
              setTallas({ ...tallas, notas: e.target.value });
              setDirty(true);
            }}
          />
        </div>
      </section>

      {/* 4. NO QUIERO */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Ban size={19} color="var(--danger)" />
            No quiero
          </h2>
          <span className="count-badge">{noQuiero.length}</span>
        </div>
        <p className="card-desc">
          Cosas que ya tienes, que no te gustan o que conviene evitar.
        </p>

        <form
          className="inline-add-row"
          onSubmit={(e) => {
            e.preventDefault();
            addTag(newNoQuiero, noQuiero, setNoQuiero, setNewNoQuiero);
          }}
        >
          <input
            id="add-noquiero-input"
            type="text"
            className="input"
            placeholder="Ej.: perfumes, corbatas, tazas…"
            value={newNoQuiero}
            onChange={(e) => setNewNoQuiero(e.target.value)}
          />
          <button id="add-noquiero-btn" type="submit" className="btn btn-danger-soft">
            <Plus size={18} />
            Añadir
          </button>
        </form>

        {noQuiero.length > 0 && (
          <div className="tag-list">
            {noQuiero.map((tag, idx) => (
              <span key={`${tag}-${idx}`} className="tag tag--avoid">
                {tag}
                <button
                  type="button"
                  className="tag-remove"
                  aria-label={`Quitar ${tag}`}
                  onClick={() => removeTag(idx, noQuiero, setNoQuiero)}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {elfProps && (
        <div style={{ textAlign: 'center', marginTop: '0.6rem' }}>
          <MischievousElf {...elfProps} variant="inline" />
        </div>
      )}

      {/* BARRA DE GUARDADO */}
      <div className="save-bar">
        <span className="save-bar-status">
          {dirty ? 'Tienes cambios sin guardar' : 'Tu lista está al día'}
        </span>
        <button
          id="save-wishlist-btn"
          type="button"
          className={`btn btn-sm ${dirty ? 'btn-primary' : 'btn-sage'}`}
          disabled={saving}
          onClick={handleSave}
        >
          {dirty ? <Save size={16} /> : <Check size={16} />}
          {saving ? 'Guardando…' : dirty ? 'Guardar cambios' : 'Guardado'}
        </button>
      </div>
    </div>
  );
}
