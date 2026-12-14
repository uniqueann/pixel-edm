-- Resend 默认关闭。仅在独立验收通过后由运维显式开放。
insert into edm.delivery_providers(
  provider,display_name,enabled,sender_alias_max_length,requires_sender_domain,
  default_rate_per_second,default_daily_quota,quota_timezone
) values ('resend','Resend',false,64,true,2,100,'Asia/Shanghai');

-- 回执密钥只保留密文。测试邮箱仅存摘要，用于核对实际回执。
alter table edm_private.delivery_webhook_tokens
  add column resend_secret jsonb,
  add column resend_test_id uuid,
  add column resend_recipient_hash bytea,
  add column resend_verified_at timestamptz;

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
    if webhook_public_key is not null and char_length(webhook_public_key)>8192 then
      raise exception 'SendGrid Webhook 公钥过长';
    end if;
    return jsonb_strip_nulls(jsonb_build_object(
      'api_host',api_host_value,
      'event_webhook_public_key',webhook_public_key
    ));
  end if;

  raise exception '不支持的发信服务商';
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
    -- 旧客户端仍读取扁平的 region 与 tracking_tag_name。
    'region',channel_row.provider_config->>'region',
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
        'receipt_verified_at',token_row.resend_verified_at,
        'receipt_pending',case when channel_row.provider='resend' then
          channel_row.status='configured' and exists(
            select 1 from edm.delivery_test_attempts a where a.id=token_row.resend_test_id
              and a.status='accepted' and a.channel_version+1=channel_row.version
          ) end,
        'configured',token_row.revoked_at is null,'token_hint',token_row.token_hint,
        'token_version',token_row.token_version,'configured_at',token_row.configured_at,
        'last_authenticated_at',token_row.last_authenticated_at,
        'last_event_at',token_row.last_event_at,'revoked_at',token_row.revoked_at
      ) when role_name='admin' then jsonb_build_object('configured',false) end
  ));
end;
$$;


-- 轮换令牌、撤销或变更签名密钥时，原测试结果立即失效。
create function edm_private.invalidate_resend_webhook() returns trigger
language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from edm.delivery_channels where id=new.channel_id and provider='resend') then
    return new;
  end if;
  if new.revoked_at is not null then new.resend_secret=null; end if;
  new.resend_verified_at=null;
  new.resend_test_id=null;
  new.resend_recipient_hash=null;
  new.last_event_at=null;
  new.last_authenticated_at=null;
  update edm.delivery_channels set
    status=case when status='disconnected' then status else 'configured' end,
    version=version+1,last_verified_at=null,last_error_code=null,updated_at=clock_timestamp()
  where id=new.channel_id;
  return new;
end;
$$;
revoke all on function edm_private.invalidate_resend_webhook() from public,anon,authenticated;
create trigger invalidate_resend_webhook before update of token_version,revoked_at,resend_secret
on edm_private.delivery_webhook_tokens for each row execute function edm_private.invalidate_resend_webhook();

create function edm_private.invalidate_resend_identity() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.credential_version<>old.credential_version or new.sender_address<>old.sender_address
     or new.sender_alias<>old.sender_alias or new.reply_to_address is distinct from old.reply_to_address
     or (old.status<>'disconnected' and new.status='disconnected') then
    if new.status<>'disconnected' then new.status='configured'; end if;
    new.last_verified_at=null;
    update edm_private.delivery_webhook_tokens set resend_verified_at=null,
      resend_test_id=null,resend_recipient_hash=null where channel_id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function edm_private.invalidate_resend_identity() from public,anon,authenticated;
create trigger invalidate_resend_identity before update on edm.delivery_channels
for each row when (new.provider='resend') execute function edm_private.invalidate_resend_identity();

