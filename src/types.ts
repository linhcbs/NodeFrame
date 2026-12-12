export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFrame {
  id: string;
  name: string;
  description: string;
  slug: string;
  imageUrl: string;
  width: number;
  height: number;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
  creatorName: string;
}

export interface PublicFrameDetail extends PublicFrame {
  collections: {
    id: string;
    name: string;
    slug: string;
  }[];
}

export interface PublicCollection {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImageUrl: string | null;
  createdAt: string;
  creatorName: string;
  frameCount: number;
}

export interface PublicCollectionDetail {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImageUrl: string | null;
  createdAt: string;
  creatorName: string;
  frames: (PublicFrame & { displayOrder: number })[];
}

export interface HomeData {
  featuredCollections: PublicCollection[];
  recentFrames: PublicFrame[];
  stats: {
    framesCount: number;
    collectionsCount: number;
    viewsCount: number;
    downloadsCount: number;
  };
}

export interface CreatorFrame {
  id: string;
  userId: string;
  name: string;
  description: string;
  slug: string;
  imageUrl: string;
  width: number;
  height: number;
  viewCount: number;
  downloadCount: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorCollection {
  id: string;
  userId: string;
  name: string;
  slug: string;
  description: string;
  coverImageUrl: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  frameCount: number;
}

export interface CreatorCollectionDetail extends Omit<CreatorCollection, 'frameCount'> {
  frames: {
    id: string;
    name: string;
    description: string;
    slug: string;
    imageUrl: string;
    width: number;
    height: number;
    isPublished: boolean;
    displayOrder: number;
  }[];
}

export interface CreatorAnalytics {
  totalViews: number;
  totalDownloads: number;
  conversionRate: number;
  topFrames: {
    id: string;
    name: string;
    slug: string;
    imageUrl: string;
    isPublished: boolean;
    viewCount: number;
    downloadCount: number;
  }[];
  dailySeries: {
    date: string;
    views: number;
    downloads: number;
  }[];
}
