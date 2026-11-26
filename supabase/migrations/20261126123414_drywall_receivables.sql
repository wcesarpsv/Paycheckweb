begin;

create table paycheckrb.drywall_receivables (
  site_id bigint primary key references paycheckrb.sites(id),
  lines jsonb not null,
  area numeric not null,
  total numeric not null
);
alter table paycheckrb.drywall_receivables enable row level security;
revoke all on paycheckrb.drywall_receivables from public, anon, authenticated;

-- A null payload reads the current worksheet. A write replaces it atomically.
create function public.paycheckrb_drywall_receivable(p_actor uuid, p_site bigint, p_lines jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_lines jsonb;
  v_area numeric;
  v_total numeric;
  v_result jsonb;
begin
  perform 1 from paycheckrb.employees where id = p_actor and active and is_admin for share;
  if not found then raise exception 'forbidden'; end if;
  perform 1 from paycheckrb.sites where id = p_site for key share;
  if not found then raise exception 'site_unavailable'; end if;

  if p_lines is not null then
    if jsonb_typeof(p_lines) <> 'array' then raise exception 'invalid_drywall'; end if;
    if jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'invalid_drywall'; end if;
    if exists (
      select from jsonb_to_recordset(p_lines) as x(width numeric, length numeric, quantity numeric, rate numeric, thickness text)
      where (width between .01 and 50 and scale(width) <= 2
        and length between .01 and 50 and scale(length) <= 2
        and quantity between 1 and 99999 and trunc(quantity) = quantity
        and rate between 0 and 1000 and scale(rate) <= 4
        and length(thickness) <= 40) is not true
    ) then raise exception 'invalid_drywall'; end if;

    select jsonb_agg(jsonb_build_object(
      'width', width, 'length', length, 'quantity', quantity, 'rate', rate,
      'thickness', thickness, 'area', width * length * quantity,
      'total', round(width * length * quantity * rate, 2)
    ) order by ordinal), sum(width * length * quantity), sum(round(width * length * quantity * rate, 2))
    into v_lines, v_area, v_total
    from rows from (jsonb_to_recordset(p_lines) as (width numeric, length numeric, quantity numeric, rate numeric, thickness text))
      with ordinality as x(width, length, quantity, rate, thickness, ordinal);

    insert into paycheckrb.drywall_receivables(site_id, lines, area, total)
    values (p_site, v_lines, v_area, v_total)
    on conflict (site_id) do update set lines = excluded.lines, area = excluded.area, total = excluded.total;
  end if;

  select jsonb_build_object('lines', lines, 'area', area, 'total', total) into v_result
  from paycheckrb.drywall_receivables where site_id = p_site;
  return v_result;
end;
$$;
revoke execute on function public.paycheckrb_drywall_receivable(uuid,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.paycheckrb_drywall_receivable(uuid,bigint,jsonb) to service_role;

create table paycheckrb.drywall_catalog (
  width numeric not null check (width between .01 and 50 and scale(width) <= 2),
  length numeric not null check (length between .01 and 50 and scale(length) <= 2),
  thickness text not null check (length(thickness) <= 40),
  rate numeric not null check (rate between 0 and 1000 and scale(rate) <= 4),
  primary key (width, length, thickness)
);
alter table paycheckrb.drywall_catalog enable row level security;
revoke all on paycheckrb.drywall_catalog from public, anon, authenticated;

create function public.paycheckrb_drywall_catalog(p_actor uuid, p_board jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from paycheckrb.employees where id = p_actor and active and is_admin for share;
  if not found then raise exception 'forbidden'; end if;

  if p_board is not null then
    insert into paycheckrb.drywall_catalog(width, length, thickness, rate)
    values ((p_board->>'width')::numeric, (p_board->>'length')::numeric,
      p_board->>'thickness', (p_board->>'rate')::numeric)
    on conflict (width, length, thickness) do update set rate = excluded.rate;
  end if;

  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.width, c.length, c.thickness), '[]')
    from paycheckrb.drywall_catalog c);
end;
$$;
revoke execute on function public.paycheckrb_drywall_catalog(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.paycheckrb_drywall_catalog(uuid,jsonb) to service_role;

commit;
