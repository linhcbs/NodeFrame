import { getSupabaseClient } from './index.js';
import type { Database } from './database.types.js';
import { generateStarterFramePng } from '../lib/png-generator.js';
import { slugify } from '../lib/slug.js';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type MediaAssetRow = Database['public']['Tables']['media_assets']['Row'];
type FrameRow = Database['public']['Tables']['frames']['Row'];
type CollectionRow = Database['public']['Tables']['collections']['Row'];

type CreatorJoin = { display_name: string } | { display_name: string }[] | null | undefined;

let seedPromise: Promise<void> | null = null;

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB] ${context}:`, error);
  throw new Error('Database operation failed. Please try again.', { cause: error });
}

function assertNoError(context: string, error: unknown): void {
  if (error) {
    wrapDbError(context, error);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';
}

function extractCreatorName(profilesField: CreatorJoin): string {
  if (Array.isArray(profilesField)) {
    return profilesField[0]?.display_name ?? 'Creator';
  }
  return profilesField?.display_name ?? 'Creator';
}

function toPostgrestIlikePattern(raw: string): string {
  const escaped = raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"%${escaped}%"`;
}

function mapProfile(row: ProfileRow) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMediaAsset(row: MediaAssetRow) {
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    sizeBytes: row.size_bytes,
    dataBase64: row.data_base64,
    createdAt: row.created_at,
  };
}

function mapCreatorFrame(row: FrameRow) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    slug: row.slug,
    imageUrl: row.image_url,
    width: row.width,
    height: row.height,
    usageCount: row.usage_count,
    viewCount: row.view_count,
    downloadCount: row.download_count,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCreatorCollection(row: CollectionRow, frameCount: number) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    frameCount,
  };
}

function mapPublicFrame(
  row: Pick<
    FrameRow,
    | 'id'
    | 'name'
    | 'description'
    | 'slug'
    | 'image_url'
    | 'width'
    | 'height'
    | 'view_count'
    | 'download_count'
    | 'created_at'
  > & { profiles?: CreatorJoin },
) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    slug: row.slug,
    imageUrl: row.image_url,
    width: row.width,
    height: row.height,
    viewCount: row.view_count,
    downloadCount: row.download_count,
    createdAt: row.created_at,
    creatorName: extractCreatorName(row.profiles),
  };
}

function mapPublicCollection(
  row: Pick<
    CollectionRow,
    'id' | 'name' | 'slug' | 'description' | 'cover_image_url' | 'created_at'
  > & { profiles?: CreatorJoin },
  frameCount: number,
) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    createdAt: row.created_at,
    creatorName: extractCreatorName(row.profiles),
    frameCount,
  };
}

async function countCollectionFrames(
  collectionIds: string[],
  onlyPublished: boolean,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (collectionIds.length === 0) return counts;

  const supabase = getSupabaseClient();
  const query = onlyPublished
    ? supabase
        .from('collection_frames')
        .select('collection_id, frames!inner(id)')
        .in('collection_id', collectionIds)
        .eq('frames.is_published', true)
    : supabase.from('collection_frames').select('collection_id').in('collection_id', collectionIds);

  const { data, error } = await query;
  assertNoError('countCollectionFrames', error);

  for (const row of data ?? []) {
    counts.set(row.collection_id, (counts.get(row.collection_id) ?? 0) + 1);
  }
  return counts;
}

