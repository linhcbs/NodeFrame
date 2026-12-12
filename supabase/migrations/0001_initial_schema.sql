-- NodeFrame initial Supabase PostgreSQL schema & RPC functions

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id text primary key, -- Supabase Auth UID (or system seed ID)
  email text not null,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id text references public.profiles(id) on delete set null,
  kind text not null, -- 'frame' | 'cover'
  mime_type text not null,
  width integer,
  height integer,
  size_bytes integer not null,
  data_base64 text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.frames (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  slug text not null unique,
  image_url text not null,
  width integer not null default 1080,
  height integer not null default 1080,
  usage_count integer not null default 0,
  view_count integer not null default 0,
  download_count integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists frames_user_idx
  on public.frames (user_id);

create index if not exists frames_published_created_idx
  on public.frames (is_published, created_at);

create table if not exists public.frame_events (
  id uuid primary key default gen_random_uuid(),
  frame_id uuid not null references public.frames(id) on delete cascade,
  event_type text not null, -- 'view' | 'download'
  session_key text,
  created_at timestamptz not null default now()
);

create index if not exists frame_events_frame_type_created_idx
  on public.frame_events (frame_id, event_type, created_at);

create index if not exists frame_events_dedup_idx
  on public.frame_events (frame_id, event_type, session_key, created_at);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null unique,
  description text not null default '',
  cover_image_url text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists collections_user_idx
  on public.collections (user_id);

create index if not exists collections_published_created_idx
  on public.collections (is_published, created_at);

create table if not exists public.collection_frames (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  frame_id uuid not null references public.frames(id) on delete cascade,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists collection_frames_unique_idx
  on public.collection_frames (collection_id, frame_id);

create index if not exists collection_frames_order_idx
  on public.collection_frames (collection_id, display_order);

-- Enable Row Level Security (Express backend accesses Supabase with service_role key)
alter table public.profiles enable row level security;
alter table public.media_assets enable row level security;
alter table public.frames enable row level security;
alter table public.frame_events enable row level security;
alter table public.collections enable row level security;
alter table public.collection_frames enable row level security;

-- Grant explicit table/sequence privileges to service_role
grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.profiles,
  public.media_assets,
  public.frames,
  public.frame_events,
  public.collections,
  public.collection_frames
to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Public homepage aggregate counters
create or replace function public.get_public_home_stats()
returns table (
  frames_count bigint,
  collections_count bigint,
  views_count bigint,
  downloads_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.frames where is_published = true) as frames_count,
    (select count(*) from public.collections where is_published = true) as collections_count,
    (select coalesce(sum(view_count), 0) from public.frames where is_published = true) as views_count,
    (select coalesce(sum(download_count), 0) from public.frames where is_published = true) as downloads_count;
$$;

-- Atomic deduplicated frame view tracking
create or replace function public.record_frame_view(
  p_slug text,
  p_session_key text,
  p_dedup_window_minutes integer default 30
)
returns table (
  found boolean,
  recorded boolean,
  view_count integer,
  download_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_frame public.frames%rowtype;
  v_has_recent boolean;
begin
  select *
  into v_frame
  from public.frames
  where slug = p_slug and is_published = true
  for update;

  if not found then
    return query select false, false, 0, 0;
    return;
  end if;

  select exists (
    select 1
    from public.frame_events fe
    where fe.frame_id = v_frame.id
      and fe.event_type = 'view'
      and fe.session_key = p_session_key
      and fe.created_at >= now() - make_interval(mins => p_dedup_window_minutes)
  )
  into v_has_recent;

  if v_has_recent then
    return query select true, false, v_frame.view_count, v_frame.download_count;
    return;
  end if;

  insert into public.frame_events (frame_id, event_type, session_key)
  values (v_frame.id, 'view', p_session_key);

  update public.frames
  set view_count = public.frames.view_count + 1
  where id = v_frame.id
  returning public.frames.view_count, public.frames.download_count
  into v_frame.view_count, v_frame.download_count;

  return query select true, true, v_frame.view_count, v_frame.download_count;
end;
$$;

-- Atomic deduplicated frame download tracking
create or replace function public.record_frame_download(
  p_slug text,
  p_dedup_key text default null,
  p_dedup_window_minutes integer default 5
)
returns table (
  found boolean,
  recorded boolean,
  view_count integer,
  download_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_frame public.frames%rowtype;
  v_has_recent boolean;
begin
  select *
  into v_frame
  from public.frames
  where slug = p_slug and is_published = true
  for update;

  if not found then
    return query select false, false, 0, 0;
    return;
  end if;

  if p_dedup_key is not null then
    select exists (
      select 1
      from public.frame_events fe
      where fe.frame_id = v_frame.id
        and fe.event_type = 'download'
        and fe.session_key = p_dedup_key
        and fe.created_at >= now() - make_interval(mins => p_dedup_window_minutes)
    )
    into v_has_recent;

    if v_has_recent then
      return query select true, false, v_frame.view_count, v_frame.download_count;
      return;
    end if;
  end if;

  insert into public.frame_events (frame_id, event_type, session_key)
  values (v_frame.id, 'download', p_dedup_key);

  update public.frames
  set
    download_count = public.frames.download_count + 1,
    usage_count = public.frames.usage_count + 1
  where id = v_frame.id
  returning public.frames.view_count, public.frames.download_count
  into v_frame.view_count, v_frame.download_count;

  return query select true, true, v_frame.view_count, v_frame.download_count;
end;
$$;

-- Atomic ordered assignment of frames in a creator collection
create or replace function public.set_creator_collection_frames(
  p_uid text,
  p_collection_id uuid,
  p_frame_ids uuid[]
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exists boolean;
  v_fid uuid;
  v_order integer := 0;
  v_seen uuid[] := '{}';
begin
  select exists (
    select 1
    from public.collections
    where id = p_collection_id and user_id = p_uid
  )
  into v_exists;

  if not v_exists then
    return false;
  end if;

  delete from public.collection_frames
  where collection_id = p_collection_id;

  if p_frame_ids is not null then
    foreach v_fid in array p_frame_ids loop
      if v_fid is not null and not (v_fid = any(v_seen)) then
        v_seen := array_append(v_seen, v_fid);
        if exists (
          select 1
          from public.frames f
          where f.id = v_fid
            and (f.user_id = p_uid or f.is_published = true)
        ) then
          insert into public.collection_frames (collection_id, frame_id, display_order)
          values (p_collection_id, v_fid, v_order);
          v_order := v_order + 1;
        end if;
      end if;
    end loop;
  end if;

  update public.collections
  set updated_at = now()
  where id = p_collection_id;

  return true;
end;
$$;

revoke all on function public.get_public_home_stats() from public, anon, authenticated;
grant execute on function public.get_public_home_stats() to service_role;

revoke all on function public.record_frame_view(text, text, integer) from public, anon, authenticated;
grant execute on function public.record_frame_view(text, text, integer) to service_role;

revoke all on function public.record_frame_download(text, text, integer) from public, anon, authenticated;
grant execute on function public.record_frame_download(text, text, integer) to service_role;

revoke all on function public.set_creator_collection_frames(text, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.set_creator_collection_frames(text, uuid, uuid[]) to service_role;
