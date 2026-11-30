// Módulos liberados para o usuário (o admin escolhe no painel; o banco garante via RLS).
import { createContext, useContext } from 'react';
import { supabase } from './supabase';
import { traduz } from './api';

export type Modulo = 'financeiro' | 'planner';
export const MODULOS: { id: Modulo; nome: string }[] = [
  { id: 'financeiro', nome: 'Financeiro' },
  { id: 'planner', nome: 'Planner' },
];

export interface Modulos {
  admin: boolean;
  financeiro: boolean;
  planner: boolean;
}

/** Lê a resposta do banco com segurança: o que não vier como `true` fica bloqueado. */
export function lerModulos(raw: unknown): Modulos {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { admin: o.admin === true, financeiro: o.financeiro === true, planner: o.planner === true };
}

export const liberados = (m: Modulos): Modulo[] => MODULOS.filter((x) => m[x.id]).map((x) => x.id);

/** Para onde mandar uma rota de módulo bloqueado: o primeiro módulo liberado (ou null se nenhum). */
export function destinoPermitido(rota: Modulo, m: Modulos): Modulo | null {
  if (m[rota]) return rota;
  return liberados(m)[0] ?? null;
}

export async function carregarModulos(): Promise<Modulos> {
  const { data, error } = await supabase.rpc('meus_modulos');
  if (error) throw new Error(traduz(error.message));
  return lerModulos(data);
}

// ---------- Admin ----------

export interface UsuarioAdmin extends Modulos {
  user_id: string;
  email: string;
}

export async function listarUsuarios(): Promise<UsuarioAdmin[]> {
  const { data, error } = await supabase.rpc('admin_listar_usuarios');
  if (error) throw new Error(traduz(error.message));
  return (data ?? []).map((u) => ({ ...u, email: u.email ?? '' }));
}

export async function definirModulo(userId: string, modulo: Modulo, valor: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_definir_modulo', { alvo: userId, m: modulo, valor });
  if (error) throw new Error(traduz(error.message));
}

// ---------- Contexto ----------

const TODOS: Modulos = { admin: false, financeiro: true, planner: true };
export const ModulosContext = createContext<Modulos>(TODOS);
export const useModulos = () => useContext(ModulosContext);
