begin;

alter table paycheckrb.employees add column hourly_rate_override numeric
  check (hourly_rate_override between 0 and 10000 and scale(hourly_rate_override) <= 2);

create table paycheckrb.payroll_entries (
  id uuid primary key,
  employee_id uuid not null references paycheckrb.employees(id),
  site_id bigint not null references paycheckrb.sites(id),
  created_by uuid not null references paycheckrb.employees(id),
  work_date date not null,
  pay_type text not null check (pay_type in ('hourly', 'daily')),
  quantity numeric not null check (
    quantity > 0 and scale(quantity) <= 2 and quantity <= case when pay_type = 'hourly' then 24 else 366 end
  ),
  rate numeric not null check (rate between 0 and 100000 and scale(rate) <= 2),
  total numeric generated always as (round(quantity * rate, 2)) stored,
  notes text not null check (length(notes) <= 500),
  created_at timestamptz not null default now()
);
alter table paycheckrb.payroll_entries enable row level security;
revoke all on paycheckrb.payroll_entries from public, anon, authenticated;
create index payroll_entries_work_date_idx on paycheckrb.payroll_entries(work_date);
create index payroll_entries_employee_idx on paycheckrb.payroll_entries(employee_id);
create index payroll_entries_site_idx on paycheckrb.payroll_entries(site_id);
create index payroll_entries_creator_idx on paycheckrb.payroll_entries(created_by);
create index time_entries_closed_work_date_idx on paycheckrb.time_entries(work_date) where status = 'CLOSED';

create function paycheckrb.apply_clock_hourly_rate() returns trigger
language plpgsql set search_path = '' as $$
begin
  select coalesce(e.hourly_rate_override, new.hourly_rate) into new.hourly_rate
  from paycheckrb.employees e where e.id = new.employee_id and e.active for share;
  if not found then raise exception 'employee_unavailable'; end if;
  if new.site_id is not null then
    perform 1 from paycheckrb.sites where id = new.site_id and active for share;
    if not found then raise exception 'site_unavailable'; end if;
  end if;
  return new;
end;
$$;

create trigger apply_clock_hourly_rate before insert on paycheckrb.time_entries
for each row execute function paycheckrb.apply_clock_hourly_rate();

