-- Grant explicit schema, table, and sequence privileges to service_role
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
