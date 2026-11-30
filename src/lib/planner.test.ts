import { describe, expect, it } from 'vitest';
import { agrupar, atrasada, contarHoje, rotuloDia } from './planner';
import type { Tarefa } from './types';

const HOJE = '2026-11-30'; // segunda-feira

let n = 0;
function t(p: Partial<Tarefa>): Tarefa {
  n += 1;
  return {
    id: String(n),
    titulo: `t${n}`,
    descricao: '',
    prioridade: 'media',
    categoria_id: null,
    data: null,
    concluida: false,
    concluida_em: null,
    fotos: [],
    created_at: `2026-11-01T00:00:${String(n).padStart(2, '0')}Z`,
    ...p,
  };
}

describe('rotuloDia', () => {
  it('dias próximos por nome', () => {
    expect(rotuloDia('2026-11-30', HOJE)).toBe('Hoje');
    expect(rotuloDia('2026-12-01', HOJE)).toBe('Amanhã');
    expect(rotuloDia('2026-11-29', HOJE)).toBe('Ontem');
    expect(rotuloDia('2026-12-05', HOJE)).toBe('Sáb');
  });
  it('mais longe vira dd/mm, outro ano com ano', () => {
    expect(rotuloDia('2026-12-07', HOJE)).toBe('07/12');
    expect(rotuloDia('2026-11-20', HOJE)).toBe('20/11');
    expect(rotuloDia('2027-01-15', HOJE)).toBe('15/01/27');
  });
  it('sem data fica vazio', () => {
    expect(rotuloDia(null, HOJE)).toBe('');
  });
});

describe('agrupar', () => {
  it('separa hoje (com atrasadas), próximas (com sem data) e concluídas', () => {
    const atras = t({ data: '2026-11-28' });
    const hoje = t({ data: HOJE });
    const amanha = t({ data: '2026-12-01' });
    const semData = t({});
    const feita = t({ data: HOJE, concluida: true, concluida_em: '2026-11-30T10:00:00Z' });
    const g = agrupar([semData, amanha, feita, hoje, atras], HOJE);
    expect(g.hoje).toEqual(expect.arrayContaining([atras, hoje]));
    expect(g.hoje).toHaveLength(2);
    expect(g.proximas).toEqual([amanha, semData]);
    expect(g.concluidas).toEqual([feita]);
  });

  it('hoje ordena por prioridade, depois data', () => {
    const baixa = t({ data: HOJE, prioridade: 'baixa' });
    const altaHoje = t({ data: HOJE, prioridade: 'alta' });
    const altaAtras = t({ data: '2026-11-25', prioridade: 'alta' });
    expect(agrupar([baixa, altaHoje, altaAtras], HOJE).hoje).toEqual([altaAtras, altaHoje, baixa]);
  });

  it('concluídas mais recentes primeiro', () => {
    const a = t({ concluida: true, concluida_em: '2026-11-29T10:00:00Z' });
    const b = t({ concluida: true, concluida_em: '2026-11-30T10:00:00Z' });
    expect(agrupar([a, b], HOJE).concluidas).toEqual([b, a]);
  });
});

describe('atrasada e contarHoje', () => {
  it('só pendentes com data passada estão atrasadas', () => {
    expect(atrasada(t({ data: '2026-11-29' }), HOJE)).toBe(true);
    expect(atrasada(t({ data: HOJE }), HOJE)).toBe(false);
    expect(atrasada(t({ data: '2026-11-29', concluida: true }), HOJE)).toBe(false);
  });
  it('conta hoje + atrasadas pendentes', () => {
    const lista = [t({ data: HOJE }), t({ data: '2026-11-01' }), t({ data: '2026-12-02' }), t({ data: HOJE, concluida: true })];
    expect(contarHoje(lista, HOJE)).toBe(2);
  });
});
