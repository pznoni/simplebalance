// Acesso ao Supabase. A RLS garante que cada usuário só lê e grava o que é seu.
import { supabase } from './supabase';
import { addMonths, dateInMonth, monthRange } from './dates';
import type { Categoria, Lancamento, NovaTarefa, NovoLancamento, PlannerCategoria, Tarefa } from './types';

const LANC_COLS = 'id, tipo, valor, valor_real, descricao, data, categoria_id, pagamento, resolvido, created_at';
const CAT_COLS = 'id, nome, ordem';

export function traduz(msg: string): string {
  if (/duplicate key|unique/i.test(msg)) return 'Já existe uma categoria com esse nome.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Sem conexão. Tente de novo.';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(msg)) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (/Password should|weak.?password|password.*(characters|length)/i.test(msg)) return 'Senha fraca: use pelo menos 10 caracteres, com letras e números.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/JWT|session/i.test(msg)) return 'Sua sessão expirou. Entre de novo.';
  if (/^Limite de \d+ registros atingido\.$/.test(msg)) return msg;
  // Não mostra detalhes internos do banco na tela; ficam só no console.
  console.error(msg);
  return 'Algo deu errado. Tente de novo.';
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(traduz(error.message));
}

export async function listarMes(ym: string): Promise<Lancamento[]> {
  const { from, to } = monthRange(ym);
  const { data, error } = await supabase
    .from('lancamentos')
    .select(LANC_COLS)
    .gte('data', from)
    .lte('data', to)
    .order('data', { ascending: false })
    .order('created_at', { ascending: false });
  fail(error);
  return (data ?? []) as Lancamento[];
}

const PAGINA = 1000; // limite de linhas por consulta da API (max_rows)

/** Lançamentos de `de` a `ate` (AAAA-MM, inclusive), em páginas para não cortar em 1000. */
export async function listarPeriodo(de: string, ate: string): Promise<Lancamento[]> {
  const from = monthRange(de).from;
  const to = monthRange(ate).to;
  const todos: Lancamento[] = [];
  for (let inicio = 0; ; inicio += PAGINA) {
    const { data, error } = await supabase
      .from('lancamentos')
      .select(LANC_COLS)
      .gte('data', from)
      .lte('data', to)
      .order('data')
      .order('id')
      .range(inicio, inicio + PAGINA - 1);
    fail(error);
    todos.push(...((data ?? []) as Lancamento[]));
    if (!data || data.length < PAGINA) return todos;
  }
}

export async function salvarLancamento(l: NovoLancamento, id?: string): Promise<void> {
  const { error } = id
    ? await supabase.from('lancamentos').update(l).eq('id', id)
    : await supabase.from('lancamentos').insert(l);
  fail(error);
}

export async function marcarResolvido(id: string, resolvido: boolean): Promise<void> {
  const { error } = await supabase.from('lancamentos').update({ resolvido }).eq('id', id);
  fail(error);
}

export async function excluirLancamento(id: string): Promise<void> {
  const { error } = await supabase.from('lancamentos').delete().eq('id', id);
  fail(error);
}

/** Copia os fixos do mês anterior para `ym`, pendentes, no mesmo dia do mês. */
export async function copiarFixosDoMesAnterior(ym: string): Promise<number> {
  const anteriores = (await listarMes(addMonths(ym, -1))).filter((l) => l.tipo === 'fixo');
  if (!anteriores.length) return 0;
  const novos: NovoLancamento[] = anteriores.map((l) => ({
    tipo: 'fixo',
    valor: l.valor,
    valor_real: null,
    descricao: l.descricao,
    // Mesma posição no ciclo, um mês depois (com fechamento 20, 25/out vira 25/nov).
    data: dateInMonth(addMonths(l.data.slice(0, 7), 1), Number(l.data.slice(8, 10))),
    categoria_id: l.categoria_id,
    pagamento: l.pagamento,
    resolvido: false,
  }));
  const { error } = await supabase.from('lancamentos').insert(novos);
  fail(error);
  return novos.length;
}

export async function listarCategorias(): Promise<Categoria[]> {
  const { data, error } = await supabase.from('categorias').select(CAT_COLS).order('ordem').order('nome');
  fail(error);
  return (data ?? []) as Categoria[];
}

export async function criarCategoria(nome: string, ordem: number): Promise<Categoria> {
  const { data, error } = await supabase
    .from('categorias')
    .insert({ nome: nome.trim(), ordem })
    .select(CAT_COLS)
    .single();
  fail(error);
  return data as Categoria;
}

export async function renomearCategoria(id: string, nome: string): Promise<void> {
  const { error } = await supabase.from('categorias').update({ nome: nome.trim() }).eq('id', id);
  fail(error);
}

/** Lançamentos que usavam a categoria ficam "Sem categoria" (on delete set null). */
export async function excluirCategoria(id: string): Promise<void> {
  const { error } = await supabase.from('categorias').delete().eq('id', id);
  fail(error);
}

