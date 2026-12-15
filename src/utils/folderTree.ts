import type { FolderItem, NotebookDocument } from '../types/notes';

export function getChildFolders(folders: FolderItem[], parentId: string | null): FolderItem[] {
  return folders
    .filter((f) => (f.parentId ?? null) === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getFolderPath(folders: FolderItem[], folderId: string | null): FolderItem[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: FolderItem[] = [];
  const visited = new Set<string>();
  let currId: string | null = folderId;

  while (currId) {
    if (visited.has(currId)) break;
    visited.add(currId);
    const folder = byId.get(currId);
    if (!folder) break;
    path.unshift(folder);
    currId = folder.parentId ?? null;
  }

  return path;
}

export function getDescendantFolderIds(folders: FolderItem[], rootFolderId: string): string[] {
  const result: string[] = [rootFolderId];
  const queue: string[] = [rootFolderId];
  const seen = new Set<string>([rootFolderId]);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const f of folders) {
      if (f.parentId === curr && !seen.has(f.id)) {
        seen.add(f.id);
        result.push(f.id);
        queue.push(f.id);
      }
    }
  }

  return result;
}

export function canMoveFolder(
  folders: FolderItem[],
  folderId: string,
  targetParentId: string | null
): boolean {
  if (targetParentId === null) return true;
  if (folderId === targetParentId) return false;
  const descendants = new Set(getDescendantFolderIds(folders, folderId));
  return !descendants.has(targetParentId);
}

export function countNotebooksInSubtree(
  folders: FolderItem[],
  notebooks: NotebookDocument[],
  folderId: string
): number {
  const ids = new Set(getDescendantFolderIds(folders, folderId));
  return notebooks.filter((nb) => nb.folderId !== null && ids.has(nb.folderId)).length;
}

export function filterNotebooksForFolder(
  notebooks: NotebookDocument[],
  activeFolderId: string | null,
  searchQuery: string
): NotebookDocument[] {
  const q = searchQuery.trim().toLowerCase();
  return notebooks
    .filter((nb) => {
      if (q) {
        return (
          nb.title.toLowerCase().includes(q) ||
          (nb.pdfFileName?.toLowerCase().includes(q) ?? false)
        );
      }
      if (activeFolderId === null) {
        return true;
      }
      return (nb.folderId ?? null) === activeFolderId;
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
