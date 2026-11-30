import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { configured, supabase } from './lib/supabase';
import * as api from './lib/api';
import { currentMonth, getFechamento, setFechamento } from './lib/dates';
import { fechamentoEmCache, lerFechamento } from './lib/prefs';
import { PrivacyProvider } from './lib/privacy';
import { VisaoProvider } from './lib/visao';
import type { Categoria, Lancamento, PlannerCategoria, Tarefa, Tipo } from './lib/types';
import { resumo } from './lib/calc';
import { contarHoje } from './lib/planner';
import { useRenda } from './lib/prefs';
import { usePrivacy } from './lib/privacy';
import { Login } from './screens/Login';
import { Inicio } from './screens/Inicio';
import { Lista } from './screens/Lista';
import { Ajustes } from './screens/Ajustes';
import { Estatisticas } from './screens/Estatisticas';
import { Categoria as CategoriaTela } from './screens/Categoria';
import { Planner } from './screens/Planner';
import { Admin } from './screens/Admin';
import { carregarModulos, destinoPermitido, liberados, ModulosContext, useModulos, type Modulo, type Modulos } from './lib/modulos';
import { TarefaSheet, type TarefaSheetState } from './components/TarefaSheet';
import { Ilha } from './components/Ilha';
import { go } from './lib/nav';
import { LancamentoSheet, type SheetState } from './components/LancamentoSheet';
import { Toast, useToast } from './components/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';

type Route =
  | { name: 'inicio' }
  | { name: 'lista'; tipo: Tipo }
  | { name: 'ajustes' }
  | { name: 'planner' }
  | { name: 'admin' }
  | { name: 'estatisticas'; sel?: string }
  | { name: 'categoria'; id: string; ym: string; from: 'inicio' | 'estatisticas' };

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  if (h === 'fixo' || h === 'variavel') return { name: 'lista', tipo: h };
  if (h === 'ajustes') return { name: 'ajustes' };
  if (h === 'planner') return { name: 'planner' };
  if (h === 'admin') return { name: 'admin' };
  const [p0, p1, p2, p3] = h.split('/');
  if (p0 === 'estatisticas') return { name: 'estatisticas', sel: p1 && YM.test(p1) ? p1 : undefined };
  if (p0 === 'categoria' && p1 && /^[\w-]{1,64}$/.test(p1) && p2 && YM.test(p2)) {
    return { name: 'categoria', id: p1, ym: p2, from: p3 === 'estatisticas' ? 'estatisticas' : 'inicio' };
  }
  return { name: 'inicio' };
}


const MONTH_KEY = 'simplebalance.mes';

function readMonth(): string {
  try {
    const saved = sessionStorage.getItem(MONTH_KEY);
    if (saved && /^\d{4}-(0[1-9]|1[0-2])$/.test(saved)) return saved;
  } catch {
    /* sem armazenamento: usa o mês atual */
  }
  return currentMonth();
}

export function App() {
  return (
    <>
      <Root />
      <UpdatePrompt />
    </>
  );
}

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return (
      <main className="center-screen">
        <p className="muted">
          Configure <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no arquivo <code>.env</code>.
        </p>
      </main>
    );
  }
  if (session === undefined) return <main className="center-screen" />;
  if (!session) return <Login />;
  return (
    <PrivacyProvider key={session.user.id}>
      <VisaoProvider>
        <ModulosGate key={session.user.id} email={session.user.email ?? ''} />
      </VisaoProvider>
    </PrivacyProvider>
  );
}

/** Carrega os módulos liberados para a conta antes de abrir o app. */
function ModulosGate({ email }: { email: string }) {
  const [mods, setMods] = useState<Modulos | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    carregarModulos()
      .then(setMods)
      .catch(() => setFalhou(true));
  }, []);
  if (falhou) {
    return (
      <main className="center-screen">
        <div>
          <p className="muted">Não foi possível carregar sua conta.</p>
          <button type="button" className="link" onClick={() => location.reload()}>
            Tentar de novo
          </button>
        </div>
      </main>
    );
  }
  if (!mods) return <main className="center-screen" />;
  if (liberados(mods).length === 0) {
    return (
      <main className="center-screen">
        <div>
          <p className="muted">Nenhum módulo liberado para esta conta.</p>
          <button type="button" className="link" onClick={() => void supabase.auth.signOut()}>
            Sair
          </button>
        </div>
      </main>
    );
  }
  return (
    <ModulosContext.Provider value={mods}>
      <Shell email={email} />
    </ModulosContext.Provider>
  );
}

