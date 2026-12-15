import type { ToolType } from '../types/notes';

export function buildInkCursorCss(
  tool: ToolType,
  color: string,
  strokeWidth: number,
  highlighterWidth: number,
  zoom: number
): string | undefined {
  if (tool === 'pan' || tool === 'text') {
    return undefined;
  }

  const size = 32;
  const c = size / 2;
  let svgInner = '';

  if (tool === 'pen' || tool === 'fountain') {
    const r = Math.max(2.6, Math.min(12.5, (strokeWidth * zoom) / 2 + 1.0));
    svgInner = [
      `<circle cx="${c}" cy="${c}" r="${(r + 1.9).toFixed(1)}" fill="none" stroke="rgba(15,23,42,0.45)" stroke-width="1"/>`,
      `<circle cx="${c}" cy="${c}" r="${(r + 1.0).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="1.5"/>`,
      `<circle cx="${c}" cy="${c}" r="${r.toFixed(1)}" fill="${color}"/>`,
    ].join('');
  } else if (tool === 'highlighter') {
    const r = Math.max(5.0, Math.min(13.5, (highlighterWidth * zoom) / 2));
    svgInner = [
      `<circle cx="${c}" cy="${c}" r="${r.toFixed(1)}" fill="${color}" fill-opacity="0.38" stroke="#ffffff" stroke-width="1.2"/>`,
      `<circle cx="${c}" cy="${c}" r="${r.toFixed(1)}" fill="none" stroke="${color}" stroke-width="1.2"/>`,
    ].join('');
  } else if (tool === 'eraser') {
    svgInner = [
      `<circle cx="${c}" cy="${c}" r="7.5" fill="rgba(255,255,255,0.85)" stroke="#334155" stroke-width="1.4"/>`,
      `<circle cx="${c}" cy="${c}" r="1.4" fill="#64748B"/>`,
    ].join('');
  } else if (tool === 'laser') {
    svgInner = [
      `<circle cx="${c}" cy="${c}" r="8" fill="rgba(239,68,68,0.18)" stroke="rgba(239,68,68,0.65)" stroke-width="1"/>`,
      `<circle cx="${c}" cy="${c}" r="3.6" fill="#EF4444" stroke="#ffffff" stroke-width="1"/>`,
    ].join('');
  } else {
    // Lasso & Shapes: refined dot + outer precision ring instead of '+' crosshair
    svgInner = [
      `<circle cx="${c}" cy="${c}" r="6.5" fill="none" stroke="#ffffff" stroke-width="1.6"/>`,
      `<circle cx="${c}" cy="${c}" r="6.5" fill="none" stroke="#1E293B" stroke-width="1"/>`,
      `<circle cx="${c}" cy="${c}" r="2.2" fill="${color}"/>`,
    ].join('');
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${svgInner}</svg>`;
  const encoded = encodeURIComponent(svg);
  return `url("data:image/svg+xml,${encoded}") ${c} ${c}, auto`;
}
