import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server.js';

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const rawUrl = req.url ?? '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__path');
    const cleanSuffix = rewrittenPath.replace(/^\/+/, '');
    const normalizedPath = cleanSuffix ? `/api/${cleanSuffix}` : '/api';
    const search = parsed.searchParams.toString();
    req.url = search ? `${normalizedPath}?${search}` : normalizedPath;
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
