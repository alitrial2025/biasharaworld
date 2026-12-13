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
  where s.live is not null and s.live->>'kind' is distinct from 'website'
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