/** Módulo a que cada rota pertence (null = vale para todos). */
const moduloDaRota = (r: Route): Modulo | null =>
  r.name === 'planner' ? 'planner' : r.name === 'ajustes' || r.name === 'admin' ? null : 'financeiro';

function Shell({ email }: { email: string }) {
  const [route, setRoute] = useState<Route>(parseHash);
  const mods = useModulos();
  // Rota de módulo bloqueado (ou admin sem ser admin) vai para um módulo liberado.
  useEffect(() => {
    const m = moduloDaRota(route);
    if (route.name === 'admin' && !mods.admin) go('#/');
    if (!m) return;
    const destino = destinoPermitido(m, mods);
    if (destino && destino !== m) go(destino === 'planner' ? '#/planner' : '#/');
  }, [route, mods]);
  // Dia de fechamento: começa pelo último valor deste aparelho e depois confirma no Supabase.
  const [fech, setFech] = useState<number | null>(() => {
    const dia = fechamentoEmCache();
    setFechamento(dia);
    return dia;
  });
  const [month, setMonthState] = useState(readMonth);
  const [lancs, setLancs] = useState<Lancamento[] | null>(null);
  const [cats, setCats] = useState<Categoria[]>([]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0); // avisa telas com busca própria que algo foi salvo
  const toast = useToast();
  // Planner
  const [tarefas, setTarefas] = useState<Tarefa[] | null>(null);
  const [pcats, setPcats] = useState<PlannerCategoria[]>([]);
  const [tarefaSheet, setTarefaSheet] = useState<TarefaSheetState>(null);
  const [filtro, setFiltro] = useState<string | null>(null);
  const renda = useRenda();
  const { money } = usePrivacy();

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const setMonth = (ym: string) => {
    setMonthState(ym);
    try {
      sessionStorage.setItem(MONTH_KEY, ym);
    } catch {
      /* ignora */
    }
  };

  /** Novo dia de fechamento: recalcula os ciclos e vai para o mês em andamento. */
  const aplicarFechamento = (dia: number | null) => {
    setFechamento(dia);
    setFech(dia);
    setMonth(currentMonth());
  };

  useEffect(() => {
    lerFechamento()
      .then((dia) => {
        if (dia !== getFechamento()) aplicarFechamento(dia);
      })
      .catch(() => {
        /* sem rede: segue com o valor deste aparelho */
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reload = useCallback(async () => {
    try {
      const [l, c] = await Promise.all([api.listarMes(month), api.listarCategorias()]);
      setLancs(l);
      setCats(c);
    } catch (err) {
      toast.show((err as Error).message, 'error');
    }
  }, [month, fech, toast]); // fech muda o período buscado

  useEffect(() => {
    setLancs(null);
    void reload();
  }, [reload]);

  // Ao voltar para o app (PWA em segundo plano), busca de novo.
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [reload]);

  /** Alterna o status na hora (otimista) e desfaz se o banco recusar. */
  const toggle = async (l: Lancamento) => {
    const next = !l.resolvido;
    setLancs((list) => list?.map((x) => (x.id === l.id ? { ...x, resolvido: next } : x)) ?? null);
    try {
      await api.marcarResolvido(l.id, next);
    } catch (err) {
      setLancs((list) => list?.map((x) => (x.id === l.id ? { ...x, resolvido: !next } : x)) ?? null);
      toast.show((err as Error).message, 'error');
    }
  };

  const reloadPlanner = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api.listarTarefas(), api.listarPlannerCategorias()]);
      setTarefas(t);
      setPcats(c);
    } catch (err) {
      toast.show((err as Error).message, 'error');
    }
  }, [toast]);

  useEffect(() => {
    void reloadPlanner();
    const onVis = () => document.visibilityState === 'visible' && void reloadPlanner();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [reloadPlanner]);

  const trocarTarefa = (t: Tarefa) => setTarefas((list) => list?.map((x) => (x.id === t.id ? t : x)) ?? null);

  /** Conclui/reabre na hora (otimista), com "Desfazer" na ilha. */
  const toggleTarefa = async (t: Tarefa, avisar = true) => {
    const next = !t.concluida;
    trocarTarefa({ ...t, concluida: next, concluida_em: next ? new Date().toISOString() : null });
    try {
      trocarTarefa(await api.concluirTarefa(t.id, next));
      if (avisar && next) toast.show(`Concluída · ${t.titulo}`, 'info', { label: 'Desfazer', onClick: () => void toggleTarefa({ ...t, concluida: true }, false) });
    } catch (err) {
      trocarTarefa(t);
      toast.show((err as Error).message, 'error');
    }
  };

  const list = lancs ?? [];
  const comIlha = route.name === 'inicio' || route.name === 'planner';
  useEffect(() => {
    document.body.classList.toggle('has-ilha', comIlha);
    return () => document.body.classList.remove('has-ilha');
  }, [comIlha]);
  const previaFinanceiro = renda != null ? `Sobra ${money(renda - resumo(list).previsao)}` : 'Resumo do mês';
  const nHoje = contarHoje(tarefas ?? []);

  return (
    <>
      {route.name === 'inicio' && (
        <Inicio month={month} setMonth={setMonth} lancs={list} cats={cats} loading={!lancs} />
      )}
      {route.name === 'lista' && (
        <Lista
          tipo={route.tipo}
          month={month}
          lancs={list.filter((l) => l.tipo === route.tipo)}
          cats={cats}
          loading={!lancs}
          onToggle={toggle}
          onNew={() => setSheet({ tipo: route.tipo })}
          onEdit={(l) => setSheet({ tipo: l.tipo, editing: l })}
          onCopied={reload}
          toast={toast.show}
        />
      )}
      {route.name === 'estatisticas' && <Estatisticas month={month} initialSel={route.sel} cats={cats} toast={toast.show} />}
      {route.name === 'categoria' && (
        <CategoriaTela
          catId={route.id}
          ym={route.ym}
          from={route.from}
          cats={cats}
          version={version}
          onEdit={(l) => setSheet({ tipo: l.tipo, editing: l })}
          onChanged={() => void reload()}
          toast={toast.show}
        />
      )}
      {route.name === 'planner' && (
        <Planner
          tarefas={tarefas ?? []}
          cats={pcats}
          loading={!tarefas}
          filtro={filtro}
          setFiltro={setFiltro}
          onToggle={(t) => void toggleTarefa(t)}
          onOpen={(t) => setTarefaSheet({ editing: t })}
        />
      )}
      {route.name === 'ajustes' && (
        <Ajustes
          email={email}
          cats={cats}
          fechamento={fech}
          onFechamento={aplicarFechamento}
          onChanged={reload}
          toast={toast.show}
          plannerCats={mods.planner ? pcats : undefined}
          onPlannerChanged={reloadPlanner}
          financeiro={mods.financeiro}
          admin={mods.admin}
        />
      )}
      {route.name === 'admin' && mods.admin && <Admin toast={toast.show} />}

      <LancamentoSheet
        state={sheet}
        month={month}
        cats={cats}
        onClose={() => setSheet(null)}
        onSaved={() => {
          setSheet(null);
          setVersion((v) => v + 1);
          void reload();
        }}
        onCatsChanged={setCats}
        toast={toast.show}
      />
      <TarefaSheet
        state={tarefaSheet}
        cats={pcats}
        onClose={() => setTarefaSheet(null)}
        onSaved={(t) => {
          setTarefaSheet(null);
          setTarefas((list) => (list?.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...(list ?? []), t]));
        }}
        onDeleted={(t) => {
          setTarefaSheet(null);
          setTarefas((list) => list?.filter((x) => x.id !== t.id) ?? null);
          toast.show('Tarefa excluída.');
        }}
        onCatsChanged={setPcats}
        toast={toast.show}
      />
      {comIlha ? (
        <Ilha
          aba={route.name === 'planner' ? 'planner' : 'financeiro'}
          abas={liberados(mods)}
          previaFinanceiro={previaFinanceiro}
          previaPlanner={nHoje ? `${nHoje} hoje` : 'Nada hoje'}
          onAba={(a) => go(a === 'planner' ? '#/planner' : '#/')}
          onNovo={() => (route.name === 'planner' ? setTarefaSheet({ categoriaId: filtro }) : setSheet({ tipo: 'variavel' }))}
          {...toast.props}
        />
      ) : (
        <Toast {...toast.props} />
      )}
    </>
  );
}