export async function ensureStarterCatalog(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const supabase = getSupabaseClient();
        const { count, error: countError } = await supabase
          .from('frames')
          .select('id', { count: 'exact', head: true });
        if (countError) throw countError;
        if ((count ?? 0) > 0) return;

        const systemUid = 'noders-official';
        const { error: profileError } = await supabase.from('profiles').upsert(
          {
            id: systemUid,
            email: 'hello@thenoders.dev',
            display_name: 'The Noders',
          },
          { onConflict: 'id', ignoreDuplicates: true },
        );
        if (profileError) throw profileError;

        const starterDefs = [
          {
            slug: 'paic-2026-participant',
            name: 'PAIC 2026 Participant',
            description: 'Official circular navy and cobalt frame for PAIC 2026 competitors and teams.',
            variant: 'paic-ring' as const,
            collectionSlug: 'paic-2026',
          },
          {
            slug: 'paic-2026-finalist',
            name: 'PAIC 2026 Finalist',
            description: 'Midnight and champagne-gold double-ring badge celebrating PAIC 2026 finalists.',
            variant: 'finalist-gold' as const,
            collectionSlug: 'paic-2026',
          },
          {
            slug: 'the-noders-builder',
            name: 'The Noders Builder',
            description: 'Architectural rounded-square frame with registration marks for Noders contributors.',
            variant: 'noders-grid' as const,
            collectionSlug: 'the-noders-club',
          },
          {
            slug: 'cohort-2026-milestone',
            name: 'Cohort 2026 Milestone',
            description: 'Classic double-bezel academic frame for the graduating PTNK 2026 cohort.',
            variant: 'cohort-arc' as const,
            collectionSlug: 'cohort-2026',
          },
        ];

        const frameIdBySlug = new Map<string, string>();

        for (const def of starterDefs) {
          const { data: existingFrame } = await supabase
            .from('frames')
            .select('id, slug')
            .eq('slug', def.slug)
            .maybeSingle();

          if (existingFrame) {
            frameIdBySlug.set(existingFrame.slug, existingFrame.id);
            continue;
          }

          const pngBuffer = generateStarterFramePng(def.variant, 800);
          const { data: asset, error: assetError } = await supabase
            .from('media_assets')
            .insert({
              user_id: systemUid,
              kind: 'frame',
              mime_type: 'image/png',
              width: 800,
              height: 800,
              size_bytes: pngBuffer.length,
              data_base64: pngBuffer.toString('base64'),
            })
            .select('id')
            .single();
          if (assetError) throw assetError;

          const { data: createdFrame, error: frameError } = await supabase
            .from('frames')
            .upsert(
              {
                user_id: systemUid,
                name: def.name,
                description: def.description,
                slug: def.slug,
                image_url: `/api/media/${asset.id}`,
                width: 800,
                height: 800,
                usage_count: 0,
                view_count: 0,
                download_count: 0,
                is_published: true,
              },
              { onConflict: 'slug', ignoreDuplicates: true },
            )
            .select('id, slug')
            .maybeSingle();
          if (frameError) throw frameError;

          if (createdFrame) {
            frameIdBySlug.set(createdFrame.slug, createdFrame.id);
          } else {
            await supabase.from('media_assets').delete().eq('id', asset.id);
            const { data: conflictedFrame } = await supabase
              .from('frames')
              .select('id, slug')
              .eq('slug', def.slug)
              .maybeSingle();
            if (conflictedFrame) {
              frameIdBySlug.set(conflictedFrame.slug, conflictedFrame.id);
            }
          }
        }

        const starterCollections = [
          {
            slug: 'paic-2026',
            name: 'PAIC 2026 Official Frames',
            description:
              'Competition avatar frames for participants, finalists, and mentors of the PTNK AI Challenge 2026.',
            coverImageUrl: '/src/assets/images/cover_paic_2026_1797055268484.jpg',
            frameSlugs: ['paic-2026-participant', 'paic-2026-finalist'],
          },
          {
            slug: 'the-noders-club',
            name: 'The Noders Collective',
            description:
              'Minimalist geometric frames designed for student builders, designers, and organizers.',
            coverImageUrl: '/src/assets/images/cover_noders_club_1797055268398.jpg',
            frameSlugs: ['the-noders-builder', 'paic-2026-participant'],
          },
          {
            slug: 'cohort-2026',
            name: 'Cohort 2026 Showcase',
            description:
              'Commemorative frames for milestone events, demo days, and cohort announcements.',
            coverImageUrl: '/src/assets/images/cover_cohort_milestone_1797055268712.jpg',
            frameSlugs: ['cohort-2026-milestone', 'the-noders-builder'],
          },
        ];

        for (const col of starterCollections) {
          const { data: createdCol, error: colError } = await supabase
            .from('collections')
            .upsert(
              {
                user_id: systemUid,
                name: col.name,
                slug: col.slug,
                description: col.description,
                cover_image_url: col.coverImageUrl,
                is_published: true,
              },
              { onConflict: 'slug', ignoreDuplicates: true },
            )
            .select('id')
            .maybeSingle();
          if (colError) throw colError;

          const resolvedCol =
            createdCol ??
            (
              await supabase
                .from('collections')
                .select('id')
                .eq('slug', col.slug)
                .maybeSingle()
            ).data;

          if (resolvedCol) {
            for (let i = 0; i < col.frameSlugs.length; i++) {
              const fid = frameIdBySlug.get(col.frameSlugs[i]);
              if (fid) {
                const { error: linkError } = await supabase.from('collection_frames').upsert(
                  {
                    collection_id: resolvedCol.id,
                    frame_id: fid,
                    display_order: i,
                  },
                  { onConflict: 'collection_id,frame_id', ignoreDuplicates: true },
                );
                if (linkError) throw linkError;
              }
            }
          }
        }
      } catch (error) {
        seedPromise = null;
        console.error('[Seed] Starter catalog failed:', error);
      }
    })();
  }
  await seedPromise;
}

