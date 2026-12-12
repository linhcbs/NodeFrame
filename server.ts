import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createCreatorCollection,
  createCreatorFrame,
  deleteCreatorCollection,
  deleteCreatorFrame,
  getCreatorAnalytics,
  getCreatorCollectionDetail,
  getCreatorCollections,
  getCreatorFrames,
  getMediaAssetById,
  getProfileByUid,
  getPublicCollectionBySlug,
  getPublicCollections,
  getPublicFrameBySlug,
  getPublicFrames,
  getPublicHomeData,
  recordFrameDownload,
  recordFrameView,
  saveMediaAsset,
  setCreatorCollectionFrames,
  updateCreatorCollection,
  updateCreatorFrame,
  updateProfileName,
  upsertProfile,
} from './src/db/repository.ts';
import { isValidSlug } from './src/lib/slug.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const MAX_FRAME_BYTES = 5 * 1024 * 1024;
const MAX_COVER_BYTES = 5 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  return { mimeType, buffer };
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length < 24 ||
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  const ihdrType = buf.toString('ascii', 12, 16);
  if (ihdrType !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width < 128 || height < 128 || width > 4096 || height > 4096) {
    return null;
  }
  return { width, height };
}

function validateCoverImage(buf: Buffer, declaredMime: string): string | null {
  if (
    declaredMime === 'image/png' &&
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    declaredMime === 'image/jpeg' &&
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    declaredMime === 'image/webp' &&
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function isValidImageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  return url.startsWith('/api/media/') || url.startsWith('/src/assets/images/');
}

/**
 * Creates the Express application with all /api/* routes (shared across local dev/prod and Vercel Functions).
 */
export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

  // Public Media Delivery Endpoint with aggressive immutable caching
  app.get('/api/media/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid media ID' });
        return;
      }
      const asset = await getMediaAssetById(id);
      if (!asset) {
        res.status(404).json({ error: 'Media asset not found' });
        return;
      }
      const etag = `"${asset.id}"`;
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }
      const buffer = Buffer.from(asset.dataBase64, 'base64');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('ETag', etag);
      res.send(buffer);
    } catch (error) {
      console.error('Error serving media:', error);
      res.status(500).json({ error: 'Unable to load image asset.' });
    }
  });

  // Public Catalog Endpoints
  app.get('/api/public/home', async (_req, res) => {
    try {
      const data = await getPublicHomeData();
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load homepage data';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/public/collections', async (req, res) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const items = await getPublicCollections(search);
      res.json({ collections: items });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load collections';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/public/collections/:slug', async (req, res) => {
    try {
      const { slug } = req.params;
      const collection = await getPublicCollectionBySlug(slug);
      if (!collection) {
        res.status(404).json({ error: 'Collection not found' });
        return;
      }
      res.json({ collection });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load collection';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/public/frames', async (req, res) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const items = await getPublicFrames(search);
      res.json({ frames: items });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load frames';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/public/frames/:slug', async (req, res) => {
    try {
      const { slug } = req.params;
      const frame = await getPublicFrameBySlug(slug);
      if (!frame) {
        res.status(404).json({ error: 'Frame not found' });
        return;
      }
      res.json({ frame });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load frame';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/public/frames/:slug/view', async (req, res) => {
    try {
      const rawSession = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
      const validSession = /^[a-zA-Z0-9_-]{8,64}$/.test(rawSession) ? rawSession : '';
      const fallbackKey = crypto
        .createHash('sha256')
        .update(`${req.ip ?? ''}|${req.headers['user-agent'] ?? ''}`)
        .digest('hex')
        .slice(0, 32);
      const sessionKey = validSession || `ip_${fallbackKey}`;

      const result = await recordFrameView(req.params.slug, sessionKey);
      if (!result) {
        res.status(404).json({ error: 'Frame not found' });
        return;
      }
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to record view';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/public/frames/:slug/download', async (req, res) => {
    try {
      const rawAttempt = typeof req.body?.attemptId === 'string' ? req.body.attemptId.trim() : '';
      const dedupKey = /^[a-zA-Z0-9_-]{8,80}$/.test(rawAttempt) ? rawAttempt : null;
      const result = await recordFrameDownload(req.params.slug, dedupKey);
      if (!result) {
        res.status(404).json({ error: 'Frame not found' });
        return;
      }
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to record download';
      res.status(500).json({ error: message });
    }
  });

  // Creator Analytics Endpoint
  app.get('/api/dashboard/analytics', requireAuth, async (req: AuthRequest, res) => {
    try {
      const analytics = await getCreatorAnalytics(req.user!.uid);
      res.json({ analytics });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load analytics';
      res.status(500).json({ error: message });
    }
  });

  // Authenticated Creator Endpoints
  app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const profile = await upsertProfile(
        user.uid,
        user.email ?? '',
        typeof user.name === 'string' ? user.name : null,
        typeof user.picture === 'string' ? user.picture : null,
      );
      res.json({ profile });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to sync profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      let profile = await getProfileByUid(user.uid);
      if (!profile) {
        profile = await upsertProfile(
          user.uid,
          user.email ?? '',
          typeof user.name === 'string' ? user.name : null,
          typeof user.picture === 'string' ? user.picture : null,
        );
      }
      res.json({ profile });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load profile';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
      if (displayName.length < 2 || displayName.length > 80) {
        res.status(400).json({ error: 'Display name must be between 2 and 80 characters.' });
        return;
      }
      await upsertProfile(req.user!.uid, req.user!.email ?? '');
      const profile = await updateProfileName(req.user!.uid, displayName);
      res.json({ profile });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update profile';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/uploads/frame', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dataUrl = req.body?.dataUrl;
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Missing frame image data.' });
        return;
      }
      const parsed = parseDataUrl(dataUrl);
      if (!parsed || parsed.mimeType !== 'image/png') {
        res.status(400).json({ error: 'Avatar frames must be uploaded as transparent PNG files.' });
        return;
      }
      if (parsed.buffer.length > MAX_FRAME_BYTES) {
        res.status(400).json({ error: 'Frame PNG file must be 5 MB or smaller.' });
        return;
      }
      const dims = parsePngDimensions(parsed.buffer);
      if (!dims) {
        res.status(400).json({
          error: 'Invalid PNG image or dimensions outside 128px–4096px range.',
        });
        return;
      }

      await upsertProfile(req.user!.uid, req.user!.email ?? '');
      const saved = await saveMediaAsset({
        userId: req.user!.uid,
        kind: 'frame',
        mimeType: 'image/png',
        width: dims.width,
        height: dims.height,
        sizeBytes: parsed.buffer.length,
        dataBase64: parsed.buffer.toString('base64'),
      });

      res.status(201).json({
        imageUrl: `/api/media/${saved.id}`,
        width: saved.width,
        height: saved.height,
        sizeBytes: saved.sizeBytes,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to upload frame image';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/uploads/cover', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dataUrl = req.body?.dataUrl;
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Missing cover image data.' });
        return;
      }
      const parsed = parseDataUrl(dataUrl);
      if (!parsed) {
        res.status(400).json({ error: 'Invalid image format.' });
        return;
      }
      if (parsed.buffer.length > MAX_COVER_BYTES) {
        res.status(400).json({ error: 'Cover image must be 5 MB or smaller.' });
        return;
      }
      const validMime = validateCoverImage(parsed.buffer, parsed.mimeType);
      if (!validMime) {
        res.status(400).json({ error: 'Cover image must be a valid PNG, JPEG, or WebP file.' });
        return;
      }

      await upsertProfile(req.user!.uid, req.user!.email ?? '');
      const saved = await saveMediaAsset({
        userId: req.user!.uid,
        kind: 'cover',
        mimeType: validMime,
        width: null,
        height: null,
        sizeBytes: parsed.buffer.length,
        dataBase64: parsed.buffer.toString('base64'),
      });

      res.status(201).json({
        imageUrl: `/api/media/${saved.id}`,
        sizeBytes: saved.sizeBytes,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to upload cover image';
      res.status(500).json({ error: message });
    }
  });

  // Creator Frames CRUD
  app.get('/api/dashboard/frames', requireAuth, async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const items = await getCreatorFrames(req.user!.uid, search);
      res.json({ frames: items });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load your frames';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/dashboard/frames', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
      const imageUrl = req.body?.imageUrl;
      const width = Number(req.body?.width) || 1080;
      const height = Number(req.body?.height) || 1080;
      const isPublished = req.body?.isPublished !== false;

      if (name.length < 2 || name.length > 100) {
        res.status(400).json({ error: 'Frame name must be between 2 and 100 characters.' });
        return;
      }
      if (slug && !isValidSlug(slug)) {
        res.status(400).json({
          error: 'Slug may only contain lowercase letters, numbers, and hyphens.',
        });
        return;
      }
      if (!isValidImageUrl(imageUrl)) {
        res.status(400).json({ error: 'Please upload a valid transparent PNG frame.' });
        return;
      }

      await upsertProfile(
        req.user!.uid,
        req.user!.email ?? '',
        typeof req.user!.name === 'string' ? req.user!.name : null,
      );

      const frame = await createCreatorFrame(req.user!.uid, {
        name,
        description: description.slice(0, 400),
        slug: slug || undefined,
        imageUrl,
        width,
        height,
        isPublished,
      });

      res.status(201).json({ frame });
    } catch (error) {
      if (error instanceof Error && error.message === 'SLUG_TAKEN') {
        res.status(409).json({ error: 'That frame URL slug is already in use. Choose another.' });
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to create frame';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/dashboard/frames/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid frame ID' });
        return;
      }
      const updates: Parameters<typeof updateCreatorFrame>[2] = {};
      if (typeof req.body?.name === 'string') {
        const trimmed = req.body.name.trim();
        if (trimmed.length < 2 || trimmed.length > 100) {
          res.status(400).json({ error: 'Frame name must be between 2 and 100 characters.' });
          return;
        }
        updates.name = trimmed;
      }
      if (typeof req.body?.description === 'string') {
        updates.description = req.body.description.trim().slice(0, 400);
      }
      if (req.body?.imageUrl !== undefined) {
        if (!isValidImageUrl(req.body.imageUrl)) {
          res.status(400).json({ error: 'Invalid frame image URL.' });
          return;
        }
        updates.imageUrl = req.body.imageUrl;
        if (typeof req.body.width === 'number') updates.width = req.body.width;
        if (typeof req.body.height === 'number') updates.height = req.body.height;
      }
      if (typeof req.body?.isPublished === 'boolean') {
        updates.isPublished = req.body.isPublished;
      }

      const frame = await updateCreatorFrame(req.user!.uid, id, updates);
      if (!frame) {
        res.status(404).json({ error: 'Frame not found or unauthorized.' });
        return;
      }
      res.json({ frame });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update frame';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/dashboard/frames/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid frame ID' });
        return;
      }
      const ok = await deleteCreatorFrame(req.user!.uid, id);
      if (!ok) {
        res.status(404).json({ error: 'Frame not found or unauthorized.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete frame';
      res.status(500).json({ error: message });
    }
  });

  // Creator Collections CRUD
  app.get('/api/dashboard/collections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await getCreatorCollections(req.user!.uid);
      res.json({ collections: items });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load your collections';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/dashboard/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid collection ID' });
        return;
      }
      const collection = await getCreatorCollectionDetail(req.user!.uid, id);
      if (!collection) {
        res.status(404).json({ error: 'Collection not found or unauthorized.' });
        return;
      }
      res.json({ collection });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load collection details';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/dashboard/collections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const coverImageUrl = req.body?.coverImageUrl ?? null;
      const isPublished = req.body?.isPublished !== false;
      const frameIds = Array.isArray(req.body?.frameIds)
        ? req.body.frameIds.filter((id: unknown): id is string => typeof id === 'string' && UUID_REGEX.test(id))
        : [];

      if (name.length < 2 || name.length > 100) {
        res.status(400).json({ error: 'Collection name must be between 2 and 100 characters.' });
        return;
      }
      if (slug && !isValidSlug(slug)) {
        res.status(400).json({
          error: 'Slug may only contain lowercase letters, numbers, and hyphens.',
        });
        return;
      }
      if (coverImageUrl !== null && !isValidImageUrl(coverImageUrl)) {
        res.status(400).json({ error: 'Invalid cover image URL.' });
        return;
      }

      await upsertProfile(
        req.user!.uid,
        req.user!.email ?? '',
        typeof req.user!.name === 'string' ? req.user!.name : null,
      );

      const collection = await createCreatorCollection(req.user!.uid, {
        name,
        slug: slug || undefined,
        description: description.slice(0, 500),
        coverImageUrl,
        isPublished,
        frameIds,
      });

      res.status(201).json({ collection });
    } catch (error) {
      if (error instanceof Error && error.message === 'SLUG_TAKEN') {
        res.status(409).json({ error: 'That collection slug is already in use. Choose another.' });
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to create collection';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/dashboard/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid collection ID' });
        return;
      }
      const updates: Parameters<typeof updateCreatorCollection>[2] = {};
      if (typeof req.body?.name === 'string') {
        const trimmed = req.body.name.trim();
        if (trimmed.length < 2 || trimmed.length > 100) {
          res.status(400).json({ error: 'Collection name must be between 2 and 100 characters.' });
          return;
        }
        updates.name = trimmed;
      }
      if (typeof req.body?.slug === 'string') {
        const trimmed = req.body.slug.trim();
        if (!isValidSlug(trimmed)) {
          res.status(400).json({
            error: 'Slug may only contain lowercase letters, numbers, and hyphens.',
          });
          return;
        }
        updates.slug = trimmed;
      }
      if (typeof req.body?.description === 'string') {
        updates.description = req.body.description.trim().slice(0, 500);
      }
      if (req.body?.coverImageUrl !== undefined) {
        if (req.body.coverImageUrl !== null && !isValidImageUrl(req.body.coverImageUrl)) {
          res.status(400).json({ error: 'Invalid cover image URL.' });
          return;
        }
        updates.coverImageUrl = req.body.coverImageUrl;
      }
      if (typeof req.body?.isPublished === 'boolean') {
        updates.isPublished = req.body.isPublished;
      }

      const collection = await updateCreatorCollection(req.user!.uid, id, updates);
      if (!collection) {
        res.status(404).json({ error: 'Collection not found or unauthorized.' });
        return;
      }
      res.json({ collection });
    } catch (error) {
      if (error instanceof Error && error.message === 'SLUG_TAKEN') {
        res.status(409).json({ error: 'That collection slug is already in use.' });
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to update collection';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/dashboard/collections/:id/frames', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid collection ID' });
        return;
      }
      const frameIds = Array.isArray(req.body?.frameIds)
        ? req.body.frameIds.filter((fid: unknown): fid is string => typeof fid === 'string' && UUID_REGEX.test(fid))
        : [];

      const collection = await setCreatorCollectionFrames(req.user!.uid, id, frameIds);
      if (!collection) {
        res.status(404).json({ error: 'Collection not found or unauthorized.' });
        return;
      }
      res.json({ collection });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update collection frames';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/dashboard/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid collection ID' });
        return;
      }
      const ok = await deleteCreatorCollection(req.user!.uid, id);
      if (!ok) {
        res.status(404).json({ error: 'Collection not found or unauthorized.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete collection';
      res.status(500).json({ error: message });
    }
  });

  // Catch-all JSON 404 for unknown /api/* routes so API clients never receive SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  return app;
}

export async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);

  // Vite dev middleware vs static production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : { ws: { server: httpServer } }),
      },
      ...(disableHmr
        ? {
          plugins: [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post' as const,
              transform(code: string, id: string) {
                const cleanId = id.split('?')[0].replace(/\\/g, '/');
                if (!cleanId.endsWith('/vite/dist/client/client.mjs')) {
                  return null;
                }
                const wsStart = code.indexOf('let wsTransport = createWebSocketModuleRunnerTransport(');
                const wsEnd = code.indexOf('let willUnload = false;');
                if (wsStart !== -1 && wsEnd !== -1) {
                  return {
                    code:
                      code.slice(0, wsStart) +
                      'return { async connect() {}, async disconnect() {}, send() {} }; })());\n' +
                      code.slice(wsEnd),
                    map: null,
                  };
                }
                return null;
              },
            },
          ],
        }
        : {}),
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NodeFrame server running on http://0.0.0.0:${PORT}`);
  });
}

const isDirectExecution =
  !process.env.VERCEL &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
