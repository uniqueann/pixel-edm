-- SendGrid 发信通道完整对接与加固（对标 Resend 管理员投递回执闭环）。
-- 约束：仅操作 edm / edm_private；不得改写 aigc、共享 Auth 或既有迁移历史。
-- SendGrid 默认保持 enabled=false，待隔离环境人工端到端验收通过后再开放。

-- 回执验签公钥存放在 delivery_channels.provider_config->>'event_webhook_public_key'；
-- 本表仅新增管理员测试标识、收件邮箱摘要与回执验证时间，用于闭环核对。
alter table edm_private.delivery_webhook_tokens
  add column if not exists sendgrid_test_id uuid,
  add column if not exists sendgrid_recipient_hash bytea,
  add column if not exists sendgrid_verified_at timestamptz;

create or replace function edm_private.delivery_provider_config(
  provider_name text,
  config jsonb
) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  source jsonb := coalesce(config,'{}'::jsonb);
  region_value text;
  tag_value text;
  configuration_set text;
  sns_topic_arn text;
  api_host_value text;
  webhook_public_key text;
  stripped_public_key text;
  public_key_bytes bytea;
  aws_partition text;
begin
  if jsonb_typeof(source)<>'object' then raise exception '服务商配置格式无效'; end if;
  region_value=nullif(btrim(coalesce(source->>'region','')),'');
  tag_value=nullif(btrim(coalesce(source->>'tracking_tag_name','')),'');
  configuration_set=nullif(btrim(coalesce(source->>'configuration_set_name','')),'');
  sns_topic_arn=nullif(btrim(coalesce(source->>'sns_topic_arn','')),'');
  api_host_value=nullif(btrim(coalesce(source->>'api_host','')),'');
  webhook_public_key=nullif(btrim(coalesce(source->>'event_webhook_public_key','')),'');
  if api_host_value is null and region_value in ('global','eu') then
    api_host_value=region_value;
  end if;

  if provider_name='aliyun_directmail' then
    if region_value is null or region_value not in (
      'cn-hangzhou','ap-southeast-1','us-east-1','eu-central-1'
    ) then raise exception '阿里云区域无效'; end if;
    if tag_value is not null and (
      char_length(tag_value) not between 1 and 128 or tag_value !~ '^[A-Za-z0-9_]+$'
    ) then raise exception '阿里云标签仅支持 1 至 128 位字母、数字和下划线'; end if;
    return jsonb_strip_nulls(jsonb_build_object(
      'region',region_value,
      'tracking_tag_name',tag_value
    ));
  end if;

  if provider_name='amazon_ses' then
    if region_value is null or region_value !~ '^[a-z]{2}(-gov)?-[a-z]+-[0-9]$' then
      raise exception 'AWS 区域无效';
    end if;
    if configuration_set is not null and (
      char_length(configuration_set) not between 1 and 64
      or configuration_set !~ '^[A-Za-z0-9_-]+$'
    ) then raise exception 'SES 配置集名称仅支持 1 至 64 位字母、数字、下划线和连字符'; end if;
    aws_partition=case
      when region_value like 'cn-%' then 'aws-cn'
      when region_value like 'us-gov-%' then 'aws-us-gov'
      else 'aws'
    end;
    if sns_topic_arn is not null and (
      char_length(sns_topic_arn)>2048
      or sns_topic_arn !~ (
        '^arn:'||aws_partition||':sns:'||
        region_value||
        ':[0-9]{12}:[A-Za-z0-9_-]+$'
      )
    ) then raise exception 'SNS Topic ARN 无效或区域不匹配'; end if;
    return jsonb_strip_nulls(jsonb_build_object(
      'region',region_value,
      'configuration_set_name',configuration_set,
      'sns_topic_arn',sns_topic_arn
    ));
  end if;

  if provider_name='resend' then
    return '{}'::jsonb;
  end if;

  if provider_name='sendgrid' then
    if api_host_value is null then api_host_value='global'; end if;
    if api_host_value not in ('global','eu') then
      raise exception 'SendGrid 数据中心无效';
    end if;
    if webhook_public_key is not null then
      if char_length(webhook_public_key)>8192 then
        raise exception 'SendGrid Webhook 公钥过长';
      end if;
      stripped_public_key=regexp_replace(
        regexp_replace(
          regexp_replace(webhook_public_key,'-----BEGIN PUBLIC KEY-----','','g'),
          '-----END PUBLIC KEY-----','','g'
        ),
        '[[:space:]]+','','g'
      );
      if stripped_public_key !~ '^[A-Za-z0-9+/]+={0,2}$' then
        raise exception 'SendGrid Webhook 公钥格式无效';
      end if;
      begin
        public_key_bytes=decode(stripped_public_key,'base64');
      exception when others then
        raise exception 'SendGrid Webhook 公钥格式无效';
      end;
      if octet_length(public_key_bytes) not between 56 and 512 then
        raise exception 'SendGrid Webhook 公钥格式无效';
      end if;
    end if;
    return jsonb_strip_nulls(jsonb_build_object(
      'api_host',api_host_value,
      'event_webhook_public_key',webhook_public_key
    ));
  end if;

  raise exception '不支持的发信服务商';
end;
$$;

create or replace function edm_private.list_delivery_channels(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  role_name text;
begin
  if auth.uid() is null then raise exception '需要登录' using errcode='42501'; end if;
  role_name=edm_private.workspace_role(ws);
  if role_name is null then raise exception '工作区不可访问' using errcode='42501'; end if;

  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id',channel.id,
      'workspace_id',channel.workspace_id,
      'provider',channel.provider,
      'display_name',provider.display_name,
      'status',channel.status,
      'is_primary',channel.is_primary,
      'region',coalesce(channel.provider_config->>'region',channel.provider_config->>'api_host'),
      'sender_domain',channel.sender_domain,
      'sender_address',channel.sender_address,
      'sender_alias',channel.sender_alias,
      'credential_configured',exists(
        select 1 from edm_private.delivery_channel_credentials credential
        where credential.workspace_id=ws and credential.channel_id=channel.id
      ),
      'credential_hint',case when role_name='admin' then channel.credential_hint end,
      'tracking_enabled',channel.tracking_enabled,
      'version',channel.version,
      'updated_at',channel.updated_at
    )) order by channel.is_primary desc, channel.created_at)
    from edm.delivery_channels channel
    join edm.delivery_providers provider on provider.provider=channel.provider
    where channel.workspace_id=ws
  ),'[]'::jsonb);
end;
$$;

create or replace function edm_private.get_delivery_channel(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  requested_channel_id uuid := nullif(payload->>'channel_id','')::uuid;
  role_name text;
  channel_row edm.delivery_channels;
  provider_row edm.delivery_providers;
  token_row edm_private.delivery_webhook_tokens;
  has_credentials boolean;
begin
  if auth.uid() is null then raise exception '需要登录' using errcode='42501'; end if;
  role_name=edm_private.workspace_role(ws);
  if role_name is null then raise exception '工作区不可访问' using errcode='42501'; end if;

  if requested_channel_id is null then
    select * into channel_row from edm.delivery_channels
    where workspace_id=ws and is_primary;
  else
    select * into channel_row from edm.delivery_channels
    where workspace_id=ws and id=requested_channel_id;
  end if;
  if not found then return null; end if;
  select * into provider_row from edm.delivery_providers
  where provider=channel_row.provider;

  select exists(
    select 1 from edm_private.delivery_channel_credentials credential
    where credential.workspace_id=ws and credential.channel_id=channel_row.id
  ) into has_credentials;
  if role_name='admin' then
    select * into token_row from edm_private.delivery_webhook_tokens
    where workspace_id=ws and channel_id=channel_row.id;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'id',channel_row.id,'workspace_id',channel_row.workspace_id,
    'provider',channel_row.provider,'status',channel_row.status,
    'provider_config',channel_row.provider_config,
    'is_primary',channel_row.is_primary,
    -- 兼容扁平 region 读取：SendGrid 回退为 api_host。
    'region',coalesce(channel_row.provider_config->>'region',channel_row.provider_config->>'api_host'),
    'sender_domain',channel_row.sender_domain,
    'sender_address',channel_row.sender_address,'sender_alias',channel_row.sender_alias,
    'reply_to_address',channel_row.reply_to_address,'credential_configured',has_credentials,
    'credential_hint',case when role_name='admin' then channel_row.credential_hint end,
    'access_key_hint',case when role_name='admin' then channel_row.credential_hint end,
    'credential_version',case when role_name='admin' then channel_row.credential_version end,
    'last_verified_at',channel_row.last_verified_at,
    'last_error_code',case when role_name='admin' then channel_row.last_error_code end,
    'tracking_enabled',channel_row.tracking_enabled,
    'tracking_tag_name',channel_row.provider_config->>'tracking_tag_name',
    'rate_per_second',coalesce(channel_row.rate_per_second,provider_row.default_rate_per_second),
    'daily_quota',coalesce(channel_row.daily_quota,provider_row.default_daily_quota),
    'capabilities',jsonb_build_object(
      'display_name',provider_row.display_name,
      'sender_alias_max_length',provider_row.sender_alias_max_length,
      'requires_sender_domain',provider_row.requires_sender_domain,
      'supports_open_tracking',provider_row.supports_open_tracking,
      'supports_click_tracking',provider_row.supports_click_tracking,
      'requires_html_for_tracking',provider_row.requires_html_for_tracking,
      'supports_link_tracking_opt_out',provider_row.supports_link_tracking_opt_out,
      'requires_webhook_subscription_confirmation',
        provider_row.requires_webhook_subscription_confirmation
    ),
    'disconnected_at',channel_row.disconnected_at,'created_at',channel_row.created_at,
    'updated_at',channel_row.updated_at,'version',channel_row.version,
    'webhook',case when role_name='admin' and token_row.channel_id is not null then
      jsonb_build_object(
        'signing_secret_configured',case when channel_row.provider='resend' then token_row.resend_secret is not null end,
        'public_key_configured',case when channel_row.provider='sendgrid' then coalesce(channel_row.provider_config->>'event_webhook_public_key','')<>'' end,
        'receipt_verified_at',case
          when channel_row.provider='sendgrid' then token_row.sendgrid_verified_at
          else token_row.resend_verified_at
        end,
        'receipt_pending',case
          when channel_row.provider='resend' then
            channel_row.status='configured' and exists(
              select 1 from edm.delivery_test_attempts a where a.id=token_row.resend_test_id
                and a.status='accepted' and a.channel_version+1=channel_row.version
            )
          when channel_row.provider='sendgrid' then
            channel_row.status='configured' and exists(
              select 1 from edm.delivery_test_attempts a where a.id=token_row.sendgrid_test_id
                and a.status='accepted' and a.channel_version+1=channel_row.version
            )
        end,
        'configured',token_row.revoked_at is null,'token_hint',token_row.token_hint,
        'token_version',token_row.token_version,'configured_at',token_row.configured_at,
        'last_authenticated_at',token_row.last_authenticated_at,
        'last_event_at',token_row.last_event_at,'revoked_at',token_row.revoked_at
      ) when role_name='admin' then jsonb_build_object(
        'configured',false,
        'public_key_configured',case when channel_row.provider='sendgrid' then coalesce(channel_row.provider_config->>'event_webhook_public_key','')<>'' end
      ) end
  ));
