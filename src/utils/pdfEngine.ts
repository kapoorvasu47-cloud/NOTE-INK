import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const docCache = new Map<string, Promise<PDFDocumentProxy>>();
const activeRenderTasks = new WeakMap<HTMLCanvasElement, RenderTask>();
const canvasRenderTokens = new WeakMap<HTMLCanvasElement, number>();
const canvasRenderChains = new WeakMap<HTMLCanvasElement, Promise<void>>();

export async function loadPdfDocument(
  pdfSourceId: string,
  bytes: Uint8Array
): Promise<PDFDocumentProxy> {
  const cached = docCache.get(pdfSourceId);
  if (cached) {
    return cached;
  }

  // Copy slice so PDF.js worker transfer doesn't detach caller's Uint8Array
  const copy = bytes.slice();
  const promise = pdfjsLib.getDocument({ data: copy }).promise.catch((err) => {
    docCache.delete(pdfSourceId);
    throw err;
  });
  docCache.set(pdfSourceId, promise);
  return promise;
}

export async function getPdfMetadata(
  pdfSourceId: string,
  bytes: Uint8Array
): Promise<{
  numPages: number;
  pageDimensions: Array<{ width: number; height: number }>;
}> {
  const doc = await loadPdfDocument(pdfSourceId, bytes);
  const pageDimensions: Array<{ width: number; height: number }> = new Array(doc.numPages);

  // Batch page dimension lookups in parallel chunks so large 100+ page PDFs open rapidly
  const chunkSize = 16;
  for (let start = 1; start <= doc.numPages; start += chunkSize) {
    const end = Math.min(doc.numPages, start + chunkSize - 1);
    const indices = Array.from({ length: end - start + 1 }, (_, k) => start + k);
    const dims = await Promise.all(
      indices.map(async (pageNum) => {
        const page = await doc.getPage(pageNum);
        const vp = page.getViewport({ scale: 96 / 72 });
        return {
          width: Math.round(vp.width),
          height: Math.round(vp.height),
        };
      })
    );
    dims.forEach((d, idx) => {
      pageDimensions[start - 1 + idx] = d;
    });
  }

  return {
    numPages: doc.numPages,
    pageDimensions,
  };
}

export async function renderPdfPageToCanvas(
  pdfSourceId: string,
  bytes: Uint8Array,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  targetLogicalWidth: number,
  targetLogicalHeight: number,
  dpr = window.devicePixelRatio || 1
): Promise<void> {
  const token = (canvasRenderTokens.get(canvas) ?? 0) + 1;
  canvasRenderTokens.set(canvas, token);

  const existingTask = activeRenderTasks.get(canvas);
  if (existingTask) {
    try {
      existingTask.cancel();
    } catch {
      // Ignore cancel errors
    }
  }

  const prevChain = canvasRenderChains.get(canvas) ?? Promise.resolve();

  const runRender = prevChain
    .catch(() => {
      // Previous failed/cancelled task must not block newer render
    })
    .then(async () => {
      if (canvasRenderTokens.get(canvas) !== token) {
        return;
      }

      const doc = await loadPdfDocument(pdfSourceId, bytes);
      if (canvasRenderTokens.get(canvas) !== token) {
        return;
      }

      const page = await doc.getPage(pageIndex);
      if (canvasRenderTokens.get(canvas) !== token) {
        return;
      }

      const baseViewport = page.getViewport({ scale: 1 });
      const scaleX = (targetLogicalWidth * dpr) / baseViewport.width;
      const scaleY = (targetLogicalHeight * dpr) / baseViewport.height;
      const scale = Math.min(scaleX, scaleY);

      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.round(targetLogicalWidth * dpr));
      canvas.height = Math.max(1, Math.round(targetLogicalHeight * dpr));

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const task = page.render({
        canvasContext: ctx,
        viewport,
        canvas,
      });
      activeRenderTasks.set(canvas, task);

      try {
        await task.promise;
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (canvasRenderTokens.get(canvas) === token) {
          throw err;
        }
      } finally {
        if (activeRenderTasks.get(canvas) === task) {
          activeRenderTasks.delete(canvas);
        }
      }
    });

  canvasRenderChains.set(canvas, runRender);
  return runRender;
}

export async function extractPdfPageText(
  pdfSourceId: string,
  bytes: Uint8Array,
  pageIndex: number
): Promise<string> {
  const doc = await loadPdfDocument(pdfSourceId, bytes);
  const page = await doc.getPage(pageIndex);
  const content = await page.getTextContent();
  return content.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