-- The original entries query reused PL/pgSQL row-variable names as table aliases.
-- Preserve the existing RPC contract while removing those ambiguous references.
CREATE OR REPLACE FUNCTION public.paycheckrb_workflow(p_actor uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a paycheckrb.employees%rowtype; e paycheckrb.employees%rowtype; s paycheckrb.sites%rowtype; t paycheckrb.time_entries%rowtype;
 v_lat double precision;v_lng double precision;v_acc double precision;v_dist double precision;v_site bigint;v_hours numeric;v_date date;v_rate numeric;v_pay numeric;v_id bigint;v_reason text;v_before jsonb;v_after jsonb;
begin
 select * into a from paycheckrb.employees where id=p_actor and active;
 if not found then raise exception 'Usuário sem acesso';end if;
 if p_action='sites' then
  return pg_catalog.jsonb_build_object('sites',coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) order by x.name) from (select id,name,address,latitude,longitude,radius_m,active from paycheckrb.sites where active or a.is_admin) x),'[]'::jsonb));
 elsif p_action='site_save' then
  if not a.is_admin then raise exception 'Acesso negado';end if;
  if pg_catalog.length(pg_catalog.btrim(p_payload->>'name'))<2 or pg_catalog.length(pg_catalog.btrim(p_payload->>'address'))<5 then raise exception 'Nome e endereço obrigatórios';end if;
  v_lat=(p_payload->>'latitude')::double precision;v_lng=(p_payload->>'longitude')::double precision;
  if v_lat not between -90 and 90 or v_lng not between -180 and 180 then raise exception 'Coordenadas inválidas';end if;
  if p_payload->>'id' is null then
   insert into paycheckrb.sites(name,address,latitude,longitude,radius_m) values(pg_catalog.btrim(p_payload->>'name'),pg_catalog.btrim(p_payload->>'address'),v_lat,v_lng,coalesce((p_payload->>'radius_m')::int,100)) returning id into v_id;
  else
   update paycheckrb.sites set name=pg_catalog.btrim(p_payload->>'name'),address=pg_catalog.btrim(p_payload->>'address'),latitude=v_lat,longitude=v_lng,radius_m=(p_payload->>'radius_m')::int,active=(p_payload->>'active')::boolean where id=(p_payload->>'id')::bigint returning id into v_id;
   if not found then raise exception 'Obra não encontrada';end if;
  end if;
  return pg_catalog.jsonb_build_object('id',v_id);
 elsif p_action='arrive' then
  v_lat=(p_payload->>'latitude')::double precision;v_lng=(p_payload->>'longitude')::double precision;v_acc=(p_payload->>'accuracy')::double precision;
  if v_lat not between -90 and 90 or v_lng not between -180 and 180 or v_acc is null or v_acc<0 or v_acc>100 then raise exception 'Localização imprecisa. Ative GPS de alta precisão e tente novamente';end if;
  if exists(select 1 from paycheckrb.time_entries where employee_id=p_actor and status='OPEN') then raise exception 'Finalize o registro aberto antes de começar outro';end if;
  select q.id,q.distance_m into v_site,v_dist from (
   select id,radius_m, 6371000*2*pg_catalog.asin(pg_catalog.sqrt(pg_catalog.power(pg_catalog.sin(pg_catalog.radians(latitude-v_lat)/2),2)+pg_catalog.cos(pg_catalog.radians(v_lat))*pg_catalog.cos(pg_catalog.radians(latitude))*pg_catalog.power(pg_catalog.sin(pg_catalog.radians(longitude-v_lng)/2),2))) as distance_m from paycheckrb.sites where active
  ) q where q.distance_m<=q.radius_m order by q.distance_m limit 1;
  if v_site is null then raise exception 'Nenhuma obra cadastrada foi encontrada dentro da área permitida';end if;
  select * into e from paycheckrb.employees where id=p_actor;
  select hourly_rate into v_rate from paycheckrb.roles where id=e.role_id;
  if e.pay_type='hourly' and v_rate is null then raise exception 'Funcionário sem classificação de pagamento';end if;
  insert into paycheckrb.time_entries(employee_id,site_id,work_date,check_in,hourly_rate,status,note,arrival_lat,arrival_lng,arrival_accuracy_m,arrival_distance_m,pay_type,daily_rate)
  values(p_actor,v_site,(pg_catalog.now() at time zone 'America/Toronto')::date,pg_catalog.now(),coalesce(v_rate,0),'OPEN',pg_catalog.left(coalesce(p_payload->>'note',''),500),v_lat,v_lng,v_acc,v_dist,e.pay_type,e.daily_rate) returning id into v_id;
  return pg_catalog.jsonb_build_object('id',v_id,'site_id',v_site,'distance_m',pg_catalog.round(v_dist::numeric,1));
 elsif p_action='checkout' then
  select * into t from paycheckrb.time_entries where employee_id=p_actor and status='OPEN' for update;
  if not found then raise exception 'Nenhum registro aberto';end if;
  v_hours=pg_catalog.round((extract(epoch from (pg_catalog.now()-t.check_in))/3600)::numeric,2);
  update paycheckrb.time_entries set check_out=pg_catalog.now(),hours_worked=v_hours,total_pay=case when coalesce(t.pay_type,'hourly')='hourly' then pg_catalog.round(v_hours*t.hourly_rate,2) else 0 end,status='CLOSED',updated_at=pg_catalog.now() where id=t.id;
  return pg_catalog.jsonb_build_object('hours',v_hours,'id',t.id);
 elsif p_action='entries' then
  return pg_catalog.jsonb_build_object('entries',coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) order by x.check_in desc) from (
   select entry.id,entry.employee_id,employee.name as employee_name,entry.site_id,site.name as site_name,entry.work_date,entry.check_in,entry.check_out,entry.hours_worked,entry.hourly_rate,entry.total_pay,entry.status,entry.note,entry.pay_type,entry.daily_rate,entry.arrival_accuracy_m,entry.arrival_distance_m
   from paycheckrb.time_entries entry join paycheckrb.employees employee on employee.id=entry.employee_id left join paycheckrb.sites site on site.id=entry.site_id
   where a.is_admin or entry.employee_id=p_actor order by entry.check_in desc limit 250
  ) x),'[]'::jsonb));
 elsif p_action='employee_pay' then
  if not a.is_admin then raise exception 'Acesso negado';end if;
  update paycheckrb.employees set pay_type=p_payload->>'pay_type',daily_rate=(p_payload->>'daily_rate')::numeric where id=(p_payload->>'id')::uuid and (p_payload->>'pay_type') in ('hourly','daily') and (p_payload->>'daily_rate')::numeric between 0 and 100000;
  if not found then raise exception 'Funcionário ou valores inválidos';end if;
  return '{"ok":true}'::jsonb;
 elsif p_action='adjust' then
  if not a.is_admin then raise exception 'Acesso negado';end if;
  v_reason=pg_catalog.btrim(p_payload->>'reason');
  if pg_catalog.length(v_reason)<5 then raise exception 'Informe o motivo da correção';end if;
  select * into t from paycheckrb.time_entries where id=(p_payload->>'id')::bigint and status='CLOSED' for update;
  if not found then raise exception 'Registro fechado não encontrado';end if;
  v_before=pg_catalog.to_jsonb(t);
  v_hours=(p_payload->>'hours_worked')::numeric;
  if v_hours<0 or v_hours>24 then raise exception 'Horas inválidas';end if;
  update paycheckrb.time_entries set hours_worked=v_hours,total_pay=case when coalesce(pay_type,'hourly')='hourly' then pg_catalog.round(v_hours*hourly_rate,2) else 0 end,updated_at=pg_catalog.now() where id=t.id;
  select pg_catalog.to_jsonb(x) into v_after from paycheckrb.time_entries x where id=t.id;
  insert into paycheckrb.time_entry_audit(entry_id,admin_id,old_value,new_value,reason) values(t.id,p_actor,v_before,v_after,v_reason);
  return '{"ok":true}'::jsonb;
 else raise exception 'Ação desconhecida';end if;
