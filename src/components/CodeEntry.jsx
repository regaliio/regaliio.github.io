import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import Logo from './Logo';
import { demoJoinCode, isDemoMode } from '../lib/api';

export default function CodeEntry({
  groupState,
  onLoadGroup,
  onClearGroup,
  onClaimProfile,
  onLoginWithPin,
  onOpenAdmin,
  loading,
  error,
}) {
  const [joinCode, setJoinCode] = useState(demoJoinCode || '');
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [pin, setPin] = useState('');
  const [claimCode, setClaimCode] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setSelectedPerson(null);
    setPin('');
    setClaimCode('');
    setPinConfirm('');
    setLocalError('');
  }, [groupState?.draw?.id]);

  const handleGroupSubmit = (e) => {
    e.preventDefault();
    setLocalError('');
    if (joinCode.trim().length >= 5) {
      onLoadGroup(joinCode.trim().toUpperCase());
    }
  };

  const handlePersonSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    const cleanPin = pin.trim();
    if (cleanPin.length < 4) {
      setLocalError('El PIN debe tener al menos 4 caracteres o números.');
      return;
    }

    if (!selectedPerson.is_claimed) {
      if (claimCode.trim().length !== 5) {
        setLocalError('Introduce el código personal de 5 caracteres que te ha enviado el organizador.');
        return;
      }
      if (cleanPin !== pinConfirm.trim()) {
        setLocalError('Los dos PIN no coinciden.');
        return;
      }
      await onClaimProfile({
        drawId: groupState.draw.id,
        participant: selectedPerson,
        pin: cleanPin,
        claimCode: claimCode.trim().toUpperCase(),
      });
    } else {
      await onLoginWithPin({
        drawId: groupState.draw.id,
        participant: selectedPerson,
        pin: cleanPin,
      });
    }
  };

  const shownError = localError || error;

  return (
    <main className="landing-shell">
      <div className="landing-top">
        <Logo size="lg" />
      </div>

      <section className="landing-center">
        {!groupState ? (
          <>
            <h1 className="landing-title">Tu amigo invisible, de verdad secreto.</h1>
            <p className="landing-subtitle">
              Cada participante crea su propio PIN en su móvil. Ni siquiera el organizador puede ver a quién te toca regalar.
            </p>

            <form className="landing-card" onSubmit={handleGroupSubmit} noValidate>
              <div className="code-label">
                <label htmlFor="group-code-input">Código del grupo</label>
                <span className="text-xs">Te lo comparte el grupo</span>
              </div>

              <input
                id="group-code-input"
                type="text"
                className="code-input"
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
                }
                placeholder="NAV26"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={10}
              />

              {shownError && (
                <div className="form-error" role="alert">
                  {shownError}
                </div>
              )}

              <button
                id="load-group-btn"
                type="submit"
                className="btn btn-primary btn-lg btn-block"
                disabled={loading || joinCode.trim().length < 5}
              >
                {loading ? 'Buscando grupo…' : 'Entrar al grupo'}
                {!loading && <ArrowRight size={19} />}
              </button>

              {isDemoMode && demoJoinCode && (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.15rem' }}>
                  <button
                    type="button"
                    id="try-demo-group-btn"
                    className="demo-hint-link"
                    onClick={() => onLoadGroup(demoJoinCode)}
                  >
                    <Sparkles size={14} />
                    Abrir demo Regalio Navidad 2026 ({demoJoinCode})
                  </button>
                </div>
              )}
            </form>
          </>
        ) : !selectedPerson ? (
          <>
            <h1 className="landing-title">{groupState.draw.name}</h1>
            <p className="landing-subtitle">
              Elige tu nombre para activar tu acceso privado o entrar con tu PIN.
            </p>

            <div className="landing-card" style={{ gap: '0.75rem' }}>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ paddingLeft: 0 }}
                  onClick={onClearGroup}
                >
                  <ArrowLeft size={16} /> Cambiar grupo
                </button>
                <span className="text-xs" style={{ fontWeight: 700 }}>
                  Grupo: {groupState.draw.join_code}
                </span>
              </div>

              <div className="stack-sm" style={{ maxHeight: '340px', overflowY: 'auto', paddingRight: '2px' }}>
                {groupState.participants.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="participant-pick-btn"
                    onClick={() => {
                      setSelectedPerson(p);
                      setPin('');
                      setClaimCode('');
                      setPinConfirm('');
                      setLocalError('');
                    }}
                  >
                    <span className="accordion-name" style={{ fontSize: '0.98rem' }}>
                      <span className="avatar-circle" aria-hidden="true">
                        {p.name.slice(0, 2).toUpperCase()}
                      </span>
                      {p.name}
                    </span>
                    <span className={`count-badge ${p.is_claimed ? 'count-badge--filled' : ''}`}>
                      {p.is_claimed ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={12} /> Listo
                        </span>
                      ) : (
                        'Activar'
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <h1 className="landing-title">Hola, {selectedPerson.name}</h1>
            <p className="landing-subtitle">
              {selectedPerson.is_claimed
                ? 'Introduce el PIN secreto que creaste para desbloquear tu sorteo en este dispositivo.'
                : 'Introduce tu código personal y crea un PIN. El código personal evita que otra persona active tu perfil.'}
            </p>

            <form className="landing-card" onSubmit={handlePersonSubmit} noValidate>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
                onClick={() => {
                  setSelectedPerson(null);
                  setLocalError('');
                }}
              >
                <ArrowLeft size={16} /> No soy {selectedPerson.name}
              </button>

              {!selectedPerson.is_claimed && (
                <div className="field">
                  <label htmlFor="personal-claim-code">Código personal (5 caracteres)</label>
                  <input
                    id="personal-claim-code"
                    type="text"
                    className="input"
                    style={{ height: '56px', textAlign: 'center', fontSize: '1.25rem', letterSpacing: '0.2em', textTransform: 'uppercase' }}
                    placeholder="A7K2P"
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                    autoComplete="one-time-code"
                    maxLength={5}
                    required
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="personal-pin-input">
                  {selectedPerson.is_claimed ? 'Tu PIN secreto' : 'Crea tu PIN secreto'}
                </label>
                <input
                  id="personal-pin-input"
                  type="password"
                  className="input"
                  style={{ height: '56px', textAlign: 'center', fontSize: '1.35rem', letterSpacing: '0.2em' }}
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.slice(0, 24))}
                  autoComplete={selectedPerson.is_claimed ? 'current-password' : 'new-password'}
                  autoFocus
                  required
                />
              </div>

              {!selectedPerson.is_claimed && (
                <div className="field">
                  <label htmlFor="personal-pin-confirm">Repite tu PIN</label>
                  <input
                    id="personal-pin-confirm"
                    type="password"
                    className="input"
                    style={{ height: '56px', textAlign: 'center', fontSize: '1.35rem', letterSpacing: '0.2em' }}
                    placeholder="••••"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.slice(0, 24))}
                    autoComplete="new-password"
                    required
                  />
                </div>
              )}

              {isDemoMode && selectedPerson.is_claimed && groupState.draw.join_code === demoJoinCode && (
                <div
                  className="text-xs"
                  style={{
                    background: 'var(--gold-soft)',
                    padding: '0.5rem 0.75rem',
                    borderRadius: 'var(--r-sm)',
                    color: 'var(--gold-deep)',
                  }}
                >
                  PIN de la demo local: <strong>1234</strong>
                </div>
              )}

              {shownError && (
                <div className="form-error" role="alert">
                  {shownError}
                </div>
              )}

              <button
                id="submit-pin-btn"
                type="submit"
                className="btn btn-primary btn-lg btn-block"
                disabled={loading || (!selectedPerson.is_claimed && claimCode.length !== 5)}
              >
                {loading
                  ? 'Protegiendo tu clave…'
                  : selectedPerson.is_claimed
                    ? 'Desbloquear y entrar'
                    : 'Activar mi clave privada'}
                {!loading && <KeyRound size={18} />}
              </button>

              <p className="text-xs" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldCheck size={14} color="var(--sage)" style={{ flexShrink: 0 }} />
                Cifrado en tu dispositivo (ECDH P-256). El servidor solo guarda un sobre cifrado ilegible.
              </p>
            </form>
          </>
        )}

        <div className="landing-promises" aria-label="Ventajas de REGALIO">
          <span><ShieldCheck size={15} /> Cero conocimiento</span>
          <span><Smartphone size={15} /> Pensado para móvil</span>
          <span><KeyRound size={15} /> PIN propio</span>
        </div>
      </section>

      <footer className="landing-footer">
        <div style={{ width: '100%', maxWidth: '340px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem' }}>
          <button
            id="open-admin-btn"
            type="button"
            className="btn btn-secondary btn-block"
            onClick={onOpenAdmin}
          >
            <Plus size={18} />
            Crear nuevo sorteo
          </button>
          <span className="text-xs">¿Organizas el amigo invisible? Accede al panel de organización.</span>
        </div>
        {isDemoMode && (
          <span className="text-xs">Modo vista previa local (sin Supabase conectado)</span>
        )}
      </footer>
    </main>
  );
}
