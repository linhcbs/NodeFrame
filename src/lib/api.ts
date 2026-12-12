import { authFetch } from './supabase.ts';
import type {
  CreatorAnalytics,
  CreatorCollection,
  CreatorCollectionDetail,
  CreatorFrame,
  HomeData,
  PublicCollection,
  PublicCollectionDetail,
  PublicFrame,
  PublicFrameDetail,
  UserProfile,
} from '../types.ts';

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchHomeData(): Promise<HomeData> {
  const res = await fetch('/api/public/home');
  return parseJson<HomeData>(res);
}

export async function fetchPublicCollections(query?: string): Promise<PublicCollection[]> {
  const url = query?.trim()
    ? `/api/public/collections?q=${encodeURIComponent(query.trim())}`
    : '/api/public/collections';
  const res = await fetch(url);
  const data = await parseJson<{ collections: PublicCollection[] }>(res);
  return data.collections;
}

export async function fetchPublicCollectionBySlug(slug: string): Promise<PublicCollectionDetail> {
  const res = await fetch(`/api/public/collections/${encodeURIComponent(slug)}`);
  const data = await parseJson<{ collection: PublicCollectionDetail }>(res);
  return data.collection;
}

export async function fetchPublicFrames(query?: string): Promise<PublicFrame[]> {
  const url = query?.trim()
    ? `/api/public/frames?q=${encodeURIComponent(query.trim())}`
    : '/api/public/frames';
  const res = await fetch(url);
  const data = await parseJson<{ frames: PublicFrame[] }>(res);
  return data.frames;
}

export async function fetchPublicFrameBySlug(slug: string): Promise<PublicFrameDetail> {
  const res = await fetch(`/api/public/frames/${encodeURIComponent(slug)}`);
  const data = await parseJson<{ frame: PublicFrameDetail }>(res);
  return data.frame;
}

export async function recordFrameView(
  slug: string,
  sessionId: string,
): Promise<{ recorded: boolean; viewCount: number; downloadCount: number } | null> {
  try {
    const res = await fetch(`/api/public/frames/${encodeURIComponent(slug)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { recorded: boolean; viewCount: number; downloadCount: number };
  } catch {
    return null;
  }
}

export async function recordFrameDownload(
  slug: string,
  attemptId: string,
): Promise<{ recorded: boolean; viewCount: number; downloadCount: number } | null> {
  try {
    const res = await fetch(`/api/public/frames/${encodeURIComponent(slug)}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attemptId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { recorded: boolean; viewCount: number; downloadCount: number };
  } catch {
    return null;
  }
}

export async function fetchCreatorAnalytics(): Promise<CreatorAnalytics> {
  const res = await authFetch('/api/dashboard/analytics');
  const data = await parseJson<{ analytics: CreatorAnalytics }>(res);
  return data.analytics;
}

// Creator authenticated endpoints
export async function syncCreatorProfile(): Promise<UserProfile> {
  const res = await authFetch('/api/auth/sync', { method: 'POST' });
  const data = await parseJson<{ profile: UserProfile }>(res);
  return data.profile;
}

export async function fetchCreatorProfile(): Promise<UserProfile> {
  const res = await authFetch('/api/profile');
  const data = await parseJson<{ profile: UserProfile }>(res);
  return data.profile;
}

export async function updateCreatorProfileName(displayName: string): Promise<UserProfile> {
  const res = await authFetch('/api/profile', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  });
  const data = await parseJson<{ profile: UserProfile }>(res);
  return data.profile;
}

export async function uploadFrameImage(dataUrl: string): Promise<{
  imageUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const res = await authFetch('/api/uploads/frame', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  return parseJson(res);
}

export async function uploadCoverImage(dataUrl: string): Promise<{
  imageUrl: string;
  sizeBytes: number;
}> {
  const res = await authFetch('/api/uploads/cover', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  return parseJson(res);
}

export async function fetchCreatorFrames(query?: string): Promise<CreatorFrame[]> {
  const url = query?.trim()
    ? `/api/dashboard/frames?q=${encodeURIComponent(query.trim())}`
    : '/api/dashboard/frames';
  const res = await authFetch(url);
  const data = await parseJson<{ frames: CreatorFrame[] }>(res);
  return data.frames;
}

export async function createCreatorFrame(payload: {
  name: string;
  description: string;
  slug?: string;
  imageUrl: string;
  width: number;
  height: number;
  isPublished: boolean;
}): Promise<CreatorFrame> {
  const res = await authFetch('/api/dashboard/frames', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ frame: CreatorFrame }>(res);
  return data.frame;
}

export async function updateCreatorFrame(
  id: string,
  payload: {
    name?: string;
    description?: string;
    imageUrl?: string;
    width?: number;
    height?: number;
    isPublished?: boolean;
  },
): Promise<CreatorFrame> {
  const res = await authFetch(`/api/dashboard/frames/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ frame: CreatorFrame }>(res);
  return data.frame;
}

export async function deleteCreatorFrame(id: string): Promise<void> {
  const res = await authFetch(`/api/dashboard/frames/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function fetchCreatorCollections(): Promise<CreatorCollection[]> {
  const res = await authFetch('/api/dashboard/collections');
  const data = await parseJson<{ collections: CreatorCollection[] }>(res);
  return data.collections;
}

export async function fetchCreatorCollectionDetail(id: string): Promise<CreatorCollectionDetail> {
  const res = await authFetch(`/api/dashboard/collections/${encodeURIComponent(id)}`);
  const data = await parseJson<{ collection: CreatorCollectionDetail }>(res);
  return data.collection;
}

export async function createCreatorCollection(payload: {
  name: string;
  slug?: string;
  description: string;
  coverImageUrl?: string | null;
  isPublished: boolean;
  frameIds?: string[];
}): Promise<CreatorCollection> {
  const res = await authFetch('/api/dashboard/collections', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ collection: CreatorCollection }>(res);
  return data.collection;
}

export async function updateCreatorCollection(
  id: string,
  payload: {
    name?: string;
    slug?: string;
    description?: string;
    coverImageUrl?: string | null;
    isPublished?: boolean;
  },
): Promise<CreatorCollection> {
  const res = await authFetch(`/api/dashboard/collections/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ collection: CreatorCollection }>(res);
  return data.collection;
}

export async function setCreatorCollectionFrames(
  id: string,
  frameIds: string[],
): Promise<CreatorCollectionDetail> {
  const res = await authFetch(`/api/dashboard/collections/${encodeURIComponent(id)}/frames`, {
    method: 'PUT',
    body: JSON.stringify({ frameIds }),
  });
  const data = await parseJson<{ collection: CreatorCollectionDetail }>(res);
  return data.collection;
}

export async function deleteCreatorCollection(id: string): Promise<void> {
  const res = await authFetch(`/api/dashboard/collections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}
