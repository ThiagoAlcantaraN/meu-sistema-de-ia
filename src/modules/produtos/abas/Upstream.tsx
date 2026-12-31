import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, Selo, Tabela } from '../componentes/base';
import { Quadro } from '../componentes/Quadro';
import { CAMINHO_DA_IDEIA, COM_IA, COMPARACAO, FIM_DA_IDEIA, FRASE, MOMENTO, SINAIS } from '../conteudo/upstream';
import { FICTICIO } from '../conteudo/workflow';

export const Upstream: React.FC<AbaProps> = ({ onIr }) => (
  <>
    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <Selo origem="didatico" />
      {FICTICIO}
    </p>

    <Bloco titulo="O que é">
      <p className="border-l-4 border-blue-600 pl-3 text-base font-medium leading-relaxed text-slate-900">{FRASE}</p>
      <Tabela rotulo="Upstream e downstream" {...COMPARACAO} />
      <p className="text-sm leading-relaxed text-slate-800">
        <strong className="font-semibold">Por que importa mais com IA:</strong> {COM_IA}
      </p>
    </Bloco>

    <Bloco titulo="O quadro de upstream" lado={MOMENTO}>
      <Quadro onVerCard={() => onIr({ aba: 'workflow', etapa: 'card' })} />
    </Bloco>

    <Bloco titulo="Uma ideia atravessando o upstream">
      <ol className="grid gap-4 lg:grid-cols-4 lg:gap-0">
        {CAMINHO_DA_IDEIA.map((p, i) => (
          <li key={p.titulo} className="relative min-w-0 pl-9 text-sm leading-relaxed lg:pl-0 lg:pr-5 lg:pt-9">
            <span className="absolute bottom-[-1rem] left-3 top-0 w-0.5 bg-slate-200 lg:bottom-auto lg:left-0 lg:right-0 lg:top-3 lg:h-0.5 lg:w-auto" aria-hidden="true" />
            <span className="absolute left-0 top-0 grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-2xs font-semibold text-white">{i + 1}</span>
            <strong className="block font-semibold text-slate-900">{p.titulo}</strong>
            <span className="text-slate-700">{p.texto}</span>
          </li>
        ))}
      </ol>
      <p className="relative rounded-md bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900">{FIM_DA_IDEIA}</p>
    </Bloco>

    <Bloco titulo="Como saber se o upstream vai bem">
      <Tabela rotulo="Sinais do upstream" {...SINAIS} larguraMinima="min-w-[560px]" />
    </Bloco>
  </>
);