create function edm_private.save_resend_signing_secret(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ws uuid := (payload->>'workspace_id')::uuid;
  cid uuid := (payload->>'channel_id')::uuid;
  envelope jsonb := payload->'credential';
  current_version int;
begin
  if auth.uid() is null or coalesce(edm_private.workspace_role(ws),'')<>'admin' then
    raise exception '只有管理员可以配置回执 Webhook' using errcode='42501';
  end if;
  select version into current_version from edm.delivery_channels
    where workspace_id=ws and id=cid and provider='resend' and status<>'disconnected' for update;
  if not found or current_version is distinct from (payload->>'expected_version')::int then
    raise exception '发信通道已被修改，请重新加载后重试';
  end if;
  if (envelope->>'credential_version')::int is distinct from current_version+1
    or coalesce(envelope->>'key_id','') !~ '^[A-Za-z0-9._-]{1,64}$'
    or octet_length(decode(coalesce(envelope->>'nonce',''),'base64'))<>12
    or octet_length(decode(coalesce(envelope->>'ciphertext',''),'base64')) not between 17 and 8192
    then raise exception '凭据密文格式无效'; end if;
  update edm_private.delivery_webhook_tokens set resend_secret=jsonb_build_object(
    'credential_version',current_version+1,'key_id',envelope->>'key_id',
    'nonce',envelope->>'nonce','ciphertext',envelope->>'ciphertext')
    where channel_id=cid and workspace_id=ws and revoked_at is null;
  if not found then raise exception '请先生成回执令牌'; end if;
  perform edm_private.log_activity(ws,'delivery_webhook.configured','delivery_channel',cid,
    'Resend 回执签名密钥',jsonb_build_object('rotated',true));
  return edm_private.get_delivery_channel(payload);
end;
$$;

create function edm.save_resend_signing_secret(payload jsonb) returns jsonb
language sql security invoker set search_path=''
as $$ select edm_private.save_resend_signing_secret(payload); $$;
revoke all on function edm_private.save_resend_signing_secret(jsonb),edm.save_resend_signing_secret(jsonb) from public,anon;
grant execute on function edm_private.save_resend_signing_secret(jsonb),edm.save_resend_signing_secret(jsonb) to authenticated;

-- 只允许回执服务读取当前通道的验签密文，不返回发信凭据。
create function edm_private.resend_webhook_secret(payload jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('workspace_id',t.workspace_id,'credential',t.resend_secret)
  from edm_private.delivery_webhook_tokens t join edm.delivery_channels c on c.id=t.channel_id
  where c.provider='resend' and t.channel_id=(payload->>'channel_id')::uuid
    and t.token_digest=payload->>'token_digest' and t.revoked_at is null and t.resend_secret is not null;
$$;
create function edm.resend_webhook_secret(payload jsonb) returns jsonb
language sql security definer set search_path=''
as $$ select edm_private.resend_webhook_secret(payload); $$;
revoke all on function edm_private.resend_webhook_secret(jsonb),edm.resend_webhook_secret(jsonb)
from public,anon,authenticated;
grant execute on function edm.resend_webhook_secret(jsonb) to service_role;

-- 发起、恢复和队列领取共用同一门槛。
create function edm_private.resend_ready(cid uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from edm_private.delivery_webhook_tokens t
    join edm.delivery_channels c on c.id=t.channel_id
    join edm.delivery_providers p on c.provider=p.provider
    where c.id=cid and p.provider='resend' and p.enabled and c.status='verified'
      and t.revoked_at is null and t.resend_secret is not null and t.resend_verified_at is not null);
$$;
revoke all on function edm_private.resend_ready(uuid) from public,anon,authenticated;

create function edm_private.check_resend_run() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.provider='resend' and new.status in ('queued','sending')
    and (tg_op='INSERT' or old.status='paused') and not edm_private.resend_ready(new.channel_id)
    then raise exception '请先连接并验证发信通道'; end if;
  return new;
end;
$$;
revoke all on function edm_private.check_resend_run() from public,anon,authenticated;
create trigger verify_resend_run before insert or update of status on edm.campaign_delivery_runs
for each row execute function edm_private.check_resend_run();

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

  if channel_row.provider='resend' and channel_row.status='verified' and exists(
    select 1 from edm.campaign_delivery_runs r where r.channel_id=channel_row.id
    and r.status in ('queued','sending','needs_review')
  ) then raise exception '请先暂停正式发送再更新通道凭据'; end if;
  if channel_row.provider='resend' and (not provider_row.enabled or not exists(
    select 1 from edm_private.delivery_webhook_tokens
    where channel_id=channel_row.id and revoked_at is null and resend_secret is not null
  )) then raise exception '请先配置 Resend 回执签名密钥'; end if;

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
      'region',channel_row.provider_config->>'region',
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
      'region',channel_row.provider_config->>'region',
      'sender_address',channel_row.sender_address,
      'sender_alias',channel_row.sender_alias,
      'reply_to_address',channel_row.reply_to_address,
      'channel_version',channel_row.version,
      'credential_version',channel_row.credential_version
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
    )) then
    update edm.delivery_channels set
      status=case
        when channel_row.provider='resend' and result_status='accepted' then 'configured'
        when result_status='accepted' then 'verified'
        when result_category in ('authentication','configuration','permanent') then 'error'
        when channel_row.status='verified' then 'verified'
        else 'configured'
      end,
      last_verified_at=case
        when channel_row.provider='resend' then null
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
      or channel_row.provider <> run_row.provider
      or (channel_row.provider_config->>'region') is distinct from (run_row.provider_config->>'region')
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
        'region', run_row.provider_config->>'region',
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
    if run_row.provider='resend' then
      next_retry=greatest(next_retry,clock_timestamp()+make_interval(secs=>least(86400,coalesce((payload->>'retry_after_seconds')::integer,0))));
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


