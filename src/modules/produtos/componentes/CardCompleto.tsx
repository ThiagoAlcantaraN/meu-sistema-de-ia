import React, { useState } from 'react';
import { BookOpen, Copy, FileText, Lightbulb } from 'lucide-react';
import { lerCard, paraCopiar, type Trecho } from '../card';
import { CAMPOS, CORPO, MODELO_EM_BRANCO, PORQUES } from '../conteudo/card';
import { BOTAO } from './base';

const CARD = lerCard(CORPO);

/** Se o navegador negar a área de transferência, copia pela seleção de um campo escondido. */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const foco = document.activeElement as HTMLElement | null;
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.readOnly = true;
    campo.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(campo);
    campo.select();
    const copiou = document.execCommand('copy');
    campo.remove();
    foco?.focus({ preventScroll: true });
    return copiou;
  }
}

const EmLinha: React.FC<{ texto: string }> = ({ texto }) => (
  <>
    {texto.split(/(`[^`]+`)/).map((parte, i) =>
      i % 2 ? (
        <code key={i} className="rounded bg-slate-100 px-1 font-mono text-xs [overflow-wrap:anywhere]">
          {parte.slice(1, -1)}
        </code>
      ) : (
        parte
      )
    )}
  </>
);

const TrechoView: React.FC<{ trecho: Trecho; titulo: string }> = ({ trecho: t, titulo }) => {
  switch (t.tipo) {
    case 'paragrafo':
      return (
        <p className="[overflow-wrap:anywhere]">
          {t.linhas.map((l, i) => (
            <span key={i} className={`block ${/^CA\d+\./.test(l) ? 'font-semibold text-slate-900' : ''}`}>
              <EmLinha texto={l} />
            </span>
          ))}
        </p>
      );
    case 'lista':
      return (
        <ul className="list-disc space-y-1 pl-5">
          {t.itens.map((i) => (
            <li key={i}>
              <EmLinha texto={i} />
            </li>
          ))}
        </ul>
      );
    case 'codigo':
      return (
        <pre tabIndex={0} role="region" aria-label={`Exemplo de ${titulo}`} className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-2xs leading-relaxed text-slate-100">
          {t.texto}
        </pre>
      );
    case 'tabela':
      return (
        <div tabIndex={0} role="region" aria-label={titulo} className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[360px] text-left">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                {t.cabecalho.map((c) => (
                  <th key={c} scope="col" className="px-3 py-1.5 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {t.linhas.map((l) => (
                <tr key={l[0]}>
                  {l.map((c, i) => (
                    <td key={i} className="px-3 py-1.5 align-top">
                      <EmLinha texto={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
};

const Campos: React.FC<{ className: string }> = ({ className }) => (
  <dl className={className}>
    {CAMPOS.map((c) => (
      <div key={c.rotulo} className="min-w-0">
        <dt className="text-2xs text-slate-500">{c.rotulo}</dt>
        <dd className="text-xs font-medium text-slate-900">{c.valor}</dd>
      </div>
    ))}
  </dl>
);

const Porque: React.FC<{ numero: number }> = ({ numero }) => (
  <div className="space-y-1.5 self-start rounded-md border border-amber-200 bg-amber-50 p-2.5 text-2xs leading-snug text-slate-800">
    <p>
      <strong className="block font-semibold text-amber-900">Para a pessoa</strong>
      {PORQUES[numero].pessoa}
    </p>
    <p>
      <strong className="block font-semibold text-amber-900">Para a IA</strong>
      {PORQUES[numero].ia}
    </p>
  </div>
);

/** O card como em um quadro de tarefas. Com o porquê ligado, a lateral troca os campos pelas notas. */
export const CardCompleto: React.FC = () => {
  const [porque, setPorque] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);

  const copiar = async (texto: string, sucesso: string) => {
    setAviso((await copiarTexto(texto)) ? { texto: sucesso } : { texto: 'Não foi possível copiar. Tente de novo.', erro: true });
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" className={BOTAO} onClick={() => copiar(paraCopiar(CORPO, CAMPOS), 'Card copiado.')}>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copiar card
        </button>
        <button type="button" className={BOTAO} onClick={() => copiar(paraCopiar(MODELO_EM_BRANCO), 'Modelo copiado.')}>
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Copiar modelo em branco
        </button>
        <button type="button" aria-pressed={porque} className={`${BOTAO} aria-pressed:border-amber-400 aria-pressed:bg-amber-100`} onClick={() => setPorque((v) => !v)}>
          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
          Mostrar o porquê
        </button>
        <span role="status" className={`text-xs ${aviso?.erro ? 'text-rose-800' : 'text-emerald-800'}`}>
          {aviso?.texto}
        </span>
      </div>

      <article data-card className="overflow-hidden rounded-md border border-slate-300 text-sm leading-relaxed text-slate-800">
        <header className="space-y-1.5 border-b border-l-4 border-b-slate-200 border-l-blue-600 bg-slate-50 px-4 py-3">
          <p className="flex items-center gap-1.5 text-2xs font-semibold text-blue-800">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {CAMPOS[0].valor}
          </p>
          <h4 className="text-base font-semibold leading-snug text-slate-900">{CARD.titulo}</h4>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              {CAMPOS[1].valor}
            </span>
            <span>Responsável: não atribuído</span>
          </p>
        </header>
        <div className={porque ? '' : 'sm:grid sm:grid-cols-[minmax(0,1fr)_170px]'}>
          <Campos
            className={`gap-3 border-b border-slate-200 bg-slate-50/60 p-4 ${
              porque ? 'grid grid-cols-2 sm:grid-cols-4' : 'grid grid-cols-2 content-start sm:order-2 sm:grid-cols-1 sm:border-b-0 sm:border-l'
            }`}
          />
          <div className="min-w-0 space-y-5 p-4">
            {CARD.partes.map((p) => (
              <section key={p.numero} className={porque ? 'grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_190px]' : ''}>
                <div className="min-w-0 space-y-2">
                  <h5 className="font-display font-semibold text-slate-900">
                    {p.numero}. {p.titulo}
                  </h5>
                  {p.trechos.map((t, i) => (
                    <TrechoView key={i} trecho={t} titulo={p.titulo} />
                  ))}
                </div>
                {porque && <Porque numero={p.numero} />}
              </section>
            ))}
          </div>
        </div>
      </article>
    </>
  );
};
