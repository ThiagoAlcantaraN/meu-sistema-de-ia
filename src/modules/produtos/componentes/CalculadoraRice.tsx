import React, { useEffect, useRef, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { ESFORCO_MINIMO, numeroDe, ordenarPorNota, rice } from '../calculos';
import { CONFIANCAS, IMPACTOS, INICIATIVAS, NOTA_RICE, ORIGEM_CALCULADORAS } from '../conteudo/calculadoras';
import { Cartao, BOTAO, FOCO } from './base';

/** Alcance e esforço ficam como texto, para dar para apagar e digitar de novo. */
interface Linha {
  id: number;
  nome: string;
  alcance: string;
  impacto: number;
  confianca: number;
  esforco: string;
}

const exemplo = (): Linha[] => INICIATIVAS.map((i, id) => ({ ...i, id, alcance: String(i.alcance), esforco: String(i.esforco) }));

const CAMPO =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 aria-[invalid=true]:border-rose-500 aria-[invalid=true]:bg-rose-50';

export const CalculadoraRice: React.FC = () => {
  const [linhas, setLinhas] = useState<Linha[]>(exemplo);
  const proximoId = useRef(INICIATIVAS.length);
  const [nova, setNova] = useState<number | null>(null);
  const corpo = useRef<HTMLTableSectionElement>(null);

  // A linha nova entra no fim, porque ainda não tem nota: o cursor vai até ela.
  useEffect(() => {
    if (nova !== null) corpo.current?.querySelector<HTMLInputElement>(`[data-nome="${nova}"]`)?.select();
  }, [nova]);

  const ordenadas = ordenarPorNota(
    linhas.map((l) => ({
      ...l,
      nota: rice({ alcance: numeroDe(l.alcance), impacto: l.impacto, confianca: l.confianca, esforco: numeroDe(l.esforco) }),
    }))
  );
  const maior = Math.max(...ordenadas.map((l) => l.nota ?? 0), 0);
  const temErro = ordenadas.some((l) => l.nota === null);

  const mudar = (id: number, parte: Partial<Linha>) => setLinhas((todas) => todas.map((l) => (l.id === id ? { ...l, ...parte } : l)));
  const adicionar = () => {
    const id = proximoId.current++;
    setLinhas((todas) => [...todas, { id, nome: 'Nova iniciativa', alcance: '0', impacto: 1, confianca: 0.8, esforco: '1' }]);
    setNova(id);
  };

  return (
    <Cartao titulo="Calculadora RICE" origem={ORIGEM_CALCULADORAS}>
      <p className="font-mono text-xs text-slate-600">RICE = (Alcance x Impacto x Confiança) / Esforço</p>
      <div className={`relative overflow-x-auto rounded-md ${FOCO}`} tabIndex={0} role="region" aria-label="Iniciativas, da maior nota para a menor">
        <table className="w-full min-w-[860px] table-fixed text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 align-bottom text-xs text-slate-500">
              <th scope="col" className="w-8 py-2 font-medium">
                <span className="sr-only">Posição</span>
              </th>
              <th scope="col" className="w-60 py-2 pr-3 font-medium">Iniciativa</th>
              <th scope="col" className="w-28 py-2 pr-3 font-medium">Alcance (pessoas por trimestre)</th>
              <th scope="col" className="w-32 py-2 pr-3 font-medium">Impacto</th>
              <th scope="col" className="w-24 py-2 pr-3 font-medium">Confiança</th>
              <th scope="col" className="w-24 py-2 pr-3 font-medium">Esforço (pessoas-mês)</th>
              <th scope="col" className="py-2 pr-3 font-medium">RICE</th>
              <th scope="col" className="w-10 py-2">
                <span className="sr-only">Remover</span>
              </th>
            </tr>
          </thead>
          <tbody ref={corpo} className="divide-y divide-slate-100">
            {ordenadas.map((l, i) => {
              const alcance = numeroDe(l.alcance);
              return (
                <tr key={l.id}>
                  <td className="font-mono text-xs text-slate-500">{i + 1}</td>
                  <td className="py-2 pr-3">
                    <input
                      className={CAMPO}
                      data-nome={l.id}
                      aria-label={`Nome da iniciativa ${i + 1}`}
                      title={l.nome}
                      value={l.nome}
                      maxLength={80}
                      onChange={(e) => mudar(l.id, { nome: e.target.value })}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      className={CAMPO}
                      type="number"
                      min={0}
                      step={1}
                      aria-label={`Alcance de ${l.nome}`}
                      aria-invalid={!Number.isInteger(alcance) || alcance < 0}
                      value={l.alcance}
                      onChange={(e) => mudar(l.id, { alcance: e.target.value })}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <select className={CAMPO} aria-label={`Impacto de ${l.nome}`} value={l.impacto} onChange={(e) => mudar(l.id, { impacto: Number(e.target.value) })}>
                      {IMPACTOS.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-3">
                    <select className={CAMPO} aria-label={`Confiança de ${l.nome}`} value={l.confianca} onChange={(e) => mudar(l.id, { confianca: Number(e.target.value) })}>
                      {CONFIANCAS.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      className={CAMPO}
                      type="number"
                      min={ESFORCO_MINIMO}
                      step={0.5}
                      aria-label={`Esforço de ${l.nome}`}
                      aria-invalid={!(numeroDe(l.esforco) >= ESFORCO_MINIMO)}
                      value={l.esforco}
                      onChange={(e) => mudar(l.id, { esforco: e.target.value })}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <div data-nota className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {l.nota === null ? 'sem nota' : l.nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100" aria-hidden="true">
                      <div className="h-2 rounded-full bg-blue-700" style={{ width: `${maior ? ((l.nota ?? 0) / maior) * 100 : 0}%` }} />
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Remover ${l.nome}`}
                      title="Remover"
                      onClick={() => setLinhas((todas) => todas.filter((o) => o.id !== l.id))}
                      className={`rounded-md p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 ${FOCO}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!linhas.length && <p className="text-sm text-slate-600">Nenhuma iniciativa. Adicione uma ou volte ao exemplo.</p>}
      {temErro && (
        <p role="alert" className="text-sm text-rose-700">
          O alcance é um número inteiro a partir de 0, e o esforço começa em 0,5.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BOTAO} onClick={adicionar}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar iniciativa
        </button>
        <button type="button" className={BOTAO} onClick={() => setLinhas(exemplo())}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar ao exemplo
        </button>
      </div>
      <p className="rounded-md border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800">{NOTA_RICE}</p>
    </Cartao>
  );
};
