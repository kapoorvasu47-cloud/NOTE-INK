import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/handwriting/recognize', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing handwritten stroke image data.' });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Handwriting-to-Font AI recognition requires GEMINI_API_KEY in Settings > Secrets. Use "Neat Ink" mode for offline stroke beautification.',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const imagePart = {
        inlineData: {
          mimeType: typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/png',
          data: cleanBase64,
        },
      };
      const textPart = {
        text:
          'Transcribe ONLY the handwritten text, numbers, or short math expressions shown in this image accurately. ' +
          'Preserve line breaks and punctuation if multiple lines exist. ' +
          'Return plain text only with no markdown formatting, no quotes, and no commentary. ' +
          'If no readable text is present, return an empty string.',
      };

      const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
      let responseText = '';
      let lastErr: unknown = null;

      for (const model of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: { parts: [imagePart, textPart] },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                'You are a precision handwriting OCR engine for a digital note-taking app. Output only the exact transcribed text.',
            },
          });
          responseText = (response.text ?? '').trim();
          lastErr = null;
          break;
        } catch (err: unknown) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient = /503|UNAVAILABLE|high demand|429|RESOURCE_EXHAUSTED/i.test(msg);
          if (!isTransient) {
            break;
          }
        }
      }

      if (lastErr) {
        throw lastErr;
      }

      res.json({ text: responseText });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Handwriting recognition failed.';
      console.error('Handwriting recognition error:', err);
      res.status(502).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NoteInk Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
