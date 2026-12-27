import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  conflictingFields,
  findContradictions,
  parseDataset,
  resolveContradiction,
  TEMPLATE_JSONL,
  testRows,
  toJsonl,
  trainRows,
  type ExampleRow,
} from '../../src/modules/fine-tuning/engine/dataset';
import { messageAfter, messageBefore } from '../../src/modules/fine-tuning/engine/prompt';

const sample = readFileSync('src/modules/fine-tuning/data/exemplo.jsonl', 'utf8');
const saida = { categoria: 'piso_salarial', estado: 'SP', tipo_clausula: 'reajuste', valor_anterior: 1, valor_novo: 2, acao_para_empresa: 'X' };
const row = (changes: Partial<ExampleRow> = {}): ExampleRow => ({ id: 'a', grupo: 'treino', especialista: 'A', entrada: 'Cláusula um', saida, ...changes });
const test = row({ id: 't', grupo: 'teste', entrada: 'Cláusula de teste' });
const messages = (text: string) => parseDataset(text).problems.map((p) => p.message);

describe('validação do arquivo de exemplos', () => {
  it('aceita o modelo para baixar', () => expect(parseDataset(TEMPLATE_JSONL).problems).toEqual([]));

  it('aponta a linha que não é JSON e segue conferindo as outras', () => {
    const { rows, problems } = parseDataset(`${JSON.stringify(row())}\n{quebrada\n\n${JSON.stringify(test)}`);
    expect(problems).toEqual([{ line: 2, message: 'Não é um JSON válido.' }]);
    expect(rows).toHaveLength(2);
  });

  it('diz qual campo falta, também dentro da saída', () => {
    const { especialista: _a, ...semEspecialista } = row();
    const { estado: _b, ...semEstado } = saida;
    expect(messages(JSON.stringify(semEspecialista))[0]).toContain('falta "especialista"');
    expect(messages(JSON.stringify({ ...row(), saida: semEstado }))[0]).toContain('falta "saida.estado"');
  });

  it('recusa valor em texto e grupo desconhecido', () => {
    expect(messages(JSON.stringify({ ...row(), saida: { ...saida, valor_novo: '2' } }))[0]).toContain('número ou null');
    expect(messages(JSON.stringify({ ...row(), grupo: 'validacao' }))[0]).toContain('"treino" ou "teste"');
  });

  it('aponta id repetido e linha repetida', () => {
    expect(messages(toJsonl([row(), row({ entrada: 'Outra' }), test]))).toEqual(['O id "a" já foi usado na linha 1.']);
    expect(messages(toJsonl([row(), row({ id: 'b', entrada: '  cláusula   UM ' }), test]))).toEqual(['Repete a cláusula e a saída da linha 1.']);
  });

  it('não deixa a mesma cláusula em treino e em teste', () => {
    expect(messages(toJsonl([row(), row({ id: 'b', grupo: 'teste' })]))[0]).toContain('em treino e em teste');
  });

  it('exige treino e teste', () => {
    expect(messages(toJsonl([row()]))).toEqual(['Falta pelo menos uma linha de teste.']);
    expect(messages(toJsonl([test]))).toEqual(['Falta pelo menos uma linha de treino.']);
  });

  it('mascara CPF com e sem pontuação, em qualquer texto da linha', () => {
    const { rows, maskedCpfs, problems } = parseDataset(
      toJsonl([row({ entrada: 'Empregado 123.456.789-09 e 12345678909', saida: { ...saida, acao_para_empresa: 'AVISAR 123.456.789-09' } }), test])
    );
    expect(problems).toEqual([]);
    expect(maskedCpfs).toBe(3);
    expect(rows[0].entrada).toBe('Empregado [CPF] e [CPF]');
    expect(rows[0].saida.acao_para_empresa).toBe('AVISAR [CPF]');
  });

  it('aceita 50 linhas e recusa 51, e recusa mais de 200 KB', () => {
    const many = (n: number) => toJsonl([test, ...Array.from({ length: n - 1 }, (_, i) => row({ id: `r${i}`, entrada: `Cláusula ${i}` }))]);
    expect(messages(many(50))).toEqual([]);
    expect(messages(many(51))[0]).toContain('51 linhas');
    expect(messages(toJsonl([row({ entrada: 'á'.repeat(103_000) }), test]))).toEqual(['O arquivo passa de 200 KB.']);
  });
});

describe('contradições', () => {
  it('não confunde ordem dos campos com saída diferente', () => {
    const reordered = Object.fromEntries(Object.entries(saida).reverse()) as unknown as typeof saida;
    expect(findContradictions([row(), row({ id: 'b', saida: reordered })])).toEqual([]);
  });

  it('acha a mesma cláusula com saídas diferentes e troca as duas pela escolhida', () => {
    const b = row({ id: 'b', especialista: 'B', entrada: 'CLÁUSULA  um', saida: { ...saida, valor_novo: 3 } });
    const rows = [row({ id: 'z', entrada: 'Outra' }), row(), b, test];
    const [conflict] = findContradictions(rows);
    expect(conflict.rows.map((r) => r.especialista)).toEqual(['A', 'B']);
    expect(conflictingFields(conflict.rows)).toEqual(['valor_novo']);
    const resolved = resolveContradiction(rows, conflict, b);
    expect(resolved.map((r) => r.id)).toEqual(['z', 'b', 't']);
    expect(findContradictions(resolved)).toEqual([]);
  });
});

describe('exemplo pronto', () => {
  const { rows, problems } = parseDataset(sample);

  it('tem 12 linhas de treino, 5 de teste e uma contradição entre A e B', () => {
    expect(problems).toEqual([]);
    expect(trainRows(rows)).toHaveLength(12);
    expect(testRows(rows)).toHaveLength(5);
    const conflicts = findContradictions(rows);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].rows.map((r) => r.especialista)).toEqual(['A', 'B']);
    expect(new Set(rows.map((r) => r.saida.categoria))).toEqual(new Set(['piso_salarial', 'vale_alimentacao', 'vale_transporte', 'escala']));
  });

  it('nunca leva uma linha de teste para os exemplos', () => {
    for (const current of testRows(rows)) {
      const prompt = messageAfter(rows, current);
      for (const other of testRows(rows)) expect(prompt.includes(other.entrada)).toBe(other.id === current.id);
      for (const example of trainRows(rows)) {
        expect(prompt).toContain(example.entrada);
        expect(messageBefore(current)).not.toContain(example.entrada);
      }
    }
  });

  it('usa no máximo 5 linhas de teste', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ ...test, id: `t${i}` }));
    expect(testRows(seven)).toHaveLength(5);
  });
});
