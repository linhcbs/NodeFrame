import { and, asc, count, desc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  collectionFrames,
  collections,
  frameEvents,
  frames,
  mediaAssets,
  profiles,
} from './schema.ts';
import { generateStarterFramePng } from '../lib/png-generator.ts';
import { slugify } from '../lib/slug.ts';

let seedPromise: Promise<void> | null = null;

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB] ${context}:`, error);
  throw new Error('Database operation failed. Please try again.', { cause: error });
}

export async function ensureStarterCatalog(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const [{ total }] = await db.select({ total: count() }).from(frames);
        if (Number(total) > 0) return;

        const systemUid = 'noders-official';
        await db
          .insert(profiles)
          .values({
            id: systemUid,
            email: 'hello@thenoders.dev',
            displayName: 'The Noders',
          })
          .onConflictDoNothing();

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
          const pngBuffer = generateStarterFramePng(def.variant, 800);
          const [asset] = await db
            .insert(mediaAssets)
            .values({
              userId: systemUid,
              kind: 'frame',
              mimeType: 'image/png',
              width: 800,
              height: 800,
              sizeBytes: pngBuffer.length,
              dataBase64: pngBuffer.toString('base64'),
            })
            .returning({ id: mediaAssets.id });

          const [createdFrame] = await db
            .insert(frames)
            .values({
              userId: systemUid,
              name: def.name,
              description: def.description,
              slug: def.slug,
              imageUrl: `/api/media/${asset.id}`,
              width: 800,
              height: 800,
              usageCount: 0,
              viewCount: 0,
              downloadCount: 0,
              isPublished: true,
            })
            .onConflictDoNothing()
            .returning({ id: frames.id, slug: frames.slug });

          if (createdFrame) {
            frameIdBySlug.set(createdFrame.slug, createdFrame.id);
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
          const [createdCol] = await db
            .insert(collections)
            .values({
              userId: systemUid,
              name: col.name,
              slug: col.slug,
              description: col.description,
              coverImageUrl: col.coverImageUrl,
              isPublished: true,
            })
            .onConflictDoNothing()
            .returning({ id: collections.id });

          if (createdCol) {
            for (let i = 0; i < col.frameSlugs.length; i++) {
              const fid = frameIdBySlug.get(col.frameSlugs[i]);
              if (fid) {
                await db
                  .insert(collectionFrames)
                  .values({
                    collectionId: createdCol.id,
                    frameId: fid,
                    displayOrder: i,
                  })
                  .onConflictDoNothing();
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
    const cleanName = (displayName || email.split('@')[0] || 'Creator').trim().slice(0, 80);
    const [row] = await db
      .insert(profiles)
      .values({
        id: uid,
        email,
        displayName: cleanName,
        avatarUrl: avatarUrl ?? null,
      })
      .onConflictDoUpdate({
        target: profiles.id,
        set: {
          email,
          updatedAt: new Date(),
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        },
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('upsertProfile', error);
  }
}

export async function getProfileByUid(uid: string) {
  try {
    const [row] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getProfileByUid', error);
  }
}

export async function updateProfileName(uid: string, displayName: string) {
  try {
    const [row] = await db
      .update(profiles)
      .set({ displayName: displayName.trim().slice(0, 80), updatedAt: new Date() })
      .where(eq(profiles.id, uid))
      .returning();
    return row ?? null;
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
    const [row] = await db
      .insert(mediaAssets)
      .values(input)
      .returning({
        id: mediaAssets.id,
        width: mediaAssets.width,
        height: mediaAssets.height,
        sizeBytes: mediaAssets.sizeBytes,
        mimeType: mediaAssets.mimeType,
      });
    return row;
  } catch (error) {
    wrapDbError('saveMediaAsset', error);
  }
}

export async function getMediaAssetById(id: string) {
  try {
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getMediaAssetById', error);
  }
}

export async function getPublicHomeData() {
  await ensureStarterCatalog();
  try {
    const publishedCollections = await db
      .select({
        id: collections.id,
        name: collections.name,
        slug: collections.slug,
        description: collections.description,
        coverImageUrl: collections.coverImageUrl,
        createdAt: collections.createdAt,
        creatorName: profiles.displayName,
      })
      .from(collections)
      .innerJoin(profiles, eq(collections.userId, profiles.id))
      .where(eq(collections.isPublished, true))
      .orderBy(desc(collections.createdAt))
      .limit(6);

    const colIds = publishedCollections.map((c) => c.id);
    const frameCounts = new Map<string, number>();

    if (colIds.length > 0) {
      const countsRows = await db
        .select({
          collectionId: collectionFrames.collectionId,
          total: count(),
        })
        .from(collectionFrames)
        .innerJoin(frames, eq(collectionFrames.frameId, frames.id))
        .where(and(inArray(collectionFrames.collectionId, colIds), eq(frames.isPublished, true)))
        .groupBy(collectionFrames.collectionId);

      for (const r of countsRows) {
        frameCounts.set(r.collectionId, Number(r.total));
      }
    }

    const recentFrames = await db
      .select({
        id: frames.id,
        name: frames.name,
        description: frames.description,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        width: frames.width,
        height: frames.height,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
        createdAt: frames.createdAt,
        creatorName: profiles.displayName,
      })
      .from(frames)
      .innerJoin(profiles, eq(frames.userId, profiles.id))
      .where(eq(frames.isPublished, true))
      .orderBy(desc(frames.createdAt))
      .limit(8);

    const [{ totalFrames }] = await db
      .select({ totalFrames: count() })
      .from(frames)
      .where(eq(frames.isPublished, true));

    const [{ totalCollections }] = await db
      .select({ totalCollections: count() })
      .from(collections)
      .where(eq(collections.isPublished, true));

    const [{ totalViews, totalDownloads }] = await db
      .select({
        totalViews: sql<number>`coalesce(sum(${frames.viewCount}), 0)`,
        totalDownloads: sql<number>`coalesce(sum(${frames.downloadCount}), 0)`,
      })
      .from(frames)
      .where(eq(frames.isPublished, true));

    return {
      featuredCollections: publishedCollections.map((c) => ({
        ...c,
        frameCount: frameCounts.get(c.id) ?? 0,
      })),
      recentFrames,
      stats: {
        framesCount: Number(totalFrames),
        collectionsCount: Number(totalCollections),
        viewsCount: Number(totalViews),
        downloadsCount: Number(totalDownloads),
      },
    };
  } catch (error) {
    wrapDbError('getPublicHomeData', error);
  }
}

export async function getPublicCollections(search?: string) {
  await ensureStarterCatalog();
  try {
    const q = search?.trim();
    const whereClause = q
      ? and(
          eq(collections.isPublished, true),
          or(ilike(collections.name, `%${q}%`), ilike(collections.description, `%${q}%`)),
        )
      : eq(collections.isPublished, true);

    const rows = await db
      .select({
        id: collections.id,
        name: collections.name,
        slug: collections.slug,
        description: collections.description,
        coverImageUrl: collections.coverImageUrl,
        createdAt: collections.createdAt,
        creatorName: profiles.displayName,
      })
      .from(collections)
      .innerJoin(profiles, eq(collections.userId, profiles.id))
      .where(whereClause)
      .orderBy(desc(collections.createdAt));

    const colIds = rows.map((r) => r.id);
    const frameCounts = new Map<string, number>();

    if (colIds.length > 0) {
      const countsRows = await db
        .select({
          collectionId: collectionFrames.collectionId,
          total: count(),
        })
        .from(collectionFrames)
        .innerJoin(frames, eq(collectionFrames.frameId, frames.id))
        .where(and(inArray(collectionFrames.collectionId, colIds), eq(frames.isPublished, true)))
        .groupBy(collectionFrames.collectionId);

      for (const r of countsRows) {
        frameCounts.set(r.collectionId, Number(r.total));
      }
    }

    return rows.map((c) => ({
      ...c,
      frameCount: frameCounts.get(c.id) ?? 0,
    }));
  } catch (error) {
    wrapDbError('getPublicCollections', error);
  }
}

export async function getPublicCollectionBySlug(slug: string) {
  await ensureStarterCatalog();
  try {
    const [col] = await db
      .select({
        id: collections.id,
        name: collections.name,
        slug: collections.slug,
        description: collections.description,
        coverImageUrl: collections.coverImageUrl,
        createdAt: collections.createdAt,
        creatorName: profiles.displayName,
      })
      .from(collections)
      .innerJoin(profiles, eq(collections.userId, profiles.id))
      .where(and(eq(collections.slug, slug), eq(collections.isPublished, true)))
      .limit(1);

    if (!col) return null;

    const collectionFrameRows = await db
      .select({
        id: frames.id,
        name: frames.name,
        description: frames.description,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        width: frames.width,
        height: frames.height,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
        displayOrder: collectionFrames.displayOrder,
        creatorName: profiles.displayName,
      })
      .from(collectionFrames)
      .innerJoin(frames, eq(collectionFrames.frameId, frames.id))
      .innerJoin(profiles, eq(frames.userId, profiles.id))
      .where(and(eq(collectionFrames.collectionId, col.id), eq(frames.isPublished, true)))
      .orderBy(asc(collectionFrames.displayOrder), asc(collectionFrames.createdAt));

    return {
      ...col,
      frames: collectionFrameRows,
    };
  } catch (error) {
    wrapDbError('getPublicCollectionBySlug', error);
  }
}

export async function getPublicFrames(search?: string) {
  await ensureStarterCatalog();
  try {
    const q = search?.trim();
    const whereClause = q
      ? and(
          eq(frames.isPublished, true),
          or(ilike(frames.name, `%${q}%`), ilike(frames.description, `%${q}%`)),
        )
      : eq(frames.isPublished, true);

    return await db
      .select({
        id: frames.id,
        name: frames.name,
        description: frames.description,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        width: frames.width,
        height: frames.height,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
        createdAt: frames.createdAt,
        creatorName: profiles.displayName,
      })
      .from(frames)
      .innerJoin(profiles, eq(frames.userId, profiles.id))
      .where(whereClause)
      .orderBy(desc(frames.createdAt));
  } catch (error) {
    wrapDbError('getPublicFrames', error);
  }
}

export async function getPublicFrameBySlug(slug: string) {
  await ensureStarterCatalog();
  try {
    const [frame] = await db
      .select({
        id: frames.id,
        name: frames.name,
        description: frames.description,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        width: frames.width,
        height: frames.height,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
        createdAt: frames.createdAt,
        creatorName: profiles.displayName,
      })
      .from(frames)
      .innerJoin(profiles, eq(frames.userId, profiles.id))
      .where(and(eq(frames.slug, slug), eq(frames.isPublished, true)))
      .limit(1);

    if (!frame) return null;

    const parentCollections = await db
      .select({
        id: collections.id,
        name: collections.name,
        slug: collections.slug,
      })
      .from(collectionFrames)
      .innerJoin(collections, eq(collectionFrames.collectionId, collections.id))
      .where(and(eq(collectionFrames.frameId, frame.id), eq(collections.isPublished, true)))
      .orderBy(asc(collections.name));

    return {
      ...frame,
      collections: parentCollections,
    };
  } catch (error) {
    wrapDbError('getPublicFrameBySlug', error);
  }
}

const VIEW_DEDUP_WINDOW_MS = 30 * 60 * 1000;
const DOWNLOAD_DEDUP_WINDOW_MS = 5 * 60 * 1000;

export async function recordFrameView(slug: string, sessionKey: string) {
  try {
    const [frame] = await db
      .select({
        id: frames.id,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
      })
      .from(frames)
      .where(and(eq(frames.slug, slug), eq(frames.isPublished, true)))
      .limit(1);

    if (!frame) return null;

    const cutoff = new Date(Date.now() - VIEW_DEDUP_WINDOW_MS);
    const [recentView] = await db
      .select({ id: frameEvents.id })
      .from(frameEvents)
      .where(
        and(
          eq(frameEvents.frameId, frame.id),
          eq(frameEvents.eventType, 'view'),
          eq(frameEvents.sessionKey, sessionKey),
          gte(frameEvents.createdAt, cutoff),
        ),
      )
      .limit(1);

    if (recentView) {
      return {
        recorded: false,
        viewCount: frame.viewCount,
        downloadCount: frame.downloadCount,
      };
    }

    const updated = await db.transaction(async (tx) => {
      await tx.insert(frameEvents).values({
        frameId: frame.id,
        eventType: 'view',
        sessionKey,
      });

      const [row] = await tx
        .update(frames)
        .set({ viewCount: sql`${frames.viewCount} + 1` })
        .where(eq(frames.id, frame.id))
        .returning({
          viewCount: frames.viewCount,
          downloadCount: frames.downloadCount,
        });

      return row;
    });

    return {
      recorded: true,
      viewCount: updated.viewCount,
      downloadCount: updated.downloadCount,
    };
  } catch (error) {
    wrapDbError('recordFrameView', error);
  }
}

export async function recordFrameDownload(slug: string, dedupKey: string | null) {
  try {
    const [frame] = await db
      .select({
        id: frames.id,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
      })
      .from(frames)
      .where(and(eq(frames.slug, slug), eq(frames.isPublished, true)))
      .limit(1);

    if (!frame) return null;

    if (dedupKey) {
      const cutoff = new Date(Date.now() - DOWNLOAD_DEDUP_WINDOW_MS);
      const [recentAttempt] = await db
        .select({ id: frameEvents.id })
        .from(frameEvents)
        .where(
          and(
            eq(frameEvents.frameId, frame.id),
            eq(frameEvents.eventType, 'download'),
            eq(frameEvents.sessionKey, dedupKey),
            gte(frameEvents.createdAt, cutoff),
          ),
        )
        .limit(1);

      if (recentAttempt) {
        return {
          recorded: false,
          viewCount: frame.viewCount,
          downloadCount: frame.downloadCount,
        };
      }
    }

    const updated = await db.transaction(async (tx) => {
      await tx.insert(frameEvents).values({
        frameId: frame.id,
        eventType: 'download',
        sessionKey: dedupKey,
      });

      const [row] = await tx
        .update(frames)
        .set({
          downloadCount: sql`${frames.downloadCount} + 1`,
          usageCount: sql`${frames.usageCount} + 1`,
        })
        .where(eq(frames.id, frame.id))
        .returning({
          viewCount: frames.viewCount,
          downloadCount: frames.downloadCount,
        });

      return row;
    });

    return {
      recorded: true,
      viewCount: updated.viewCount,
      downloadCount: updated.downloadCount,
    };
  } catch (error) {
    wrapDbError('recordFrameDownload', error);
  }
}

export async function getCreatorAnalytics(uid: string) {
  try {
    const creatorFrames = await db
      .select({
        id: frames.id,
        name: frames.name,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        isPublished: frames.isPublished,
        viewCount: frames.viewCount,
        downloadCount: frames.downloadCount,
      })
      .from(frames)
      .where(eq(frames.userId, uid))
      .orderBy(desc(frames.downloadCount), desc(frames.viewCount));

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
      const recentEvents = await db
        .select({
          eventType: frameEvents.eventType,
          createdAt: frameEvents.createdAt,
        })
        .from(frameEvents)
        .innerJoin(frames, eq(frameEvents.frameId, frames.id))
        .where(and(eq(frames.userId, uid), gte(frameEvents.createdAt, sevenDaysAgo)));

      for (const ev of recentEvents) {
        const key = ev.createdAt.toISOString().slice(0, 10);
        const bucket = dailyMap.get(key);
        if (bucket) {
          if (ev.eventType === 'view') bucket.views += 1;
          if (ev.eventType === 'download') bucket.downloads += 1;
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

async function generateUniqueFrameSlug(baseInput: string): Promise<string> {
  const base = slugify(baseInput);
  let candidate = base;
  for (let i = 0; i < 8; i++) {
    const [existing] = await db
      .select({ id: frames.id })
      .from(frames)
      .where(eq(frames.slug, candidate))
      .limit(1);
    if (!existing) return candidate;
    const suffix = Math.random().toString(36).slice(2, 6);
    candidate = `${base.slice(0, 56)}-${suffix}`;
  }
  return `${base.slice(0, 50)}-${Date.now().toString(36)}`;
}

async function generateUniqueCollectionSlug(baseInput: string): Promise<string> {
  const base = slugify(baseInput);
  let candidate = base;
  for (let i = 0; i < 8; i++) {
    const [existing] = await db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.slug, candidate))
      .limit(1);
    if (!existing) return candidate;
    const suffix = Math.random().toString(36).slice(2, 6);
    candidate = `${base.slice(0, 56)}-${suffix}`;
  }
  return `${base.slice(0, 50)}-${Date.now().toString(36)}`;
}

export async function getCreatorFrames(uid: string, search?: string) {
  try {
    const q = search?.trim();
    const whereClause = q
      ? and(
          eq(frames.userId, uid),
          or(ilike(frames.name, `%${q}%`), ilike(frames.slug, `%${q}%`)),
        )
      : eq(frames.userId, uid);

    return await db
      .select()
      .from(frames)
      .where(whereClause)
      .orderBy(desc(frames.updatedAt));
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
    const desiredSlug = input.slug?.trim() ? slugify(input.slug) : await generateUniqueFrameSlug(input.name);
    if (input.slug?.trim()) {
      const [exists] = await db
        .select({ id: frames.id })
        .from(frames)
        .where(eq(frames.slug, desiredSlug))
        .limit(1);
      if (exists) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const [created] = await db
      .insert(frames)
      .values({
        userId: uid,
        name: input.name.trim(),
        description: input.description.trim(),
        slug: desiredSlug,
        imageUrl: input.imageUrl,
        width: input.width,
        height: input.height,
        isPublished: input.isPublished,
      })
      .returning();

    return created;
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
    const [updated] = await db
      .update(frames)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.width !== undefined ? { width: input.width } : {}),
        ...(input.height !== undefined ? { height: input.height } : {}),
        ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(frames.id, frameId), eq(frames.userId, uid)))
      .returning();

    return updated ?? null;
  } catch (error) {
    wrapDbError('updateCreatorFrame', error);
  }
}

export async function deleteCreatorFrame(uid: string, frameId: string) {
  try {
    const [deleted] = await db
      .delete(frames)
      .where(and(eq(frames.id, frameId), eq(frames.userId, uid)))
      .returning({ id: frames.id });
    return Boolean(deleted);
  } catch (error) {
    wrapDbError('deleteCreatorFrame', error);
  }
}

export async function getCreatorCollections(uid: string) {
  try {
    const rows = await db
      .select()
      .from(collections)
      .where(eq(collections.userId, uid))
      .orderBy(desc(collections.updatedAt));

    const colIds = rows.map((r) => r.id);
    const frameCounts = new Map<string, number>();

    if (colIds.length > 0) {
      const countsRows = await db
        .select({
          collectionId: collectionFrames.collectionId,
          total: count(),
        })
        .from(collectionFrames)
        .where(inArray(collectionFrames.collectionId, colIds))
        .groupBy(collectionFrames.collectionId);

      for (const r of countsRows) {
        frameCounts.set(r.collectionId, Number(r.total));
      }
    }

    return rows.map((c) => ({
      ...c,
      frameCount: frameCounts.get(c.id) ?? 0,
    }));
  } catch (error) {
    wrapDbError('getCreatorCollections', error);
  }
}

export async function getCreatorCollectionDetail(uid: string, collectionId: string) {
  try {
    const [col] = await db
      .select()
      .from(collections)
      .where(and(eq(collections.id, collectionId), eq(collections.userId, uid)))
      .limit(1);

    if (!col) return null;

    const assignedFrames = await db
      .select({
        id: frames.id,
        name: frames.name,
        description: frames.description,
        slug: frames.slug,
        imageUrl: frames.imageUrl,
        width: frames.width,
        height: frames.height,
        isPublished: frames.isPublished,
        displayOrder: collectionFrames.displayOrder,
      })
      .from(collectionFrames)
      .innerJoin(frames, eq(collectionFrames.frameId, frames.id))
      .where(eq(collectionFrames.collectionId, col.id))
      .orderBy(asc(collectionFrames.displayOrder), asc(collectionFrames.createdAt));

    return {
      ...col,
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
    const desiredSlug = input.slug?.trim()
      ? slugify(input.slug)
      : await generateUniqueCollectionSlug(input.name);

    if (input.slug?.trim()) {
      const [exists] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(eq(collections.slug, desiredSlug))
        .limit(1);
      if (exists) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const created = await db.transaction(async (tx) => {
      const [col] = await tx
        .insert(collections)
        .values({
          userId: uid,
          name: input.name.trim(),
          slug: desiredSlug,
          description: input.description.trim(),
          coverImageUrl: input.coverImageUrl ?? null,
          isPublished: input.isPublished,
        })
        .returning();

      if (input.frameIds && input.frameIds.length > 0) {
        const uniqueIds = Array.from(new Set(input.frameIds));
        const validFrames = await tx
          .select({ id: frames.id })
          .from(frames)
          .where(and(inArray(frames.id, uniqueIds), eq(frames.userId, uid)));
        const validSet = new Set(validFrames.map((f) => f.id));

        let order = 0;
        for (const fid of uniqueIds) {
          if (validSet.has(fid)) {
            await tx.insert(collectionFrames).values({
              collectionId: col.id,
              frameId: fid,
              displayOrder: order++,
            });
          }
        }
      }

      return col;
    });

    return created;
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
    let nextSlug: string | undefined;
    if (input.slug !== undefined) {
      nextSlug = slugify(input.slug);
      const [conflict] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(and(eq(collections.slug, nextSlug), sql`${collections.id} <> ${collectionId}`))
        .limit(1);
      if (conflict) {
        throw new Error('SLUG_TAKEN');
      }
    }

    const [updated] = await db
      .update(collections)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
        ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(collections.id, collectionId), eq(collections.userId, uid)))
      .returning();

    return updated ?? null;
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
    const [col] = await db
      .select({ id: collections.id })
      .from(collections)
      .where(and(eq(collections.id, collectionId), eq(collections.userId, uid)))
      .limit(1);

    if (!col) return null;

    const uniqueIds = Array.from(new Set(orderedFrameIds));
    let validIds: string[] = [];

    if (uniqueIds.length > 0) {
      const ownedOrPublished = await db
        .select({ id: frames.id })
        .from(frames)
        .where(
          and(
            inArray(frames.id, uniqueIds),
            or(eq(frames.userId, uid), eq(frames.isPublished, true)),
          ),
        );
      const validSet = new Set(ownedOrPublished.map((f) => f.id));
      validIds = uniqueIds.filter((id) => validSet.has(id));
    }

    await db.transaction(async (tx) => {
      await tx.delete(collectionFrames).where(eq(collectionFrames.collectionId, col.id));
      for (let i = 0; i < validIds.length; i++) {
        await tx.insert(collectionFrames).values({
          collectionId: col.id,
          frameId: validIds[i],
          displayOrder: i,
        });
      }
      await tx
        .update(collections)
        .set({ updatedAt: new Date() })
        .where(eq(collections.id, col.id));
    });

    return await getCreatorCollectionDetail(uid, col.id);
  } catch (error) {
    wrapDbError('setCreatorCollectionFrames', error);
  }
}

export async function deleteCreatorCollection(uid: string, collectionId: string) {
  try {
    const [deleted] = await db
      .delete(collections)
      .where(and(eq(collections.id, collectionId), eq(collections.userId, uid)))
      .returning({ id: collections.id });
    return Boolean(deleted);
  } catch (error) {
    wrapDbError('deleteCreatorCollection', error);
  }
}
