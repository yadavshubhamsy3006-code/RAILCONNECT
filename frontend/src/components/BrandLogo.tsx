import { useState } from 'react';

export function BrandLogo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B2545] via-[#1D4ED8] to-[#0EA5E9] text-white shadow-md ring-1 ring-white/20">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
          <rect x="5" y="3" width="14" height="13.5" rx="3" />
          <path d="M5 9.5h14" />
          <path d="M12 3v6.5" />
          <circle cx="8.5" cy="13" r="1" fill="currentColor" />
          <circle cx="15.5" cy="13" r="1" fill="currentColor" />
          <path d="M7.5 16.5L5.5 20.5M16.5 16.5l2 4M8.5 19.5h7" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className={`text-base font-extrabold tracking-tight sm:text-lg ${light ? 'text-white' : 'text-[#0B2545]'}`}>
          RAIL<span className={light ? 'text-sky-300' : 'text-[#1D4ED8]'}>CONNECT</span>
        </div>
        <div
          className={`text-[10px] font-bold tracking-[0.18em] uppercase ${
            light ? 'text-emerald-300' : 'text-[#15803D]'
          }`}
        >
          SMART RAIL OPS
        </div>
      </div>
    </div>
  );
}

/**
 * Displays the official IRCTC emblem in its original appearance without modifying it.
 * Falls back cleanly to a text label if the external image cannot be loaded offline.
 */
export function IrctcOfficialLogo({ compact = false }: { compact?: boolean }) {
  const [idx, setIdx] = useState(0);
  const sources = [
    '/images/irctc-logo.png',
    'https://www.irctc.co.in/nget/assets/images/secondry-logo.png',
    'https://upload.wikimedia.org/wikipedia/en/thumb/4/45/IRCTC_Logo.svg/200px-IRCTC_Logo.svg.png',
  ];

  const handleError = () => {
    setIdx((prev) => prev + 1);
  };

  if (idx >= sources.length) {
    return (
      <span
        className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0B2545] shadow-xs"
        title="Official IRCTC Reference"
      >
        IRCTC
      </span>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white shadow-xs ${
        compact ? 'px-2 py-1' : 'px-3 py-1.5'
      }`}
      title="Official IRCTC Branding"
    >
      <img
        src={sources[idx]}
        alt="Official IRCTC Logo"
        onError={handleError}
        className={`${compact ? 'h-6' : 'h-8'} w-auto object-contain`}
      />
      {!compact && (
        <span className="border-l border-slate-200 pl-2 text-[10px] font-semibold leading-tight text-slate-500">
          Indian Railways
          <br />
          IRCTC Reference
        </span>
      )}
    </div>
  );
}
