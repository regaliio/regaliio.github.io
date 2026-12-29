import React from 'react';

export default function Logo({ size = 'md' }) {
  return (
    <span className={`brand-lockup ${size === 'lg' ? 'brand-lockup--lg' : ''}`} aria-label="REGALIO">
      <svg className="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#D94E3B" />
        <rect x="16" y="27" width="32" height="22" rx="5" fill="#FAF6F0" />
        <rect x="13" y="21" width="38" height="9" rx="4" fill="#F4D27A" />
        <rect x="29" y="21" width="6" height="28" fill="#D94E3B" />
        <path
          d="M32 21C27.5 21 21 18 22.5 13.5C23.7 10 29 12 32 21Z"
          stroke="#FAF6F0"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32 21C36.5 21 43 18 41.5 13.5C40.3 10 35 12 32 21Z"
          stroke="#FAF6F0"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="brand-wordmark">regalio</span>
    </span>
  );
}
