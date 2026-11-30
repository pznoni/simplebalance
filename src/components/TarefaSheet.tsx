import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as api from '../lib/api';
import { addDays, todayISO } from '../lib/dates';
import { PRIORIDADE_LABEL, type PlannerCategoria, type Prioridade, type Tarefa } from '../lib/types';
import { Sheet } from './Sheet';
import type { ShowToast } from './Toast';

/** null = fechada; { editing: undefined } = nova tarefa. */
export type TarefaSheetState = { editing?: Tarefa; categoriaId?: string | null } | null;

const PRIORIDADES: Prioridade[] = ['alta', 'media', 'baixa'];
const MAX_FOTOS = 3;

interface Props {
  state: TarefaSheetState;
  cats: PlannerCategoria[];
  onClose: () => void;
  onSaved: (t: Tarefa) => void;
  onDeleted: (t: Tarefa) => void;
  onCatsChanged: (cats: PlannerCategoria[]) => void;
  toast: ShowToast;
}

export function TarefaSheet({ state, cats, onClose, onSaved, onDeleted, onCatsChanged, toast }: Props) {
  const last = useRef(state);
  if (state) last.current = state;
  const s = last.current;
  // O formulário avisa as fotos enviadas e não salvas, para apagar ao cancelar.
  const pendentes = useRef<string[]>([]);
  const fechar = () => {
    void api.removerFotos(pendentes.current);
    pendentes.current = [];
    onClose();
  };

  return (
    <Sheet open={Boolean(state)} onClose={fechar} title={s?.editing ? 'Tarefa' : 'Nova tarefa'}>
      {s && (
        <Form
          key={s.editing?.id ?? `nova-${Boolean(state)}`}
          initial={s}
          cats={cats}
          pendentes={pendentes}
          onSaved={(t) => {
            pendentes.current = [];
            onSaved(t);
          }}
          onDeleted={onDeleted}
          onCatsChanged={onCatsChanged}
          toast={toast}
        />
      )}
    </Sheet>
  );
}

