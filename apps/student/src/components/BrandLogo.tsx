import React from 'react';

export type LogoVariant = 'primary' | 'icon' | 'white' | 'dark';

export function KnowledgeTreeIcon({
  mode = 'auto',
  className = 'w-10 h-10',
}: {
  mode?: 'auto' | 'white' | 'dark';
  className?: string;
}) {
  const isWhite = mode === 'white';
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} shrink-0`}
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle Setu (Bridge) Base Arch */}
      <path
        d="M8 53 C16 45, 48 45, 56 53"
        stroke={isWhite ? '#60A5FA' : '#3155D9'}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M16 49.5 V54 M48 49.5 V54 M7 55.5 H57"
        stroke={isWhite ? '#CBD5E1' : '#10192E'}
        className={mode === 'auto' ? 'dark:stroke-slate-300' : ''}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Open Book */}
      <path
        d="M13 38 C20 35.5, 27.5 36.8, 32 40.5 C36.5 36.8, 44 35.5, 51 38 L49.5 47.5 C43.5 45.2, 36.8 46.2, 32 49 C27.2 46.2, 20.5 45.2, 14.5 47.5 Z"
        fill={isWhite ? '#1E293B' : '#FFFFFF'}
        stroke={isWhite ? '#93C5FD' : '#3155D9'}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M32 40.5 V49"
        stroke={isWhite ? '#93C5FD' : '#3155D9'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M17.5 42.2 C22 41, 26.5 41.5, 29.5 43.2 M46.5 42.2 C42 41, 37.5 41.5, 34.5 43.2"
        stroke="#F5A623"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Knowledge Tree Trunk & Branches */}
      <path
        d="M32 40.5 C32 34, 32 28, 32 21"
        stroke={isWhite ? '#F8FAFC' : '#10192E'}
        className={mode === 'auto' ? 'dark:stroke-slate-100' : ''}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M32 32 C28 28.5, 24 26.5, 20.5 23.5 M32 30.5 C36 27.5, 40 25.5, 43.5 22.5"
        stroke={isWhite ? '#F8FAFC' : '#10192E'}
        className={mode === 'auto' ? 'dark:stroke-slate-100' : ''}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M32 26 C29.5 23, 27.5 20, 26.5 17 M32 26 C34.5 23, 36.5 20, 37.5 17"
        stroke={isWhite ? '#F8FAFC' : '#10192E'}
        className={mode === 'auto' ? 'dark:stroke-slate-100' : ''}
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Colorful Leaves Canopy */}
      <path d="M32 7 C35 10.5, 35 15, 32 18 C29 15, 29 10.5, 32 7 Z" fill="#F5A623" />
      <path d="M23.5 10.5 C27 12.2, 28.2 16, 26.2 19 C22.8 17.5, 21.6 13.8, 23.5 10.5 Z" fill="#16A36A" />
      <path d="M40.5 10.5 C42.4 13.8, 41.2 17.5, 37.8 19 C35.8 16, 37 12.2, 40.5 10.5 Z" fill="#3155D9" />
      <path d="M14.5 17.5 C18.5 17.5, 21.5 20.2, 21 23.8 C17.2 23.8, 14.2 21, 14.5 17.5 Z" fill="#F97316" />
      <path d="M49.5 17.5 C49.8 21, 46.8 23.8, 43 23.8 C42.5 20.2, 45.5 17.5, 49.5 17.5 Z" fill="#16A36A" />
      <path d="M14.5 27.2 C17.8 25.5, 21.5 26.8, 22.8 29.8 C19.5 31.2, 15.8 30, 14.5 27.2 Z" fill="#3155D9" />
      <path d="M49.5 27.2 C48.2 30, 44.5 31.2, 41.2 29.8 C42.5 26.8, 46.2 25.5, 49.5 27.2 Z" fill="#F97316" />
      <circle cx="27.5" cy="23.5" r="2.5" fill="#F5A623" />
      <circle cx="36.5" cy="23.5" r="2.5" fill="#22C55E" />
    </svg>
  );
}

export function BrandLogo({
  variant,
  lightText = false,
  subtitle = 'Seekho. Badho. Safal Bano.',
  size = 'md',
}: {
  variant?: LogoVariant;
  lightText?: boolean;
  subtitle?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const resolvedVariant: LogoVariant = variant || (lightText ? 'white' : 'primary');
  const iconSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  const iconMode =
    resolvedVariant === 'white' ? 'white' : resolvedVariant === 'dark' ? 'dark' : 'auto';

  if (resolvedVariant === 'icon') {
    return <KnowledgeTreeIcon mode={iconMode} className={iconSize} />;
  }

  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <div
        className={`rounded-xl p-1 flex items-center justify-center shrink-0 ${
          resolvedVariant === 'white'
            ? 'bg-white/10 border border-white/15'
            : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-xs'
        }`}
      >
        <KnowledgeTreeIcon mode={iconMode} className={iconSize} />
      </div>
      <div className="leading-tight">
        <div
          className={`font-display font-extrabold tracking-wide ${
            size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg'
          } ${
            resolvedVariant === 'white'
              ? 'text-white'
              : resolvedVariant === 'dark'
                ? 'text-[#10192E]'
                : 'text-[#10192E] dark:text-white'
          }`}
        >
          GURUKUL<span className="text-[#F5A623]">SETU</span>
        </div>
        {subtitle && (
          <div
            className={`text-[10.5px] font-semibold tracking-wide ${
              resolvedVariant === 'white'
                ? 'text-slate-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
