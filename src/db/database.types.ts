export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          display_name?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      media_assets: {
        Row: {
          id: string;
          user_id: string | null;
          kind: string;
          mime_type: string;
          width: number | null;
          height: number | null;
          size_bytes: number;
          data_base64: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          kind: string;
          mime_type: string;
          width?: number | null;
          height?: number | null;
          size_bytes: number;
          data_base64: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          kind?: string;
          mime_type?: string;
          width?: number | null;
          height?: number | null;
          size_bytes?: number;
          data_base64?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'media_assets_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      frames: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string;
          slug: string;
          image_url: string;
          width: number;
          height: number;
          usage_count: number;
          view_count: number;
          download_count: number;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string;
          slug: string;
          image_url: string;
          width?: number;
          height?: number;
          usage_count?: number;
          view_count?: number;
          download_count?: number;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string;
          slug?: string;
          image_url?: string;
          width?: number;
          height?: number;
          usage_count?: number;
          view_count?: number;
          download_count?: number;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'frames_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      frame_events: {
        Row: {
          id: string;
          frame_id: string;
          event_type: string;
          session_key: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          frame_id: string;
          event_type: string;
          session_key?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          frame_id?: string;
          event_type?: string;
          session_key?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'frame_events_frame_id_fkey';
            columns: ['frame_id'];
            isOneToOne: false;
            referencedRelation: 'frames';
            referencedColumns: ['id'];
          },
        ];
      };
      collections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          slug: string;
          description: string;
          cover_image_url: string | null;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          slug: string;
          description?: string;
          cover_image_url?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          slug?: string;
          description?: string;
          cover_image_url?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'collections_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      collection_frames: {
        Row: {
          id: string;
          collection_id: string;
          frame_id: string;
          display_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          collection_id: string;
          frame_id: string;
          display_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          collection_id?: string;
          frame_id?: string;
          display_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'collection_frames_collection_id_fkey';
            columns: ['collection_id'];
            isOneToOne: false;
            referencedRelation: 'collections';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'collection_frames_frame_id_fkey';
            columns: ['frame_id'];
            isOneToOne: false;
            referencedRelation: 'frames';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_public_home_stats: {
        Args: Record<string, never>;
        Returns: {
          frames_count: number;
          collections_count: number;
          views_count: number;
          downloads_count: number;
        }[];
      };
      record_frame_view: {
        Args: {
          p_slug: string;
          p_session_key: string;
          p_dedup_window_minutes?: number;
        };
        Returns: {
          found: boolean;
          recorded: boolean;
          view_count: number;
          download_count: number;
        }[];
      };
      record_frame_download: {
        Args: {
          p_slug: string;
          p_dedup_key?: string | null;
          p_dedup_window_minutes?: number;
        };
        Returns: {
          found: boolean;
          recorded: boolean;
          view_count: number;
          download_count: number;
        }[];
      };
      set_creator_collection_frames: {
        Args: {
          p_uid: string;
          p_collection_id: string;
          p_frame_ids: string[];
        };
        Returns: boolean;
      };
    };
  };
}
