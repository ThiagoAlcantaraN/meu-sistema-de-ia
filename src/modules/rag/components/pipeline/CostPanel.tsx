import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, CircleDollarSign, ExternalLink, Info, Loader2, RotateCcw, X } from 'lucide-react';
import { useConfirm } from '../../../../shared/components/ConfirmDialog';
import { ragApi, type CostSummary, type UsageOperation, type UsageStage } from '../../api/ragApi';
import { comparisonNotes, totalDifference, totalMoney } from '../../engine/costFormat';

/** Cores da comparação (validadas antes nos Evals): com roteamento azul, sem roteamento âmbar. */
const WITH_COLOR = '#2563eb';
const WITHOUT_COLOR = '#d97706';

const STAGE_PURPOSE: Record<UsageStage, string> = {
  'embed-documents': 'Embeddings dos chunks ao indexar',
  'embed-query': 'Embedding da pergunta',
  analysis: 'Entender a pergunta e escolher o modelo',
  cache: 'Confirmar se a pergunta já foi respondida',
  rerank: 'Reordenar os candidatos da busca',
  answer: 'Escrever a resposta com os trechos',
  verification: 'Conferir a fidelidade (guardrail)',
};
const STAGE_ORDER: UsageStage[] = ['embed-documents', 'analysis', 'embed-query', 'cache', 'rerank', 'answer', 'verification'];

const OPERATIONS: { id: UsageOperation; label: string; what: string }[] = [
  { id: 'ingest', label: 'Indexar documentos', what: 'Sem índice: não há o que fazer' },
  { id: 'search', label: 'Buscas', what: 'Lê todos os documentos para achar os trechos' },
  { id: 'ask', label: 'Perguntas', what: 'Responde e confere com os documentos inteiros' },
  { id: 'eval', label: 'Casos dos Evals', what: 'Cada caso, como uma busca ou pergunta' },
];

const shortMoment = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const int = (n: number) => n.toLocaleString('pt-BR');

