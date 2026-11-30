import { useEffect, useState } from 'react';
import { definirModulo, listarUsuarios, MODULOS, type Modulo, type UsuarioAdmin } from '../lib/modulos';
import { go } from '../lib/nav';
import { BackHeader } from '../components/ui';
import type { ShowToast } from '../components/Toast';

/** Painel do admin: liga e desliga cada módulo de cada usuário. */
export function Admin({ toast }: { toast: ShowToast }) {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[] | null>(null);

  useEffect(() => {
    listarUsuarios()
      .then(setUsuarios)
      .catch((err: Error) => {
        setUsuarios([]);
        toast(err.message, 'error');
      });
  }, [toast]);

  const trocar = (id: string, modulo: Modulo, valor: boolean) =>
    setUsuarios((list) => list?.map((u) => (u.user_id === id ? { ...u, [modulo]: valor } : u)) ?? null);

  /** Muda na hora (otimista) e desfaz se o banco recusar. */
  const alternar = async (u: UsuarioAdmin, modulo: Modulo) => {
    const valor = !u[modulo];
    trocar(u.user_id, modulo, valor);
    try {
      await definirModulo(u.user_id, modulo, valor);
    } catch (err) {
      trocar(u.user_id, modulo, !valor);
      toast((err as Error).message, 'error');
    }
  };

  return (
    <main className={`page ${usuarios ? '' : 'is-loading'}`}>
      <BackHeader title="Admin" backLabel="Ajustes" onBack={() => go('#/ajustes')} />
      <p className="muted small pad-x">Escolha quais módulos cada usuário pode ver e usar. Conta nova começa só com o Financeiro.</p>

      {usuarios?.map((u) => (
        <section key={u.user_id} className="card list-card">
          <header className="list-head">
            <span className="admin-email">{u.email}</span>
            {u.admin && <span>você · admin</span>}
          </header>
          <ul className="rows">
            {MODULOS.map((m) => (
              <li key={m.id}>
                <label className="row admin-row">
                  <span className="row-title">{m.nome}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="switch"
                    aria-label={`${m.nome} para ${u.email}`}
                    checked={u[m.id]}
                    disabled={u.admin}
                    onChange={() => void alternar(u, m.id)}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {usuarios?.length === 0 && <p className="muted pad-x">Nenhum usuário.</p>}
    </main>
  );
}
