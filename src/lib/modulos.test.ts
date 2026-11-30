import { describe, expect, it } from 'vitest';
import { destinoPermitido, lerModulos, liberados } from './modulos';

describe('lerModulos', () => {
  it('só libera o que vier como true', () => {
    expect(lerModulos({ admin: true, financeiro: true, planner: false })).toEqual({ admin: true, financeiro: true, planner: false });
    expect(lerModulos({ financeiro: 'true', planner: 1 })).toEqual({ admin: false, financeiro: false, planner: false });
    expect(lerModulos(null)).toEqual({ admin: false, financeiro: false, planner: false });
  });
});

describe('destinoPermitido', () => {
  const so = (financeiro: boolean, planner: boolean) => ({ admin: false, financeiro, planner });

  it('mantém a rota liberada', () => {
    expect(destinoPermitido('planner', so(true, true))).toBe('planner');
  });
  it('manda para o outro módulo quando a rota está bloqueada', () => {
    expect(destinoPermitido('planner', so(true, false))).toBe('financeiro');
    expect(destinoPermitido('financeiro', so(false, true))).toBe('planner');
  });
  it('sem nenhum módulo devolve null', () => {
    expect(destinoPermitido('financeiro', so(false, false))).toBeNull();
    expect(liberados(so(false, false))).toEqual([]);
  });
});
