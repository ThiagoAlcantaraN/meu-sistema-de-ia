/**
 * Skills que o Claude Code usou para construir este projeto.
 * Uma Skill é uma pasta com um SKILL.md (nome, descrição e instruções) e, se
 * precisar, scripts e referências. O Claude lê só a descrição de cada Skill e
 * carrega o resto quando a tarefa pede.
 */

export interface SkillEntry {
  name: string;
  title: string;
  origin: string;
  /** Onde a Skill fica instalada. */
  scope: 'Embutida no Claude Code' | 'Projeto' | 'Usuário';
  summary: string;
  /** Onde ela entrou neste projeto; vazio enquanto só estiver instalada. */
  usedFor: string[];
  /** Repositório de origem, nas Skills de terceiros. */
  sourceUrl?: string;
  license?: string;
  files?: { label: string; path: string }[];
}

export const SKILLS: SkillEntry[] = [
  {
    name: 'claude-api',
    title: 'Claude API',
    origin: 'Anthropic',
    scope: 'Embutida no Claude Code',
    summary:
      'Referência atualizada da API do Claude: modelos, preços, parâmetros, tool use, cache e migração entre modelos. Uso para não escrever código com um formato antigo da API.',
    usedFor: [
      'Chamadas ao Claude Opus 5.5 com esforço baixo e fallback automático quando o modelo recusa',
      'Laço de tool use da tela de MCP (tool_use e tool_result)',
      'Preços por milhão de tokens usados no bloco de custos da pipeline',
    ],
    files: [
      { label: 'server/ai/answer.ts', path: 'server/ai/answer.ts' },
      { label: 'server/routes/mcp.ts', path: 'server/routes/mcp.ts' },
      { label: 'server/ai/pricing.ts', path: 'server/ai/pricing.ts' },
    ],
  },
  {
    name: 'dataviz',
    title: 'Data Visualization',
    origin: 'Anthropic',
    scope: 'Embutida no Claude Code',
    summary:
      'Método para gráficos e painéis: escolher a forma certa, cores por função com validador de daltonismo, marcas finas e acessibilidade.',
    usedFor: ['Cores e barras de comparação do bloco "Custo da pipeline" (com e sem roteamento)'],
    files: [{ label: 'CostPanel.tsx', path: 'src/modules/rag/components/pipeline/CostPanel.tsx' }],
  },
  {
    name: 'arch-maps',
    title: 'Architecture Maps',
    origin: 'Yudi Ganeko',
    scope: 'Projeto',
    summary:
      'Desenha os mapas de arquitetura de um sistema a partir de scripts Python: o LLD com todas as peças, um mapa por fluxo com setas numeradas, o HLD e o banner do README. Renderiza em PNG com o Chrome e confere cada imagem.',
    usedFor: [
      'Mapa completo do sistema (LLD) e um mapa por fluxo: documento, pergunta, MCP e deploy',
      'Visão rápida (HLD) e banner do README',
      'Seção "Mapas de arquitetura" na tela de Arquitetura',
    ],
    sourceUrl: 'https://github.com/YudiG12/ganeko-skills/tree/main/skills/beta/arch-maps',
    license: 'MIT',
    files: [
      { label: '.claude/skills/arch-maps', path: '.claude/skills/arch-maps/SKILL.md' },
      { label: 'draw.py', path: 'docs/architecture/draw.py' },
      { label: 'draw_flows.py', path: 'docs/architecture/draw_flows.py' },
      { label: 'ArchitectureMapsSection.tsx', path: 'src/modules/architecture-specdrive/sections/ArchitectureMapsSection.tsx' },
    ],
  },
];

export const SKILLS_REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main/';
