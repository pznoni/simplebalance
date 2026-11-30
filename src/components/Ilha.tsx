import type { ToastMsg } from './Toast';

export type Aba = 'financeiro' | 'planner';

interface Props {
  aba: Aba;
  abas?: Aba[]; // módulos liberados para a conta (padrão: todos)
  previaFinanceiro: string; // ex.: "Sobra R$ 1.240,00"
  previaPlanner: string; // ex.: "3 hoje"
  onAba: (a: Aba) => void;
  onNovo: () => void;
  msg: ToastMsg | null; // aviso: a ilha se estica e mostra o texto
  hide: () => void;
}

/** Ilha flutuante embaixo: troca entre Financeiro e Planner, botão + e avisos. */
export function Ilha({ aba, abas = ['financeiro', 'planner'], previaFinanceiro, previaPlanner, onAba, onNovo, msg, hide }: Props) {
  return (
    <nav className={`ilha ${msg ? 'is-msg' : ''} ${msg?.kind === 'error' ? 'is-error' : ''}`} aria-label="Navegação">
      <div className={`ilha-segs ${abas.length < 2 ? 'is-unica' : ''}`} data-aba={aba}>
        <span className="ilha-pill" aria-hidden="true" />
        {abas.includes('financeiro') && <button type="button" className={`ilha-seg ${aba === 'financeiro' ? 'is-on' : ''}`} aria-current={aba === 'financeiro' ? 'page' : undefined} onClick={() => onAba('financeiro')}>
          <span className="ilha-nome">Financeiro</span>
          <small className="ilha-previa">{previaFinanceiro}</small>
        </button>}
        {abas.includes('planner') && <button type="button" className={`ilha-seg ${aba === 'planner' ? 'is-on' : ''}`} aria-current={aba === 'planner' ? 'page' : undefined} onClick={() => onAba('planner')}>
          <span className="ilha-nome">Planner</span>
          <small className="ilha-previa">{previaPlanner}</small>
        </button>}
      </div>
      <button type="button" className="ilha-mais" aria-label={aba === 'planner' ? 'Nova tarefa' : 'Novo lançamento'} onClick={onNovo}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      <div className="ilha-msg" role="status" aria-live="polite">
        {msg && (
          <>
            <span className="ilha-msg-text">{msg.text}</span>
            {msg.action && (
              <button
                type="button"
                onClick={() => {
                  msg.action?.onClick();
                  hide();
                }}
              >
                {msg.action.label}
              </button>
            )}
          </>
        )}
      </div>
    </nav>
  );
}