export async function upsertProfile(
  uid: string,
  email: string,
  displayName?: string | null,
  avatarUrl?: string | null,
) {
  try {
    const supabase = getSupabaseClient();
    const existing = await getProfileByUid(uid);
    if (existing) {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          email,
          updated_at: new Date().toISOString(),
          ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
        })
        .eq('id', uid)
        .select()
        .single();
      if (error) throw error;
      return mapProfile(data);
    }

    const cleanName = (displayName || email.split('@')[0] || 'Creator').trim().slice(0, 80);
    const { data, error } = await supabase
      .from('profiles')
      .insert({
        id: uid,
        email,
        display_name: cleanName,
        avatar_url: avatarUrl ?? null,
      })
      .select()
      .single();

    if (error && isUniqueViolation(error)) {
      const { data: updated, error: updateError } = await supabase
        .from('profiles')
        .update({
          email,
          updated_at: new Date().toISOString(),
          ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
        })
        .eq('id', uid)
        .select()
        .single();
      if (updateError) throw updateError;
      return mapProfile(updated);
    }
    if (error) throw error;
    return mapProfile(data);
  } catch (error) {
    wrapDbError('upsertProfile', error);
  }
}

export async function getProfileByUid(uid: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();
    assertNoError('getProfileByUid', error);
    return data ? mapProfile(data) : null;
  } catch (error) {
    wrapDbError('getProfileByUid', error);
  }
}

export async function updateProfileName(uid: string, displayName: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim().slice(0, 80),
        updated_at: new Date().toISOString(),
      })
      .eq('id', uid)
      .select()
      .maybeSingle();
    assertNoError('updateProfileName', error);
    return data ? mapProfile(data) : null;
  } catch (error) {
    wrapDbError('updateProfileName', error);
  }
}

export async function saveMediaAsset(input: {
  userId: string;
  kind: 'frame' | 'cover';
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  dataBase64: string;
}) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('media_assets')
      .insert({
        user_id: input.userId,
        kind: input.kind,
        mime_type: input.mimeType,
        width: input.width,
        height: input.height,
        size_bytes: input.sizeBytes,
        data_base64: input.dataBase64,
      })
      .select('id, width, height, size_bytes, mime_type')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      width: data.width,
      height: data.height,
      sizeBytes: data.size_bytes,
      mimeType: data.mime_type,
    };
  } catch (error) {
    wrapDbError('saveMediaAsset', error);
  }
}

export async function getMediaAssetById(id: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('media_assets')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    assertNoError('getMediaAssetById', error);
    return data ? mapMediaAsset(data) : null;
  } catch (error) {
    wrapDbError('getMediaAssetById', error);
  }
}

export async function getPublicHomeData() {
  await ensureStarterCatalog();
  try {
    const supabase = getSupabaseClient();
    const { data: publishedCollections, error: colError } = await supabase
      .from('collections')
      .select('id, name, slug, description, cover_image_url, created_at, profiles!inner(display_name)')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(6);
    if (colError) throw colError;

    const colRows = publishedCollections ?? [];
    const frameCounts = await countCollectionFrames(
      colRows.map((c) => c.id),
      true,
    );

    const { data: recentFrameRows, error: frameError } = await supabase
      .from('frames')
      .select(
        'id, name, description, slug, image_url, width, height, view_count, download_count, created_at, profiles!inner(display_name)',
      )
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(8);
    if (frameError) throw frameError;

    const { data: statsRows, error: statsError } = await supabase.rpc('get_public_home_stats');
    if (statsError) throw statsError;
    const stats = statsRows?.[0];

    return {
      featuredCollections: colRows.map((c) => mapPublicCollection(c, frameCounts.get(c.id) ?? 0)),
      recentFrames: (recentFrameRows ?? []).map(mapPublicFrame),
      stats: {
        framesCount: Number(stats?.frames_count ?? 0),
        collectionsCount: Number(stats?.collections_count ?? 0),
        viewsCount: Number(stats?.views_count ?? 0),
        downloadsCount: Number(stats?.downloads_count ?? 0),
      },
    };
  } catch (error) {
    wrapDbError('getPublicHomeData', error);
  }
}