end;
$$;

create or replace function edm_private.save_delivery_channel(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  channel_id uuid := (payload->>'id')::uuid;
  provider_name text := coalesce(
    nullif(btrim(coalesce(payload->>'provider','')),''),'aliyun_directmail'
  );
  channel_domain text := nullif(lower(btrim(coalesce(payload->>'sender_domain',''))),'');
  channel_address text := lower(btrim(coalesce(payload->>'sender_address','')));
  channel_alias text := btrim(coalesce(payload->>'sender_alias',''));
  channel_reply_to text := nullif(lower(btrim(coalesce(payload->>'reply_to_address',''))),'');
  provider_row edm.delivery_providers;
  incoming_config jsonb;
  config_value jsonb;
  expected integer;
  current_row edm.delivery_channels;
  credential jsonb := payload->'credential';
  has_credential boolean := credential is not null;
  credential_key_id text;
  hint_value text;
  envelope_version integer;
  nonce_bytes bytea;
  ciphertext_bytes bytea;
  reset_verification boolean := false;
  action_name text;
  is_first_channel boolean;
begin
  if auth.uid() is null or coalesce(edm_private.workspace_role(ws),'')<>'admin' then
    raise exception '只有管理员可以配置发信通道' using errcode='42501';
  end if;
  if channel_id is null then raise exception '通道标识不能为空'; end if;

  select * into provider_row from edm.delivery_providers where provider=provider_name;
  if not found then raise exception '不支持的发信服务商'; end if;
  if not provider_row.enabled then raise exception '该发信服务商暂未开放'; end if;

  select * into current_row from edm.delivery_channels
  where workspace_id=ws and provider=provider_name for update;

  -- 旧客户端只提交扁平的 region，其余厂商配置保持不变。
  if payload ? 'provider_config' then
    incoming_config=payload->'provider_config';
  else
    incoming_config=coalesce(current_row.provider_config,'{}'::jsonb)
      || jsonb_strip_nulls(jsonb_build_object(
        'region',nullif(btrim(coalesce(payload->>'region','')),'')
      ));
  end if;
  config_value=edm_private.delivery_provider_config(provider_name,incoming_config);

  if provider_row.requires_sender_domain and channel_domain is null then
    raise exception '请填写发件域名';
  end if;
  if channel_domain is not null and (
    channel_domain !~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$'
    or char_length(channel_domain)>253
  ) then raise exception '发件域名格式无效'; end if;
  if char_length(channel_address) not between 3 and 254
    or channel_address !~ '^[^[:space:]@]+@[^[:space:]@]+$'
    or (channel_domain is not null and split_part(channel_address,'@',2)<>channel_domain) then
    raise exception '发件地址必须属于所填发件域名';
  end if;
  if char_length(channel_alias) not between 1 and provider_row.sender_alias_max_length then
    raise exception '发件人名称应为 1 至 % 个字符',provider_row.sender_alias_max_length;
  end if;
  if channel_reply_to is not null and (
    char_length(channel_reply_to) not between 3 and 254
    or channel_reply_to !~ '^[^[:space:]@]+@[^[:space:]@]+$'
  ) then raise exception '回复地址格式无效'; end if;

  if has_credential then
    if jsonb_typeof(credential)<>'object' then raise exception '凭据密文格式无效'; end if;
    credential_key_id=btrim(coalesce(credential->>'key_id',''));
    hint_value=coalesce(
      credential->>'credential_hint',credential->>'access_key_hint',''
    );
    envelope_version=(credential->>'credential_version')::integer;
    if char_length(credential_key_id) not between 1 and 64
      or credential_key_id !~ '^[A-Za-z0-9._-]+$'
      or char_length(hint_value)<>4 then raise exception '凭据密文元数据无效'; end if;
    begin
      nonce_bytes=decode(coalesce(credential->>'nonce',''),'base64');
      ciphertext_bytes=decode(coalesce(credential->>'ciphertext',''),'base64');
    exception when others then
      raise exception '凭据密文格式无效';
    end;
    if octet_length(nonce_bytes)<>12 or octet_length(ciphertext_bytes) not between 17 and 8192 then
      raise exception '凭据密文长度无效';
    end if;
  end if;

  if current_row.id is null then
    if not has_credential or envelope_version<>1 then raise exception '首次连接必须提交完整凭据'; end if;
    is_first_channel=not exists(
      select 1 from edm.delivery_channels where workspace_id=ws
    );
    insert into edm.delivery_channels(
      id,workspace_id,provider,provider_config,sender_domain,sender_address,sender_alias,
      reply_to_address,status,credential_hint,credential_version,is_primary,created_by,updated_by
    ) values(
      channel_id,ws,provider_name,config_value,channel_domain,channel_address,channel_alias,
      channel_reply_to,'configured',hint_value,1,is_first_channel,auth.uid(),auth.uid()
    );
    insert into edm_private.delivery_channel_credentials(
      channel_id,workspace_id,key_id,nonce,ciphertext,credential_version
    ) values(channel_id,ws,credential_key_id,nonce_bytes,ciphertext_bytes,1);
    action_name='delivery_channel.configured';
  else
    if current_row.id<>channel_id then raise exception '通道标识不匹配'; end if;
    expected=(payload->>'expected_version')::integer;
    if current_row.version is distinct from expected then raise exception '发信通道已被修改，请重新加载后重试'; end if;
    if current_row.status='disconnected' and not has_credential then raise exception '重新连接必须提交新凭据'; end if;
    if has_credential and envelope_version<>current_row.credential_version+1 then
      raise exception '凭据版本冲突，请重新加载后重试';
    end if;

    reset_verification := has_credential
      or (current_row.provider_config->>'region') is distinct from (config_value->>'region')
      or (current_row.provider_config->>'api_host') is distinct from (config_value->>'api_host')
      or (current_row.provider_config->>'event_webhook_public_key') is distinct from (config_value->>'event_webhook_public_key')
      or current_row.sender_domain is distinct from channel_domain
      or current_row.sender_address<>channel_address
      or current_row.status='disconnected';

    update edm.delivery_channels set
      provider_config=config_value,
      sender_domain=channel_domain,
      sender_address=channel_address,
      sender_alias=channel_alias,
      reply_to_address=channel_reply_to,
      status=case when reset_verification then 'configured' else status end,
      credential_hint=case when has_credential then hint_value else credential_hint end,
      credential_version=case when has_credential then envelope_version else current_row.credential_version end,
      last_verified_at=case when reset_verification then null else last_verified_at end,
      last_error_code=case when reset_verification then null else last_error_code end,
      disconnected_at=case when reset_verification then null else disconnected_at end,
      updated_by=auth.uid(),
      updated_at=clock_timestamp(),
      version=version+1
    where workspace_id=ws and id=channel_id;

    if has_credential then
      insert into edm_private.delivery_channel_credentials(
        channel_id,workspace_id,key_id,nonce,ciphertext,credential_version
      ) values(channel_id,ws,credential_key_id,nonce_bytes,ciphertext_bytes,envelope_version)
      on conflict on constraint delivery_channel_credentials_pkey do update set
        workspace_id=excluded.workspace_id,
        key_id=excluded.key_id,
        nonce=excluded.nonce,
        ciphertext=excluded.ciphertext,
        credential_version=excluded.credential_version,
        updated_at=clock_timestamp();
      action_name='delivery_channel.credentials_rotated';
    else
      action_name='delivery_channel.updated';
    end if;
  end if;

  perform edm_private.log_activity(
    ws,action_name,'delivery_channel',channel_id,provider_row.display_name,
    jsonb_strip_nulls(jsonb_build_object(
      'provider',provider_name,
      'region',coalesce(config_value->>'region',config_value->>'api_host'),
      'sender_domain',channel_domain,
      'credential_changed',has_credential,
      'status','configured'
    ))
  );
  return edm_private.get_delivery_channel(
    jsonb_build_object('workspace_id',ws,'channel_id',channel_id)
  );
end;
$$;

-- 轮换令牌或停用 Webhook 时，清空原 SendGrid 测试回执并重置通道为待验证；停用同时移除公钥。
-- 拆分为 BEFORE（清理令牌行）与 AFTER（更新通道表），避免触发器互调更新同一行被 PostgreSQL 跳过。
create function edm_private.invalidate_sendgrid_webhook_before() returns trigger
language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from edm.delivery_channels where id=new.channel_id and provider='sendgrid') then
    return new;
  end if;
  new.sendgrid_verified_at=null;
  new.sendgrid_test_id=null;
  new.sendgrid_recipient_hash=null;
  new.last_event_at=null;
  new.last_authenticated_at=null;
  return new;
