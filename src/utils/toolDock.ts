export type DockEdge = 'left' | 'right' | 'top' | 'bottom' | 'float';
export type DockOrientation = 'vertical' | 'horizontal';

export interface ToolDockPosition {
  edge: DockEdge;
  orientation: DockOrientation;
  x: number;
  y: number;
}

export interface DockBounds {
  width: number;
  height: number;
  leftInset?: number;
  topInset?: number;
}

const EDGE_MARGIN = 14;
const SNAP_THRESHOLD = 72;

export function getOrientationForEdge(edge: DockEdge, fallback: DockOrientation = 'vertical'): DockOrientation {
  if (edge === 'top' || edge === 'bottom') return 'horizontal';
  if (edge === 'left' || edge === 'right') return 'vertical';
  return fallback;
}

export function clampDockCoordinates(
  x: number,
  y: number,
  dockWidth: number,
  dockHeight: number,
  bounds: DockBounds
): { x: number; y: number } {
  const minX = (bounds.leftInset ?? 0) + EDGE_MARGIN;
  const minY = (bounds.topInset ?? 0) + EDGE_MARGIN;
  const maxX = Math.max(minX, bounds.width - dockWidth - EDGE_MARGIN);
  const maxY = Math.max(minY, bounds.height - dockHeight - EDGE_MARGIN);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y))),
  };
}

/**
 * Resolves edge snapping & orientation when user releases the dragged writing/eraser dock.
 * Dragging near top or bottom ("down area") snaps horizontally; near left or right snaps vertically.
 */
export function resolveDockPlacement(
  pointerX: number,
  pointerY: number,
  dockVerticalSize: { width: number; height: number },
  dockHorizontalSize: { width: number; height: number },
  bounds: DockBounds,
  currentOrientation: DockOrientation = 'vertical'
): ToolDockPosition {
  const leftInset = bounds.leftInset ?? 0;
  const topInset = bounds.topInset ?? 0;

  const distLeft = pointerX - leftInset;
  const distRight = bounds.width - pointerX;
  const distTop = pointerY - topInset;
  const distBottom = bounds.height - pointerY;

  let edge: DockEdge = 'float';
  const minDist = Math.min(distTop, distBottom, distLeft, distRight);

  if (minDist <= SNAP_THRESHOLD) {
    if (minDist === distTop) edge = 'top';
    else if (minDist === distBottom) edge = 'bottom';
    else if (minDist === distLeft) edge = 'left';
    else edge = 'right';
  }

  const orientation = getOrientationForEdge(edge, currentOrientation);
  const size = orientation === 'horizontal' ? dockHorizontalSize : dockVerticalSize;

  if (edge === 'top') {
    const centeredX = Math.round((bounds.width + leftInset - size.width) / 2);
    const clamped = clampDockCoordinates(centeredX, topInset + EDGE_MARGIN, size.width, size.height, bounds);
    return { edge, orientation: 'horizontal', x: clamped.x, y: topInset + EDGE_MARGIN };
  }

  if (edge === 'bottom') {
    const centeredX = Math.round((bounds.width + leftInset - size.width) / 2);
    const targetY = Math.max(topInset + EDGE_MARGIN, bounds.height - size.height - EDGE_MARGIN);
    const clamped = clampDockCoordinates(centeredX, targetY, size.width, size.height, bounds);
    return { edge, orientation: 'horizontal', x: clamped.x, y: clamped.y };
  }

  if (edge === 'left') {
    const targetX = leftInset + EDGE_MARGIN;
    const clamped = clampDockCoordinates(
      targetX,
      pointerY - size.height / 2,
      size.width,
      size.height,
      bounds
    );
    return { edge, orientation: 'vertical', x: targetX, y: Math.max(topInset + 56, clamped.y) };
  }

  if (edge === 'right') {
    const targetX = Math.max(leftInset + EDGE_MARGIN, bounds.width - size.width - EDGE_MARGIN);
    const clamped = clampDockCoordinates(
      targetX,
      pointerY - size.height / 2,
      size.width,
      size.height,
      bounds
    );
    return { edge, orientation: 'vertical', x: clamped.x, y: clamped.y };
  }

  const clamped = clampDockCoordinates(
    pointerX - size.width / 2,
    pointerY - size.height / 2,
    size.width,
    size.height,
    bounds
  );
  return {
    edge: 'float',
    orientation,
    x: clamped.x,
    y: clamped.y,
  };
}

export function getDockedCoordinates(
  pos: ToolDockPosition,
  dockSize: { width: number; height: number },
  bounds: DockBounds
): { x: number; y: number } {
  const leftInset = bounds.leftInset ?? 0;
  const topInset = bounds.topInset ?? 0;

  if (pos.edge === 'top') {
    const centeredX = Math.round((bounds.width + leftInset - dockSize.width) / 2);
    return clampDockCoordinates(centeredX, topInset + EDGE_MARGIN, dockSize.width, dockSize.height, bounds);
  }
  if (pos.edge === 'bottom') {
    const centeredX = Math.round((bounds.width + leftInset - dockSize.width) / 2);
    const bottomY = bounds.height - dockSize.height - EDGE_MARGIN;
    return clampDockCoordinates(centeredX, bottomY, dockSize.width, dockSize.height, bounds);
  }
  if (pos.edge === 'left') {
    return clampDockCoordinates(
      leftInset + EDGE_MARGIN,
      Math.max(topInset + 56, pos.y),
      dockSize.width,
      dockSize.height,
      bounds
    );
  }
  if (pos.edge === 'right') {
    return clampDockCoordinates(
      bounds.width - dockSize.width - EDGE_MARGIN,
      pos.y,
      dockSize.width,
      dockSize.height,
      bounds
    );
  }
  return clampDockCoordinates(pos.x, pos.y, dockSize.width, dockSize.height, bounds);
}
