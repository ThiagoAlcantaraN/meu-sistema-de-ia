import React, { useEffect, useRef, useState } from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Cartao, FOCO, Lista, Parte } from '../componentes/base';
import { CASES } from '../conteudo/cases';

const ETIQUETAS = [...new Set(CASES.flatMap((c) => c.etiquetas))];

export const Cases: React.FC<AbaProps> = ({ caseId, onIr }) => {
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const primeira = useRef(true);
  const visiveis = CASES.filter((c) => !etiqueta || c.etiquetas.includes(etiqueta));

  // Quem chega pelo link vê o case no topo. Ao trocar de case, o anterior fecha e
  // pode empurrar o novo para fora da tela: aí ele volta para a vista.
  // Espera um quadro porque o App leva toda tela nova para o topo ao abrir.
  useEffect(() => {
    const quadro = requestAnimationFrame(() => {
      const aberto = lista.current?.querySelector('[aria-expanded="true"]');
      if (aberto && (primeira.current || aberto.getBoundingClientRect().top < 0)) aberto.scrollIntoView({ block: 'start' });
      primeira.current = false;
    });
    return () => cancelAnimationFrame(quadro);
  }, [caseId]);

  return (
    <>
      <div role="group" aria-label="Filtrar por competência" className="flex flex-wrap gap-2">
        {[null, ...ETIQUETAS].map((e) => (
          <button
            key={e ?? 'todos'}
            type="button"
            aria-pressed={etiqueta === e}
            onClick={() => setEtiqueta(e)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${FOCO} ${
              etiqueta === e ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {e ?? 'Todos'}
          </button>
        ))}
      </div>
      <div ref={lista} className="space-y-3">
        {visiveis.map((c) => (
          <Cartao
            key={c.id}
            titulo={c.titulo}
            linha={c.resumo}
            origem={c.origem}
            aberto={c.id === caseId}
            onAlternar={() => onIr({ aba: 'cases', caseId: c.id === caseId ? null : c.id })}
            extra={
              <span className="flex flex-wrap gap-1.5 pt-1">
                {c.etiquetas.map((e) => (
                  <span key={e} className="rounded border border-slate-200 px-1.5 py-0.5 text-2xs font-normal text-slate-600">
                    {e}
                  </span>
                ))}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Parte titulo="Situação">{c.situacao}</Parte>
                <Parte titulo="Desafio">{c.desafio}</Parte>
              </div>
              <Parte titulo="O que fiz">{c.oQueFiz.length === 1 ? c.oQueFiz[0] : <Lista itens={c.oQueFiz} />}</Parte>
              <div className="space-y-3 rounded-md border-l-4 border-emerald-500 bg-emerald-50/60 px-3 py-2">
                <Parte titulo="Resultado">{c.resultado}</Parte>
                {c.comoFoiMedido && <Parte titulo="Como foi medido">{c.comoFoiMedido}</Parte>}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Parte titulo="Decisão difícil">{c.decisaoDificil}</Parte>
                <Parte titulo="O que aprendi">{c.oQueAprendi}</Parte>
              </div>
            </div>
          </Cartao>
        ))}
      </div>
    </>
  );
};
