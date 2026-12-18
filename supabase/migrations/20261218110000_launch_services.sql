-- The operator list is provisioned out-of-band by immutable Auth ID. No app user can grant access.
create table public.platform_operators(user_id uuid primary key references auth.users on delete cascade);
create table public.platform_suspensions(user_id uuid primary key references auth.users on delete cascade, reason text not null, since timestamptz default now());
create table public.platform_holds(business_id uuid primary key references public.businesses on delete cascade,reason text not null);
alter table public.platform_holds enable row level security;
revoke all on public.platform_holds from public,anon,authenticated,service_role;
grant select on public.platform_holds to service_role;
create table public.platform_audit(id bigint generated always as identity primary key, actor uuid not null, action text not null, subject text not null, note text not null, created_at timestamptz not null default now());
create table public.platform_cases(
 id uuid primary key default gen_random_uuid(), requester uuid not null, business_id uuid references public.businesses on delete set null,
 topic text not null check(topic in ('Support','Billing','Identity','Company','Deletion','Recovery')), message text not null, reply text,
 state text not null default 'Open' check(state in ('Open','Reviewing','Resolved','Cancelled','Confirmed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index platform_cases_user on public.platform_cases(requester,updated_at desc);
create unique index one_deletion_request on public.platform_cases(requester) where topic='Deletion' and state in ('Open','Confirmed','Reviewing');
create table public.platform_inbox(inquiry uuid primary key references public.contact_inquiries(id) on delete cascade, handled_at timestamptz default now());
alter table public.platform_inbox enable row level security;
revoke all on public.platform_inbox from public,anon,authenticated,service_role;
grant select on public.platform_inbox to service_role;
create table public.platform_notices(id uuid primary key default gen_random_uuid(), message text not null, industry text, expires_at timestamptz not null, created_at timestamptz default now());
create table public.platform_read(user_id uuid primary key references auth.users on delete cascade, seen timestamptz default now());
create table public.platform_rules(industry text not null, feature text not null check(feature in ('industry','exports','builder')), primary key(industry,feature));
create table public.platform_costs(month date not null, category text not null, kes numeric(14,2) not null check(kes>=0),primary key(month,category));
create table public.platform_reviews(business_id uuid references public.businesses on delete cascade, kind text not null check(kind in ('Identity','Company')), session_id uuid not null, reason text not null, retry boolean not null default false, primary key(business_id,kind,session_id));
create table public.platform_campaigns(
 id uuid primary key default gen_random_uuid(), sponsor text not null, slug text unique not null, capacity integer not null check(capacity between 1 and 10000),
 enabled boolean not null default true, expires_at timestamptz not null, created_at timestamptz default now()
);
-- Only a hash of the redemption secret is retained.
create table public.platform_codes(digest text primary key,campaign uuid not null references public.platform_campaigns, max_uses int not null check(max_uses>0), uses int not null default 0 check(uses>=0 and uses<=max_uses));
create table public.platform_grants(
 business_id uuid primary key references public.businesses on delete cascade, campaign uuid not null references public.platform_campaigns,
 recipient uuid not null unique, created_at timestamptz default now(), ends_at timestamptz not null
);
create index platform_grant_campaign on public.platform_grants(campaign);
create table public.platform_referrers(business_id uuid primary key references public.businesses on delete cascade, code text not null unique);
create table public.platform_referrals(business_id uuid primary key references public.businesses on delete cascade, referrer uuid not null references public.businesses on delete cascade, state text default 'Pending', created_at timestamptz default now(),check(business_id<>referrer));
alter table public.businesses add column bonus_ends_at timestamptz;
do $$
declare t text;
begin
 foreach t in array array['operators','suspensions','audit','cases','notices','read','rules','costs','reviews','campaigns','codes','grants','referrers','referrals'] loop
  execute format('alter table public.%I enable row level security','platform_'||t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role','platform_'||t);
  execute format('grant select on public.%I to service_role','platform_'||t);
 end loop;
end $$;

-- Check the live session record as well as the verified JWT. Signing out other devices takes effect at once.
create function public.platform_session(actor uuid, sid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('valid',exists(select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>now())),
 'factor',exists(select 1 from auth.mfa_factors where user_id=actor and status='verified'),
 'suspended',exists(select 1 from public.platform_suspensions where user_id=actor)
 or exists(select 1 from public.platform_holds h join public.business_members m using(business_id) where m.user_id=actor and not exists(select 1 from public.platform_operators where user_id=actor)),
 'operator',exists(select 1 from public.platform_operators where user_id=actor))
$$;

create function public.platform_devices(actor uuid, sid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('current',id=sid,'device',case
 when user_agent ilike '%android%' or user_agent ilike '%dalvik%' then 'Android'
 when user_agent ilike '%iphone%' then 'iPhone'
 when user_agent ilike '%windows%' then 'Windows'
 when user_agent ilike '%macintosh%' then 'Mac'
 when user_agent ilike '%linux%' then 'Linux'
 else 'Other device' end,'since',created_at,'updated',coalesce(refreshed_at,updated_at,created_at)) order by updated_at desc),'[]')
 from auth.sessions where user_id=actor and (not_after is null or not_after>now())
$$;

create function public.platform_member_action(actor uuid, target uuid, cmd jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 act text:=cmd->>'action'; co public.platform_codes; cp public.platform_campaigns; b public.businesses; r uuid; token text; cid uuid;
begin
 if not exists(select 1 from auth.users where id=actor and deleted_at is null and email_confirmed_at is not null) then raise exception 'Confirm your email first.'; end if;
 if target is not null and not exists(select 1 from public.business_members where user_id=actor and business_id=target) then raise exception 'Business access changed.'; end if;
 if act='seen' then
  insert into public.platform_read values(actor,now()) on conflict(user_id) do update set seen=now();
 elsif act in ('ticket','deletion') then
  perform pg_advisory_xact_lock(hashtext(actor::text));
  if (select count(*) from public.platform_cases where requester=actor and created_at>now()-interval '1 day')>=12 then raise exception 'Daily request limit reached.'; end if;
  insert into public.platform_cases(requester,business_id,topic,message)
  values(actor,target,case when act='deletion' then 'Deletion' else cmd->>'topic' end,case when act='deletion' then 'Account deletion requested. Awaiting confirmation.' else cmd->>'message' end) returning id into cid;
  return jsonb_build_object('id',cid);
 elsif act in ('confirm','cancel') then
  update public.platform_cases set state=case when act='cancel' then 'Cancelled' else 'Confirmed' end, updated_at=now(),
  message=case when act='cancel' then 'Cancelled by account holder.' else 'Confirmed by account holder. Verify ownership and retention duties before erasure.' end
  where id=(cmd->>'id')::uuid and requester=actor and topic='Deletion' and (state='Open' or (act='cancel' and state in ('Confirmed','Reviewing')));
  if not found then raise exception 'This request is no longer pending.'; end if;
 else
  select * into b from public.businesses where id=target and owner_id=actor for update;
  if not found or exists(select 1 from public.platform_suspensions where user_id=actor) then raise exception 'Only an active business owner can do that.'; end if;
  if act='invite' then
   insert into public.platform_referrers values(target,upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))) on conflict(business_id) do nothing;
   select code into token from public.platform_referrers where business_id=target;
   return jsonb_build_object('code', token);
  elsif act='refer' then
   select business_id into r from public.platform_referrers where code=cmd->>'code';
   if r is null or r=target or exists(select 1 from public.businesses where id=r and owner_id=actor) or b.created_at<now()-interval '30 days' or exists(select 1 from public.platform_referrals where business_id=r and referrer=target) then raise exception 'Use a different business’s valid referral during your first 30 days.'; end if;
   insert into public.platform_referrals(business_id,referrer) values(target,r);
  elsif act='redeem' then
   select * into co from public.platform_codes where digest=cmd->>'digest' for update;
   if not found or co.uses>=co.max_uses then raise exception 'Code invalid or fully redeemed.'; end if;
   select * into cp from public.platform_campaigns where id=co.campaign for update;
   if not cp.enabled or cp.expires_at<=now() or (select count(*) from public.platform_grants where campaign=cp.id)>=cp.capacity then raise exception 'This campaign is closed or full.'; end if;
   if exists(select 1 from public.business_subscriptions where business_id=target and period_ends_at>now()) then raise exception 'Wait for your paid term to end.'; end if;
   insert into public.platform_grants values(target,cp.id,actor,now(),now()+interval '6 months');
   update public.platform_codes set uses=uses+1 where digest=co.digest;
   update public.businesses set bonus_ends_at=greatest(bonus_ends_at,now()+interval '6 months') where id=target;
  else raise exception 'Unknown request.'; end if;
 end if;
 return '{}'::jsonb;
end $$;

create function public.platform_guard(actor uuid, sid uuid)
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.platform_operators o join auth.sessions s on s.user_id=o.user_id
 join auth.users u on u.id=o.user_id where o.user_id=actor and s.id=sid and s.aal='aal2'
 and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null and u.deleted_at is null
 and exists(select 1 from auth.mfa_factors where user_id=actor and status='verified')
 and not exists(select 1 from public.platform_suspensions where user_id=actor))
 then raise exception 'Administrator verification required.'; end if;
end $$;

create function public.platform_admin_action(actor uuid, sid uuid, cmd jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare act text:=cmd->>'action'; subj uuid:=(cmd->>'id')::uuid; memo text:=coalesce(cmd->>'note','');
 dest uuid; attempt uuid; cp public.platform_campaigns;
begin
 perform public.platform_guard(actor,sid);
 case act
 when 'hold' then
  if (cmd->>'blocked')::boolean then
   if exists(select 1 from public.businesses b join public.platform_operators o on o.user_id=b.owner_id where b.id=subj) then raise exception 'Protected operator workspace.'; end if;
   insert into public.platform_holds values(subj,memo);
  else delete from public.platform_holds where business_id=subj; end if;
 when 'suspend' then
  if exists(select 1 from public.platform_operators where user_id=subj) then raise exception 'Protected operator.'; end if;
  if (cmd->>'blocked')::boolean then
   insert into public.platform_suspensions(user_id,reason) values(subj,memo);
  else delete from public.platform_suspensions where user_id=subj; end if;
 when 'handled' then
  insert into public.platform_inbox(inquiry) values(subj);
 when 'reply' then
  update public.platform_cases set state=cmd->>'state', reply=memo,updated_at=now()
  where id=subj and state not in ('Resolved','Cancelled') and
  (topic<>'Deletion' or (state in ('Confirmed','Reviewing') and
   (cmd->>'state'<>'Resolved' or not exists(select 1 from auth.users u where u.id=requester and u.deleted_at is null))));
  if not found then raise exception 'Refresh the request. Deletion requires confirmation and verified erasure before closure.'; end if;
 when 'review' then
  if cmd->>'kind'='Identity' then
   select session_id into attempt from public.business_identity_verifications where business_id=subj and status='Declined' for update;
  else
   select session_id into attempt from public.business_registry_verifications where business_id=subj and status='Declined' for update;
  end if;
  if attempt is null or attempt is distinct from (cmd->>'attempt')::uuid then raise exception 'Refresh the verification status.'; end if;
  insert into public.platform_reviews values(subj,cmd->>'kind',attempt,memo,(cmd->>'retry')::boolean)
  on conflict(business_id,kind,session_id) do update set reason=excluded.reason,retry=excluded.retry;
 when 'campaign' then
  insert into public.platform_campaigns(sponsor,slug,capacity,expires_at)
  values(cmd->>'sponsor',cmd->>'slug',(cmd->>'capacity')::int,now()+make_interval(days=>(cmd->>'days')::int)) returning id into subj;
 when 'pause' then
  update public.platform_campaigns set enabled=not (cmd->>'paused')::boolean where id=subj;
  if not found then raise exception 'Unknown campaign.'; end if;
 when 'issue' then
  select * into cp from public.platform_campaigns where id=subj for update;
  if not found or not cp.enabled or cp.expires_at<=now() or (cmd->>'uses')::int>cp.capacity then raise exception 'Check campaign availability and capacity.'; end if;
  insert into public.platform_codes(digest,campaign,max_uses) values(cmd->>'digest',subj,(cmd->>'uses')::int);
 when 'reward' then
  update public.platform_referrals set state=case when (cmd->>'approve')::boolean then 'Rewarded' else 'Declined' end
  where business_id=subj and state='Pending' returning referrer into dest;
  if not found then raise exception 'Referral already reviewed.'; end if;
  if (cmd->>'approve')::boolean then
   update public.businesses set bonus_ends_at=greatest(now(),growth_trial_ends_at,bonus_ends_at,
   (select period_ends_at from public.business_subscriptions where business_id=dest))+interval '14 days' where id=dest;
  end if;
 when 'extend' then
  update public.businesses set bonus_ends_at=greatest(now(),growth_trial_ends_at,bonus_ends_at,
   (select period_ends_at from public.business_subscriptions where business_id=subj))+make_interval(days=>(cmd->>'days')::int)
   where id=subj and (bonus_ends_at is not distinct from (cmd->>'previous')::timestamptz);
  if not found then raise exception 'Refresh the business before extending again.'; end if;
 when 'notice' then
  insert into public.platform_notices(message,industry,expires_at) values(memo,cmd->>'industry',now()+make_interval(days=>(cmd->>'days')::int)) returning id into subj;
 when 'withdraw' then
  update public.platform_notices set expires_at=now() where id=subj;
 when 'rule' then
  if (cmd->>'disabled')::boolean then insert into public.platform_rules values(cmd->>'industry',cmd->>'feature') on conflict do nothing;
  else delete from public.platform_rules where industry=cmd->>'industry' and feature=cmd->>'feature'; end if;
 when 'cost' then
  insert into public.platform_costs values(((cmd->>'month')||'-01')::date,cmd->>'category',(cmd->>'kes')::numeric)
  on conflict(month,category) do update set kes=excluded.kes;
 else raise exception 'Unknown action.';
 end case;
 insert into public.platform_audit(actor,action,subject,note)
 values(actor,act,coalesce(subj::text,cmd->>'industry',cmd->>'category'),(cmd-array['digest','note','attempt','id','action'])::text ||
 case when act in ('reply','review','notice') then '' else ' '||memo end);
end $$;

create function public.platform_overview(actor uuid, sid uuid, term text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.platform_guard(actor,sid);
 return jsonb_build_object(
 'stats',jsonb_build_object(
 'accounts',(select count(*) from auth.users where deleted_at is null),
 'businesses',(select count(*) from public.businesses),
 'paid',(select count(*) from public.business_subscriptions where period_ends_at>now() and active_plan<>'starter'),
 'trials',(select count(*) from public.businesses b left join public.business_subscriptions s on s.business_id=b.id where greatest(b.bonus_ends_at,b.growth_trial_ends_at)>now() and (s.period_ends_at is null or s.period_ends_at<=now())),
 'revenue',(select coalesce(sum(amount_minor),0)/100.0 from public.subscription_checkouts where paid_at is not null and domain='live'),
 'db',pg_database_size(current_database()),
 'storage',(select coalesce(sum((metadata->>'size')::numeric),0) from storage.objects where metadata->>'size' ~ '^[0-9]+$')),
 'accounts',(select jsonb_agg(a) from (select u.id,u.email,u.last_sign_in_at,s.reason from auth.users u left join public.platform_suspensions s on u.id=s.user_id where u.deleted_at is null and (u.email ilike '%'||term||'%' or u.id::text=term) order by u.created_at desc limit 100) a),
 'businesses',(select jsonb_agg(x) from (select b.id,b.slug,b.owner_id,(select reason from public.platform_holds h where h.business_id=b.id) as hold,b.growth_trial_ends_at,b.bonus_ends_at,
  r.state->'profile'->>'business' as name,r.state->'profile'->>'type' as industry,s.active_plan,s.period_ends_at,s.requested_plan,
  i.status as identity,i.session_id as kyc,c.status as company,c.session_id as kyb,c.kenya_registry_passed as registry
  from public.businesses b join public.business_records r on r.business_id=b.id
  left join public.business_subscriptions s on s.business_id=b.id
  left join public.business_identity_verifications i on i.business_id=b.id
  left join public.business_registry_verifications c on c.business_id=b.id
  where b.slug ilike '%'||term||'%' or r.state->'profile'->>'business' ilike '%'||term||'%' or term in (b.id::text,b.owner_id::text)
  order by b.created_at desc limit 100)x),
 'campaigns',(select jsonb_agg(x) from (select cp.*,g.redeemed,case when g.redeemed>=5 then g.active end as activated,
 (select count(*) from public.platform_codes where campaign=cp.id) as codes from public.platform_campaigns cp
 cross join lateral (select count(*) redeemed,count(*) filter(where r.revision>0) active from public.platform_grants p join public.business_records r using(business_id) where p.campaign=cp.id) g order by cp.created_at desc)x),
 'referrals',(select jsonb_agg(x) from (select * from public.platform_referrals where state='Pending' order by created_at limit 100)x),
 'inbox',(select jsonb_agg(x) from (select q.id,q.name,q.email,q.business,q.topic,q.message,q.created_at from public.contact_inquiries q
  where not exists(select 1 from public.platform_inbox i where i.inquiry=q.id) and (term='' or q.email ilike '%'||term||'%' or q.id::text=term)
  order by q.created_at desc limit 100)x),
 'cases',(select jsonb_agg(x) from (select * from public.platform_cases where term='' or requester::text=term or id::text=term order by state in ('Resolved','Cancelled'),updated_at desc limit 100)x),
 'notices',(select jsonb_agg(n) from public.platform_notices n where expires_at>now()),
 'rules',(select jsonb_agg(r) from public.platform_rules r),
 'costs',(select jsonb_agg(c order by month desc) from public.platform_costs c),
 'audit',(select jsonb_agg(x) from (select * from public.platform_audit order by id desc limit 100)x));
end $$;
do $$
declare f regprocedure;
begin
 foreach f in array array['public.platform_session(uuid,uuid)'::regprocedure,'public.platform_devices(uuid,uuid)'::regprocedure,'public.platform_member_action(uuid,uuid,jsonb)'::regprocedure,'public.platform_guard(uuid,uuid)'::regprocedure,'public.platform_admin_action(uuid,uuid,jsonb)'::regprocedure,'public.platform_overview(uuid,uuid,text)'::regprocedure] loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $$;

-- Project only public fields. Search and paginate after applying the same
-- publication and catalogue rules as the individual storefront.
create or replace function public.browse_shops(
  term text, facet text, after_username text, handles text[]
) returns table (
  username text, name text, headline text, palette text, image text,
  fulfillment text, products integer, services integer, product jsonb
) language sql stable security invoker set search_path = '' as $$
  select s.username, s.live->>'name',
    coalesce(nullif(s.live->>'headline',''), left(s.live->>'description',160)),
    s.live->>'palette',
    coalesce(nullif(s.live->>'cover',''), p.photo, s.live->>'logo'),
    s.live->>'fulfillment', p.total, v.total, p.match
  from public.business_storefronts s
  join public.business_records r using (business_id)
  cross join lateral (
    select count(*)::int as total,
      (array_agg(photo order by position) filter (where photo <> ''))[1] as photo,
      (array_agg(jsonb_build_object('id', item->'id','name',item->>'name') order by position)
        filter (where term <> '' and strpos(lower(concat_ws(' ', item->>'name',
          item->>'size', item->>'category')),term) > 0))[1] as match
    from (
      select item, n as position, s.live->'productDetails'->(item->>'id')->>'image' as photo
      from jsonb_array_elements(r.state->'products') with ordinality as inventory(item,n)
      where s.live->>'catalog' = 'all'
        or (s.live->>'catalog' = 'selected' and s.live->'products' @> jsonb_build_array(item->'id'))
    ) listed
  ) p
  cross join lateral (
    select count(*)::int as total, bool_or(strpos(lower(service->>'name'),term) > 0) as matched
    from jsonb_array_elements(r.state#>'{operations,services}') as service
    where s.live->'showServices' = 'true'::jsonb and service->'active' = 'true'::jsonb
  ) v
  where not exists(select 1 from public.platform_holds h where h.business_id=s.business_id) and s.live is not null and s.live->>'kind' is distinct from 'website'
    and r.state#>'{operations,shop,published}' = 'true'::jsonb
    and s.username > after_username and (handles is null or s.username = any(handles))
    and public.merchant_verification_status(s.business_id) = 'verified'
    and (facet = 'all' or (facet = 'services' and v.total > 0)
      or (facet = 'products' and p.total > 0) or s.live->>'fulfillment' = facet)
    and (term = '' or p.match is not null or v.matched or
      strpos(lower(concat_ws(' ',s.username,s.live->>'name',s.live->>'headline',
        s.live->>'description', case when s.live->>'fulfillment'='pickup' then s.live->>'pickup' end)),term) > 0)
  order by s.username limit 13
$$;
revoke all on function public.browse_shops(text,text,text,text[]) from public, anon, authenticated;
grant execute on function public.browse_shops(text,text,text,text[]) to service_role;
