import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Selo } from '../componentes/base';
import { Etapa } from '../componentes/Etapa';
import { LinhaDeEtapas } from '../componentes/LinhaDeEtapas';
import { CENARIO, FICTICIO, SUBTITULO } from '../conteudo/workflow';
import { ETAPAS, type EtapaId } from '../tipos';

export const Workflow: React.FC<AbaProps> = ({ local, onIr }) => {
  const etapa = local.etapa ?? ETAPAS[0].id;
  const trocar = (destino: EtapaId) => onIr({ aba: 'workflow', etapa: destino });
  return (
    <>
      <div className="space-y-1 text-sm leading-relaxed text-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-semibold text-slate-900">{SUBTITULO}</p>
          <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Selo origem="didatico" />
            {FICTICIO}
          </p>
        </div>
        <p>{CENARIO}</p>
      </div>
      <LinhaDeEtapas etapa={etapa} onTrocar={trocar} onAbrirUpstream={() => onIr({ aba: 'upstream' })} />
      <Etapa key={etapa} etapa={etapa} onTrocar={trocar} />
    </>
  );
};
