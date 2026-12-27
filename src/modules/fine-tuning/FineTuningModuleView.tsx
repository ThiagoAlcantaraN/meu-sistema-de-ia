import React, { useState } from 'react';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { FINE_TUNING_SAMPLES, type FineTuningSample } from './fineTuningSamples';

interface FineTuningModuleViewProps {
  onBackHome: () => void;
}

export const FineTuningModuleView: React.FC<FineTuningModuleViewProps> = ({
  onBackHome,
}) => {
  const [selectedSampleId, setSelectedSampleId] = useState<string>(
    FINE_TUNING_SAMPLES[0].id
  );
  const [epochs, setEpochs] = useState<number>(3);
  const [loraRank, setLoraRank] = useState<number>(16);
  const [piiFilterEnabled, setPiiFilterEnabled] = useState<boolean>(true);

  const selectedSample: FineTuningSample =
    FINE_TUNING_SAMPLES.find((s) => s.id === selectedSampleId) ??
    FINE_TUNING_SAMPLES[0];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span>Fine-tuning</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Fine-tuning — Especialização de Estilo, Formato e Domínio
          </h1>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
          Dataset: {FINE_TUNING_SAMPLES.length} exemplos curados (JSONL)
        </div>
      </div>

      {/* Princípios arquiteturais */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            01. Quando Aplicar Fine-tuning vs. RAG
          </h2>
          <span className="text-xs text-slate-500">
            Separei forma (pesos) de fato (contexto recuperado)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs border-t border-slate-200 pt-4">
          <div>
            <div className="font-medium text-slate-500 mb-1">O que escolhi treinar</div>
            <div className="text-slate-800 leading-relaxed">
              Formato JSON estrito, taxonomia regulatória interna e redução de tokens de instrução no prompt.
            </div>
          </div>
          <div>
            <div className="font-medium text-slate-500 mb-1">O que deixei fora do treino</div>
            <div className="text-slate-800 leading-relaxed">
              Regras que mudam semanalmente, saldos contratuais ou documentos com restrição individual de acesso RBAC.
            </div>
          </div>
          <div>
            <div className="font-medium text-slate-500 mb-1">Conformidade LGPD</div>
            <div className="text-slate-800 leading-relaxed">
              Todo lote passa por sanitização DLP/PII antes do treinamento supervisionado (SFT / LoRA).
            </div>
          </div>
        </div>
      </section>

      {/* Parâmetros simulados de treinamento */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-center">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                Épocas (SFT)
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {epochs} épocas
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={epochs}
              onChange={(e) => setEpochs(Number(e.target.value))}
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Rank do Adaptador LoRA</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                r = {loraRank}
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={64}
              step={8}
              value={loraRank}
              onChange={(e) => setLoraRank(Number(e.target.value))}
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-xs font-medium text-slate-700">
              Sanitização obrigatória de PII (DLP)
            </span>
            <button
              type="button"
              onClick={() => setPiiFilterEnabled((prev) => !prev)}
              className={`rounded px-2.5 py-1 text-xs font-mono font-medium transition-colors ${
                piiFilterEnabled
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {piiFilterEnabled ? 'Ativo' : 'Desativado'}
            </button>
          </div>
        </div>
      </section>

      {/* Curadoria de Dataset e Comparativo Base vs Fine-tuned */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              02. Exemplos Curados (JSONL)
            </h2>
            <p className="text-xs text-slate-500">
              Selecione um registro para comparar o modelo base com o modelo ajustado.
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {FINE_TUNING_SAMPLES.map((sample) => {
              const active = sample.id === selectedSample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => setSelectedSampleId(sample.id)}
                  className={`w-full p-4 text-left transition-colors ${
                    active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold">{sample.domain}</span>
                    <span
                      className={`font-mono text-2xs ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {sample.split} · {sample.id}
                    </span>
                  </div>
                  <p
                    className={`text-xs line-clamp-2 ${
                      active ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {sample.userInput}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                03. Comparativo de Saída ({selectedSample.domain})
              </h2>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Configuração: {epochs} épocas · LoRA r={loraRank} · DLP{' '}
                {piiFilterEnabled ? 'verificado' : 'pendente'}
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="font-medium text-slate-500 mb-1">
                Instrução de Sistema + Entrada do Usuário
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-slate-800">
                <div className="font-mono text-2xs text-slate-500">
                  system: {selectedSample.systemPrompt}
                </div>
                <div>user: {selectedSample.userInput}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="font-medium text-slate-500 mb-1.5">
                  Modelo Base (Sem Fine-tuning)
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 min-h-[110px]">
                  {selectedSample.baseModelOutput}
                </div>
              </div>

              <div>
                <div className="font-medium text-slate-900 mb-1.5">
                  Modelo Ajustado (Alvo JSONL / SFT)
                </div>
                <pre className="rounded-md border border-slate-200 bg-slate-900 p-3 font-mono text-2xs leading-relaxed text-slate-100 whitespace-pre-wrap [overflow-wrap:anywhere] min-h-[110px]">
                  {selectedSample.fineTunedOutput}
                </pre>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
