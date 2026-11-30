-- Módulos por usuário (Financeiro, Planner...) e painel admin.
-- O admin liga/desliga cada módulo de cada usuário; o banco recusa os dados de um módulo desligado.
-- Sem registro em acesso_modulos vale o padrão: Financeiro liberado, os outros não.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.acesso_modulos (
  user_id uuid not null references auth.users (id) on delete cascade,
  modulo text not null check (modulo in ('financeiro', 'planner')),
  liberado boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, modulo)
);

-- As duas tabelas ficam fora da API: só as funções abaixo leem e gravam.
alter table public.admins enable row level security;
alter table public.acesso_modulos enable row level security;
revoke all on public.admins, public.acesso_modulos from public, anon, authenticated;

create function public.sou_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

/** Padrão quando não há registro: só o Financeiro. */
create function public.modulo_padrao(m text) returns boolean
language sql immutable set search_path = '' as $$
  select m = 'financeiro';
$$;

create function public.tem_modulo(m text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sou_admin() or coalesce(
    (select a.liberado from public.acesso_modulos a where a.user_id = (select auth.uid()) and a.modulo = m),
    public.modulo_padrao(m)
  );
$$;

/** O que o app precisa saber ao abrir: módulos liberados para mim e se sou admin. */
create function public.meus_modulos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.sou_admin(),
    'financeiro', public.tem_modulo('financeiro'),
    'planner', public.tem_modulo('planner')
  );
$$;

create function public.admin_listar_usuarios()
returns table (user_id uuid, email text, admin boolean, financeiro boolean, planner boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sou_admin() then
    raise exception 'Apenas o admin pode ver os usuários.' using errcode = '42501';
  end if;
  return query
  select u.id, u.email::text,
         (ad.user_id is not null),
         (ad.user_id is not null) or coalesce(f.liberado, public.modulo_padrao('financeiro')),
         (ad.user_id is not null) or coalesce(p.liberado, public.modulo_padrao('planner'))
  from auth.users u
  left join public.admins ad on ad.user_id = u.id
  left join public.acesso_modulos f on f.user_id = u.id and f.modulo = 'financeiro'
  left join public.acesso_modulos p on p.user_id = u.id and p.modulo = 'planner'
  order by u.email;
end;
$$;

create function public.admin_definir_modulo(alvo uuid, m text, valor boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_admin() then
    raise exception 'Apenas o admin pode mudar os módulos.' using errcode = '42501';
  end if;
  if exists (select 1 from public.admins where user_id = alvo) then
    raise exception 'O admin sempre tem todos os módulos.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = alvo) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0001';
  end if;
  insert into public.acesso_modulos (user_id, modulo, liberado)
  values (alvo, m, valor)
  on conflict (user_id, modulo) do update set liberado = excluded.liberado, updated_at = now();
end;
$$;

revoke execute on function public.sou_admin(), public.modulo_padrao(text), public.tem_modulo(text),
  public.meus_modulos(), public.admin_listar_usuarios(), public.admin_definir_modulo(uuid, text, boolean)
  from public, anon;
grant execute on function public.sou_admin(), public.tem_modulo(text), public.meus_modulos(),
  public.admin_listar_usuarios(), public.admin_definir_modulo(uuid, text, boolean)
  to authenticated;

-- RLS: os dados de cada módulo só com o módulo liberado.
alter policy "categorias do dono" on public.categorias
  using (user_id = (select auth.uid()) and (select public.tem_modulo('financeiro')))
  with check (user_id = (select auth.uid()) and (select public.tem_modulo('financeiro')));

alter policy "lancamentos do dono" on public.lancamentos
  using (user_id = (select auth.uid()) and (select public.tem_modulo('financeiro')))
  with check (
    user_id = (select auth.uid())
    and (select public.tem_modulo('financeiro'))
    and (categoria_id is null or exists (
      select 1 from public.categorias c
      where c.id = categoria_id and c.user_id = (select auth.uid())
    ))
  );

alter policy "preferencias do dono" on public.preferencias
  using (user_id = (select auth.uid()) and (select public.tem_modulo('financeiro')))
  with check (user_id = (select auth.uid()) and (select public.tem_modulo('financeiro')));

alter policy "planner_categorias do dono" on public.planner_categorias
  using (user_id = (select auth.uid()) and (select public.tem_modulo('planner')))
  with check (user_id = (select auth.uid()) and (select public.tem_modulo('planner')));

alter policy "tarefas do dono" on public.tarefas
  using (user_id = (select auth.uid()) and (select public.tem_modulo('planner')))
  with check (
    user_id = (select auth.uid())
    and (select public.tem_modulo('planner'))
    and (categoria_id is null or exists (
      select 1 from public.planner_categorias c
      where c.id = categoria_id and c.user_id = (select auth.uid())
    ))
    and not exists (
      select 1 from unnest(fotos) as p
      where p not like (select auth.uid())::text || '/%'
    )
  );

-- Fotos do Planner (se o Storage existir neste ambiente).
do $$
begin
  if to_regclass('storage.objects') is null
     or not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'planner-fotos ler do dono') then
    return;
  end if;
  alter policy "planner-fotos ler do dono" on storage.objects
    using (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text
           and (select public.tem_modulo('planner')));
  alter policy "planner-fotos enviar do dono" on storage.objects
    with check (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text
                and (select public.tem_modulo('planner')));
  alter policy "planner-fotos apagar do dono" on storage.objects
    using (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text
           and (select public.tem_modulo('planner')));
end;
$$;