end;
$$;
revoke all on function edm_private.invalidate_sendgrid_webhook_before() from public,anon,authenticated;
create trigger invalidate_sendgrid_webhook_before before update of token_version,revoked_at
on edm_private.delivery_webhook_tokens for each row execute function edm_private.invalidate_sendgrid_webhook_before();

create function edm_private.invalidate_sendgrid_webhook_after() returns trigger
language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from edm.delivery_channels where id=new.channel_id and provider='sendgrid') then
    return null;
  end if;
  update edm.delivery_channels set
    provider_config=case when new.revoked_at is not null then provider_config - 'event_webhook_public_key' else provider_config end,
    status=case when status='disconnected' then status else 'configured' end,
    version=version+1,last_verified_at=null,last_error_code=null,updated_at=clock_timestamp()
  where id=new.channel_id;
  return null;
end;
$$;
revoke all on function edm_private.invalidate_sendgrid_webhook_after() from public,anon,authenticated;
create trigger invalidate_sendgrid_webhook_after after update of token_version,revoked_at
on edm_private.delivery_webhook_tokens for each row execute function edm_private.invalidate_sendgrid_webhook_after();

create function edm_private.invalidate_sendgrid_identity() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.credential_version<>old.credential_version
     or new.sender_domain is distinct from old.sender_domain
     or new.sender_address<>old.sender_address
     or new.sender_alias<>old.sender_alias
     or new.reply_to_address is distinct from old.reply_to_address
     or (new.provider_config->>'api_host') is distinct from (old.provider_config->>'api_host')
     or (new.provider_config->>'event_webhook_public_key') is distinct from (old.provider_config->>'event_webhook_public_key')
     or (old.status<>'disconnected' and new.status='disconnected') then
    if new.status<>'disconnected' then new.status='configured'; end if;
    new.last_verified_at=null;
    update edm_private.delivery_webhook_tokens set sendgrid_verified_at=null,
      sendgrid_test_id=null,sendgrid_recipient_hash=null
    where channel_id=new.id
      and (sendgrid_verified_at is not null or sendgrid_test_id is not null or sendgrid_recipient_hash is not null);
  end if;
  return new;
end;
$$;
revoke all on function edm_private.invalidate_sendgrid_identity() from public,anon,authenticated;
create trigger invalidate_sendgrid_identity before update on edm.delivery_channels
for each row when (new.provider='sendgrid') execute function edm_private.invalidate_sendgrid_identity();

