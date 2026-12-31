import React, { useId, useState } from 'react';
import { numeroDe, testeAB } from '../calculos';
import { EXEMPLO_AB, NOTA_AB, ORIGEM_CALCULADORAS } from '../conteudo/calculadoras';
import { Cartao } from './base';

const Campo: React.FC<{ rotulo: string; valor: string; passo: number; onMudar: (valor: string) => void }> = ({ rotulo, valor, passo, onMudar }) => {
  const id = useId();
  return (
    <div className="flex flex-col justify-end">
      <label htmlFor={id} className="mb-1 text-xs font-medium text-slate-700">
        {rotulo}
      </label>
      <input
        id={id}
        type="number"
        min={0}
        step={passo}
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      />
    </div>
  );
};

export const CalculadoraAB: React.FC = () => {
  const [conversao, setConversao] = useState(String(EXEMPLO_AB.conversao));
  const [aumento, setAumento] = useState(String(EXEMPLO_AB.aumento));
  const [visitantes, setVisitantes] = useState(String(EXEMPLO_AB.visitantesPorDia));
  const r = testeAB({ conversao: numeroDe(conversao), aumento: numeroDe(aumento), visitantesPorDia: numeroDe(visitantes) });

  return (
    <Cartao titulo="Calculadora de teste A/B" origem={ORIGEM_CALCULADORAS}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Conversão atual (%)" valor={conversao} passo={0.5} onMudar={setConversao} />
        <Campo rotulo="Aumento mínimo que interessa (pontos percentuais)" valor={aumento} passo={0.5} onMudar={setAumento} />
        <Campo rotulo="Visitantes por dia no teste (soma dos dois grupos)" valor={visitantes} passo={100} onMudar={setVisitantes} />
      </div>
      <div aria-live="polite">
        {r.ok === true ? (
          <dl className="grid grid-cols-2 gap-3">
            {[
              { rotulo: 'pessoas por grupo', valor: r.porGrupo },
              { rotulo: r.dias === 1 ? 'dia de teste' : 'dias de teste', valor: r.dias },
            ].map((s, i) => (
              <div key={i} className="flex flex-col-reverse justify-end rounded-md bg-slate-50 p-3">
                <dt className="text-xs text-slate-600">{s.rotulo}</dt>
                <dd className="text-2xl font-semibold text-slate-900 [overflow-wrap:anywhere]">{s.valor.toLocaleString('pt-BR')}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{r.erro}</p>
        )}
      </div>
      <p className="text-sm text-slate-600">Conta feita com 95% de confiança e 80% de poder. {NOTA_AB}</p>
    </Cartao>
  );
};
