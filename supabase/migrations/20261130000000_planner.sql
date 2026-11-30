-- Planner: tarefas pessoais (título, prioridade, categoria, data, descrição e até 3 fotos).
-- Mesmo modelo de segurança das tabelas do financeiro (ver init e hardening).

create table public.planner_categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 40),
  ordem integer not null default 0 check (ordem between 0 and 10000),
  created_at timestamptz not null default now(),
  unique (user_id, nome)
);

create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 120),
  descricao text not null default '' check (length(descricao) <= 2000),
  prioridade text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
  categoria_id uuid references public.planner_categorias (id) on delete set null,
  data date check (data between date '2000-01-01' and date '2100-12-31'),
  concluida boolean not null default false,
  concluida_em timestamptz,                         -- preenchido pelo banco
  fotos text[] not null default '{}' check (cardinality(fotos) <= 3), -- caminhos no bucket planner-fotos
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tarefas_user_idx on public.tarefas (user_id, concluida, data);

create trigger tarefas_touch before update on public.tarefas
  for each row execute function public.touch_updated_at();

-- Data de conclusão vem do banco: marca ao concluir, limpa ao reabrir.
create function public.tarefas_concluida_em() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.concluida is distinct from old.concluida then
    new.concluida_em := case when new.concluida then now() end;
  end if;
  return new;
end;
$$;

create trigger tarefas_concluida before insert or update on public.tarefas
  for each row execute function public.tarefas_concluida_em();

-- API: só usuários logados e só as colunas do app.
revoke all on public.planner_categorias, public.tarefas from anon, authenticated;
grant select, delete on public.planner_categorias, public.tarefas to authenticated;
grant insert (nome, ordem), update (nome, ordem) on public.planner_categorias to authenticated;
grant insert (titulo, descricao, prioridade, categoria_id, data, concluida, fotos),
      update (titulo, descricao, prioridade, categoria_id, data, concluida, fotos)
  on public.tarefas to authenticated;

alter table public.planner_categorias enable row level security;
alter table public.tarefas enable row level security;

create policy "planner_categorias do dono" on public.planner_categorias
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "tarefas do dono" on public.tarefas
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (categoria_id is null or exists (
      select 1 from public.planner_categorias c
      where c.id = categoria_id and c.user_id = (select auth.uid())
    ))
    -- fotos só da própria pasta
    and not exists (
      select 1 from unnest(fotos) as p
      where p not like (select auth.uid())::text || '/%'
    )
  );

-- Limite de registros por usuário: inclui as tabelas novas.
create or replace function public.limitar_registros() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  total integer;
  limite integer;
begin
  if tg_table_name = 'categorias' then
    limite := 200;
    select count(*) into total from public.categorias where user_id = new.user_id;
  elsif tg_table_name = 'planner_categorias' then
    limite := 200;
    select count(*) into total from public.planner_categorias where user_id = new.user_id;
  elsif tg_table_name = 'tarefas' then
    limite := 20000;
    select count(*) into total from public.tarefas where user_id = new.user_id;
  else
    limite := 100000;
    select count(*) into total from public.lancamentos where user_id = new.user_id;
  end if;
  if total >= limite then
    raise exception 'Limite de % registros atingido.', limite using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger planner_categorias_limite before insert on public.planner_categorias
  for each row execute function public.limitar_registros();
create trigger tarefas_limite before insert on public.tarefas
  for each row execute function public.limitar_registros();

-- Categorias padrão do Planner: para usuários novos e para os que já existem.
create function public.seed_planner_categorias() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.planner_categorias (user_id, nome, ordem)
  select new.id, nome, ordem
  from unnest(array['Casa', 'Compras', 'Saúde', 'Pets', 'Contas', 'Trabalho']) with ordinality as t(nome, ordem);
  return new;
end;
$$;

create trigger on_auth_user_created_planner after insert on auth.users
  for each row execute function public.seed_planner_categorias();

insert into public.planner_categorias (user_id, nome, ordem)
select u.id, t.nome, t.ordem
from auth.users u
cross join unnest(array['Casa', 'Compras', 'Saúde', 'Pets', 'Contas', 'Trabalho']) with ordinality as t(nome, ordem)
on conflict (user_id, nome) do nothing;

revoke execute on function public.seed_planner_categorias(), public.tarefas_concluida_em(), public.limitar_registros()
  from public, anon, authenticated;

-- Fotos: bucket privado, cada usuário só na pasta "<user_id>/...".
-- (Se o Storage estiver desligado no ambiente local, o bloco é pulado.)
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Storage indisponível: bucket planner-fotos não criado.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('planner-fotos', 'planner-fotos', false, 5242880,
          array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
  on conflict (id) do nothing;

  create policy "planner-fotos ler do dono" on storage.objects
    for select to authenticated
    using (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  create policy "planner-fotos enviar do dono" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  create policy "planner-fotos apagar do dono" on storage.objects
    for delete to authenticated
    using (bucket_id = 'planner-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
end;
$$;