create function edm_private.save_sendgrid_webhook_public_key(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  cid uuid := (payload->>'channel_id')::uuid;
  expected integer := (payload->>'expected_version')::integer;
  public_key text := nullif(btrim(coalesce(payload->>'public_key','')),'');
  channel_row edm.delivery_channels;
  config_value jsonb;
begin
  if auth.uid() is null or coalesce(edm_private.workspace_role(ws),'')<>'admin' then
    raise exception '只有管理员可以配置回执 Webhook' using errcode='42501';
  end if;
  if public_key is null then
    raise exception 'SendGrid Webhook 公钥格式无效';
  end if;

  select * into channel_row from edm.delivery_channels
    where workspace_id=ws and id=cid and provider='sendgrid' and status<>'disconnected'
    for update;
  if not found or channel_row.version is distinct from expected then
    raise exception '发信通道已被修改，请重新加载后重试';
  end if;
  if not exists(
    select 1 from edm_private.delivery_webhook_tokens
    where channel_id=cid and workspace_id=ws and revoked_at is null
  ) then
    raise exception '请先生成回执令牌';
  end if;

  config_value=edm_private.delivery_provider_config(
    'sendgrid',
    coalesce(channel_row.provider_config,'{}'::jsonb) || jsonb_build_object('event_webhook_public_key',public_key)
  );

  update edm.delivery_channels set
    provider_config=config_value,
    status='configured',
    last_verified_at=null,
    last_error_code=null,
    updated_by=auth.uid(),
    updated_at=clock_timestamp(),
    version=version+1
  where workspace_id=ws and id=cid;

  perform edm_private.log_activity(
    ws,'delivery_webhook.configured','delivery_channel',cid,
    'SendGrid 回执验签公钥',jsonb_build_object('public_key_updated',true)
  );
  return edm_private.get_delivery_channel(
    jsonb_build_object('workspace_id',ws,'channel_id',cid)
  );
end;
$$;

create function edm.save_sendgrid_webhook_public_key(payload jsonb) returns jsonb
language sql security invoker set search_path=''
as $$ select edm_private.save_sendgrid_webhook_public_key(payload); $$;
revoke all on function edm_private.save_sendgrid_webhook_public_key(jsonb),edm.save_sendgrid_webhook_public_key(jsonb)
from public,anon;
grant execute on function edm_private.save_sendgrid_webhook_public_key(jsonb),edm.save_sendgrid_webhook_public_key(jsonb)
to authenticated;

-- 只允许回执服务读取 SendGrid 通道验签公钥，绝不返回发信 API Key 密文。
create function edm_private.sendgrid_webhook_config(payload jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'workspace_id',t.workspace_id,
    'event_webhook_public_key',c.provider_config->>'event_webhook_public_key',
    'channel_version',c.version
  )
  from edm_private.delivery_webhook_tokens t
  join edm.delivery_channels c on c.id=t.channel_id
  where c.provider='sendgrid'
    and t.channel_id=(payload->>'channel_id')::uuid
    and t.token_digest=lower(coalesce(payload->>'token_digest',''))
    and t.revoked_at is null
    and coalesce(c.provider_config->>'event_webhook_public_key','')<>'';
$$;
create function edm.sendgrid_webhook_config(payload jsonb) returns jsonb
language sql security definer set search_path=''
as $$ select edm_private.sendgrid_webhook_config(payload); $$;
revoke all on function edm_private.sendgrid_webhook_config(jsonb),edm.sendgrid_webhook_config(jsonb)
from public,anon,authenticated;
grant execute on function edm.sendgrid_webhook_config(jsonb) to service_role;

-- SendGrid 发起、恢复与队列领取共用同一门槛。
create function edm_private.sendgrid_ready(cid uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(
    select 1 from edm_private.delivery_webhook_tokens t
    join edm.delivery_channels c on c.id=t.channel_id
    join edm.delivery_providers p on c.provider=p.provider
    where c.id=cid and p.provider='sendgrid' and p.enabled and c.status='verified'
      and t.revoked_at is null
      and coalesce(c.provider_config->>'event_webhook_public_key','')<>''
      and t.sendgrid_verified_at is not null
  );
$$;
revoke all on function edm_private.sendgrid_ready(uuid) from public,anon,authenticated;

create function edm_private.check_sendgrid_run() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.provider='sendgrid' and new.status in ('queued','sending')
    and (tg_op='INSERT' or old.status='paused') and not edm_private.sendgrid_ready(new.channel_id)
    then raise exception '请先连接并验证发信通道'; end if;
  return new;
end;
$$;
revoke all on function edm_private.check_sendgrid_run() from public,anon,authenticated;
create trigger verify_sendgrid_run before insert or update of status on edm.campaign_delivery_runs
for each row execute function edm_private.check_sendgrid_run();

create or replace function edm_private.guard_active_campaign_delivery_channel() returns trigger
language plpgsql set search_path='' as $$
declare
  has_active boolean;
  all_paused boolean;
begin
  select exists(
    select 1 from edm.campaign_delivery_runs run
    where run.workspace_id=old.workspace_id and run.channel_id=old.id
      and run.status in ('queued','sending','paused','needs_review')
  ),not exists(
    select 1 from edm.campaign_delivery_runs run
    where run.workspace_id=old.workspace_id and run.channel_id=old.id
      and run.status in ('queued','sending','needs_review')
  ) into has_active,all_paused;
  if not has_active then return new; end if;
  if new.status='disconnected' or new.disconnected_at is not null then
    raise exception '请先结束使用该通道的正式发送任务';
  end if;
  if new.provider<>old.provider
    or coalesce(new.provider_config->>'region',new.provider_config->>'api_host')
      is distinct from coalesce(old.provider_config->>'region',old.provider_config->>'api_host')
    or new.sender_domain is distinct from old.sender_domain
    or new.sender_address<>old.sender_address
    or new.sender_alias<>old.sender_alias
    or new.reply_to_address is distinct from old.reply_to_address then
    raise exception '进行中的活动不能更换发件身份';
  end if;
  if not all_paused and (
    new.credential_version<>old.credential_version
    or new.status<>old.status
    or (new.provider='sendgrid' and (new.provider_config->>'event_webhook_public_key') is distinct from (old.provider_config->>'event_webhook_public_key'))
  ) then raise exception '请先暂停正式发送再更新通道凭据'; end if;
  return new;
end;
$$;

create or replace function edm_private.set_campaign_delivery_paused(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  requested_run_id uuid := (payload->>'run_id')::uuid;
  expected_version integer := (payload->>'expected_version')::integer;
  should_pause boolean := (payload->>'paused')::boolean;
  run_row edm.campaign_delivery_runs;
  channel_row edm.delivery_channels;
  next_status text;
begin
  if auth.uid() is null or coalesce(edm_private.workspace_role(ws),'')<>'admin' then
    raise exception '只有管理员可以暂停或继续发送' using errcode='42501';
  end if;
  if jsonb_typeof(payload->'paused') is distinct from 'boolean' then raise exception '暂停状态无效'; end if;
  select * into run_row from edm.campaign_delivery_runs
  where workspace_id=ws and id=requested_run_id for update;
  if not found then raise exception '正式发送任务不存在'; end if;
  if run_row.version<>expected_version then raise exception '发送状态已变化，请重新加载后重试'; end if;

  if should_pause then
    if run_row.status not in ('queued','sending') then raise exception '当前发送状态不能暂停'; end if;
    update edm.campaign_delivery_runs set status='paused',paused_at=clock_timestamp(),
      pause_reason='operator_paused',version=version+1 where id=run_row.id;
    update edm.campaigns set status='paused',updated_at=clock_timestamp(),version=version+1
      where workspace_id=ws and id=run_row.campaign_id;
    next_status='paused';
    perform edm_private.log_activity(ws,'campaign.delivery_paused','campaign',run_row.campaign_id,null,
      jsonb_build_object('run_id',run_row.id),'campaign-delivery-paused:'||run_row.id::text||':'||(run_row.version+1)::text);
  else
    if run_row.status<>'paused' or run_row.aborted_at is not null then raise exception '当前发送状态不能继续'; end if;
    select * into channel_row from edm.delivery_channels
      where workspace_id=ws and id=run_row.channel_id for update;
    if not found or channel_row.status<>'verified' then raise exception '请先重新验证发信通道'; end if;
    if channel_row.provider<>run_row.provider
      or coalesce(channel_row.provider_config->>'region',channel_row.provider_config->>'api_host')
        is distinct from coalesce(run_row.provider_config->>'region',run_row.provider_config->>'api_host')
      or channel_row.sender_address<>run_row.sender_address
      or channel_row.sender_alias<>run_row.sender_alias
      or channel_row.reply_to_address is distinct from run_row.reply_to_address then
      raise exception '进行中的活动不能更换发件身份';
    end if;
    if not exists(
      select 1 from edm_private.delivery_channel_credentials credential
      where credential.workspace_id=ws and credential.channel_id=channel_row.id
        and credential.credential_version=channel_row.credential_version
    ) then raise exception '发信通道凭据不存在'; end if;
    next_status=case when exists(
      select 1 from edm.campaign_delivery_tasks where run_id=run_row.id and status='accepted'
    ) then 'sending' else 'queued' end;
    update edm.campaign_delivery_runs set status=next_status,pause_reason=null,
      resumed_at=clock_timestamp(),credential_version=channel_row.credential_version,
      version=version+1 where id=run_row.id;
    update edm.campaigns set status=next_status,updated_at=clock_timestamp(),version=version+1
      where workspace_id=ws and id=run_row.campaign_id;
    perform edm_private.log_activity(ws,'campaign.delivery_resumed','campaign',run_row.campaign_id,null,
      jsonb_build_object('run_id',run_row.id,'credential_version',channel_row.credential_version),
      'campaign-delivery-resumed:'||run_row.id::text||':'||(run_row.version+1)::text);
  end if;
  return jsonb_build_object('run_id',run_row.id,'status',next_status,'version',run_row.version+1);
end;
$$;

create or replace function edm_private.prepare_delivery_test(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  requested_channel_id uuid := (payload->>'channel_id')::uuid;
  attempt_id uuid := (payload->>'attempt_id')::uuid;
  idempotency uuid := (payload->>'idempotency_key')::uuid;
  expected integer := (payload->>'expected_version')::integer;
  channel_row edm.delivery_channels;
  provider_row edm.delivery_providers;
  attempt_row edm.delivery_test_attempts;
  recent_count integer;
begin
  if auth.uid() is null or coalesce(edm_private.workspace_role(ws),'')<>'admin' then
    raise exception '只有管理员可以发送测试邮件' using errcode='42501';
  end if;
  if requested_channel_id is null or attempt_id is null or idempotency is null then
    raise exception '测试发送标识无效';
  end if;

  select * into channel_row from edm.delivery_channels
  where workspace_id=ws and id=requested_channel_id
  for update;
  if not found then raise exception '发信通道不存在或不可访问'; end if;
  select * into provider_row from edm.delivery_providers where provider=channel_row.provider;

  select * into attempt_row from edm.delivery_test_attempts attempt
  where attempt.workspace_id=ws and attempt.channel_id=requested_channel_id
    and attempt.idempotency_key=idempotency;
  if found then
    return jsonb_build_object(
      'attempt',edm_private.delivery_test_summary(attempt_row),
      'is_new',false
    );
  end if;

  if channel_row.version is distinct from expected then
    raise exception '发信通道已被修改，请重新加载后重试';
  end if;
  if channel_row.status in ('incomplete','disconnected') then
    raise exception '发信通道尚未连接';
  end if;
  if channel_row.credential_version<1 or not exists(
    select 1 from edm_private.delivery_channel_credentials credential
    where credential.workspace_id=ws and credential.channel_id=channel_row.id
      and credential.credential_version=channel_row.credential_version
  ) then raise exception '发信凭据不存在，请重新连接'; end if;

  if channel_row.provider in ('resend','sendgrid') and channel_row.status='verified' and exists(
    select 1 from edm.campaign_delivery_runs r where r.channel_id=channel_row.id
    and r.status in ('queued','sending','needs_review')
  ) then raise exception '请先暂停正式发送再更新通道凭据'; end if;
  if channel_row.provider='resend' and (not provider_row.enabled or not exists(
    select 1 from edm_private.delivery_webhook_tokens
    where channel_id=channel_row.id and revoked_at is null and resend_secret is not null
  )) then raise exception '请先配置 Resend 回执签名密钥'; end if;
  if channel_row.provider='sendgrid' and (
    not provider_row.enabled
    or coalesce(channel_row.provider_config->>'event_webhook_public_key','')=''
    or not exists(
      select 1 from edm_private.delivery_webhook_tokens
      where channel_id=channel_row.id and revoked_at is null
    )
  ) then raise exception '请先配置 SendGrid 回执验签公钥'; end if;

  select count(*) into recent_count from edm.delivery_test_attempts attempt
  where attempt.workspace_id=ws and attempt.channel_id=channel_row.id
    and attempt.created_at>clock_timestamp()-interval '10 minutes';
  if recent_count>=5 then
    raise exception '测试发送过于频繁，请稍后再试' using errcode='P0001';
  end if;

  insert into edm.delivery_test_attempts(
    id,workspace_id,channel_id,idempotency_key,requested_by,
    channel_version,credential_version
  ) values(
    attempt_id,ws,channel_row.id,idempotency,auth.uid(),
    channel_row.version,channel_row.credential_version
  ) returning * into attempt_row;

  perform edm_private.log_activity(
    ws,'delivery_channel.test_started','delivery_channel',channel_row.id,
    provider_row.display_name,
    jsonb_strip_nulls(jsonb_build_object(
      'provider',channel_row.provider,
      'region',coalesce(channel_row.provider_config->>'region',channel_row.provider_config->>'api_host'),
      'attempt_id',attempt_row.id,
      'channel_version',channel_row.version,
      'credential_version',channel_row.credential_version
    )),
    'delivery-channel-test-started:'||attempt_row.id::text
  );

  return jsonb_build_object(
    'attempt',edm_private.delivery_test_summary(attempt_row),
    'is_new',true
  );
end;
$$;

create or replace function edm.worker_claim_delivery_test(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  attempt_id uuid := (payload->>'attempt_id')::uuid;
  recipient text := lower(btrim(coalesce(payload->>'recipient_email','')));
  recipient_local text;
  recipient_domain text;
  attempt_row edm.delivery_test_attempts;
  channel_row edm.delivery_channels;
  provider_row edm.delivery_providers;
  credential_row edm_private.delivery_channel_credentials;
begin
  if recipient !~ '^[^[:space:]@]+@[^[:space:]@]+$' or char_length(recipient)>254 then
    raise exception '测试收件邮箱无效';
  end if;
  recipient_local=split_part(recipient,'@',1);
  recipient_domain=split_part(recipient,'@',2);

  select * into attempt_row from edm.delivery_test_attempts
  where workspace_id=ws and id=attempt_id for update;
  if not found then raise exception '测试发送记录不存在'; end if;
  if attempt_row.status<>'pending' then
    return jsonb_build_object(
      'attempt',edm_private.delivery_test_summary(attempt_row),
      'claim_acquired',false
    );
  end if;

  select * into channel_row from edm.delivery_channels
  where workspace_id=ws and id=attempt_row.channel_id;
  select * into credential_row from edm_private.delivery_channel_credentials
  where workspace_id=ws and channel_id=attempt_row.channel_id;
  select * into provider_row from edm.delivery_providers where provider=channel_row.provider;

  if channel_row.id is null or credential_row.channel_id is null
    or channel_row.status in ('incomplete','disconnected')
    or channel_row.version<>attempt_row.channel_version
    or channel_row.credential_version<>attempt_row.credential_version
    or credential_row.credential_version<>attempt_row.credential_version then
    update edm.delivery_test_attempts set
      status='failed',recipient_hint=left(recipient_local,1)||'***@'||recipient_domain,
      error_category='configuration',error_code='CHANNEL_CONFIGURATION_CHANGED',
      completed_at=clock_timestamp()
    where workspace_id=ws and id=attempt_id
    returning * into attempt_row;
    perform edm_private.log_activity(
      ws,'delivery_channel.test_failed','delivery_channel',attempt_row.channel_id,
      coalesce(provider_row.display_name,'发信通道'),
      jsonb_build_object(
        'provider',coalesce(channel_row.provider,'unknown'),'attempt_id',attempt_row.id,
        'result','failed','error_category','configuration',
        'error_code','CHANNEL_CONFIGURATION_CHANGED'
      ),
      'delivery-channel-test-finished:'||attempt_row.id::text,
      true
    );
    return jsonb_build_object(
      'attempt',edm_private.delivery_test_summary(attempt_row),
      'claim_acquired',false
    );
  end if;

  if channel_row.provider='resend' then
    update edm.delivery_channels set status='configured',last_verified_at=null,last_error_code=null
      where id=channel_row.id and version=attempt_row.channel_version;
    if not found then raise exception '发信通道已被修改，请重新加载后重试'; end if;
    update edm_private.delivery_webhook_tokens set resend_test_id=attempt_row.id,
      resend_recipient_hash=sha256(convert_to(recipient,'UTF8')),resend_verified_at=null
      where channel_id=channel_row.id and revoked_at is null and resend_secret is not null;
    if not found then raise exception '请先配置 Resend 回执签名密钥'; end if;
  elsif channel_row.provider='sendgrid' then
    if coalesce(channel_row.provider_config->>'event_webhook_public_key','')='' then
      raise exception '请先配置 SendGrid 回执验签公钥';
    end if;
    update edm.delivery_channels set status='configured',last_verified_at=null,last_error_code=null
      where id=channel_row.id and version=attempt_row.channel_version;
    if not found then raise exception '发信通道已被修改，请重新加载后重试'; end if;
    update edm_private.delivery_webhook_tokens set sendgrid_test_id=attempt_row.id,
      sendgrid_recipient_hash=sha256(convert_to(recipient,'UTF8')),sendgrid_verified_at=null
      where channel_id=channel_row.id and revoked_at is null;
    if not found then raise exception '请先配置 SendGrid 回执验签公钥'; end if;
  end if;

  update edm.delivery_test_attempts set
    status='processing',recipient_hint=left(recipient_local,1)||'***@'||recipient_domain,
    started_at=clock_timestamp()
  where workspace_id=ws and id=attempt_id
  returning * into attempt_row;

  return jsonb_build_object(
    'attempt',edm_private.delivery_test_summary(attempt_row),
    'claim_acquired',true,
    'recipient_email',recipient,
    'channel',jsonb_strip_nulls(jsonb_build_object(
      'id',channel_row.id,
      'provider',channel_row.provider,
      'provider_config',channel_row.provider_config,
      'region',coalesce(channel_row.provider_config->>'region',channel_row.provider_config->>'api_host'),
      'sender_address',channel_row.sender_address,
      'sender_alias',channel_row.sender_alias,
      'reply_to_address',channel_row.reply_to_address,
      'channel_version',channel_row.version,
      'credential_version',credential_row.credential_version
    )),
    'credential',jsonb_build_object(
      'key_id',credential_row.key_id,
      'nonce',encode(credential_row.nonce,'base64'),
      'ciphertext',encode(credential_row.ciphertext,'base64'),
      'credential_version',credential_row.credential_version
    )
  );
end;
$$;

create or replace function edm.worker_complete_delivery_test(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  attempt_id uuid := (payload->>'attempt_id')::uuid;
  result_status text := btrim(coalesce(payload->>'status',''));
  result_category text := nullif(btrim(coalesce(payload->>'error_category','')),'');
  result_code text := nullif(left(btrim(coalesce(payload->>'error_code','')),100),'');
  request_id text := nullif(left(btrim(coalesce(payload->>'provider_request_id','')),160),'');
  event_id text := nullif(left(btrim(coalesce(payload->>'provider_event_id','')),160),'');
  attempt_row edm.delivery_test_attempts;
  channel_row edm.delivery_channels;
  provider_label text;
begin
  if result_status not in ('accepted','failed','unknown') then
    raise exception '测试发送结果状态无效';
  end if;
  if result_category is not null and result_category not in (
    'authentication','configuration','rate_limit','temporary','permanent','unknown'
  ) then raise exception '测试发送错误分类无效'; end if;
  if result_status='accepted' and (request_id is null or event_id is null) then
    raise exception '邮件服务商回执不完整';
  end if;
  if result_status<>'accepted' and result_category is null then
    result_category='unknown';
  end if;

  select * into attempt_row from edm.delivery_test_attempts
  where workspace_id=ws and id=attempt_id for update;
  if not found then raise exception '测试发送记录不存在'; end if;
  if attempt_row.status in ('accepted','failed','unknown') then
    return edm_private.delivery_test_summary(attempt_row);
  end if;
  if attempt_row.status<>'processing' then raise exception '测试发送尚未领取'; end if;

  update edm.delivery_test_attempts set
    status=result_status,
    provider_request_id=case when result_status='accepted' then request_id else null end,
    provider_event_id=case when result_status='accepted' then event_id else null end,
    error_category=case when result_status='accepted' then null else result_category end,
    error_code=case when result_status='accepted' then null else coalesce(result_code,'UNKNOWN') end,
    completed_at=clock_timestamp()
  where workspace_id=ws and id=attempt_id
  returning * into attempt_row;

  select * into channel_row from edm.delivery_channels
  where workspace_id=ws and id=attempt_row.channel_id for update;
  if found and channel_row.version=attempt_row.channel_version
    and channel_row.credential_version=attempt_row.credential_version
    and (channel_row.provider<>'resend' or exists(
      select 1 from edm_private.delivery_webhook_tokens where channel_id=channel_row.id and resend_test_id=attempt_row.id
    ))
    and (channel_row.provider<>'sendgrid' or exists(
      select 1 from edm_private.delivery_webhook_tokens where channel_id=channel_row.id and sendgrid_test_id=attempt_row.id
    )) then
    update edm.delivery_channels set
      status=case
        when channel_row.provider in ('resend','sendgrid') and result_status='accepted' then 'configured'
        when result_status='accepted' then 'verified'
        when result_category in ('authentication','configuration','permanent') then 'error'
        when channel_row.status='verified' then 'verified'
        else 'configured'
      end,
      last_verified_at=case
        when channel_row.provider in ('resend','sendgrid') then null
        when result_status='accepted' then clock_timestamp()
        else channel_row.last_verified_at
      end,
      last_error_code=case
        when result_status='accepted' then null
        else coalesce(result_code,'UNKNOWN')
      end,
      updated_at=clock_timestamp(),version=version+1
    where workspace_id=ws and id=attempt_row.channel_id;
  end if;

  select display_name into provider_label from edm.delivery_providers
  where provider=channel_row.provider;
  perform edm_private.log_activity(
    ws,
    case when result_status='accepted'
      then 'delivery_channel.test_accepted'
      else 'delivery_channel.test_'||result_status end,
    'delivery_channel',attempt_row.channel_id,
    coalesce(provider_label,channel_row.provider,'发信服务商'),
    jsonb_strip_nulls(jsonb_build_object(
      'provider',channel_row.provider,
      'attempt_id',attempt_row.id,
      'result',result_status,
      'error_category',case when result_status='accepted' then null else result_category end,
      'error_code',case when result_status='accepted' then null else coalesce(result_code,'UNKNOWN') end
    )),
    'delivery-channel-test-finished:'||attempt_row.id::text,
    true
  );

  return edm_private.delivery_test_summary(attempt_row);
end;
$$;

create or replace function edm_private.worker_claim_delivery_batch(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  max_batch constant integer := 100;
  default_batch constant integer := 50;
  candidate_scan constant integer := 500;
  requested_limit integer := least(
    greatest(coalesce((payload->>'limit')::integer, default_batch), 1),
    max_batch
  );
  task_row edm.campaign_delivery_tasks;
  run_row edm.campaign_delivery_runs;
  channel_row edm.delivery_channels;
  credential_row edm_private.delivery_channel_credentials;
  recipient_row edm.campaign_recipient_snapshots;
  contact_row edm.contacts;
  plan_limits edm.delivery_plan_limits;
  new_attempt_id uuid;
  lease uuid;
  claimed jsonb := '[]'::jsonb;
  claimed_count integer := 0;
  workspace_claims jsonb := '{}'::jsonb;
  recent_calls integer;
  daily_calls integer;
  retry_at timestamptz;
  limit_per_second integer;
  limit_daily integer;
  quota_zone text;
begin
  perform edm_private.worker_recover_expired_delivery_leases();
  -- 按工作区轮次公平排序，避免单户长队列占满候选扫描窗口。
  for task_row in
    select t.*
    from edm.campaign_delivery_tasks t
    join (
      select task.id as task_id,
        row_number() over (
          partition by task.workspace_id
          order by task.next_attempt_at, task.position
        ) as ws_round
      from edm.campaign_delivery_tasks task
      join edm.campaign_delivery_runs run on run.id = task.run_id
      where task.status = 'pending'
        and task.next_attempt_at <= clock_timestamp()
        and run.status in ('queued', 'sending')
    ) fair on fair.task_id = t.id
    order by fair.ws_round, t.workspace_id, t.next_attempt_at, t.position
    for update of t skip locked
    limit candidate_scan
  loop
    exit when claimed_count >= requested_limit;
    select * into run_row from edm.campaign_delivery_runs where id = task_row.run_id for update;
    if run_row.status not in ('queued', 'sending') then continue; end if;

    select * into plan_limits
    from edm_private.delivery_plan_limits_for_workspace(task_row.workspace_id);
    if not found then continue; end if;

    select
      coalesce(channel.rate_per_second, prov.default_rate_per_second),
      coalesce(channel.daily_quota, prov.default_daily_quota),
      prov.quota_timezone
    into limit_per_second, limit_daily, quota_zone
    from edm.delivery_channels channel
    join edm.delivery_providers prov on prov.provider = channel.provider
    where channel.workspace_id = run_row.workspace_id and channel.id = run_row.channel_id;
    if limit_per_second is null then
      select default_rate_per_second, default_daily_quota, quota_timezone
      into limit_per_second, limit_daily, quota_zone
      from edm.delivery_providers where provider = run_row.provider;
    end if;

    limit_per_second := least(limit_per_second, plan_limits.max_rate_per_second);
    limit_daily := least(limit_daily, plan_limits.daily_send_quota);
    quota_zone := plan_limits.quota_timezone;

    if coalesce((workspace_claims->>task_row.workspace_id::text)::integer, 0) >= limit_per_second then
      continue;
    end if;
    if char_length(btrim(run_row.sender_workspace_name)) = 0
      or char_length(btrim(run_row.sender_mailing_address)) = 0 then
      update edm.campaign_delivery_runs set status = 'paused', pause_reason = 'sender_compliance',
        paused_at = clock_timestamp(), version = version + 1 where id = run_row.id;
      update edm.campaigns set status = 'paused', updated_at = clock_timestamp(), version = version + 1
        where workspace_id = run_row.workspace_id and id = run_row.campaign_id;
      perform edm_private.log_activity(
        run_row.workspace_id, 'campaign.delivery_paused', 'campaign', run_row.campaign_id, null,
        jsonb_build_object('run_id', run_row.id, 'reason', 'sender_compliance'),
        'campaign-delivery-compliance-paused:' || run_row.id::text, true
      );
      continue;
    end if;

    select count(*) into recent_calls from edm.campaign_delivery_attempts attempt
    where attempt.workspace_id = task_row.workspace_id
      and attempt.provider_call_started_at > clock_timestamp() - interval '1 second';
    if recent_calls >= limit_per_second then continue; end if;
    select count(*) into daily_calls from edm.campaign_delivery_attempts attempt
    where attempt.workspace_id = task_row.workspace_id
      and (attempt.provider_call_started_at at time zone quota_zone)::date =
        (clock_timestamp() at time zone quota_zone)::date;
    if daily_calls >= limit_daily then
      retry_at = (date_trunc('day', clock_timestamp() at time zone quota_zone) + interval '1 day')
        at time zone quota_zone;
      update edm.campaign_delivery_tasks set next_attempt_at = retry_at, version = version + 1
        where id = task_row.id;
      continue;
    end if;

    select * into recipient_row from edm.campaign_recipient_snapshots
      where workspace_id = task_row.workspace_id and id = task_row.recipient_snapshot_id;
    select * into contact_row from edm.contacts
      where workspace_id = task_row.workspace_id and id = recipient_row.contact_id;
    if not found or contact_row.archived_at is not null
      or contact_row.email <> recipient_row.email
      or contact_row.subscription_status <> 'subscribed'
      or exists(
        select 1 from edm.suppressions suppression
        where suppression.workspace_id = task_row.workspace_id
          and suppression.email = recipient_row.email
      ) then
      update edm.campaign_delivery_tasks set status = 'skipped', skip_reason = 'recipient_ineligible',
        completed_at = clock_timestamp(), version = version + 1 where id = task_row.id;
      perform edm_private.finalize_campaign_delivery(task_row.run_id);
      continue;
    end if;

    select * into channel_row from edm.delivery_channels
      where workspace_id = run_row.workspace_id and id = run_row.channel_id;
    select * into credential_row from edm_private.delivery_channel_credentials
      where workspace_id = run_row.workspace_id and channel_id = run_row.channel_id
        and credential_version = run_row.credential_version;
    if channel_row.id is null or credential_row.channel_id is null
      or channel_row.status <> 'verified'
      or (run_row.provider='resend' and not edm_private.resend_ready(run_row.channel_id))
      or (run_row.provider='sendgrid' and not edm_private.sendgrid_ready(run_row.channel_id))
      or channel_row.provider <> run_row.provider
      or coalesce(channel_row.provider_config->>'region', channel_row.provider_config->>'api_host')
        is distinct from coalesce(run_row.provider_config->>'region', run_row.provider_config->>'api_host')
      or channel_row.sender_address <> run_row.sender_address
      or channel_row.sender_alias <> run_row.sender_alias
      or channel_row.reply_to_address is distinct from run_row.reply_to_address then
      update edm.campaign_delivery_runs set status = 'paused', pause_reason = 'channel_configuration',
        paused_at = clock_timestamp(), version = version + 1 where id = run_row.id;
      update edm.campaigns set status = 'paused', updated_at = clock_timestamp(), version = version + 1
        where workspace_id = run_row.workspace_id and id = run_row.campaign_id;
      continue;
    end if;

    lease = gen_random_uuid();
    insert into edm.campaign_delivery_attempts(
      workspace_id, run_id, task_id, attempt_number, credential_version
    ) values (
      task_row.workspace_id, task_row.run_id, task_row.id, task_row.attempt_count + 1,
      run_row.credential_version
    ) returning id into new_attempt_id;
    update edm.campaign_delivery_tasks set status = 'processing',
      attempt_count = attempt_count + 1, lease_token = lease,
      lease_expires_at = clock_timestamp() + interval '90 seconds',
      active_attempt_id = new_attempt_id, error_category = null, error_code = null,
      completed_at = null, version = version + 1 where id = task_row.id;
    if run_row.status = 'queued' then
      update edm.campaign_delivery_runs set status = 'sending', version = version + 1 where id = run_row.id;
      update edm.campaigns set status = 'sending', updated_at = clock_timestamp(), version = version + 1
        where workspace_id = run_row.workspace_id and id = run_row.campaign_id;
    end if;
    claimed = claimed || jsonb_build_array(jsonb_build_object(
      'task_id', task_row.id, 'run_id', run_row.id, 'workspace_id', run_row.workspace_id,
      'attempt_id', new_attempt_id, 'lease_token', lease,
      'recipient_email', recipient_row.email, 'subject', recipient_row.subject, 'body', recipient_row.body,
      'workspace_name', run_row.sender_workspace_name,
      'mailing_address', run_row.sender_mailing_address,
      'channel', jsonb_strip_nulls(jsonb_build_object(
        'id', channel_row.id,
        'provider', run_row.provider,
        'provider_config', run_row.provider_config,
        'region', coalesce(run_row.provider_config->>'region', run_row.provider_config->>'api_host'),
        'sender_address', run_row.sender_address,
        'sender_alias', run_row.sender_alias, 'reply_to_address', run_row.reply_to_address,
        'credential_version', run_row.credential_version,
        'tracking_enabled', run_row.tracking_enabled,
        'tracking_tag_name', run_row.provider_config->>'tracking_tag_name'
      )),
      'credential', jsonb_build_object(
        'key_id', credential_row.key_id, 'nonce', encode(credential_row.nonce, 'base64'),
        'ciphertext', encode(credential_row.ciphertext, 'base64'),
        'credential_version', credential_row.credential_version
      )
    ));
    workspace_claims = jsonb_set(
      workspace_claims,
      array[task_row.workspace_id::text],
      to_jsonb(coalesce((workspace_claims->>task_row.workspace_id::text)::integer, 0) + 1),
      true
    );
    claimed_count = claimed_count + 1;
  end loop;
  return claimed;
end;
$$;

create or replace function edm_private.worker_complete_delivery_task(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  requested_task_id uuid := (payload->>'task_id')::uuid;
  requested_attempt_id uuid := (payload->>'attempt_id')::uuid;
  requested_lease uuid := (payload->>'lease_token')::uuid;
  result_status text := payload->>'status';
  category text := nullif(payload->>'error_category','');
  code text := left(nullif(payload->>'error_code',''),100);
  request_id text := left(nullif(payload->>'provider_request_id',''),255);
  env_id text := left(nullif(payload->>'provider_env_id',''),255);
  message_id text := left(nullif(payload->>'provider_message_id',''),255);
  task_row edm.campaign_delivery_tasks;
  run_row edm.campaign_delivery_runs;
  next_retry timestamptz;
  next_task_status text;
  final_status text;
begin
  if result_status not in ('accepted','failed','unknown') then
    raise exception '发送结果无效';
  end if;
  if result_status='accepted' and (
    request_id is null or (env_id is null and message_id is null)
  ) then raise exception '邮件服务商回执不完整'; end if;

  select * into task_row from edm.campaign_delivery_tasks
  where id=requested_task_id for update;
  if not found then raise exception '正式发送任务不存在'; end if;
  if task_row.status<>'processing'
    or task_row.active_attempt_id<>requested_attempt_id
    or task_row.lease_token<>requested_lease then
    return jsonb_build_object(
      'task_id',task_row.id,'status',task_row.status,'reused',true
    );
  end if;

  select * into run_row from edm.campaign_delivery_runs
  where id=task_row.run_id for update;
  update edm.campaign_delivery_attempts set
    status=result_status,
    completed_at=clock_timestamp(),
    provider_request_id=request_id,
    provider_env_id=env_id,
    provider_message_id=message_id,
    error_category=category,
    error_code=code
  where id=requested_attempt_id;

  if result_status='failed'
    and category in ('rate_limit','temporary')
    and task_row.attempt_count<4 then
    next_retry=clock_timestamp()+case task_row.attempt_count
      when 1 then interval '30 seconds'
      when 2 then interval '2 minutes'
      else interval '10 minutes'
    end;
    if run_row.provider in ('resend','sendgrid') then
      next_retry=greatest(next_retry,clock_timestamp()+make_interval(secs=>least(86400,greatest(0,coalesce((payload->>'retry_after_seconds')::integer,0)))));
    end if;
    next_task_status='pending';
    update edm.campaign_delivery_tasks set
      status='pending',next_attempt_at=next_retry,
      lease_token=null,lease_expires_at=null,
      error_category=category,error_code=code,
      version=version+1
    where id=task_row.id;
  else
    next_task_status=result_status;
    update edm.campaign_delivery_tasks set
      status=result_status,
      provider_message_id=case
        when result_status='accepted'
          then coalesce(provider_message_id,message_id)
        else provider_message_id
      end,
      lease_token=null,lease_expires_at=null,
      error_category=category,error_code=code,
      accepted_at=case
        when result_status='accepted' then clock_timestamp()
        else null
      end,
      completed_at=clock_timestamp(),
      version=version+1
    where id=task_row.id;
  end if;

  if result_status='failed'
    and category in ('authentication','configuration') then
    update edm.campaign_delivery_runs set
      status='paused',pause_reason='channel_'||category,
      paused_at=clock_timestamp(),version=version+1
    where id=run_row.id;
    update edm.campaigns set
      status='paused',updated_at=clock_timestamp(),version=version+1
    where workspace_id=run_row.workspace_id and id=run_row.campaign_id;
    perform edm_private.log_activity(
      run_row.workspace_id,'campaign.delivery_paused','campaign',
      run_row.campaign_id,null,
      jsonb_build_object(
        'run_id',run_row.id,
        'reason','channel_'||category,
        'error_code',code
      ),
      'campaign-delivery-auto-paused:'||requested_attempt_id::text,
      true
    );
    final_status='paused';
  else
    final_status=edm_private.finalize_campaign_delivery(run_row.id);
  end if;
  return jsonb_build_object(
    'task_id',task_row.id,
    'task_status',next_task_status,
    'run_status',final_status,
    'next_attempt_at',next_retry,
    'reused',false
  );
end;
$$;

-- 先核对 SendGrid 通道令牌、公钥与 custom_args 归属，再进入事件落库。
-- 其他应用发出的事件及未匹配事件不会写入工作区；发送结果未落库时返回 retry 触发 503 重投。
create function edm_private.check_sendgrid_event(payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  cid uuid := (payload->>'channel_id')::uuid;
  message_id text := payload->>'provider_message_id';
  recipient text := lower(btrim(payload->>'recipient_email'));
  raw_test_id text := nullif(btrim(coalesce(payload->>'test_attempt_id','')),'');
  raw_task_id text := nullif(btrim(coalesce(payload->>'delivery_task_id','')),'');
  token edm_private.delivery_webhook_tokens;
  channel edm.delivery_channels;
  attempt edm.delivery_test_attempts;
  task edm.campaign_delivery_tasks;
  ignored constant jsonb := '{"status":"ignored"}'::jsonb;
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
begin
  select * into channel from edm.delivery_channels where id=cid for update;
  select * into token from edm_private.delivery_webhook_tokens
    where channel_id=cid and revoked_at is null
      and token_digest=lower(coalesce(payload->>'token_digest',''))
    for update;
  if not found
    or coalesce(channel.provider_config->>'event_webhook_public_key','')='' then
    raise exception 'WEBHOOK_UNAUTHORIZED';
  end if;
  if message_id is null or recipient is null then return ignored; end if;

  if raw_test_id is not null then
    if raw_task_id is not null or raw_test_id !~* uuid_pattern then return ignored; end if;
    if token.sendgrid_test_id is distinct from raw_test_id::uuid
      or token.sendgrid_recipient_hash is distinct from sha256(convert_to(recipient,'UTF8'))
      or token.sendgrid_verified_at is not null then return ignored; end if;
    select * into attempt from edm.delivery_test_attempts
      where id=token.sendgrid_test_id and channel_id=cid and workspace_id=channel.workspace_id;
    if not found then return ignored; end if;
    if attempt.status='processing' then return '{"status":"retry"}'; end if;
    if attempt.status<>'accepted' or attempt.provider_event_id is distinct from message_id
       or channel.version<>attempt.channel_version+1 or channel.status<>'configured'
       or channel.credential_version<>attempt.credential_version then return ignored; end if;
    if payload->>'provider_event_type'='sendgrid:delivered' and payload->>'event_type'='delivery_succeeded' then
      update edm_private.delivery_webhook_tokens set sendgrid_verified_at=clock_timestamp(),
        last_authenticated_at=clock_timestamp(),last_event_at=clock_timestamp() where channel_id=cid;
      update edm.delivery_channels set status='verified',last_verified_at=clock_timestamp(),
        last_error_code=null,updated_at=clock_timestamp(),version=version+1 where id=cid;
      return '{"status":"verified"}';
    end if;
    if payload->>'event_type' in ('delivery_failed','fbl_complaint') then
      update edm.delivery_channels set status='error',last_error_code='SENDGRID_TEST_DELIVERY_FAILED',
        updated_at=clock_timestamp(),version=version+1 where id=cid;
    end if;
    return ignored;
  end if;

  if raw_task_id is null or raw_task_id !~* uuid_pattern then return ignored; end if;
  select t.* into task from edm.campaign_delivery_tasks t
    join edm.campaign_delivery_runs r on r.id=t.run_id
    join edm.campaign_recipient_snapshots rs on rs.id=t.recipient_snapshot_id
    where t.id=raw_task_id::uuid and r.channel_id=cid
      and r.workspace_id=channel.workspace_id and r.provider='sendgrid' and rs.email=recipient;
  if not found then return ignored; end if;
  if task.status='processing' then return '{"status":"retry"}'; end if;
  if task.status<>'accepted' or task.provider_message_id is distinct from message_id then return ignored; end if;
  update edm_private.delivery_webhook_tokens set last_authenticated_at=clock_timestamp() where channel_id=cid;
  return null;
end;
$$;
revoke all on function edm_private.check_sendgrid_event(jsonb) from public,anon,authenticated;

create or replace function edm_private.webhook_ingest_delivery_event(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  requested_channel_id uuid := (payload->>'channel_id')::uuid;
  requested_digest text := lower(coalesce(payload->>'token_digest',''));
  incoming_failure_class text := nullif(btrim(coalesce(payload->>'failure_class','')),'');
  resolved_failure_class text;
  channel_row edm.delivery_channels;
  existing_row edm.campaign_delivery_events;
  new_event_id uuid;
  paused_campaign_id uuid;
  result jsonb;
begin
  if requested_digest !~ '^[0-9a-f]{64}$'
    or not edm_private.delivery_webhook_token_matches(requested_channel_id,requested_digest) then
    raise exception 'WEBHOOK_UNAUTHORIZED' using errcode='42501';
  end if;
  select * into channel_row from edm.delivery_channels where id=requested_channel_id;
  if not found then raise exception 'WEBHOOK_CHANNEL_NOT_FOUND'; end if;
  if channel_row.provider='resend' then
    result=edm_private.check_resend_event(payload);
    if result is not null then return result; end if;
    payload=payload-'provider_sent_at'-'provider_env_id';
  elsif channel_row.provider='sendgrid' then
    result=edm_private.check_sendgrid_event(payload);
    if result is not null then return result; end if;
    payload=payload-'provider_sent_at'-'provider_env_id';
  end if;
  if char_length(coalesce(payload->>'provider_event_id','')) not between 1 and 255
    or char_length(coalesce(payload->>'provider_event_type','')) not between 1 and 100
    or lower(btrim(coalesce(payload->>'recipient_email',''))) !~ '^[^[:space:]@]+@[^[:space:]@]+$'
    or char_length(payload->>'recipient_email')>254
    or coalesce(payload->>'payload_sha256','') !~ '^[0-9a-f]{64}$'
    or payload->>'event_type' not in (
      'delivery_succeeded','delivery_failed','fbl_complaint',
      'provider_unsubscribed','provider_resubscribed','opened','clicked'
    ) then raise exception 'WEBHOOK_EVENT_INVALID'; end if;
  if incoming_failure_class is not null and incoming_failure_class not in (
    'hard_bounce','soft_bounce','complaint','undetermined'
  ) then raise exception 'WEBHOOK_EVENT_INVALID'; end if;

  -- 适配器已归一化时直接采用；否则按服务商兜底推导。
  resolved_failure_class=case
    when payload->>'event_type'<>'delivery_failed' then null
    else coalesce(incoming_failure_class,edm_private.delivery_failure_class(
      channel_row.provider,
      nullif(payload->>'provider_status',''),
      nullif(payload->>'failure_type','')
    ))
  end;

  insert into edm.campaign_delivery_events(
    workspace_id,channel_id,provider,provider_event_id,provider_event_type,event_type,
    provider_env_id,provider_message_id,sender_address,recipient_email,
    provider_status,error_code,failure_type,failure_class,occurred_at,
    provider_sent_at,payload_sha256
  ) values(
    channel_row.workspace_id,channel_row.id,channel_row.provider,payload->>'provider_event_id',
    payload->>'provider_event_type',payload->>'event_type',
    left(nullif(payload->>'provider_env_id',''),255),left(nullif(payload->>'provider_message_id',''),255),
    lower(left(nullif(payload->>'sender_address',''),254)),lower(left(payload->>'recipient_email',254)),
    left(nullif(payload->>'provider_status',''),50),left(nullif(payload->>'error_code',''),100),
    left(nullif(payload->>'failure_type',''),100),resolved_failure_class,
    (payload->>'occurred_at')::timestamptz,
    nullif(payload->>'provider_sent_at','')::timestamptz,payload->>'payload_sha256'
  ) on conflict(channel_id,provider_event_id) do nothing returning id into new_event_id;
  if new_event_id is null then
    select * into existing_row from edm.campaign_delivery_events
    where channel_id=requested_channel_id and provider_event_id=payload->>'provider_event_id' for update;
    if existing_row.payload_sha256<>payload->>'payload_sha256' then
      raise exception 'WEBHOOK_EVENT_ID_CONFLICT' using errcode='23505';
    end if;
    return jsonb_build_object(
      'event_id',existing_row.id,'status',existing_row.processing_status,'duplicate',true
    );
  end if;
  update edm_private.delivery_webhook_tokens set last_event_at=clock_timestamp()
  where channel_id=requested_channel_id;
  result=edm_private.apply_delivery_event(new_event_id);
  -- 受理后异步报告额度耗尽时，只暂停此次回执所属的活动。重放不会再次暂停。
  if channel_row.provider='resend' and payload->>'provider_event_type'='email.failed'
    and payload->>'error_code' in ('RESEND_DAILY_QUOTA_EXCEEDED','RESEND_MONTHLY_QUOTA_EXCEEDED') then
    update edm.campaign_delivery_runs r set status='paused',pause_reason='channel_configuration',
      paused_at=clock_timestamp(),version=r.version+1
    from edm.campaign_delivery_tasks t
    where r.id=t.run_id and r.channel_id=requested_channel_id and t.id=(payload->>'delivery_task_id')::uuid
      and r.status in ('queued','sending')
    returning r.campaign_id into paused_campaign_id;
    if found then
      update edm.campaigns set status='paused',updated_at=clock_timestamp(),version=version+1
        where workspace_id=channel_row.workspace_id and id=paused_campaign_id;
      perform edm_private.log_activity(channel_row.workspace_id,'campaign.delivery_paused','campaign',
        paused_campaign_id,null,jsonb_build_object('reason','channel_configuration','error_code',payload->>'error_code'),
        'resend-quota-paused:'||new_event_id::text,true);
    end if;
  elsif channel_row.provider='sendgrid' and payload->>'provider_event_type'='sendgrid:dropped'
    and payload->>'error_code'='SENDGRID_CREDITS_EXCEEDED' then
    update edm.campaign_delivery_runs r set status='paused',pause_reason='channel_configuration',
      paused_at=clock_timestamp(),version=r.version+1
    from edm.campaign_delivery_tasks t
    where r.id=t.run_id and r.channel_id=requested_channel_id and t.id=(payload->>'delivery_task_id')::uuid
      and r.status in ('queued','sending')
    returning r.campaign_id into paused_campaign_id;
    if found then
      update edm.campaigns set status='paused',updated_at=clock_timestamp(),version=version+1
        where workspace_id=channel_row.workspace_id and id=paused_campaign_id;
      perform edm_private.log_activity(channel_row.workspace_id,'campaign.delivery_paused','campaign',
        paused_campaign_id,null,jsonb_build_object('reason','channel_configuration','error_code',payload->>'error_code'),
        'sendgrid-quota-paused:'||new_event_id::text,true);
    end if;
  end if;
  return result||jsonb_build_object('event_id',new_event_id,'duplicate',false);
end;
$$;

do $$ begin
  if exists(select 1 from pg_roles where rolname='aigc_api') then
    revoke all on function
      edm_private.invalidate_sendgrid_webhook_before(),
      edm_private.invalidate_sendgrid_webhook_after(),
      edm_private.invalidate_sendgrid_identity(),
      edm_private.save_sendgrid_webhook_public_key(jsonb),
      edm.save_sendgrid_webhook_public_key(jsonb),
      edm_private.sendgrid_webhook_config(jsonb),
      edm.sendgrid_webhook_config(jsonb),
      edm_private.sendgrid_ready(uuid),
      edm_private.check_sendgrid_run(),
      edm_private.check_sendgrid_event(jsonb)
    from aigc_api;
  end if;
end $$;
