import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: text('id').primaryKey(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').references(() => profiles.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), // 'frame' | 'cover'
  mimeType: text('mime_type').notNull(),
  width: integer('width'),
  height: integer('height'),
  sizeBytes: integer('size_bytes').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const frames = pgTable(
  'frames',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description').default('').notNull(),
    slug: text('slug').notNull().unique(),
    imageUrl: text('image_url').notNull(),
    width: integer('width').default(1080).notNull(),
    height: integer('height').default(1080).notNull(),
    usageCount: integer('usage_count').default(0).notNull(),
    viewCount: integer('view_count').default(0).notNull(),
    downloadCount: integer('download_count').default(0).notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('frames_user_idx').on(table.userId),
    index('frames_published_created_idx').on(table.isPublished, table.createdAt),
  ],
);

export const frameEvents = pgTable(
  'frame_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    frameId: uuid('frame_id')
      .references(() => frames.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(), // 'view' | 'download'
    sessionKey: text('session_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('frame_events_frame_type_created_idx').on(
      table.frameId,
      table.eventType,
      table.createdAt,
    ),
    index('frame_events_dedup_idx').on(
      table.frameId,
      table.eventType,
      table.sessionKey,
      table.createdAt,
    ),
  ],
);

export const collections = pgTable(
  'collections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').default('').notNull(),
    coverImageUrl: text('cover_image_url'),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('collections_user_idx').on(table.userId),
    index('collections_published_created_idx').on(table.isPublished, table.createdAt),
  ],
);

export const collectionFrames = pgTable(
  'collection_frames',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    collectionId: uuid('collection_id')
      .references(() => collections.id, { onDelete: 'cascade' })
      .notNull(),
    frameId: uuid('frame_id')
      .references(() => frames.id, { onDelete: 'cascade' })
      .notNull(),
    displayOrder: integer('display_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('collection_frames_unique_idx').on(table.collectionId, table.frameId),
    index('collection_frames_order_idx').on(table.collectionId, table.displayOrder),
  ],
);

export const profilesRelations = relations(profiles, ({ many }) => ({
  frames: many(frames),
  collections: many(collections),
}));

export const framesRelations = relations(frames, ({ one, many }) => ({
  creator: one(profiles, {
    fields: [frames.userId],
    references: [profiles.id],
  }),
  collectionLinks: many(collectionFrames),
  events: many(frameEvents),
}));

export const frameEventsRelations = relations(frameEvents, ({ one }) => ({
  frame: one(frames, {
    fields: [frameEvents.frameId],
    references: [frames.id],
  }),
}));

export const collectionsRelations = relations(collections, ({ one, many }) => ({
  creator: one(profiles, {
    fields: [collections.userId],
    references: [profiles.id],
  }),
  collectionFrames: many(collectionFrames),
}));

export const collectionFramesRelations = relations(collectionFrames, ({ one }) => ({
  collection: one(collections, {
    fields: [collectionFrames.collectionId],
    references: [collections.id],
  }),
  frame: one(frames, {
    fields: [collectionFrames.frameId],
    references: [frames.id],
  }),
}));
