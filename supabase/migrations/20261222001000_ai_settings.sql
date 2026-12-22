-- AI 助手开关：工作区级、默认关闭、仅管理员可修改，带乐观并发版本。
-- 开关只控制页面是否展示手动触发的浮动入口，不改变现有发送流程与拦截规则。

alter table edm.workspaces
  add column if not exists ai_detection_enabled boolean not null default false,
  add column if not exists ai_optimization_enabled boolean not null default false,
  add column if not exists ai_settings_version integer not null default 1
    check (ai_settings_version > 0);

create or replace function edm_private.update_workspace_ai_settings(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws uuid;
  role_name text;
  expected_version integer;
  current_row edm.workspaces;
  next_detection boolean;
  next_optimization boolean;
  changed boolean;
begin
  if auth.uid() is null then
    raise exception '需要登录' using errcode = '42501';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception '设置参数格式无效' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_object_keys(payload) key_name
    where key_name not in (
      'workspace_id',
      'ai_detection_enabled',
      'ai_optimization_enabled',
      'expected_version'
    )
  ) then
    raise exception '包含不支持的设置字段' using errcode = '22023';
  end if;
  ws := nullif(payload->>'workspace_id', '')::uuid;
  if ws is null then
    raise exception '工作区标识无效' using errcode = '22023';
  end if;
  if not (payload ? 'ai_detection_enabled')
    or not (payload ? 'ai_optimization_enabled') then
    raise exception '缺少 AI 开关设置' using errcode = '22023';
  end if;
  if jsonb_typeof(payload->'ai_detection_enabled') <> 'boolean'
    or jsonb_typeof(payload->'ai_optimization_enabled') <> 'boolean' then
    raise exception 'AI 开关必须为布尔值' using errcode = '22023';
  end if;
  if not (payload ? 'expected_version')
    or jsonb_typeof(payload->'expected_version') <> 'number' then
    raise exception '设置版本格式无效' using errcode = '22023';
  end if;
  expected_version := (payload->>'expected_version')::integer;
  if expected_version is null or expected_version < 1 then
    raise exception '设置版本格式无效' using errcode = '22023';
  end if;

  role_name := edm_private.workspace_role(ws);
  if role_name is null then
    raise exception '工作区不可访问' using errcode = '42501';
  end if;
  if role_name <> 'admin' then
    raise exception '仅管理员可以修改 AI 工具设置' using errcode = '42501';
  end if;

  select * into current_row from edm.workspaces where id = ws for update;
  if not found then
    raise exception '工作区不可访问' using errcode = '42501';
  end if;
  if current_row.ai_settings_version <> expected_version then
    raise exception '设置已被其他管理员修改，请刷新后重试' using errcode = '40001';
  end if;

  next_detection := (payload->>'ai_detection_enabled')::boolean;
  next_optimization := (payload->>'ai_optimization_enabled')::boolean;
  changed := next_detection is distinct from current_row.ai_detection_enabled
    or next_optimization is distinct from current_row.ai_optimization_enabled;

  if changed then
    update edm.workspaces
    set ai_detection_enabled = next_detection,
        ai_optimization_enabled = next_optimization,
        ai_settings_version = ai_settings_version + 1
    where id = ws
    returning ai_settings_version into expected_version;

    perform edm_private.log_activity(
      ws,
      'workspace.ai_settings_updated',
      'workspace',
      ws,
      'AI 助手设置',
      jsonb_build_object(
        'ai_detection_enabled', next_detection,
        'ai_optimization_enabled', next_optimization,
        'ai_settings_version', expected_version
      )
    );
  end if;

  return jsonb_build_object(
    'workspace_id', ws,
    'ai_detection_enabled', next_detection,
    'ai_optimization_enabled', next_optimization,
    'ai_settings_version', expected_version
  );
end;
$$;

create or replace function edm.update_workspace_ai_settings(payload jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select edm_private.update_workspace_ai_settings(payload);
$$;

revoke all on function
  edm_private.update_workspace_ai_settings(jsonb),
  edm.update_workspace_ai_settings(jsonb)
from public, anon, authenticated;

grant execute on function
  edm_private.update_workspace_ai_settings(jsonb),
  edm.update_workspace_ai_settings(jsonb)
to authenticated;

do $$ begin
  if exists(select 1 from pg_roles where rolname = 'aigc_api') then
    revoke all on function
      edm_private.update_workspace_ai_settings(jsonb),
      edm.update_workspace_ai_settings(jsonb)
    from aigc_api;
  end if;
end $$;
