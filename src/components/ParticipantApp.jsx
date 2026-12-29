import React, { useCallback, useState } from 'react';
import { CalendarDays, Gift, LogOut, Users } from 'lucide-react';
import Logo from './Logo';
import RevealCard from './RevealCard';
import WishlistEditor from './WishlistEditor';
import OtherWishlists from './OtherWishlists';
import EventInfo from './EventInfo';
import ElvesProfile from './ElvesProfile';
import MischievousElf from './MischievousElf';

export default function ParticipantApp({
  data,
  decryptedRecipient,
  onRevealAssignment,
  onSaveWishlist,
  onCatchElf,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('wishlist');
  const [elvesOpen, setElvesOpen] = useState(false);
  const [openOtherId, setOpenOtherId] = useState(null);

  const handleViewRecipientList = useCallback((recipientId) => {
    setOpenOtherId(recipientId);
    setActiveTab('others');
  }, []);

  const clearInitialOpen = useCallback(() => {
    setOpenOtherId(null);
  }, []);

  const { draw, me, assignment, myWishlist, othersWishlists, ranking, caughtElves, participantCount } = data;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Logo />
          <div className="header-actions">
            <button
              type="button"
              id="open-elves-profile-btn"
              className="elf-pill"
              onClick={() => setElvesOpen(true)}
              aria-label="Mis elfos traviesos y ranking"
            >
              <span aria-hidden="true">🎅</span>
              {me.elfPoints} pts
            </button>
            <button
              type="button"
              id="participant-logout-btn"
              className="btn-icon"
              onClick={onLogout}
              title="Salir o cambiar código"
              aria-label="Salir o cambiar código"
            >
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </header>

      <main className="page-wrap">
        <div className="greeting-bar">
          <div>
            <div className="greeting-eyebrow">{draw.name}</div>
            <h1 className="greeting-name">Hola, {me.name}</h1>
          </div>
        </div>

        {/* TARJETA PROTAGONISTA: siempre accesible y nunca revelada al entrar */}
        <RevealCard
          assignment={assignment}
          decryptedRecipient={decryptedRecipient}
          isDrawn={draw.is_drawn}
          onReveal={onRevealAssignment}
          onViewRecipientList={handleViewRecipientList}
        />

        {/* CONTENIDO DE LAS 3 SECCIONES PRINCIPALES */}
        {activeTab === 'wishlist' && (
          <WishlistEditor
            wishlist={myWishlist}
            onSave={onSaveWishlist}
            elfProps={{
              elfKey: 'elf-wishlist-1',
              emoji: '🧝',
              points: 10,
              caughtElves,
              onCatch: onCatchElf,
            }}
          />
        )}

        {activeTab === 'others' && (
          <OtherWishlists
            others={othersWishlists}
            budget={draw.budget_text}
            initialOpenId={openOtherId}
            onClearInitialOpen={clearInitialOpen}
            elfProps={{
              elfKey: 'elf-others-1',
              emoji: '🤶',
              points: 15,
              caughtElves,
              onCatch: onCatchElf,
            }}
          />
        )}

        {activeTab === 'event' && (
          <EventInfo
            draw={draw}
            participantCount={participantCount}
            onOpenElves={() => setElvesOpen(true)}
            elfProps={{
              elfKey: 'elf-event-1',
              emoji: '🎅',
              points: 20,
              caughtElves,
              onCatch: onCatchElf,
            }}
          />
        )}
      </main>

      {/* Elfo flotante sutil (uno por sesión/sorteo, desaparece al atraparlo) */}
      <MischievousElf
        elfKey="elf-corner-1"
        emoji="🧝‍♂️"
        points={15}
        caughtElves={caughtElves}
        onCatch={onCatchElf}
        variant="floating"
      />

      {/* NAVEGACIÓN PRINCIPAL EN 3 SECCIONES */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        <div className="bottom-nav-inner">
          <button
            type="button"
            id="tab-wishlist-btn"
            className={`nav-tab ${activeTab === 'wishlist' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('wishlist')}
          >
            <Gift size={19} />
            <span>Mi lista</span>
          </button>
          <button
            type="button"
            id="tab-others-btn"
            className={`nav-tab ${activeTab === 'others' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('others')}
          >
            <Users size={19} />
            <span>Otras listas</span>
          </button>
          <button
            type="button"
            id="tab-event-btn"
            className={`nav-tab ${activeTab === 'event' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('event')}
          >
            <CalendarDays size={19} />
            <span>Evento</span>
          </button>
        </div>
      </nav>

      <ElvesProfile
        open={elvesOpen}
        onClose={() => setElvesOpen(false)}
        myPoints={me.elfPoints}
        caughtElves={caughtElves}
        ranking={ranking}
      />
    </div>
  );
}