function Form({
  initial,
  cats,
  pendentes,
  onSaved,
  onDeleted,
  onCatsChanged,
  toast,
}: {
  initial: NonNullable<TarefaSheetState>;
  cats: PlannerCategoria[];
  pendentes: React.MutableRefObject<string[]>;
  onSaved: (t: Tarefa) => void;
  onDeleted: (t: Tarefa) => void;
  onCatsChanged: (cats: PlannerCategoria[]) => void;
  toast: ShowToast;
}) {
  const e = initial.editing;
  const hoje = todayISO();
  const [titulo, setTitulo] = useState(e?.titulo ?? '');
  const [prioridade, setPrioridade] = useState<Prioridade>(e?.prioridade ?? 'media');
  const [categoriaId, setCategoriaId] = useState<string | null>(e ? e.categoria_id : (initial.categoriaId ?? null));
  const [data, setData] = useState<string>(e ? (e.data ?? '') : hoje);
  const [descricao, setDescricao] = useState(e?.descricao ?? '');
  const [fotos, setFotos] = useState<string[]>(e?.fotos ?? []);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(0);
  const [ver, setVer] = useState<string | null>(null);
  const [novaCat, setNovaCat] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tituloRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!e) {
      const t = window.setTimeout(() => tituloRef.current?.focus(), 350);
      return () => window.clearTimeout(t);
    }
  }, [e]);

  useEffect(() => {
    const faltam = fotos.filter((p) => !urls[p]);
    if (!faltam.length) return;
    api.urlsFotos(faltam).then((u) => setUrls((old) => ({ ...old, ...u })), () => {});
  }, [fotos, urls]);

  const escolherFotos = async (files: FileList | null) => {
    const lista = Array.from(files ?? []).slice(0, MAX_FOTOS - fotos.length);
    if (!lista.length) return;
    setEnviando((n) => n + lista.length);
    for (const f of lista) {
      try {
        const path = await api.enviarFoto(f);
        pendentes.current.push(path);
        setFotos((old) => [...old, path]);
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!titulo.trim()) return setErro('Digite o que precisa fazer.');
    if (enviando) return setErro('Espere as fotos terminarem de enviar.');
    setErro('');
    setBusy(true);
    try {
      const t = await api.salvarTarefa(
        {
          titulo: titulo.trim(),
          descricao: descricao.trim(),
          prioridade,
          categoria_id: categoriaId,
          data: data || null,
          concluida: e?.concluida ?? false,
          fotos,
        },
        e?.id,
      );
      // Fotos tiradas da tarefa saem do armazenamento depois de salvar.
      const removidas = (e?.fotos ?? []).filter((p) => !fotos.includes(p));
      void api.removerFotos(removidas);
      onSaved(t);
    } catch (err) {
      setErro((err as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!e) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    try {
      await api.excluirTarefa({ id: e.id, fotos: [...new Set([...e.fotos, ...fotos])] });
      pendentes.current = [];
      onDeleted(e);
    } catch (err) {
      setErro((err as Error).message);
      setBusy(false);
    }
  };

  const addCat = async () => {
    const nome = novaCat?.trim();
    if (!nome) return setNovaCat(null);
    try {
      const c = await api.criarPlannerCategoria(nome, (cats.at(-1)?.ordem ?? 0) + 1);
      onCatsChanged([...cats, c]);
      setCategoriaId(c.id);
      setNovaCat(null);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const atalhos = [
    { label: 'Hoje', value: hoje },
    { label: 'Amanhã', value: addDays(hoje, 1) },
    { label: 'Sem data', value: '' },
  ];

  return (
    <form className="form sheet-form tarefa-form" onSubmit={submit}>
      <input
        ref={tituloRef}
        className="tarefa-titulo"
        value={titulo}
        maxLength={120}
        placeholder="O que precisa fazer?"
        aria-label="Título"
        onChange={(ev) => setTitulo(ev.target.value)}
      />

      <div className="field">
        <span>Prioridade</span>
        <div className="prio-pick" role="radiogroup" aria-label="Prioridade">
          {PRIORIDADES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={prioridade === p}
              className={`prio-btn prio-${p} ${prioridade === p ? 'is-on' : ''}`}
              onClick={() => setPrioridade(p)}
            >
              <i aria-hidden="true" />
              {PRIORIDADE_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Categoria</span>
        <div className="chips">
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${categoriaId === c.id ? 'is-on' : ''}`}
              aria-pressed={categoriaId === c.id}
              onClick={() => setCategoriaId(categoriaId === c.id ? null : c.id)}
            >
              {c.nome}
            </button>
          ))}
          {novaCat === null ? (
            <button type="button" className="chip chip-add" aria-label="Nova categoria" onClick={() => setNovaCat('')}>
              +
            </button>
          ) : (
            <span className="chip-new">
              <input
                autoFocus
                value={novaCat}
                maxLength={40}
                placeholder="Nova categoria"
                onChange={(ev) => setNovaCat(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    ev.preventDefault();
                    void addCat();
                  }
                  if (ev.key === 'Escape') setNovaCat(null);
                }}
              />
              <button type="button" className="link" onClick={() => void addCat()}>
                OK
              </button>
            </span>
          )}
        </div>
      </div>

      <div className="field">
        <span>Data</span>
        <div className="chips">
          {atalhos.map((a) => (
            <button key={a.label} type="button" className={`chip ${data === a.value ? 'is-on' : ''}`} onClick={() => setData(a.value)}>
              {a.label}
            </button>
          ))}
        </div>
        <input type="date" value={data} aria-label="Escolher data" onChange={(ev) => setData(ev.target.value)} />
      </div>

      <label className="field">
        <span>Descrição</span>
        <textarea
          className="tarefa-desc"
          value={descricao}
          maxLength={2000}
          rows={3}
          placeholder="Detalhes, links, observações…"
          onChange={(ev) => setDescricao(ev.target.value)}
        />
      </label>

      <div className="field">
        <span>Fotos</span>
        <div className="fotos">
          {fotos.map((p) => (
            <div key={p} className="foto">
              <button type="button" className="foto-img" aria-label="Ver foto" onClick={() => setVer(p)} style={urls[p] ? { backgroundImage: `url("${urls[p]}")` } : undefined} />
              <button type="button" className="foto-x" aria-label="Remover foto" onClick={() => setFotos((old) => old.filter((x) => x !== p))}>
                ×
              </button>
            </div>
          ))}
          {Array.from({ length: enviando }, (_, i) => (
            <div key={`up-${i}`} className="foto is-loading" aria-label="Enviando foto" />
          ))}
          {fotos.length + enviando < MAX_FOTOS && (
            <button type="button" className="foto foto-add" aria-label="Adicionar foto" onClick={() => fileRef.current?.click()}>
              +
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(ev) => {
              void escolherFotos(ev.target.files);
              ev.target.value = '';
            }}
          />
        </div>
      </div>

      {erro && <p className="error-text">{erro}</p>}
      <button type="submit" className="btn-primary btn-wide" disabled={busy}>
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
      {e && (
        <button type="button" className="btn-danger btn-wide" onClick={remove} disabled={busy}>
          {confirmDelete ? 'Toque de novo para excluir' : 'Excluir tarefa'}
        </button>
      )}

      {ver && urls[ver] && (
        <button type="button" className="foto-full" aria-label="Fechar foto" onClick={() => setVer(null)}>
          <img src={urls[ver]} alt="" />
        </button>
      )}
    </form>
  );
}
