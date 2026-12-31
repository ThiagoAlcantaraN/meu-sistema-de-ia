import React, { useEffect, useRef, useState } from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { BOTAO, Cartao, Lista, Parte, Selo } from '../componentes/base';
import { CASES } from '../conteudo/cases';
import type { Case } from '../tipos';

const Conteudo: React.FC<{ caso: Case }> = ({ caso: c }) => {
  const [mais, setMais] = useState(false);
  return (
    <div className="space-y-4">
      <Parte titulo="Situação">{c.situacao}</Parte>
      <Parte titulo="O que fiz">{c.oQueFiz.length === 1 ? c.oQueFiz[0] : <Lista itens={c.oQueFiz} />}</Parte>
      <div className="rounded-md border-l-4 border-emerald-500 bg-emerald-50/60 px-3 py-2">
        <Parte titulo="Resultado">{c.resultado}</Parte>
      </div>
      <button type="button" aria-expanded={mais} onClick={() => setMais((v) => !v)} className={BOTAO}>
        {mais ? 'Ver menos' : 'Ver mais'}
      </button>
      {mais && (
        <div className="grid gap-4 md:grid-cols-3">
          <Parte titulo="Desafio">{c.desafio}</Parte>
          <Parte titulo="Decisão difícil">{c.decisaoDificil}</Parte>
          <Parte titulo="O que aprendi">{c.oQueAprendi}</Parte>
        </div>
      )}
    </div>
  );
};

/** Um case aberto por vez, e ele fica no endereço. */
export const Cases: React.FC<AbaProps> = ({ local, onIr }) => {
  const caseId = local.caseId ?? null;
  const lista = useRef<HTMLDivElement>(null);
  const primeira = useRef(true);

  // Quem chega pelo link vê o case no topo. Ao trocar de case, o anterior fecha e
  // pode empurrar o novo para fora da tela: aí ele volta para a vista.
  // Espera um quadro porque o App leva toda tela nova para o topo ao abrir.
  useEffect(() => {
    const quadro = requestAnimationFrame(() => {
      const aberto = lista.current?.querySelector('h3 [aria-expanded="true"]');
      if (aberto && (primeira.current || aberto.getBoundingClientRect().top < 0)) aberto.scrollIntoView({ block: 'start' });
      primeira.current = false;
    });
    return () => cancelAnimationFrame(quadro);
  }, [caseId]);

  return (
    <>
      <Selo origem="real" />
      <div ref={lista} className="space-y-3">
        {CASES.map((c) => (
          <Cartao
            key={c.id}
            titulo={c.titulo}
            linha={c.resumo}
            aberto={c.id === caseId}
            onAlternar={() => onIr({ aba: 'cases', caseId: c.id === caseId ? null : c.id })}
          >
            <Conteudo caso={c} />
          </Cartao>
        ))}
      </div>
    </>
  );
};
