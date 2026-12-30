import React, { useCallback, useEffect, useState } from 'react';
import CodeEntry from './components/CodeEntry';
import ParticipantApp from './components/ParticipantApp';
import AdminPanel from './components/AdminPanel';
import Toast from './components/Toast';
import {
  ADMIN_TOKEN_KEY,
  ADMIN_DRAW_ID_KEY,
  invokeApi,
  PARTICIPANT_PRIVKEY_KEY,
  PARTICIPANT_TOKEN_KEY,
} from './lib/api';
import {
  createParticipantE2EEIdentity,
  decryptAssignmentPayload,
  unlockPrivateKeyWithPin,
} from './lib/e2ee';

function extractJoinCodeFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('g') || params.get('grupo');
    if (q && /^[A-Za-z0-9]{5,10}$/.test(q.trim())) {
      return q.trim().toUpperCase();
    }
    const hash = window.location.hash || '';
    const match = hash.match(/#\/?g\/([A-Za-z0-9]{5,10})/i);
    if (match) return match[1].toUpperCase();
  } catch {
    return null;
  }
  return null;
}

export default function App() {
  const [participantToken, setParticipantToken] = useState(
    () => localStorage.getItem(PARTICIPANT_TOKEN_KEY) || '',
  );
  const [privateKeyJwk, setPrivateKeyJwk] = useState(() => {
    try {
      const raw = localStorage.getItem(PARTICIPANT_PRIVKEY_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [participantData, setParticipantData] = useState(null);
  const [decryptedRecipient, setDecryptedRecipient] = useState(null);

  const [groupState, setGroupState] = useState(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState('');
  const [booting, setBooting] = useState(true);

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminToken, setAdminToken] = useState(
    () => localStorage.getItem(ADMIN_TOKEN_KEY) || '',
  );
  const [adminDrawId, setAdminDrawId] = useState(() => localStorage.getItem(ADMIN_DRAW_ID_KEY) || '');

  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, tone = 'default') => {
    const id = \`\${Date.now()}-\${Math.random()}\`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const tryDecryptEnvelope = useCallback(async (assignment, privJwk) => {
    if (!assignment?.revealed || !assignment?.envelope || !privJwk) {
      setDecryptedRecipient(null);
      return null;
    }
    try {
      const plain = await decryptAssignmentPayload(assignment.envelope, privJwk);
      setDecryptedRecipient(plain);
      return plain;
    } catch {
      setDecryptedRecipient(null);
      return null;
    }
  }, []);

  const handleLoadGroup = useCallback(async (joinCode) => {
    setEntryLoading(true);
    setEntryError('');
    try {
      const res = await invokeApi('get_group_by_join_code', { joinCode });
      setGroupState(res);
    } catch (err) {
      setEntryError(err.message || 'No se encontró ese grupo.');
    } finally {
      setEntryLoading(false);
    }
  }, []);

  const persistParticipantSession = useCallback(
    async (sessionToken, privJwk, data) => {
      localStorage.setItem(PARTICIPANT_TOKEN_KEY, sessionToken);
      localStorage.setItem(PARTICIPANT_PRIVKEY_KEY, JSON.stringify(privJwk));
      setParticipantToken(sessionToken);
      setPrivateKeyJwk(privJwk);
      setParticipantData(data);
      setGroupState(null);
      await tryDecryptEnvelope(data.assignment, privJwk);
    },
    [tryDecryptEnvelope],
  );

  const handleClaimProfile = useCallback(
    async ({ drawId, participant, pin, claimCode }) => {
      setEntryLoading(true);
      setEntryError('');
      try {
        const identity = await createParticipantE2EEIdentity({
          pin,
          drawId,
          participantId: participant.id,
        });
        const res = await invokeApi('participant_claim', {
          drawId,
          participantId: participant.id,
          claimCode,
          publicKey: identity.publicKeyJwk,
          encryptedPrivateKey: identity.encryptedPrivateKey,
          keySalt: identity.keySalt,
          keyIv: identity.keyIv,
          pinVerifier: identity.pinVerifier,
        });
        await persistParticipantSession(res.sessionToken, identity.privateKeyJwk, res.data);
        notify('Clave privada E2EE activada en tu dispositivo', 'success');
      } catch (err) {
        setEntryError(err.message || 'No se pudo activar tu perfil.');
      } finally {
        setEntryLoading(false);
      }
    },
    [notify, persistParticipantSession],
  );

  const handleLoginWithPin = useCallback(
    async ({ drawId, participant, pin }) => {
      setEntryLoading(true);
      setEntryError('');
      try {
        const bundle = await invokeApi('participant_get_key_bundle', {
          drawId,
          participantId: participant.id,
        });
        let unlocked;
        try {
          unlocked = await unlockPrivateKeyWithPin({
            pin,
            drawId,
            participantId: participant.id,
            ...bundle,
          });
        } catch {
          throw new Error('PIN incorrecto. No se pudo desbloquear tu clave privada.');
        }

        const res = await invokeApi('participant_login_pin', {
          drawId,
          participantId: participant.id,
          pinVerifier: unlocked.pinVerifier,
        });
        await persistParticipantSession(res.sessionToken, unlocked.privateKeyJwk, res.data);
      } catch (err) {
        setEntryError(err.message || 'PIN incorrecto.');
      } finally {
        setEntryLoading(false);
      }
    },
    [persistParticipantSession],
  );

  useEffect(() => {
    let active = true;
    async function boot() {
      const urlJoinCode = extractJoinCodeFromUrl();
      if (urlJoinCode && !participantToken) {
        await handleLoadGroup(urlJoinCode);
        if (active) setBooting(false);
        return;
      }

      if (participantToken && privateKeyJwk) {
        try {
          const res = await invokeApi('participant_bootstrap', {}, participantToken);
          if (active) {
            setParticipantData(res.data);
            await tryDecryptEnvelope(res.data.assignment, privateKeyJwk);
          }
        } catch {
          localStorage.removeItem(PARTICIPANT_TOKEN_KEY);
          localStorage.removeItem(PARTICIPANT_PRIVKEY_KEY);
          if (active) {
            setParticipantToken('');
            setPrivateKeyJwk(null);
          }
        }
      }

      if (active) setBooting(false);
    }

    boot();
    return () => {
      active = false;
    };
  }, []);

  const handleRevealAssignment = async () => {
    if (!privateKeyJwk) {
      notify('Vuelve a entrar con tu PIN para descifrar tu sobre.', 'error');
      return;
    }
    const res = await invokeApi('participant_reveal_assignment', {}, participantToken);
    const plain = await decryptAssignmentPayload(res.assignment.envelope, privateKeyJwk);
    setDecryptedRecipient(plain);
    setParticipantData((prev) => ({
      ...prev,
      assignment: res.assignment,
      me: { ...prev.me, hasRevealedAssignment: true, revealedAt: res.assignment.revealedAt },
    }));
  };

  const handleSaveWishlist = async (wishlist) => {
    const res = await invokeApi('participant_save_wishlist', { wishlist }, participantToken);
    setParticipantData((prev) => ({ ...prev, myWishlist: res.myWishlist }));
    notify('¡Lista de deseos guardada!', 'success');
  };

  const handleCatchElf = async (elfKey, points, emoji) => {
    try {
      const res = await invokeApi('participant_catch_elf', { elfKey, points }, participantToken);
      if (res.alreadyCaught) return;
      setParticipantData((prev) => ({
        ...prev,
        me: { ...prev.me, elfPoints: res.elfPoints },
        caughtElves: [...(prev.caughtElves || []), elfKey],
        ranking: res.ranking || prev.ranking,
      }));
      notify(\`\${emoji} ¡Atrapado! +\${res.awarded} puntos\`, 'gold');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleParticipantLogout = async () => {
    try {
      if (participantToken) await invokeApi('logout', {}, participantToken);
    } catch {
      // noop
    }
    localStorage.removeItem(PARTICIPANT_TOKEN_KEY);
    localStorage.removeItem(PARTICIPANT_PRIVKEY_KEY);
    setParticipantToken('');
    setPrivateKeyJwk(null);
    setParticipantData(null);
    setDecryptedRecipient(null);
  };

  const handleAdminLoginSuccess = (token, drawId) => {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    if (drawId) { localStorage.setItem(ADMIN_DRAW_ID_KEY, drawId); setAdminDrawId(drawId); }
    setAdminToken(token);
  };

  const handleAdminLogout = async () => {
    try {
      if (adminToken) await invokeApi('logout', {}, adminToken);
    } catch {
      // noop
    }
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_DRAW_ID_KEY);
    setAdminDrawId('');
    setAdminToken('');
    setAdminOpen(false);
  };

  if (booting) {
    return (
      <div className="landing-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <p className="text-muted">Preparando REGALIO…</p>
      </div>
    );
  }

  return (
    <>
      <Toast toasts={toasts} />

      {adminOpen && adminToken ? (
        <AdminPanel
          adminToken={adminToken}
          adminDrawId={adminDrawId}
          onLoginSuccess={handleAdminLoginSuccess}
          onLogout={handleAdminLogout}
          onClose={() => setAdminOpen(false)}
          notify={notify}
        />
      ) : participantData ? (
        <ParticipantApp
          data={participantData}
          decryptedRecipient={decryptedRecipient}
          onRevealAssignment={handleRevealAssignment}
          onSaveWishlist={handleSaveWishlist}
          onCatchElf={handleCatchElf}
          onLogout={handleParticipantLogout}
        />
      ) : (
        <CodeEntry
          groupState={groupState}
          onLoadGroup={handleLoadGroup}
          onClearGroup={() => {
            setGroupState(null);
            setEntryError('');
          }}
          onClaimProfile={handleClaimProfile}
          onLoginWithPin={handleLoginWithPin}
          onOpenAdmin={() => setAdminOpen(true)}
          loading={entryLoading}
          error={entryError}
        />
      )}

      {adminOpen && !adminToken && (
        <AdminPanel
          adminToken=""
          adminDrawId={adminDrawId}
          onLoginSuccess={handleAdminLoginSuccess}
          onLogout={handleAdminLogout}
          onClose={() => setAdminOpen(false)}
          notify={notify}
        />
      )}
    </>
  );
}