/** O detalhe de cada linha: com duas casas, quase todas virariam zero. */
function money(value: number, currency: 'USD' | 'BRL') {
  const digits = value === 0 ? 2 : value >= 1 ? 2 : value >= 0.01 ? 4 : 6;
  return value.toLocaleString('pt-BR', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const usageText = (stage: UsageStage, row: { inputTokens: number; outputTokens: number; searchUnits: number }) =>
  stage === 'rerank'
    ? `${int(row.searchUnits)} ${row.searchUnits === 1 ? 'busca' : 'buscas'}`
    : stage === 'analysis' || stage === 'cache' || stage === 'answer' || stage === 'verification'
      ? `${int(row.inputTokens)} entr.\n${int(row.outputTokens)} saída`
      : `${int(row.inputTokens)} tokens`;

const th = 'px-2 py-1.5 font-medium';
const td = 'px-2 py-1.5';

/**
 * Bloco de custos da pipeline: quanto cada modelo custou (com os tokens que as
 * APIs cobraram) e quanto a mesma pipeline custaria sem roteamento, com o
 * Claude Opus fazendo tudo. Atualiza a cada operação (refreshKey). Só o dono
 * (canReset) vê o botão que zera a soma para uma leva nova de testes.
 */
export const CostPanel: React.FC<{ refreshKey: number; canReset: boolean; onReset: () => void }> = ({ refreshKey, canReset, onReset }) => {
  const confirm = useConfirm();
  const [resetting, setResetting] = useState(false);
  const [visitStart] = useState(() => new Date().toISOString());
  const [scope, setScope] = useState<'all' | 'visit'>('all');
  const [data, setData] = useState<CostSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [priceModel, setPriceModel] = useState<string | null>(null);
  // Aberto ou recolhido: a escolha fica guardada no navegador.
  const [open, setOpen] = useState(() => localStorage.getItem('rag-cost-open') !== 'false');
  const toggleOpen = () =>
    setOpen((v) => {
      localStorage.setItem('rag-cost-open', String(!v));
      return !v;
    });

  useEffect(() => {
    let active = true;
    ragApi
      .costs(scope === 'visit' ? visitStart : undefined)
      .then((d) => {
        if (!active) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [scope, refreshKey, visitStart]);

  const reset = async () => {
    const ok = await confirm({
      title: 'Limpar os custos?',
      message:
        'A soma volta a zero para todo mundo que abre o site e passa a contar só as próximas chamadas. Os documentos, a sua cota do dia e o histórico da Observabilidade não mudam.',
      confirmLabel: 'Limpar',
      danger: true,
    });
    if (!ok) return;
    setResetting(true);
    try {
      await ragApi.resetCosts();
      onReset();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setResetting(false);
    }
  };

  const rate = data?.exchange.rate ?? 0;
  const rows = [...(data?.byModel ?? [])].sort(
    (a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)
  );
  const models = [...new Set(rows.map((r) => r.model))];
  const total = rows.reduce((sum, r) => sum + r.costUsd, 0);
  const byOp = new Map((data?.byOperation ?? []).map((o) => [o.operation, o]));
  const baselineTotal = (data?.byOperation ?? []).reduce((sum, o) => sum + o.baselineUsd, 0);
  const max = Math.max(total, baselineTotal, 1e-12);
  const saving = baselineTotal > 0 ? 1 - total / baselineTotal : 0;
  const extraBrl = totalDifference(baselineTotal * rate, total * rate);
  const extraUsd = totalDifference(baselineTotal, total);
  const notes = data ? comparisonNotes(total, baselineTotal, rate) : { cheaper: '', dearer: '' };

  /** Só o documento foi indexado: digo de onde veio o gasto, já que ninguém perguntou nada ainda. */
  const onlyEmbedding = total > 0 && rows.every((r) => r.stage === 'embed-documents');

  const Money: React.FC<{ usd: number; bold?: boolean }> = ({ usd, bold }) => (
    <>
      <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums ${bold ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>
        {(bold ? totalMoney : money)(usd, 'USD')}
      </td>
      <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums ${bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
        {(bold ? totalMoney : money)(usd * rate, 'BRL')}
      </td>
    </>
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="cost-title">
      <header className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <h2 id="cost-title" className="text-sm font-semibold text-slate-900">
            <button
              type="button"
              onClick={toggleOpen}
              aria-expanded={open}
              aria-controls="cost-body"
              className="inline-flex items-center gap-1.5 rounded hover:text-blue-800"
            >
              {open ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
              <CircleDollarSign className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Custo da pipeline
              <span className="text-[11px] font-normal text-slate-500">({open ? 'recolher' : 'expandir'})</span>
            </button>
          </h2>
          {!error && (
            <div className="mt-2 inline-grid grid-cols-[auto_auto_auto] items-center gap-x-3 gap-y-1 text-[11px] sm:grid-cols-[auto_auto_auto_auto]">
              {[
                { label: 'Com roteamento', usd: total, color: WITH_COLOR, note: notes.cheaper, noteClass: 'text-emerald-700' },
                { label: 'Sem roteamento', usd: baselineTotal, color: WITHOUT_COLOR, note: notes.dearer, noteClass: 'text-amber-800' },
              ].map((row) => (
                <React.Fragment key={row.label}>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: row.color }} aria-hidden="true" />
                    {row.label}
                  </span>
                  <span className="text-right font-mono font-semibold tabular-nums text-slate-900">{data ? totalMoney(row.usd, 'USD') : '…'}</span>
                  <span className="text-right font-mono font-semibold tabular-nums text-slate-900">{data ? totalMoney(row.usd * rate, 'BRL') : '…'}</span>
                  <span className={`col-span-3 font-medium sm:col-span-1 ${row.noteClass}`}>{row.note || '…'}</span>
                </React.Fragment>
              ))}
            </div>
          )}
          {onlyEmbedding && (
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-700">
              Até aqui, o custo foi só com o modelo de IA que faz o embedding do documento, ou seja, transforma cada chunk em
              vetor. O LLM ainda não foi usado: ele entra quando alguém faz uma pergunta.
            </p>
          )}
          {open && (
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Calculo com os tokens e as buscas que a Cohere e a Anthropic cobraram em cada chamada. Atualiza a cada etapa
              rodada. Clique num modelo para ver o preço base dele.
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1.5 xl:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {canReset && (
              <button
                type="button"
                onClick={() => void reset()}
                disabled={resetting}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                {resetting ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" aria-hidden="true" />} Limpar
              </button>
            )}
            <div className="flex rounded-md border border-slate-200 p-0.5" role="group" aria-label="Período">
              {(
                [
                  ['visit', 'Nesta visita'],
                  ['all', data?.resetAt ? `Desde ${shortMoment(data.resetAt)}` : 'Desde o início'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setScope(id)}
                  aria-pressed={scope === id}
                  className={`rounded px-2.5 py-0.5 text-[11px] ${scope === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {data && (
            <p className={`text-[10px] ${data.exchange.live ? 'text-slate-500' : 'text-amber-700'}`} title={data.exchange.detail}>
              US$ 1 = {money(rate, 'BRL')} · {data.exchange.source}
              {data.exchange.quotedAt && `, ${new Date(data.exchange.quotedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
            </p>
          )}
        </div>
      </header>

      {!open ? null : error ? (
        <p className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>
      ) : !data ? (
        <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando os custos…
        </p>
      ) : (
        <div id="cost-body" className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">
          {/* Com roteamento */}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Com roteamento: cada tarefa no modelo certo</p>
            <p className="text-[11px] text-slate-500">Como a pipeline roda hoje.</p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className={th}>Modelo</th>
                    <th className={th}>Para quê</th>
                    <th className={`${th} text-right`}>Uso</th>
                    <th className={`${th} text-right`}>US$</th>
                    <th className={`${th} text-right`}>R$</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className={`${td} py-4 text-center text-slate-500`}>
                        Nenhuma chamada paga {scope === 'visit' ? 'nesta visita' : 'ainda'}. Rode uma etapa para ver o custo
                        aparecer.
                      </td>
                    </tr>
                  )}
                  {models.map((model) => {
                    const modelRows = rows.filter((r) => r.model === model);
                    return modelRows.map((r, i) => (
                      <tr key={`${r.model}-${r.stage}`}>
                        {i === 0 && (
                          <td rowSpan={modelRows.length} className={`${td} align-top`}>
                            <button
                              type="button"
                              onClick={() => setPriceModel(r.model)}
                              className="group text-left"
                              aria-label={`Ver o preço base de ${r.model}`}
                            >
                              <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono font-medium text-blue-700 underline decoration-dotted underline-offset-2 group-hover:text-blue-900">
                                {r.model}
                                <Info className="h-3 w-3" aria-hidden="true" />
                              </span>
                              <span className="block text-[10px] text-slate-500">{r.provider}</span>
                            </button>
                          </td>
                        )}
                        <td className={`${td} text-slate-700`}>{STAGE_PURPOSE[r.stage]}</td>
                        <td className={`${td} whitespace-pre text-right font-mono tabular-nums text-slate-500`}>
                          {usageText(r.stage, r)}
                        </td>
                        <Money usd={r.costUsd} />
                      </tr>
                    ));
                  })}
                </tbody>
                <tfoot className="border-t border-slate-300">
                  <tr>
                    <td colSpan={3} className={`${td} font-semibold text-slate-900`}>
                      Total com roteamento
                    </td>
                    <Money usd={total} bold />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Sem roteamento */}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Sem roteamento: o {data.baselineModel} faz tudo</p>
            <p className="text-[11px] text-slate-500">
              Sem índice nem reranker: os documentos inteiros vão para o prompt (≈ 4 caracteres por token).
            </p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className={th}>Operação e o que o Opus faria</th>
                    <th className={`${th} text-right`}>Tokens</th>
                    <th className={`${th} text-right`}>US$</th>
                    <th className={`${th} text-right`}>R$</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {OPERATIONS.map((op) => {
                    const o = byOp.get(op.id);
                    return (
                      <tr key={op.id}>
                        <td className={td}>
                          <span className="text-slate-900">
                            {op.label} <span className="font-mono text-slate-400">({o?.operations ?? 0})</span>
                          </span>
                          <span className="block text-[10px] text-slate-500">{op.what}</span>
                        </td>
                        <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums text-slate-500`}>
                          {o && o.baselineInputTokens > 0 ? (
                            <>
                              {int(o.baselineInputTokens)} entr.
                              <span className="block">{int(o.baselineOutputTokens)} saída</span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <Money usd={o?.baselineUsd ?? 0} />
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-300">
                  <tr>
                    <td colSpan={2} className={`${td} font-semibold text-slate-900`}>
                      Total sem roteamento
                    </td>
                    <Money usd={baselineTotal} bold />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Comparação */}
          {(total > 0 || baselineTotal > 0) && (
            <div className="lg:col-span-2">
              <div className="space-y-1.5">
                {[
                  { label: 'Com roteamento', value: total, color: WITH_COLOR },
                  { label: 'Sem roteamento', value: baselineTotal, color: WITHOUT_COLOR },
                ].map((bar) => (
                  <div key={bar.label} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-[11px]">
                    <span className="text-slate-700">{bar.label}</span>
                    <div className="h-2.5 rounded-full bg-slate-100">
                      <div className="h-2.5 rounded-full" style={{ width: `${(bar.value / max) * 100}%`, background: bar.color }} />
                    </div>
                    <span className="w-44 text-right font-mono tabular-nums text-slate-900">
                      {totalMoney(bar.value, 'USD')} · {totalMoney(bar.value * rate, 'BRL')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-700">
                {saving > 0 ? (
                  <>
                    O roteamento custa <strong className="font-semibold text-emerald-700">{Math.round(saving * 100)}% menos</strong>
                    : economia de {totalMoney(extraUsd, 'USD')} ({totalMoney(extraBrl, 'BRL')}). A
                    diferença cresce com a base: sem roteamento, cada pergunta paga a leitura de todos os documentos.
                  </>
                ) : (
                  <>
                    Por enquanto o roteamento não sai mais barato: com poucas operações pesam as indexações, que sem
                    roteamento não existiriam. A conta vira a partir das buscas e perguntas.
                  </>
                )}
              </p>
              {data.cache.hits > 0 && (
                <p className="mt-1 text-xs text-slate-700">
                  O cache semântico respondeu {data.cache.hits} de {data.cache.lookups} perguntas e evitou mais{' '}
                  {money(data.cache.savedUsd, 'USD')} ({money(data.cache.savedUsd * rate, 'BRL')}), que não entram na comparação acima.
                </p>
              )}
              <p className="mt-1 text-[10px] text-slate-500">
                Preços de tabela conferidos em {new Date(`${data.pricesCheckedAt}T12:00:00`).toLocaleDateString('pt-BR')}:{' '}
                {data.prices.map((p) => `${p.model} US$ ${p.price.toLocaleString('pt-BR')}/${p.unit}`).join(' · ')}.
              </p>
            </div>
          )}
        </div>
      )}
      {priceModel && data && (
        <ModelPriceDialog
          model={priceModel}
          data={data}
          rows={rows.filter((r) => r.model === priceModel)}
          onClose={() => setPriceModel(null)}
        />
      )}
    </section>
  );
};

/** Preço base do modelo e a conta do custo deste período, linha a linha. */
const ModelPriceDialog: React.FC<{
  model: string;
  data: CostSummary;
  rows: CostSummary['byModel'];
  onClose: () => void;
}> = ({ model, data, rows, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  const price = data.modelPrices[model];
  const rate = data.exchange.rate;
  const unitPrice = (label: string) => price?.lines.find((l) => l.label.startsWith(label))?.usd ?? 0;
  const checked = new Date(`${data.pricesCheckedAt}T12:00:00`).toLocaleDateString('pt-BR');

  // A conta de cada uso: quantidade × preço por unidade.
  const math = rows.flatMap((r) => {
    const purpose = STAGE_PURPOSE[r.stage];
    if (r.stage === 'rerank') {
      const p = unitPrice('Busca');
      return [{ purpose, text: `${int(r.searchUnits)} buscas × US$ ${p} / 1.000`, usd: (r.searchUnits * p) / 1000 }];
    }
    if (r.stage === 'analysis' || r.stage === 'cache' || r.stage === 'answer' || r.stage === 'verification') {
      const pin = unitPrice('Entrada');
      const pout = unitPrice('Saída');
      return [
        { purpose: `${purpose} · entrada`, text: `${int(r.inputTokens)} tokens × US$ ${pin} / 1M`, usd: (r.inputTokens * pin) / 1e6 },
        { purpose: `${purpose} · saída`, text: `${int(r.outputTokens)} tokens × US$ ${pout} / 1M`, usd: (r.outputTokens * pout) / 1e6 },
      ];
    }
    const p = unitPrice('Entrada');
    return [{ purpose, text: `${int(r.inputTokens)} tokens × US$ ${p} / 1M`, usd: (r.inputTokens * p) / 1e6 }];
  });
  const total = rows.reduce((sum, r) => sum + r.costUsd, 0);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="price-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] text-slate-500">{price?.provider ?? 'Modelo'} · preço base</p>
            <h2 id="price-title" className="font-mono text-base font-semibold text-slate-900">
              {model}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">Na pipeline: {rows.map((r) => STAGE_PURPOSE[r.stage].toLowerCase()).join('; ')}.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {price ? (
          <table className="mt-4 w-full text-left text-[11px]">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className={th}>Cobrança</th>
                <th className={`${th} text-right`}>US$</th>
                <th className={`${th} text-right`}>R$</th>
                <th className={`${th} text-right`}>Por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {price.lines.map((line) => (
                <tr key={line.label}>
                  <td className={`${td} text-slate-700`}>{line.label}</td>
                  <td className={`${td} text-right font-mono tabular-nums text-slate-900`}>{money(line.usd, 'USD')}</td>
                  <td className={`${td} text-right font-mono tabular-nums text-slate-600`}>{money(line.usd * rate, 'BRL')}</td>
                  <td className={`${td} whitespace-nowrap text-right text-slate-500`}>{line.per}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-4 text-[11px] text-slate-500">Sem preço de tabela cadastrado para este modelo.</p>
        )}

        {math.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-900">A conta deste período</p>
            <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200 text-[11px]">
              {math.map((m) => (
                <li key={m.purpose} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-1.5">
                  <span className="text-slate-700">{m.purpose}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {m.text} = <span className="font-semibold text-slate-900">{money(m.usd, 'USD')}</span>
                  </span>
                </li>
              ))}
              <li className="flex justify-between gap-3 bg-slate-50 px-3 py-1.5 font-semibold text-slate-900">
                <span>Total do modelo</span>
                <span className="font-mono tabular-nums">
                  {money(total, 'USD')} · {money(total * rate, 'BRL')}
                </span>
              </li>
            </ul>
          </div>
        )}

        {price && (
          <div className="mt-4 rounded-lg bg-blue-50/70 p-3 text-[11px] leading-relaxed text-slate-700">
            <p className="font-semibold text-slate-900">De onde vêm esses números</p>
            <p className="mt-1">
              <strong className="font-semibold">Quantidade:</strong> a cada chamada, a própria resposta da API da {price.provider}{' '}
              informa quanto foi cobrado, no campo <code className="font-mono text-[10px]">{price.usageField}</code>. Gravo esse
              número em rag.usage_operations; não é estimativa.
            </p>
            <p className="mt-1">
              <strong className="font-semibold">Preço por unidade:</strong> a resposta da API não traz o preço. Tirei da tabela
              pública da {price.provider}, conferi em {checked} e guardei em{' '}
              <code className="font-mono text-[10px]">server/ai/pricing.ts</code>.{' '}
              <a href={price.pricingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-blue-700 underline">
                Ver a tabela <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