export async function getPublicCollections(search?: string) {
  await ensureStarterCatalog();
  try {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('collections')
      .select('id, name, slug, description, cover_image_url, created_at, profiles!inner(display_name)')
      .eq('is_published', true);

    const q = search?.trim();
    if (q) {
      const pattern = toPostgrestIlikePattern(q);
      query = query.or(`name.ilike.${pattern},description.ilike.${pattern}`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;

    const rows = data ?? [];
    const frameCounts = await countCollectionFrames(
      rows.map((r) => r.id),
      true,
    );

    return rows.map((c) => mapPublicCollection(c, frameCounts.get(c.id) ?? 0));
  } catch (error) {
    wrapDbError('getPublicCollections', error);
  }
}

export async function getPublicCollectionBySlug(slug: string) {
  await ensureStarterCatalog();
  try {
    const supabase = getSupabaseClient();
    const { data: col, error: colError } = await supabase
      .from('collections')
      .select('id, name, slug, description, cover_image_url, created_at, profiles!inner(display_name)')
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();
    if (colError) throw colError;
    if (!col) return null;

    const { data: linkRows, error: linksError } = await supabase
      .from('collection_frames')
      .select(
        `
        display_order,
        created_at,
        frames!inner (
          id,
          name,
          description,
          slug,
          image_url,
          width,
          height,
          view_count,
          download_count,
          is_published,
          profiles!inner (display_name)
        )
      `,
      )
      .eq('collection_id', col.id)
      .eq('frames.is_published', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (linksError) throw linksError;

    const framesList = (linkRows ?? []).map((row) => {
      const f = Array.isArray(row.frames) ? row.frames[0] : row.frames;
      return {
        id: f.id,
        name: f.name,
        description: f.description,
        slug: f.slug,
        imageUrl: f.image_url,
        width: f.width,
        height: f.height,
        viewCount: f.view_count,
        downloadCount: f.download_count,
        displayOrder: row.display_order,
        creatorName: extractCreatorName(f.profiles),
      };
    });

    return {
      id: col.id,
      name: col.name,
      slug: col.slug,
      description: col.description,
      coverImageUrl: col.cover_image_url,
      createdAt: col.created_at,
      creatorName: extractCreatorName(col.profiles),
      frames: framesList,
    };
  } catch (error) {
    wrapDbError('getPublicCollectionBySlug', error);
  }
}

export async function getPublicFrames(search?: string) {
  await ensureStarterCatalog();
  try {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('frames')
      .select(
        'id, name, description, slug, image_url, width, height, view_count, download_count, created_at, profiles!inner(display_name)',
      )
      .eq('is_published', true);

    const q = search?.trim();
    if (q) {
      const pattern = toPostgrestIlikePattern(q);
      query = query.or(`name.ilike.${pattern},description.ilike.${pattern}`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapPublicFrame);
  } catch (error) {
    wrapDbError('getPublicFrames', error);
  }
}

export async function getPublicFrameBySlug(slug: string) {
  await ensureStarterCatalog();
  try {
    const supabase = getSupabaseClient();
    const { data: frame, error: frameError } = await supabase
      .from('frames')
      .select(
        'id, name, description, slug, image_url, width, height, view_count, download_count, created_at, profiles!inner(display_name)',
      )
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();
    if (frameError) throw frameError;
    if (!frame) return null;

    const { data: parentRows, error: parentError } = await supabase
      .from('collection_frames')
      .select('collections!inner(id, name, slug, is_published)')
      .eq('frame_id', frame.id)
      .eq('collections.is_published', true);
    if (parentError) throw parentError;

    const parentCollections = (parentRows ?? [])
      .map((row) => (Array.isArray(row.collections) ? row.collections[0] : row.collections))
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      ...mapPublicFrame(frame),
      collections: parentCollections,
    };
  } catch (error) {
    wrapDbError('getPublicFrameBySlug', error);
  }
}

const VIEW_DEDUP_WINDOW_MINUTES = 30;
const DOWNLOAD_DEDUP_WINDOW_MINUTES = 5;

export async function recordFrameView(slug: string, sessionKey: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('record_frame_view', {
      p_slug: slug,
      p_session_key: sessionKey,
      p_dedup_window_minutes: VIEW_DEDUP_WINDOW_MINUTES,
    });
    if (error) throw error;

    const row = data?.[0];
    if (!row || !row.found) return null;

    return {
      recorded: row.recorded,
      viewCount: row.view_count,
      downloadCount: row.download_count,
    };
  } catch (error) {
    wrapDbError('recordFrameView', error);
  }
}

export async function recordFrameDownload(slug: string, dedupKey: string | null) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('record_frame_download', {
      p_slug: slug,
      p_dedup_key: dedupKey,
      p_dedup_window_minutes: DOWNLOAD_DEDUP_WINDOW_MINUTES,
    });
    if (error) throw error;

    const row = data?.[0];
    if (!row || !row.found) return null;

    return {
      recorded: row.recorded,
      viewCount: row.view_count,
      downloadCount: row.download_count,
    };
  } catch (error) {
    wrapDbError('recordFrameDownload', error);
  }
}

