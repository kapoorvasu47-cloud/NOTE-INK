import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canMoveFolder,
  countNotebooksInSubtree,
  filterNotebooksForFolder,
  getChildFolders,
  getDescendantFolderIds,
  getFolderPath,
} from './folderTree';
import type { FolderItem, NotebookDocument } from '../types/notes';

const sampleFolders: FolderItem[] = [
  { id: 'f_acad', name: 'Academics', parentId: null, color: '#2563EB', createdAt: 1 },
  { id: 'f_math', name: 'Mathematics', parentId: 'f_acad', color: '#1D4ED8', createdAt: 2 },
  { id: 'f_calc', name: 'Calculus', parentId: 'f_math', color: '#0284C7', createdAt: 3 },
  { id: 'f_pers', name: 'Personal', parentId: null, color: '#16A34A', createdAt: 4 },
];

const sampleNotebooks: NotebookDocument[] = [
  {
    id: 'nb1',
    title: 'Linear Algebra',
    createdAt: 1,
    updatedAt: 100,
    defaultPaperStyle: 'cream-grid',
    folderId: 'f_math',
    pages: [],
  },
  {
    id: 'nb2',
    title: 'Derivatives',
    createdAt: 2,
    updatedAt: 200,
    defaultPaperStyle: 'dot',
    folderId: 'f_calc',
    pages: [],
  },
  {
    id: 'nb3',
    title: 'Daily Journal',
    createdAt: 3,
    updatedAt: 300,
    defaultPaperStyle: 'ruled',
    folderId: 'f_pers',
    pages: [],
  },
];

test('getFolderPath builds ordered ancestor breadcrumb chain', () => {
  const path = getFolderPath(sampleFolders, 'f_calc');
  assert.deepEqual(
    path.map((f) => f.id),
    ['f_acad', 'f_math', 'f_calc']
  );
  assert.deepEqual(getFolderPath(sampleFolders, null), []);
});

test('getChildFolders and getDescendantFolderIds resolve nested subfolders', () => {
  const roots = getChildFolders(sampleFolders, null);
  assert.deepEqual(
    roots.map((f) => f.name),
    ['Academics', 'Personal']
  );

  const acadDescendants = getDescendantFolderIds(sampleFolders, 'f_acad');
  assert.deepEqual(acadDescendants, ['f_acad', 'f_math', 'f_calc']);
});

test('canMoveFolder prevents circular moves into self or descendants', () => {
  assert.equal(canMoveFolder(sampleFolders, 'f_acad', 'f_calc'), false);
  assert.equal(canMoveFolder(sampleFolders, 'f_acad', 'f_acad'), false);
  assert.equal(canMoveFolder(sampleFolders, 'f_math', 'f_pers'), true);
});

test('countNotebooksInSubtree and filterNotebooksForFolder aggregate nested journals', () => {
  assert.equal(countNotebooksInSubtree(sampleFolders, sampleNotebooks, 'f_acad'), 2);
  assert.equal(countNotebooksInSubtree(sampleFolders, sampleNotebooks, 'f_pers'), 1);

  const mathOnly = filterNotebooksForFolder(sampleNotebooks, 'f_math', '');
  assert.deepEqual(
    mathOnly.map((n) => n.id),
    ['nb1']
  );

  const searchAll = filterNotebooksForFolder(sampleNotebooks, 'f_pers', 'deriv');
  assert.deepEqual(
    searchAll.map((n) => n.id),
    ['nb2']
  );
});
