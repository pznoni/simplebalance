# Painel admin: módulos por usuário

## Por quê

O app vai crescer além do Financeiro (próximo: Planner/To do). O dono do app quer escolher, usuário por
usuário, quais módulos cada pessoa pode ver e usar. Não tem relação com pagamento; é só liberar ou bloquear.
Precisa ser simples.

## Objetivos

- Tela "Admin", visível só para o admin, que lista os usuários (e-mail) com uma chave liga/desliga por módulo.
- Módulo desligado some da navegação **e** o banco recusa ler ou gravar os dados dele (bloqueio real).
- Conta nova já entra com o Financeiro ligado e os outros módulos desligados.

## Fora do escopo

- Planos, cobrança, convites e papéis além de "admin" e "usuário".
- Liberar telas internas de um módulo (Estatísticas, por exemplo). O controle é por módulo inteiro.
- Painel em site separado.

## Abordagens consideradas

1. **Painel dentro do app** (escolhida): tela `#/admin` aberta pela engrenagem, regras no Supabase.
   Funciona no celular, sem outro site para publicar.
2. Site de admin separado: mesma lógica por dentro, mas é mais um deploy e mais um login, sem ganho.
3. Sem painel, editando no Supabase Studio: rápido de fazer, ruim de usar no dia a dia.

## Design

### Banco: migração `supabase/migrations/20261130100000_modulos.sql`

- `public.admins (user_id pk)`: quem é admin. Fica fora da API (sem grants). O primeiro admin é
  incluído à mão por SQL (local e, com aprovação, na nuvem).
- `public.acesso_modulos (user_id, modulo, liberado, updated_at)`, com pk `(user_id, modulo)` e
  `modulo in ('financeiro','planner')`. Fora da API direta; a escrita acontece só pelas funções abaixo.
- Funções `security definer` com `search_path = ''`:
  - `sou_admin() → boolean`
  - `tem_modulo(m text) → boolean`: admin sempre tem tudo. Sem registro na tabela, vale o padrão
    (financeiro = sim, outros = não). Com registro, vale o `liberado`.
  - `meus_modulos() → table(modulo, liberado)` + `admin boolean` (RPC do app).
  - `admin_listar_usuarios() → table(user_id, email, modulos jsonb)`: só admin, senão erro.
  - `admin_definir_modulo(user_id, modulo, liberado)`: só admin. Não deixa o admin bloquear a si mesmo.
- RLS: as policies de `categorias`, `lancamentos` e `preferencias` ganham `and public.tem_modulo('financeiro')`.
- O Planner (agente 2, migração `20261130000000_planner.sql`) entra nas policies de `tarefas`,
  `planner_categorias` e do bucket `planner-fotos` com `tem_modulo('planner')`, nesta mesma migração
  (a dele já está commitada).
- Módulo novo no futuro = migração que amplia o `check` + chave na tela.

### Front

- `src/lib/modulos.ts` (novo): `carregarModulos()` (RPC `meus_modulos`) e o hook
  `useModulos() → { financeiro, planner, admin, carregado }`. O agente 2 usa esse hook na Ilha para
  esconder o módulo bloqueado e redirecionar a rota. A regra de resolução é uma função pura, com teste.
- `src/screens/Admin.tsx` (novo): lista de usuários por e-mail, uma chave por módulo, salva no toque
  com atualização otimista e desfaz se o banco recusar (mesmo padrão do `toggle` de hoje).
  O admin aparece marcado como "você", com as chaves travadas.
- `src/App.tsx`: só a rota `#/admin` no `parseHash` e a renderização da tela (trecho pequeno,
  combinado com o agente 2, que também mexe nesse arquivo).
- `src/screens/Ajustes.tsx`: linha "Admin" que aparece só para o admin (trecho pequeno, combinado).
- Usuário sem nenhum módulo liberado: tela simples "Nenhum módulo liberado para esta conta" com o
  botão de sair.
- Os tipos (`database.types.ts`) são regenerados depois da migração.

## Decisões minhas (ajustáveis)

- O admin fica marcado no banco, não no código, e só a conta do dono é admin.
- Conta nova: Financeiro ligado, o resto desligado (padrão aplicado quando não há registro, sem gatilho).
- O admin sempre vê todos os módulos.

## Para quem implementar

- O visual da tela Admin segue o estilo do Ajustes (`BackHeader`, listas, chaves).
- Erros do banco passam pelo `traduz` de `api.ts`.
