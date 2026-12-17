/**
 * Amostras ilustrativas do dataset de Fine-tuning (formato chat/JSONL),
 * comparando a saída do modelo base com a saída esperada após o ajuste.
 */
export interface FineTuningSample {
  id: string;
  domain: string;
  split: 'treino' | 'validacao';
  piiSanitized: boolean;
  systemPrompt: string;
  userInput: string;
  baseModelOutput: string;
  fineTunedOutput: string;
}

export const FINE_TUNING_SAMPLES: FineTuningSample[] = [
  {
    id: 'ft-01',
    domain: 'Extração Estruturada de SLA',
    split: 'treino',
    piiSanitized: true,
    systemPrompt:
      'Extraia exclusivamente severidade, prazo máximo e responsável em JSON estrito.',
    userInput:
      'O componente API Gateway é Tier 0 e exige resposta de 15 minutos pela equipe Plataforma Core.',
    baseModelOutput:
      'Claro! De acordo com o texto informado, o API Gateway tem criticidade Tier 0 e o time Plataforma Core deve responder em 15 minutos.',
    fineTunedOutput:
      '{"componente":"API Gateway","tier":"Tier 0","prazo_sev1_min":15,"responsavel":"Plataforma Core"}',
  },
  {
    id: 'ft-02',
    domain: 'Classificação de Risco MED',
    split: 'treino',
    piiSanitized: true,
    systemPrompt:
      'Classifique a ocorrência regulatória segundo a Resolução BCB nº 103 sem texto explicativo.',
    userInput:
      'Recebedor atingiu 0,48% de contestações sobre o volume diário após janela de liquidação.',
    baseModelOutput:
      'Esse índice de 0,48% parece acima do normal. Recomendo verificar os alertas de compliance do recebedor.',
    fineTunedOutput:
      '{"categoria":"ALERTA_COMPLIANCE_MED","limiar_excedido":true,"taxa_observada_pct":0.48,"acao":"NOTIFICAR_GRC"}',
  },
  {
    id: 'ft-03',
    domain: 'Normalização de Parecer LGPD',
    split: 'validacao',
    piiSanitized: true,
    systemPrompt:
      'Padronize o parecer técnico em no máximo duas frases objetivas citando retenção.',
    userInput:
      'Logs de prompt contendo CPF mascarado do titular na rota de consulta cadastral.',
    baseModelOutput:
      'Os logs possuem CPF mascarado. Isso ajuda na privacidade conforme a LGPD e deve ser guardado conforme política.',
    fineTunedOutput:
      'Registro em conformidade: identificador pessoal mascarado via tokenização reversível em cofre seguro. Retenção obrigatória configurada para 5 anos em trilha auditável.',
  },
];
