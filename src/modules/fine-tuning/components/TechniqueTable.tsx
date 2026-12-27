import React from 'react';
import { Section } from './Section';

const TECHNIQUES = [
  {
    name: 'Few-shot',
    what: 'Exemplos prontos vão no prompt, a cada pergunta. O modelo continua o mesmo.',
    when: 'Para ensinar um padrão com poucos exemplos e poder mudar no mesmo dia. É por onde eu começo.',
    cost: 'Nada para começar. Cada chamada fica mais cara, porque os exemplos são cobrados toda vez.',
  },
  {
    name: 'Fine-tuning',
    what: 'O modelo é treinado de novo com muitos exemplos, e os pesos dele mudam.',
    when: 'Quando a tarefa é estável, tem muito volume e o few-shot não chegou na qualidade ou ficou caro.',
    cost: 'Alto no começo: preparar os dados, treinar, avaliar e hospedar. Depois, o prompt fica menor.',
  },
  {
    name: 'RAG',
    what: 'O sistema busca trechos dos meus documentos e o modelo responde com base neles.',
    when: 'Quando a resposta depende de um fato que muda ou que precisa de fonte.',
    cost: 'Indexar os documentos, manter o banco vetorial e pagar os trechos em cada pergunta.',
  },
];

export const TechniqueTable: React.FC = () => (
  <Section title="07. Few-shot x Fine-tuning x RAG" note="Como eu escolho entre as três. Elas também podem ser usadas juntas.">
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
      {TECHNIQUES.map((item) => (
        <div key={item.name} className="rounded-md border border-slate-200 p-3 space-y-2 leading-relaxed text-slate-800">
          <h3 className="font-semibold text-slate-900">{item.name}</h3>
          <p><span className="font-medium text-slate-500">O que é: </span>{item.what}</p>
          <p><span className="font-medium text-slate-500">Quando usar: </span>{item.when}</p>
          <p><span className="font-medium text-slate-500">Custo: </span>{item.cost}</p>
        </div>
      ))}
    </div>
  </Section>
);
