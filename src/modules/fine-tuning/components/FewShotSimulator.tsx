import React, { useRef, useState } from 'react';
import { Download, FileText, Loader2, Play, Upload } from 'lucide-react';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useStudy } from '../../study/StudyAccess';
import sampleJsonl from '../data/exemplo.jsonl?raw';
import lastRoundFile from '../data/lastRound.json';
import {
  findContradictions,
  MAX_BYTES,
  MAX_TEST_ROWS,
  parseDataset,
  resolveContradiction,
  TEMPLATE_JSONL,
  testRows,
  toJsonl,
  trainRows,
  type Dataset,
} from '../engine/dataset';
import { INSTRUCTION } from '../engine/prompt';
import type { Round } from '../engine/scoring';
import { fineTuningApi, FineTuningApiError } from '../fineTuningApi';
import { ContradictionCard } from './ContradictionCard';
import { RoundResult } from './RoundResult';
import { download, primaryButton, secondaryButton, Section } from './Section';

const lastRound = lastRoundFile as Round | null;
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

type Shown = { round: Round; demo: boolean };

/** Tudo daqui fica só na memória da tela: recarregar a página apaga o arquivo e o resultado. */
export const FewShotSimulator: React.FC = () => {
  const confirm = useConfirm();
  const { unlocked, lock } = useStudy();
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [resolved, setResolved] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState<'estimate' | 'compare' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noDemo, setNoDemo] = useState(false);

  const rows = dataset?.rows ?? [];
  const contradictions = findContradictions(rows);
  const clean = dataset !== null && !dataset.problems.length && !contradictions.length;
  const testTotal = rows.filter((row) => row.grupo === 'teste').length;

  const load = (name: string, next: Dataset) => {
    setFileName(name);
    setDataset(next);
    setResolved(0);
    setShown(null);
    setError(null);
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.jsonl')) {
      return load(file.name, { rows: [], problems: [{ line: null, message: 'Envie um arquivo .jsonl.' }], maskedCpfs: 0 });
    }
    // Um arquivo enorme nem é lido.
    if (file.size > MAX_BYTES) return load(file.name, { rows: [], problems: [{ line: null, message: 'O arquivo passa de 200 KB.' }], maskedCpfs: 0 });
    load(file.name, parseDataset(await file.text()));
  };

  const run = async () => {
    if (!clean || busy) return;
    const jsonl = toJsonl(rows);
    setError(null);
    setBusy('estimate');
    try {
      const estimate = await fineTuningApi.estimate(jsonl);
      const ok = await confirm({
        title: 'Rodar a comparação de verdade?',
        message: (
          <>
            São {estimate.calls} chamadas ao {estimate.model}: {estimate.testCount} de teste, antes e depois. A entrada estimada é de{' '}
            {estimate.inputTokens.toLocaleString('pt-BR')} tokens, e o custo máximo estimado é de{' '}
            <strong>US$ {estimate.maxCostUsd.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}</strong>.
          </>
        ),
        confirmLabel: 'Rodar',
      });
      if (!ok) return;
      setBusy('compare');
      setShown({ round: await fineTuningApi.compare(jsonl), demo: false });
    } catch (err) {
      if (err instanceof FineTuningApiError && err.status === 401) lock();
      setError(err instanceof Error ? err.message : 'Não consegui rodar a comparação.');
    } finally {
      setBusy(null);
    }
  };

  const showDemo = () => {
    setNoDemo(!lastRound);
    if (lastRound) setShown({ round: lastRound, demo: true });
  };

  return (
    <>
      <Section title="04. Meus Exemplos (.jsonl)" note="Cláusulas de acordo coletivo que viram um JSON. O arquivo fica só na memória desta tela.">
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".jsonl"
            className="hidden"
            aria-label="Arquivo .jsonl"
            onChange={(e) => {
              void pickFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button type="button" className={primaryButton} disabled={busy !== null} onClick={() => fileInput.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Enviar arquivo
          </button>
          <button type="button" className={secondaryButton} disabled={busy !== null} onClick={() => load('exemplo.jsonl', parseDataset(sampleJsonl))}>
            <FileText className="h-3.5 w-3.5" /> Usar exemplo pronto
          </button>
          <button type="button" className={secondaryButton} onClick={() => download('modelo.jsonl', TEMPLATE_JSONL, 'application/x-ndjson')}>
            <Download className="h-3.5 w-3.5" /> Baixar modelo
          </button>
        </div>
        <p className="text-xs text-slate-500">Até 50 linhas e 200 KB. O exemplo pronto tem dados fictícios e uma contradição proposital.</p>

        {dataset && (
          <div className="space-y-3 text-xs" role="status">
            <div className="text-slate-800">
              <span className="font-medium [overflow-wrap:anywhere]">{fileName}</span>: {trainRows(rows).length} de treino e {testTotal} de teste.
              {testTotal > MAX_TEST_ROWS && ` A rodada usa só as ${MAX_TEST_ROWS} primeiras de teste.`}
            </div>
            {dataset.maskedCpfs > 0 && (
              <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-blue-900">
                {dataset.maskedCpfs === 1 ? '1 CPF foi trocado' : `${dataset.maskedCpfs} CPFs foram trocados`} por [CPF] antes de qualquer envio.
              </p>
            )}
            {dataset.problems.length > 0 && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900">
                <div className="font-medium">Corrija o arquivo e envie de novo:</div>
                <ul className="mt-1 space-y-0.5">
                  {dataset.problems.map((problem, i) => (
                    <li key={i} className="[overflow-wrap:anywhere]">
                      {problem.line ? `Linha ${problem.line}: ` : ''}
                      {problem.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {clean && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">Arquivo conferido, pronto para comparar.</p>}
          </div>
        )}
      </Section>

      <Section title="05. Contradições entre Especialistas" note="A mesma cláusula com respostas diferentes ensinaria duas regras ao modelo. Eu decido qual vale antes de rodar.">
        {contradictions.map((conflict) => (
          <ContradictionCard
            key={conflict.key}
            conflict={conflict}
            onResolve={(chosen) => {
              // Confere de novo: a versão C é digitada aqui e também pode trazer um CPF.
              const next = parseDataset(toJsonl(resolveContradiction(rows, conflict, chosen)));
              setDataset({ ...next, maskedCpfs: next.maskedCpfs + dataset!.maskedCpfs });
              setResolved((n) => n + 1);
              setShown(null);
            }}
          />
        ))}
        {contradictions.length === 0 && (
          <p className={`text-xs ${resolved ? 'text-emerald-900' : 'text-slate-500'}`} role="status">
            {!dataset
              ? 'Nenhum arquivo carregado ainda.'
              : resolved
                ? `${resolved === 1 ? 'Contradição resolvida.' : `${resolved} contradições resolvidas.`} Ficou uma linha só para cada cláusula.`
                : 'Nenhuma contradição nas linhas lidas.'}
          </p>
        )}
      </Section>

      <Section title="06. Comparar Antes e Depois" note="A mesma instrução e o mesmo modelo nos dois lados. Só o depois recebe os exemplos de treino, e nunca as linhas de teste.">
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer font-medium">Ver a instrução usada nos dois lados</summary>
          <pre className="mt-2 whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-2xs leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{INSTRUCTION}</pre>
        </details>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButton} disabled={!clean || !unlocked || busy !== null} onClick={() => void run()}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {busy === 'compare' ? 'Rodando…' : busy === 'estimate' ? 'Estimando o custo…' : 'Comparar antes e depois'}
          </button>
          <button type="button" className={secondaryButton} disabled={busy !== null} onClick={showDemo}>
            Modo demonstração
          </button>
        </div>
        <div className="space-y-1 text-xs text-slate-500">
          {!unlocked && <p>Para rodar de verdade, entre com a senha da área de estudo pelo ícone no canto da Home. A demonstração não precisa de senha.</p>}
          {!dataset && <p>Envie um arquivo ou use o exemplo pronto para liberar a comparação.</p>}
          {contradictions.length > 0 && <p className="text-amber-900">A comparação fica bloqueada enquanto houver contradição.</p>}
        </div>
        {noDemo && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950" role="status">Ainda não há rodada real salva para mostrar.</p>}
        {error && <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900" role="alert">{error}</p>}

        {shown && (
          <div className="space-y-4 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                <strong className="text-slate-900">{shown.demo ? 'Demonstração: rodada real salva' : 'Rodada real'}</strong> de {when(shown.round.ranAt)}, com{' '}
                {shown.round.model}
                {shown.demo ? '. Nenhuma chamada foi feita agora.' : '.'}
              </span>
              {!shown.demo && (
                <button type="button" className={secondaryButton} onClick={() => download('lastRound.json', JSON.stringify(shown.round, null, 2), 'application/json')}>
                  <Download className="h-3.5 w-3.5" /> Baixar rodada
                </button>
              )}
            </div>
            <RoundResult round={shown.round} />
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
              <p className="font-medium text-slate-900">Como ler estes números</p>
              <p>
                O antes não conhece os códigos da casa, como ATUALIZAR_PISO_NA_FOLHA, porque a instrução não os lista. Parte do ganho vem daí: ensinar o padrão é o
                papel dos exemplos. A linha “Sem contar a ação” mostra o resto do ganho. Com até {MAX_TEST_ROWS} testes, cada campo pesa muito, e repetir a rodada pode mudar o resultado.
              </p>
            </div>
          </div>
        )}
      </Section>
    </>
  );
};
