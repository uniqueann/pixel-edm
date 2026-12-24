-- AI 语义检查轻量限流与冷却：按工作区 + UTC 日窗口做数据库原子计数。
-- 仅在服务端启用且允许外发真实文案时由 review-service 先预留额度，失败即 fail-closed。

create table edm_private.ai_usage_windows (
  workspace_id uuid not null references edm.workspaces(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  last_request_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, window_start)
);

alter table edm_private.ai_usage_windows enable row level security;

-- 私密表即使未来误授予表权限，也明确拒绝客户端角色直接访问。
create policy ai_usage_windows_deny_authenticated
  on edm_private.ai_usage_windows
  for all to authenticated using (false) with check (false);

create trigger ai_usage_windows_updated
  before update on edm_private.ai_usage_windows
  for each row execute function edm_private.touch_updated_at();

revoke all on edm_private.ai_usage_windows from public, anon, authenticated;

create or replace function edm_private.reserve_ai_review_request(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws_raw text;
  ws uuid;
  role_name text;
  v_daily_limit integer := 50;
  v_cooldown_ms integer := 2000;
  v_now timestamptz;
  v_window_start timestamptz;
  v_row record;
  v_next_count integer;
  v_elapsed_ms bigint;
  v_retry_after_ms integer;
begin
  if auth.uid() is null then
    raise exception '需要登录' using errcode = '42501';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception '配额参数格式无效' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_object_keys(payload) key_name
    where key_name not in ('workspace_id', 'daily_limit', 'cooldown_ms')
  ) then
    raise exception '包含不支持的配额字段' using errcode = '22023';
  end if;

  ws_raw := nullif(payload->>'workspace_id', '');
  if ws_raw is null then
    raise exception '工作区标识无效' using errcode = '22023';
  end if;
  begin
    ws := ws_raw::uuid;
  exception when invalid_text_representation then
    raise exception '工作区标识无效' using errcode = '22023';
  end;

  if payload ? 'daily_limit' then
    if jsonb_typeof(payload->'daily_limit') <> 'number' then
      raise exception '每日上限必须为数字' using errcode = '22023';
    end if;
    -- 使用 numeric 先夹逼再转 integer，避免超大数触发整型溢出。
    v_daily_limit := least(
      1000,
      greatest(1, floor((payload->>'daily_limit')::numeric))
    )::integer;
  end if;

  if payload ? 'cooldown_ms' then
    if jsonb_typeof(payload->'cooldown_ms') <> 'number' then
      raise exception '冷却时长必须为数字' using errcode = '22023';
    end if;
    v_cooldown_ms := least(
      60000,
      greatest(0, floor((payload->>'cooldown_ms')::numeric))
    )::integer;
  end if;

  role_name := edm_private.workspace_role(ws);
  if role_name is null then
    raise exception '工作区不可访问' using errcode = '42501';
  end if;
  if role_name not in ('admin', 'editor') then
    raise exception '当前角色无权使用 AI 语义检查配额' using errcode = '42501';
  end if;

  -- 使用事务级顾问锁串行化同一工作区的预留请求，防止首行并发竞争。
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('edm:ai-quota:' || ws::text, 0)
  );

  v_now := pg_catalog.clock_timestamp();
  v_window_start := pg_catalog.date_trunc('day', v_now at time zone 'utc') at time zone 'utc';

  select request_count, last_request_at
    into v_row
  from edm_private.ai_usage_windows
  where workspace_id = ws and window_start = v_window_start
  for update;

  if not found then
    insert into edm_private.ai_usage_windows(
      workspace_id,
      window_start,
      request_count,
      last_request_at
    ) values (
      ws,
      v_window_start,
      1,
      v_now
    );

    return jsonb_build_object(
      'allowed', true,
      'reason', null,
      'count', 1,
      'limit', v_daily_limit,
      'remaining', greatest(0, v_daily_limit - 1),
      'window_start', v_window_start,
      'retry_after_ms', 0
    );
  end if;

  if v_row.request_count >= v_daily_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'daily_limit',
      'count', v_row.request_count,
      'limit', v_daily_limit,
      'remaining', 0,
      'window_start', v_window_start,
      'retry_after_ms', 0
    );
  end if;

  if v_cooldown_ms > 0 then
    v_elapsed_ms := floor(extract(epoch from (v_now - v_row.last_request_at)) * 1000)::bigint;
    if v_elapsed_ms < v_cooldown_ms then
      v_retry_after_ms := greatest(
        1,
        least(v_cooldown_ms, v_cooldown_ms - greatest(0, v_elapsed_ms))
      )::integer;
      return jsonb_build_object(
        'allowed', false,
        'reason', 'cooldown',
        'count', v_row.request_count,
        'limit', v_daily_limit,
        'remaining', greatest(0, v_daily_limit - v_row.request_count),
        'window_start', v_window_start,
        'retry_after_ms', v_retry_after_ms
      );
    end if;
  end if;

  update edm_private.ai_usage_windows
  set request_count = request_count + 1,
      last_request_at = v_now
  where workspace_id = ws and window_start = v_window_start
  returning request_count into v_next_count;

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'count', v_next_count,
    'limit', v_daily_limit,
    'remaining', greatest(0, v_daily_limit - v_next_count),
    'window_start', v_window_start,
    'retry_after_ms', 0
  );
end;
$$;

create or replace function edm.reserve_ai_review_request(payload jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select edm_private.reserve_ai_review_request(payload);
$$;

revoke all on function
  edm_private.reserve_ai_review_request(jsonb),
  edm.reserve_ai_review_request(jsonb)
from public, anon, authenticated;

grant execute on function
  edm_private.reserve_ai_review_request(jsonb),
  edm.reserve_ai_review_request(jsonb)
to authenticated;

do $$ begin
  if exists(select 1 from pg_roles where rolname = 'aigc_api') then
    revoke all on edm_private.ai_usage_windows from aigc_api;
    revoke all on function
      edm_private.reserve_ai_review_request(jsonb),
      edm.reserve_ai_review_request(jsonb)
    from aigc_api;
  end if;
end $$;
