import { describe, expect, it } from 'vitest';
import { RECORDED_ANSWER } from '../../src/modules/rag/data/recordedAnswer';
import { markShared, timelineOf, writtenAt } from '../../src/modules/rag/engine/answerReplay';

describe('a cena da etapa Respostas', () => {
  const { answer, top } = RECORDED_ANSWER;
  const line = timelineOf(answer);

  it('escreve aos poucos, em palavras inteiras, até a resposta completa', () => {
    expect(writtenAt(answer, line.writing - 1, line)).toBe('');
    let before = 0;
    for (let t = line.writing; t < line.checking; t += 200) {
      const text = writtenAt(answer, t, line);
      expect((text.match(/\*\*/g) ?? []).length % 2).toBe(0);
      const plain = text.replace(/\*+$/, '');
      expect(answer.startsWith(plain)).toBe(true);
      expect(plain.length).toBeGreaterThanOrEqual(before - 2);
      before = plain.length;
    }
    expect(writtenAt(answer, line.checking, line)).toBe(answer);
  });

  it('marca no 1º do reranking os números que já saíram na resposta', () => {
    const shared = (written: string) => markShared(top[0].content, written).filter((p) => p.shared).map((p) => p.text);
    expect(shared('')).toEqual([]);
    expect(shared('a taxa é de 11,79% ao mês')).toEqual([]);
    expect(shared(answer)).toEqual(['1,79%', '60 meses', '70%']);
    expect(markShared(top[0].content, answer).map((p) => p.text).join('')).toBe(top[0].content);
  });
});
