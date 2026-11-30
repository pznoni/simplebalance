// Regras do Planner: agrupar, ordenar e rotular tarefas. Funções puras (testes em planner.test.ts).
import { diffDays, todayISO } from './dates';
import type { Prioridade, Tarefa } from './types';

const PESO: Record<Prioridade, number> = { alta: 0, media: 1, baixa: 2 };
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

type T = Pick<Tarefa, 'prioridade' | 'data' | 'concluida' | 'concluida_em' | 'created_at'>;

/** Pendente com data antes de hoje. */
export function atrasada(t: T, hoje = todayISO()): boolean {
  return !t.concluida && t.data != null && t.data < hoje;
}

/** Entra em "Hoje": pendente com data de hoje ou atrasada. */
export function paraHoje(t: T, hoje = todayISO()): boolean {
  return !t.concluida && t.data != null && t.data <= hoje;
}

const porPrioridade = (a: T, b: T) => PESO[a.prioridade] - PESO[b.prioridade];
const porData = (a: T, b: T) => (a.data ?? '9999').localeCompare(b.data ?? '9999');
const porCriacao = (a: T, b: T) => a.created_at.localeCompare(b.created_at);

export interface Grupos<X> {
  hoje: X[];
  proximas: X[];
  concluidas: X[];
}

/**
 * Hoje (atrasadas + de hoje): prioridade, depois data. Próximas (futuras e sem data):
 * data (sem data por último), depois prioridade. Concluídas: as mais recentes primeiro.
 */
export function agrupar<X extends T>(lista: readonly X[], hoje = todayISO()): Grupos<X> {
  const g: Grupos<X> = { hoje: [], proximas: [], concluidas: [] };
  for (const t of lista) {
    if (t.concluida) g.concluidas.push(t);
    else if (paraHoje(t, hoje)) g.hoje.push(t);
    else g.proximas.push(t);
  }
  g.hoje.sort((a, b) => porPrioridade(a, b) || porData(a, b) || porCriacao(a, b));
  g.proximas.sort((a, b) => porData(a, b) || porPrioridade(a, b) || porCriacao(a, b));
  g.concluidas.sort((a, b) => (b.concluida_em ?? '').localeCompare(a.concluida_em ?? ''));
  return g;
}

/** Quantas tarefas pendentes são para hoje (inclui atrasadas). */
export const contarHoje = (lista: readonly T[], hoje = todayISO()) => lista.filter((t) => paraHoje(t, hoje)).length;

/** Selo curto do dia: "Hoje", "Amanhã", "Ontem", "Sáb" (até 6 dias), senão "12/12". Sem data = "". */
export function rotuloDia(iso: string | null, hoje = todayISO()): string {
  if (!iso) return '';
  const diff = diffDays(hoje, iso);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff === -1) return 'Ontem';
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  if (diff > 1 && diff < 7) return SEMANA[new Date(y, m - 1, d).getDay()] ?? '';
  const dm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  return iso.slice(0, 4) === hoje.slice(0, 4) ? dm : `${dm}/${String(y).slice(2)}`;
}