export async function getCreatorAnalytics(uid: string) {
  try {
    const supabase = getSupabaseClient();
    const { data: creatorFrameRows, error: framesError } = await supabase
      .from('frames')
      .select('id, name, slug, image_url, is_published, view_count, download_count')
      .eq('user_id', uid)
      .order('download_count', { ascending: false })
      .order('view_count', { ascending: false });
    if (framesError) throw framesError;

    const creatorFrames = (creatorFrameRows ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      slug: f.slug,
      imageUrl: f.image_url,
      isPublished: f.is_published,
      viewCount: f.view_count,
      downloadCount: f.download_count,
    }));

    const totalViews = creatorFrames.reduce((sum, f) => sum + f.viewCount, 0);
    const totalDownloads = creatorFrames.reduce((sum, f) => sum + f.downloadCount, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const dailyMap = new Map<string, { date: string; views: number; downloads: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setUTCDate(d.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, views: 0, downloads: 0 });
    }

    if (creatorFrames.length > 0) {
      const { data: recentEvents, error: eventsError } = await supabase
        .from('frame_events')
        .select('event_type, created_at, frames!inner(user_id)')
        .eq('frames.user_id', uid)
        .gte('created_at', sevenDaysAgo.toISOString());
      if (eventsError) throw eventsError;

      for (const ev of recentEvents ?? []) {
        const key = new Date(ev.created_at).toISOString().slice(0, 10);
        const bucket = dailyMap.get(key);
        if (bucket) {
          if (ev.event_type === 'view') bucket.views += 1;
          if (ev.event_type === 'download') bucket.downloads += 1;
        }
      }
    }

    return {
      totalViews,
      totalDownloads,
      conversionRate: totalViews > 0 ? Math.round((totalDownloads / totalViews) * 1000) / 10 : 0,
      topFrames: creatorFrames.slice(0, 5),
      dailySeries: Array.from(dailyMap.values()),
    };
  } catch (error) {
    wrapDbError('getCreatorAnalytics', error);
  }
}