/** Backup completo em JSON (categorias, lançamentos e tarefas do Planner; fotos não entram). */
export async function exportarBackup(): Promise<string> {
  const [cats, lancs, pcats, tarefas] = await Promise.all([
    supabase.from('categorias').select(CAT_COLS).order('ordem'),
    supabase.from('lancamentos').select(LANC_COLS).order('data'),
    supabase.from('planner_categorias').select(CAT_COLS).order('ordem'),
    supabase.from('tarefas').select(TAREFA_COLS).order('created_at'),
  ]);
  fail(cats.error);
  fail(lancs.error);
  fail(pcats.error);
  fail(tarefas.error);
  return JSON.stringify(
    {
      app: 'simplebalance',
      exportedAt: new Date().toISOString(),
      categorias: cats.data,
      lancamentos: lancs.data,
      planner_categorias: pcats.data,
      tarefas: tarefas.data,
    },
    null,
    2,
  );
}

// ---------- Planner ----------

const TAREFA_COLS = 'id, titulo, descricao, prioridade, categoria_id, data, concluida, concluida_em, fotos, created_at';
const FOTOS = 'planner-fotos';

/** Pendentes e as concluídas dos últimos 30 dias (as antigas não precisam vir toda vez). */
export async function listarTarefas(): Promise<Tarefa[]> {
  const desde = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data, error } = await supabase
    .from('tarefas')
    .select(TAREFA_COLS)
    .or(`concluida.eq.false,concluida_em.gte.${desde}`)
    .order('created_at')
    .limit(PAGINA);
  fail(error);
  return (data ?? []) as Tarefa[];
}

export async function salvarTarefa(t: NovaTarefa, id?: string): Promise<Tarefa> {
  const q = id ? supabase.from('tarefas').update(t).eq('id', id) : supabase.from('tarefas').insert(t);
  const { data, error } = await q.select(TAREFA_COLS).single();
  fail(error);
  return data as Tarefa;
}

export async function concluirTarefa(id: string, concluida: boolean): Promise<Tarefa> {
  const { data, error } = await supabase.from('tarefas').update({ concluida }).eq('id', id).select(TAREFA_COLS).single();
  fail(error);
  return data as Tarefa;
}

export async function excluirTarefa(t: Pick<Tarefa, 'id' | 'fotos'>): Promise<void> {
  const { error } = await supabase.from('tarefas').delete().eq('id', t.id);
  fail(error);
  await removerFotos(t.fotos);
}

export async function listarPlannerCategorias(): Promise<PlannerCategoria[]> {
  const { data, error } = await supabase.from('planner_categorias').select(CAT_COLS).order('ordem').order('nome');
  fail(error);
  return (data ?? []) as PlannerCategoria[];
}

export async function criarPlannerCategoria(nome: string, ordem: number): Promise<PlannerCategoria> {
  const { data, error } = await supabase
    .from('planner_categorias')
    .insert({ nome: nome.trim(), ordem })
    .select(CAT_COLS)
    .single();
  fail(error);
  return data as PlannerCategoria;
}

export async function renomearPlannerCategoria(id: string, nome: string): Promise<void> {
  const { error } = await supabase.from('planner_categorias').update({ nome: nome.trim() }).eq('id', id);
  fail(error);
}

export async function excluirPlannerCategoria(id: string): Promise<void> {
  const { error } = await supabase.from('planner_categorias').delete().eq('id', id);
  fail(error);
}

/** Reduz a foto para no máximo `max` px no lado maior, em JPEG. Se o navegador não decodificar, envia a original. */
async function reduzirFoto(file: File, max = 1600): Promise<Blob> {
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * k);
    canvas.height = Math.round(img.height * k);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Envia uma foto para a pasta do usuário e devolve o caminho no bucket. */
export async function enviarFoto(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sua sessão expirou. Entre de novo.');
  const blob = await reduzirFoto(file);
  if (blob.size > 5 * 1024 * 1024) throw new Error('Foto grande demais (máximo 5 MB).');
  const ext = blob.type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() ?? 'jpg').toLowerCase().slice(0, 5);
  const path = `${u.user.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(FOTOS).upload(path, blob, { contentType: blob.type || file.type, upsert: false });
  fail(error);
  return path;
}

export async function removerFotos(paths: readonly string[]): Promise<void> {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(FOTOS).remove([...paths]);
  if (error) console.error(error.message); // a tarefa já foi salva; arquivo órfão não quebra nada
  paths.forEach((p) => urlCache.delete(p));
}

const urlCache = new Map<string, { url: string; ate: number }>();

/** Links temporários (1 h) para mostrar as fotos, com cache em memória. */
export async function urlsFotos(paths: readonly string[]): Promise<Record<string, string>> {
  const agora = Date.now();
  const out: Record<string, string> = {};
  const faltam = paths.filter((p) => {
    const c = urlCache.get(p);
    if (c && c.ate > agora) out[p] = c.url;
    return !out[p];
  });
  if (faltam.length) {
    const { data, error } = await supabase.storage.from(FOTOS).createSignedUrls(faltam, 3600);
    fail(error);
    for (const d of data ?? []) {
      if (d.path && d.signedUrl) {
        out[d.path] = d.signedUrl;
        urlCache.set(d.path, { url: d.signedUrl, ate: agora + 50 * 60000 });
      }
    }
  }
  return out;
}