end $function$;

create function public.paycheckrb_manage_employee(p_actor uuid, p_action text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target uuid := (p_payload->>'id')::uuid;
  current_employee paycheckrb.employees%rowtype;
  new_name text := btrim(p_payload->>'name');
  new_hourly numeric := (p_payload->>'hourly_rate_override')::numeric;
  new_daily numeric := (p_payload->>'daily_rate')::numeric;
  new_type text := p_payload->>'pay_type';
  new_active boolean := (p_payload->>'active')::boolean;
  new_admin boolean := (p_payload->>'is_admin')::boolean;
begin
  if p_action = 'list' then
    if not exists(select 1 from paycheckrb.employees where id = p_actor and active and is_admin) then
      raise exception 'forbidden';
    end if;
    return public.paycheckrb_admin_data('list', '{}') || jsonb_build_object(
      'rates', coalesce((select jsonb_object_agg(id, hourly_rate_override)
        from paycheckrb.employees where hourly_rate_override is not null), '{}')
    );
  end if;
  -- Serialize administrator changes, including checks on the administrator performing them.
  perform pg_catalog.pg_advisory_xact_lock(752821430);
  if not exists(select 1 from paycheckrb.employees where id = p_actor and active and is_admin) then
    raise exception 'forbidden';
  end if;
  if p_action = 'status' then
    if target = p_actor or new_active is null then raise exception 'invalid_employee'; end if;
    update paycheckrb.employees set active = new_active where id = target;
    if not found then raise exception 'invalid_employee'; end if;
    return '{"ok":true}';
  end if;
  if p_action not in ('employee_create', 'employee_update') or
    new_name is null or length(new_name) not between 2 and 120 or
    new_type is null or new_type not in ('hourly','daily') or
    new_daily is null or new_daily not between 0 and 100000 or scale(new_daily) > 2 or
    (new_hourly is not null and (new_hourly not between 0 and 10000 or scale(new_hourly) > 2)) or
    new_admin is null then
    raise exception 'invalid_employee';
  end if;
  if p_action = 'employee_create' then
    perform public.paycheckrb_admin_data(p_action, p_payload);
  else
    select * into current_employee from paycheckrb.employees where id = target for update;
    if not found or (target = p_actor and not new_admin) then raise exception 'invalid_employee'; end if;
    perform public.paycheckrb_admin_data(p_action, p_payload || jsonb_build_object('active', current_employee.active));
  end if;
  update paycheckrb.employees
  set name = new_name, hourly_rate_override = new_hourly, daily_rate = new_daily, pay_type = new_type
  where id = target;
  return '{"ok":true}';
end;
$$;

create function public.paycheckrb_payroll_record(p_actor uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  entry_id uuid := (p_payload->>'id')::uuid;
  v_employee uuid := (p_payload->>'employee_id')::uuid;
  v_site bigint := (p_payload->>'site_id')::bigint;
  work_date date := (p_payload->>'work_date')::date;
  pay_type text := p_payload->>'pay_type';
  quantity numeric := (p_payload->>'quantity')::numeric;
  rate numeric := (p_payload->>'rate')::numeric;
  notes text := coalesce(p_payload->>'notes', '');
  saved paycheckrb.payroll_entries%rowtype;
begin
  perform 1 from paycheckrb.employees where id = p_actor and active and is_admin for share;
  if not found then raise exception 'forbidden'; end if;

  select * into saved from paycheckrb.payroll_entries where id = entry_id;
  if not found then
    perform 1 from paycheckrb.employees where id = v_employee and active for share;
    if not found then raise exception 'employee_unavailable'; end if;
    perform 1 from paycheckrb.sites where id = v_site and active for share;
    if not found then raise exception 'site_unavailable'; end if;

    insert into paycheckrb.payroll_entries(id, employee_id, site_id, created_by, work_date, pay_type, quantity, rate, notes)
    values(entry_id, v_employee, v_site, p_actor, work_date, pay_type, quantity, rate, notes)
    on conflict (id) do nothing;
    select * into saved from paycheckrb.payroll_entries where id = entry_id;
  end if;
  if (saved.created_by, saved.employee_id, saved.site_id, saved.work_date, saved.pay_type, saved.quantity, saved.rate, saved.notes)
    is distinct from (p_actor, v_employee, v_site, work_date, pay_type, quantity, rate, notes) then
    raise exception 'entry_conflict';
  end if;
  return jsonb_build_object('id', saved.id, 'total', saved.total);
end;
$$;

create function public.paycheckrb_payroll_history(p_actor uuid, p_start date, p_end date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from paycheckrb.employees where id = p_actor and active and is_admin) then
    raise exception 'forbidden';
  end if;
  return (
    with clock as (
      select t.*, coalesce(t.pay_type, 'hourly') as method,
        sum(t.hours_worked) over by_day as day_hours,
        max(t.daily_rate) over by_day as day_rate,
        sum(coalesce(t.hours_worked, 0)) over (
          partition by t.employee_id, t.work_date, t.pay_type order by t.id
        ) as cumulative_hours
      from paycheckrb.time_entries t where t.status = 'CLOSED'
        and (p_start is null or t.work_date >= p_start) and (p_end is null or t.work_date <= p_end)
      window by_day as (partition by t.employee_id, t.work_date, t.pay_type)
    ), transactions as (
      select 'clock-' || id as id, employee_id, site_id::text, work_date, method as pay_type,
        coalesce(hours_worked, 0) as hours,
        case when method = 'daily' and day_hours > 0
          then (case when day_hours < 5 then 0.5 else 1 end) * coalesce(hours_worked, 0) / day_hours
          else 0 end as days,
        case when method = 'daily' then 1 else 0 end as daily_entries,
        case when method = 'daily' then day_rate else hourly_rate end as rate,
        case when method = 'hourly' then coalesce(total_pay, 0)
          when day_hours > 0 then
            round(coalesce(day_rate, 0) * (case when day_hours < 5 then 0.5 else 1 end) * cumulative_hours / day_hours, 2)
            - round(coalesce(day_rate, 0) * (case when day_hours < 5 then 0.5 else 1 end) * (cumulative_hours - coalesce(hours_worked, 0)) / day_hours, 2)
          else 0 end as total,
        note as notes, 'clock' as source
      from clock
      union all
      select id::text, employee_id, site_id::text, work_date, pay_type,
        case when pay_type = 'hourly' then quantity else 0 end,
        case when pay_type = 'daily' then quantity else 0 end,
        case when pay_type = 'daily' then 1 else 0 end,
        rate, total, notes, 'manual'
      from paycheckrb.payroll_entries
      where (p_start is null or work_date >= p_start) and (p_end is null or work_date <= p_end)
    )
    select jsonb_build_object(
      'entries', coalesce((select jsonb_agg(to_jsonb(t) order by work_date desc, id) from transactions t), '[]'),
      'open_count', (select count(*) from paycheckrb.time_entries where status = 'OPEN'
        and (p_start is null or work_date >= p_start) and (p_end is null or work_date <= p_end))
    )
  );
end;
$$;

revoke execute on function paycheckrb.apply_clock_hourly_rate() from public, anon, authenticated;
revoke execute on function public.paycheckrb_manage_employee(uuid,text,jsonb),
  public.paycheckrb_payroll_record(uuid,jsonb), public.paycheckrb_payroll_history(uuid,date,date)
  from public, anon, authenticated;
grant execute on function public.paycheckrb_manage_employee(uuid,text,jsonb),
  public.paycheckrb_payroll_record(uuid,jsonb), public.paycheckrb_payroll_history(uuid,date,date) to service_role;

commit;
