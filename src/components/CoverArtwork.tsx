import React from 'react';
import { BookOpen, FileText } from 'lucide-react';
import type { CoverStyle } from '../types/notes';

interface CoverArtworkProps {
  title: string;
  subtitle: string;
  metaText: string;
  coverColor: string;
  coverStyle?: CoverStyle;
  isPdf?: boolean;
  isNavy?: boolean;
  compact?: boolean;
}

export const CoverArtwork: React.FC<CoverArtworkProps> = ({
  title,
  subtitle,
  metaText,
  coverColor,
  coverStyle = 'classic-spine',
  isPdf = false,
  isNavy = true,
  compact = false,
}) => {
  const bg = isPdf ? (isNavy ? '#2A2F3A' : '#F1F5F9') : coverColor;
  const isLightCover = isPdf && !isNavy;

  return (
    <div
      className={`relative w-full text-left flex flex-col justify-between overflow-hidden ${
        compact ? 'h-32 p-3 pl-6 rounded-xl' : 'h-40 p-4 pl-7'
      }`}
      style={{ backgroundColor: bg }}
    >
      {/* Book binding spine crease */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3.5 bg-black/22 border-r border-white/12 z-10"
      />

      {/* Cover Style Decorative Layout */}
      {!isPdf && coverStyle === 'linen-band' && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 right-5 w-3.5 bg-white/16 border-x border-white/15"
        />
      )}

      {!isPdf && coverStyle === 'leather-framed' && (
        <span
          aria-hidden="true"
          className="absolute inset-2.5 left-5 rounded-md border border-dashed border-amber-200/45 pointer-events-none"
        />
      )}

      {!isPdf && coverStyle === 'academic-grid' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 left-3.5 opacity-22 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        />
      )}

      {!isPdf && coverStyle === 'minimal-editorial' && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-black/18 border-t border-white/15 pointer-events-none"
        />
      )}

      {!isPdf && coverStyle === 'botanical-duo' && (
        <>
          <span
            aria-hidden="true"
            className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/12 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-8 -bottom-8 w-20 h-20 rounded-full bg-black/15 pointer-events-none"
          />
        </>
      )}

      {!isPdf && coverStyle === 'midnight-foil' && (
        <span
          aria-hidden="true"
          className="absolute inset-2 left-5 rounded-sm border-2 border-amber-300/45 pointer-events-none"
        />
      )}

      {!isPdf && coverStyle === 'kraft-field' && (
        <>
          <span
            aria-hidden="true"
            className="absolute top-3 left-6 right-4 h-px bg-white/25 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute top-5 left-6 w-12 h-1 rounded-full bg-white/30 pointer-events-none"
          />
        </>
      )}

      <div className="relative z-10 flex items-center justify-between">
        <span
          className={`text-[11px] font-medium ${
            isPdf ? (isLightCover ? 'text-slate-600' : 'text-slate-300') : 'text-white/85'
          }`}
        >
          {subtitle}
        </span>
        {isPdf ? (
          <FileText className={`w-4 h-4 ${isLightCover ? 'text-blue-700' : 'text-blue-300'}`} />
        ) : (
          <BookOpen className="w-4 h-4 text-white/85" />
        )}
      </div>

      {/* Tactile Paper Label Plate */}
      <div
        className={`relative z-10 rounded-lg px-3 py-2 ${
          isPdf
            ? isLightCover
              ? 'bg-white text-slate-900 border border-slate-200'
              : 'bg-[#1B1E26] text-white border border-white/10'
            : 'bg-[#FAF6E8] text-slate-900 shadow-xs'
        }`}
      >
        <div className="text-xs font-bold truncate">{title}</div>
        <div className="text-[10px] text-slate-500 tabular-nums mt-0.5">{metaText}</div>
      </div>
    </div>
  );
};
