import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { todayISO } from '../lib/dates';
import { agrupar, atrasada, contarHoje, rotuloDia } from '../lib/planner';
import { go } from '../lib/nav';
import { PRIORIDADE_LABEL, type PlannerCategoria, type Tarefa } from '../lib/types';
import { ThemeToggle } from '../components/ui';
import './Planner.css';

interface Props {
  tarefas: Tarefa[];
  cats: PlannerCategoria[];
  loading: boolean;
  filtro: string | null; // id da categoria; null = todas
  setFiltro: (id: string | null) => void;
  onToggle: (t: Tarefa) => void;
  onOpen: (t: Tarefa) => void;
}

const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export function Planner({ tarefas, cats, loading, filtro, setFiltro, onToggle, onOpen }: Props) {
  const hoje = todayISO();
  const visiveis = filtro ? tarefas.filter((t) => t.categoria_id === filtro) : tarefas;
  const g = agrupar(visiveis, hoje);
  const nHoje = contarHoje(tarefas, hoje);
  const catNome = new Map(cats.map((c) => [c.id, c.nome]));
  const usadas = new Set(tarefas.map((t) => t.categoria_id));

  // Miniatura: primeira foto de cada tarefa visível.
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const primeiras = visiveis.map((t) => t.fotos[0]).filter((p): p is string => Boolean(p));
  const chave = primeiras.join('|');
  useEffect(() => {
    if (!primeiras.length) return;
    api.urlsFotos(primeiras).then((u) => setThumbs((old) => ({ ...old, ...u })), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const titulo = dataLonga.format(new Date());

  const Item = (t: Tarefa) => {
    const late = atrasada(t, hoje);
    const foto = t.fotos[0] && thumbs[t.fotos[0]];
    return (
      <li key={t.id} className={`tk prio-${t.prioridade} ${t.concluida ? 'is-done' : ''}`}>
        <button
          type="button"
          className="tk-check"
          aria-label={`${t.concluida ? 'Reabrir' : 'Concluir'} "${t.titulo}" (prioridade ${PRIORIDADE_LABEL[t.prioridade].toLowerCase()})`}
          aria-pressed={t.concluida}
          onClick={() => onToggle(t)}
        />
        <button type="button" className="tk-hit" onClick={() => onOpen(t)}>
          <span className="tk-title">{t.titulo}</span>
          <span className="tk-meta">
            {!filtro && t.categoria_id && <span className="tk-cat">{catNome.get(t.categoria_id)}</span>}
            {t.descricao && (
              <svg className="tk-ico" viewBox="0 0 16 16" aria-label="Tem descrição">
                <path d="M3 4.5h10M3 8h10M3 11.5h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
            {t.fotos.length > 0 &&
              (foto ? (
                <span className="tk-thumb" style={{ backgroundImage: `url("${foto}")` }} aria-label={`${t.fotos.length} foto(s)`} />
              ) : (
                <span className="tk-thumb" aria-label={`${t.fotos.length} foto(s)`} />
              ))}
            {t.data && <span className={`tk-day ${late ? 'is-late' : ''}`}>{rotuloDia(t.data, hoje)}</span>}
          </span>
        </button>
      </li>
    );
  };

  const Secao = (nome: string, lista: Tarefa[]) =>
    lista.length > 0 && (
      <section className="tk-sec" key={nome}>
        <h2 className="tk-sec-head">
          <span>{nome}</span>
          <span className="num">{lista.length}</span>
        </h2>
        <ul className="tk-list">{lista.map(Item)}</ul>
      </section>
    );

  const vazio = !loading && visiveis.length === 0;

  return (
    <main className={`page planner ${loading ? 'is-loading' : ''}`}>
      <div className="top-bar">
        <ThemeToggle />
        <button type="button" className="eye" aria-label="Ajustes" onClick={() => go('#/ajustes')}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>

      <header className="planner-head">
        <h1 className="title-xl">Planner</h1>
        <p className="muted small">
          {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
          {nHoje > 0 && ` · ${nHoje} para hoje`}
        </p>
      </header>

      {cats.length > 0 && (
        <div className="pl-chips" role="toolbar" aria-label="Filtrar por categoria">
          <button type="button" className={`chip ${filtro === null ? 'is-on' : ''}`} onClick={() => setFiltro(null)}>
            Todas
          </button>
          {cats
            .filter((c) => usadas.has(c.id) || c.id === filtro)
            .map((c) => (
              <button key={c.id} type="button" className={`chip ${filtro === c.id ? 'is-on' : ''}`} onClick={() => setFiltro(filtro === c.id ? null : c.id)}>
                {c.nome}
              </button>
            ))}
        </div>
      )}

      {vazio ? (
        <div className="empty">
          <p className="muted">{filtro ? 'Nada nesta categoria.' : 'Nenhuma tarefa. Toque no + para anotar a primeira.'}</p>
        </div>
      ) : (
        <>
          {Secao('Hoje', g.hoje)}
          {Secao('Próximas', g.proximas)}
          {Secao('Concluídas', g.concluidas)}
        </>
      )}
    </main>
  );
}