async function generateUniqueSlug(
  table: 'frames' | 'collections',
  baseInput: string,
): Promise<string> {
  const supabase = getSupabaseClient();
  const base = slugify(baseInput);
  let candidate = base;
  for (let i = 0; i < 8; i++) {
    const { data, error } = await supabase
      .from(table)
      .select('id')
      .eq('slug', candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
    const suffix = Math.random().toString(36).slice(2, 6);
    candidate = `${base.slice(0, 56)}-${suffix}`;
  }
  return `${base.slice(0, 50)}-${Date.now().toString(36)}`;
}

export async function getCreatorFrames(uid: string, search?: string) {
  try {
    const supabase = getSupabaseClient();
    let query = supabase.from('frames').select('*').eq('user_id', uid);

    const q = search?.trim();
    if (q) {
      const pattern = toPostgrestIlikePattern(q);
      query = query.or(`name.ilike.${pattern},slug.ilike.${pattern}`);
    }

    const { data, error } = await query.order('updated_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapCreatorFrame);
  } catch (error) {
    wrapDbError('getCreatorFrames', error);
  }
}

export async function createCreatorFrame(
  uid: string,
  input: {
    name: string;
    description: string;
    slug?: string;
    imageUrl: string;
    width: number;
    height: number;
    isPublished: boolean;
  },
) {
  try {
    const supabase = getSupabaseClient();
    const desiredSlug = input.slug?.trim()
      ? slugify(input.slug)
      : await generateUniqueSlug('frames', input.name);

    if (input.slug?.trim()) {
      const { data: exists, error: existsError } = await supabase
        .from('frames')
        .select('id')
        .eq('slug', desiredSlug)
        .maybeSingle();
      if (existsError) throw existsError;
      if (exists) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const { data: created, error } = await supabase
      .from('frames')
      .insert({
        user_id: uid,
        name: input.name.trim(),
        description: input.description.trim(),
        slug: desiredSlug,
        image_url: input.imageUrl,
        width: input.width,
        height: input.height,
        is_published: input.isPublished,
      })
      .select()
      .single();

    if (error) {
      if (isUniqueViolation(error)) throw new Error('SLUG_TAKEN');
      throw error;
    }
    return mapCreatorFrame(created);
  } catch (error) {
    if (error instanceof Error && error.message === 'SLUG_TAKEN') throw error;
    wrapDbError('createCreatorFrame', error);
  }
}

export async function updateCreatorFrame(
  uid: string,
  frameId: string,
  input: {
    name?: string;
    description?: string;
    imageUrl?: string;
    width?: number;
    height?: number;
    isPublished?: boolean;
  },
) {
  try {
    const supabase = getSupabaseClient();
    const { data: updated, error } = await supabase
      .from('frames')
      .update({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.imageUrl !== undefined ? { image_url: input.imageUrl } : {}),
        ...(input.width !== undefined ? { width: input.width } : {}),
        ...(input.height !== undefined ? { height: input.height } : {}),
        ...(input.isPublished !== undefined ? { is_published: input.isPublished } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', frameId)
      .eq('user_id', uid)
      .select()
      .maybeSingle();

    if (error) throw error;
    return updated ? mapCreatorFrame(updated) : null;
  } catch (error) {
    wrapDbError('updateCreatorFrame', error);
  }
}

export async function deleteCreatorFrame(uid: string, frameId: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('frames')
      .delete()
      .eq('id', frameId)
      .eq('user_id', uid)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  } catch (error) {
    wrapDbError('deleteCreatorFrame', error);
  }
}

export async function getCreatorCollections(uid: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('collections')
      .select('*')
      .eq('user_id', uid)
      .order('updated_at', { ascending: false });
    if (error) throw error;

    const rows = data ?? [];
    const frameCounts = await countCollectionFrames(
      rows.map((r) => r.id),
      false,
    );

    return rows.map((c) => mapCreatorCollection(c, frameCounts.get(c.id) ?? 0));
  } catch (error) {
    wrapDbError('getCreatorCollections', error);
  }
}

export async function getCreatorCollectionDetail(uid: string, collectionId: string) {
  try {
    const supabase = getSupabaseClient();
    const { data: col, error: colError } = await supabase
      .from('collections')
      .select('*')
      .eq('id', collectionId)
      .eq('user_id', uid)
      .maybeSingle();
    if (colError) throw colError;
    if (!col) return null;

    const { data: assignedRows, error: assignedError } = await supabase
      .from('collection_frames')
      .select(
        `
        display_order,
        created_at,
        frames!inner (
          id,
          name,
          description,
          slug,
          image_url,
          width,
          height,
          is_published
        )
      `,
      )
      .eq('collection_id', col.id)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (assignedError) throw assignedError;

    const assignedFrames = (assignedRows ?? []).map((row) => {
      const f = Array.isArray(row.frames) ? row.frames[0] : row.frames;
      return {
        id: f.id,
        name: f.name,
        description: f.description,
        slug: f.slug,
        imageUrl: f.image_url,
        width: f.width,
        height: f.height,
        isPublished: f.is_published,
        displayOrder: row.display_order,
      };
    });

    return {
      id: col.id,
      userId: col.user_id,
      name: col.name,
      slug: col.slug,
      description: col.description,
      coverImageUrl: col.cover_image_url,
      isPublished: col.is_published,
      createdAt: col.created_at,
      updatedAt: col.updated_at,
      frames: assignedFrames,
    };
  } catch (error) {
    wrapDbError('getCreatorCollectionDetail', error);
  }
}

export async function createCreatorCollection(
  uid: string,
  input: {
    name: string;
    slug?: string;
    description: string;
    coverImageUrl?: string | null;
    isPublished: boolean;
    frameIds?: string[];
  },
) {
  try {
    const supabase = getSupabaseClient();
    const desiredSlug = input.slug?.trim()
      ? slugify(input.slug)
      : await generateUniqueSlug('collections', input.name);

    if (input.slug?.trim()) {
      const { data: exists, error: existsError } = await supabase
        .from('collections')
        .select('id')
        .eq('slug', desiredSlug)
        .maybeSingle();
      if (existsError) throw existsError;
      if (exists) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const { data: col, error: colError } = await supabase
      .from('collections')
      .insert({
        user_id: uid,
        name: input.name.trim(),
        slug: desiredSlug,
        description: input.description.trim(),
        cover_image_url: input.coverImageUrl ?? null,
        is_published: input.isPublished,
      })
      .select()
      .single();

    if (colError) {
      if (isUniqueViolation(colError)) throw new Error('SLUG_TAKEN');
      throw colError;
    }

    if (input.frameIds && input.frameIds.length > 0) {
      const uniqueIds = Array.from(new Set(input.frameIds));
      const { data: validFrames, error: validError } = await supabase
        .from('frames')
        .select('id')
        .in('id', uniqueIds)
        .eq('user_id', uid);
      if (validError) throw validError;

      const validSet = new Set((validFrames ?? []).map((f) => f.id));
      const links = uniqueIds
        .filter((fid) => validSet.has(fid))
        .map((fid, order) => ({
          collection_id: col.id,
          frame_id: fid,
          display_order: order,
        }));

      if (links.length > 0) {
        const { error: linkError } = await supabase.from('collection_frames').insert(links);
        if (linkError) throw linkError;
      }
    }

    return {
      id: col.id,
      userId: col.user_id,
      name: col.name,
      slug: col.slug,
      description: col.description,
      coverImageUrl: col.cover_image_url,
      isPublished: col.is_published,
      createdAt: col.created_at,
      updatedAt: col.updated_at,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'SLUG_TAKEN') throw error;
    wrapDbError('createCreatorCollection', error);
  }
}

export async function updateCreatorCollection(
  uid: string,
  collectionId: string,
  input: {
    name?: string;
    slug?: string;
    description?: string;
    coverImageUrl?: string | null;
    isPublished?: boolean;
  },
) {
  try {
    const supabase = getSupabaseClient();
    let nextSlug: string | undefined;
    if (input.slug !== undefined) {
      nextSlug = slugify(input.slug);
      const { data: conflict, error: conflictError } = await supabase
        .from('collections')
        .select('id')
        .eq('slug', nextSlug)
        .neq('id', collectionId)
        .maybeSingle();
      if (conflictError) throw conflictError;
      if (conflict) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const { data: updated, error } = await supabase
      .from('collections')
      .update({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.coverImageUrl !== undefined ? { cover_image_url: input.coverImageUrl } : {}),
        ...(input.isPublished !== undefined ? { is_published: input.isPublished } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', collectionId)
      .eq('user_id', uid)
      .select()
      .maybeSingle();

    if (error) {
      if (isUniqueViolation(error)) throw new Error('SLUG_TAKEN');
      throw error;
    }

    return updated
      ? {
          id: updated.id,
          userId: updated.user_id,
          name: updated.name,
          slug: updated.slug,
          description: updated.description,
          coverImageUrl: updated.cover_image_url,
          isPublished: updated.is_published,
          createdAt: updated.created_at,
          updatedAt: updated.updated_at,
        }
      : null;
  } catch (error) {
    if (error instanceof Error && error.message === 'SLUG_TAKEN') throw error;
    wrapDbError('updateCreatorCollection', error);
  }
}

export async function setCreatorCollectionFrames(
  uid: string,
  collectionId: string,
  orderedFrameIds: string[],
) {
  try {
    const supabase = getSupabaseClient();
    const { data: updatedOk, error } = await supabase.rpc('set_creator_collection_frames', {
      p_uid: uid,
      p_collection_id: collectionId,
      p_frame_ids: orderedFrameIds,
    });
    if (error) throw error;
    if (!updatedOk) return null;

    return await getCreatorCollectionDetail(uid, collectionId);
  } catch (error) {
    wrapDbError('setCreatorCollectionFrames', error);
  }
}

export async function deleteCreatorCollection(uid: string, collectionId: string) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('collections')
      .delete()
      .eq('id', collectionId)
      .eq('user_id', uid)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  } catch (error) {
    wrapDbError('deleteCreatorCollection', error);
  }
}
