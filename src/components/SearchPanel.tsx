import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { NotebookDocument, SearchMatch } from '../types/notes';
import { extractPdfPageText } from '../utils/pdfEngine';

interface SearchPanelProps {
  notebook: NotebookDocument;
  pdfBytesMap: Map<string, Uint8Array>;
  onJumpToPage: (pageId: string) => void;
  onClose: () => void;
}

export const SearchPanel: React.FC<SearchPanelProps> = ({
  notebook,
  pdfBytesMap,
  onJumpToPage,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      setMatches([]);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const runSearch = async () => {
      const results: SearchMatch[] = [];

      for (let i = 0; i < notebook.pages.length; i++) {
        if (cancelled) return;
        const page = notebook.pages[i];

        // Search typed notes
        for (const t of page.texts) {
          if (t.text.toLowerCase().includes(q)) {
            results.push({
              pageId: page.id,
              pageNumber: i + 1,
              source: 'note',
              snippet: t.text.slice(0, 90),
            });
          }
        }

        // Search PDF text
        if (page.pdfSourceId && page.pdfPageIndex) {
          const bytes = pdfBytesMap.get(page.pdfSourceId);
          if (bytes) {
            try {
              const text = await extractPdfPageText(page.pdfSourceId, bytes, page.pdfPageIndex);
              const idx = text.toLowerCase().indexOf(q);
              if (idx !== -1) {
                const start = Math.max(0, idx - 25);
                const end = Math.min(text.length, idx + q.length + 55);
                results.push({
                  pageId: page.id,
                  pageNumber: i + 1,
                  source: 'pdf',
                  snippet: (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : ''),
                });
              }
            } catch {
              // Ignore page extraction failures
            }
          }
        }
      }

      if (!cancelled) {
        setMatches(results);
        setSearching(false);
      }
    };

    const timer = setTimeout(runSearch, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, notebook, pdfBytesMap]);

  return (
    <div
      role="dialog"
      aria-label="Search notebook and PDF"
      className="absolute top-3 right-4 w-80 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-2xl z-40 overflow-hidden"
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search PDF text or typed notes..."
          aria-label="Search query"
          className="flex-1 text-xs outline-none bg-transparent text-slate-900 placeholder:text-slate-400"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="p-1 rounded hover:bg-slate-100 text-slate-500"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
        {!query.trim() ? (
          <div className="px-3 py-4 text-xs text-slate-500">
            Type keywords to search across PDF pages and typed text annotations.
          </div>
        ) : searching ? (
          <div className="px-3 py-4 text-xs text-slate-500">Searching pages...</div>
        ) : matches.length === 0 ? (
          <div className="px-3 py-4 text-xs text-slate-500">
            No matches found for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          matches.map((m, idx) => (
            <button
              key={`${m.pageId}-${idx}`}
              type="button"
              onClick={() => onJumpToPage(m.pageId)}
              className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700">
                <span>Page {m.pageNumber}</span>
                <span className="text-slate-400 font-normal">
                  {m.source === 'pdf' ? 'PDF Text' : 'Text Note'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-700 line-clamp-2">{m.snippet}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