-- 先核对归属，再进入已有事件处理。其他应用的回执不写入工作区。
-- 发送请求未完成时返回待重试，由 Resend 重投，避免误记抑制或漏掉提前到达的回执。
create function edm_private.check_resend_event(payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  cid uuid := (payload->>'channel_id')::uuid;
  message_id text := payload->>'provider_message_id';
  recipient text := lower(btrim(payload->>'recipient_email'));
  token edm_private.delivery_webhook_tokens;
  channel edm.delivery_channels;
  attempt edm.delivery_test_attempts;
  task edm.campaign_delivery_tasks;
  ignored constant jsonb := '{"status":"ignored"}'::jsonb;
begin
  select * into channel from edm.delivery_channels where id=cid for update;
  select * into token from edm_private.delivery_webhook_tokens
    where channel_id=cid and revoked_at is null and token_digest=payload->>'token_digest'
      and resend_secret is not null
      and (resend_secret->>'credential_version')::int=(payload->>'signing_version')::int for update;
  if not found then raise exception 'WEBHOOK_UNAUTHORIZED'; end if;
  if message_id is null or recipient is null then return ignored; end if;

  if payload->>'test_attempt_id' is not null then
    if token.resend_test_id is distinct from (payload->>'test_attempt_id')::uuid
      or token.resend_recipient_hash is distinct from sha256(convert_to(recipient,'UTF8'))
      or token.resend_verified_at is not null then return ignored; end if;
    select * into attempt from edm.delivery_test_attempts
      where id=token.resend_test_id and channel_id=cid and workspace_id=channel.workspace_id;
    if not found then return ignored; end if;
    if attempt.status='processing' then return '{"status":"retry"}'; end if;
    if attempt.status<>'accepted' or attempt.provider_event_id is distinct from message_id
       or channel.version<>attempt.channel_version+1 or channel.status<>'configured'
       or channel.credential_version<>attempt.credential_version then return ignored; end if;
    if payload->>'provider_event_type'='email.delivered' and payload->>'event_type'='delivery_succeeded' then
      update edm_private.delivery_webhook_tokens set resend_verified_at=clock_timestamp(),
        last_authenticated_at=clock_timestamp(),last_event_at=clock_timestamp() where channel_id=cid;
      update edm.delivery_channels set status='verified',last_verified_at=clock_timestamp(),
        last_error_code=null,updated_at=clock_timestamp(),version=version+1 where id=cid;
      return '{"status":"verified"}';
    end if;
    if payload->>'event_type' in ('delivery_failed','fbl_complaint') then
      update edm.delivery_channels set status='error',last_error_code='RESEND_TEST_DELIVERY_FAILED',
        updated_at=clock_timestamp(),version=version+1 where id=cid;
    end if;
    return ignored;
  end if;

  select t.* into task from edm.campaign_delivery_tasks t
    join edm.campaign_delivery_runs r on r.id=t.run_id
    join edm.campaign_recipient_snapshots rs on rs.id=t.recipient_snapshot_id
    where t.id=(payload->>'delivery_task_id')::uuid and r.channel_id=cid
      and r.workspace_id=channel.workspace_id and r.provider='resend' and rs.email=recipient;
  if not found then return ignored; end if;
  if task.status='processing' then return '{"status":"retry"}'; end if;
  if task.status<>'accepted' or task.provider_message_id is distinct from message_id then return ignored; end if;
  update edm_private.delivery_webhook_tokens set last_authenticated_at=clock_timestamp() where channel_id=cid;
  return null;
end;
$$;
revoke all on function edm_private.check_resend_event(jsonb) from public,anon,authenticated;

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
  end if;
  return result||jsonb_build_object('event_id',new_event_id,'duplicate',false);
end;
$$;
