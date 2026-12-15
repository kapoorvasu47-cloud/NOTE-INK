import type { CoverStyle, PaperStyle } from '../types/notes';

export const PAPER_TEMPLATE_LIST: Array<{
  id: PaperStyle;
  label: string;
  category: 'Classic' | 'Study & Planning' | 'Creative';
}> = [
  { id: 'cream-grid', label: 'Cream Graph', category: 'Classic' },
  { id: 'dot', label: 'Dot Grid', category: 'Classic' },
  { id: 'white-grid', label: 'White Grid', category: 'Classic' },
  { id: 'ruled', label: 'Ruled Lines', category: 'Classic' },
  { id: 'blank', label: 'Blank Page', category: 'Classic' },
  { id: 'cornell', label: 'Cornell Notes', category: 'Study & Planning' },
  { id: 'weekly-planner', label: 'Weekly Planner', category: 'Study & Planning' },
  { id: 'daily-journal', label: 'Daily Journal', category: 'Study & Planning' },
  { id: 'checklist', label: 'Action Checklist', category: 'Study & Planning' },
  { id: 'isometric', label: 'Isometric 3D', category: 'Creative' },
  { id: 'music-staff', label: 'Music Staff', category: 'Creative' },
];

export const PAPER_STYLE_LABEL_MAP: Record<PaperStyle, string> = Object.fromEntries(
  PAPER_TEMPLATE_LIST.map((t) => [t.id, t.label])
) as Record<PaperStyle, string>;

export const COVER_LAYOUT_LIST: Array<{
  id: CoverStyle;
  label: string;
}> = [
  { id: 'classic-spine', label: 'Classic Bound' },
  { id: 'linen-band', label: 'Linen Ribbon' },
  { id: 'leather-framed', label: 'Leather Frame' },
  { id: 'academic-grid', label: 'Academic Grid' },
  { id: 'minimal-editorial', label: 'Editorial Split' },
  { id: 'botanical-duo', label: 'Botanical Arch' },
  { id: 'midnight-foil', label: 'Foil Border' },
  { id: 'kraft-field', label: 'Field Journal' },
];

export const EXPANDED_COVER_COLORS = [
  '#1D396C', // Classic Navy
  '#2F5E4E', // Forest Green
  '#7C2D12', // Terracotta Leather
  '#4C1D95', // Deep Plum
  '#334155', // Slate Charcoal
  '#B45309', // Warm Ochre
  '#0F766E', // Sea Teal
  '#9D174D', // Berry Rose
  '#4338CA', // Indigo Ink
  '#78716C', // Warm Taupe
];
