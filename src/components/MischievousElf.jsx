import React from 'react';

export default function MischievousElf({
  elfKey,
  emoji = '🧝',
  label = '¡Atrápame!',
  points = 10,
  caughtElves = [],
  onCatch,
  variant = 'floating',
}) {
  if (!elfKey || caughtElves.includes(elfKey)) {
    return null;
  }

  return (
    <button
      type="button"
      className={`elf-spot ${variant === 'floating' ? 'elf-spot--floating' : 'elf-spot--inline'}`}
      onClick={() => onCatch(elfKey, points, emoji)}
      aria-label={`Atrapar elfo travieso y ganar ${points} puntos`}
      title={`¡${label} (+${points} pts)!`}
    >
      <span className="elf-emoji" aria-hidden="true">{emoji}</span>
      <span>+{points} pts</span>
    </button>
  );
}
