import React from 'react';
import type { ShapeKind } from '../types/notes';
import { SHAPE_CATALOG } from '../utils/shapeGeometry';

interface ShapePickerGridProps {
  activeShapeKind: ShapeKind;
  onSelectShape: (kind: ShapeKind) => void;
  dark?: boolean;
}

export const ShapeGlyph: React.FC<{ kind: ShapeKind; className?: string }> = ({
  kind,
  className = 'w-4 h-4',
}) => {
  switch (kind) {
    case 'rectangle':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
          <rect x="4" y="5" width="16" height="14" />
        </svg>
      );
    case 'rounded-rect':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
          <rect x="4" y="5" width="16" height="14" rx="4" />
        </svg>
      );
    case 'ellipse':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
          <ellipse cx="12" cy="12" rx="8" ry="6.5" />
        </svg>
      );
    case 'triangle':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="12,4 20,19 4,19" />
        </svg>
      );
    case 'right-triangle':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="5,4 20,19 5,19" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="12,3 21,12 12,21 3,12" />
        </svg>
      );
    case 'pentagon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="12,3 20.5,9.2 17.3,19.5 6.7,19.5 3.5,9.2" />
        </svg>
      );
    case 'hexagon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={className}>
          <polygon points="12,3 14.9,8.9 21.4,9.8 16.7,14.4 17.8,20.8 12,17.8 6.2,20.8 7.3,14.4 2.6,9.8 9.1,8.9" />
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <path d="M12 20.3s-7.2-4.6-8.6-9.1C2.3 7.8 4.8 4.8 8 4.8c2 0 3.4 1.1 4 2.3.6-1.2 2-2.3 4-2.3 3.2 0 5.7 3 4.6 6.4-1.4 4.5-8.6 9.1-8.6 9.1z" />
        </svg>
      );
    case 'callout':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className}>
          <polygon points="4,4 20,4 20,16 10,16 6.5,20 7,16 4,16" />
        </svg>
      );
    case 'line':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className}>
          <line x1="4" y1="19" x2="20" y2="5" />
        </svg>
      );
    case 'dashed-line':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="3.5 3.5" className={className}>
          <line x1="4" y1="19" x2="20" y2="5" />
        </svg>
      );
    case 'arrow':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <line x1="5" y1="19" x2="19" y2="5" />
          <polyline points="10,5 19,5 19,14" />
        </svg>
      );
    case 'double-arrow':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <line x1="5" y1="19" x2="19" y2="5" />
          <polyline points="12,5 19,5 19,12" />
          <polyline points="5,12 5,19 12,19" />
        </svg>
      );
    case 'axes':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <line x1="12" y1="21" x2="12" y2="3" />
          <polyline points="9,6 12,3 15,6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <polyline points="18,9 21,12 18,15" />
        </svg>
      );
  }
};

export const ShapePickerGrid: React.FC<ShapePickerGridProps> = ({
  activeShapeKind,
  onSelectShape,
  dark = false,
}) => {
  return (
    <div
      data-testid="shape-picker-grid"
      className={`w-44 rounded-xl border shadow-2xl p-2 space-y-1.5 ${
        dark
          ? 'bg-[#1F2128] border-white/15 text-slate-100'
          : 'bg-white border-slate-200 text-slate-800'
      }`}
    >
      <div className="flex items-center justify-between px-0.5">
        <span
          className={`text-[10px] font-semibold uppercase tracking-wide ${
            dark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          Shapes
        </span>
        <span className="text-[10px] text-slate-400 truncate max-w-[96px]">
          {SHAPE_CATALOG.find((s) => s.kind === activeShapeKind)?.label ?? 'Shape'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {SHAPE_CATALOG.map((item) => {
          const selected = activeShapeKind === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              onClick={() => onSelectShape(item.kind)}
              aria-label={item.label}
              aria-pressed={selected}
              title={item.label}
              className={`h-7 rounded-md flex items-center justify-center transition-colors ${
                selected
                  ? dark
                    ? 'bg-[#197B8C] text-white ring-1 ring-cyan-300/50'
                    : 'bg-blue-100 text-blue-700 ring-1 ring-blue-300'
                  : dark
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShapeGlyph kind={item.kind} className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
