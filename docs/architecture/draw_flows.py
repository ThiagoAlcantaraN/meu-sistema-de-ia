#!/usr/bin/env python3
"""One map per flow (docs/architecture/flows/*.svg), in the same style as v1.svg: only the boxes the
flow touches, arrows numbered in order.
Run: docs/architecture/render.sh"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from draw import box, arrow, svg  # also redraws v1, unchanged

OUT = os.path.join(os.path.dirname(__file__), "flows")
os.makedirs(OUT, exist_ok=True)
def save(name, w, h, title, sub, parts):
    open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8").write(svg(w, h, title, sub, "".join(parts)))

visitor = lambda x, y, cap=None: box(x, y, "Visitante", "navegador", "slate", cap, icons=("laptop",))
spa = lambda x, y, cap=None: box(x, y, "Telas (SPA)", "React", "indigo", cap, icons=("monitor",), kind="part")
rag = lambda x, y, cap=None: box(x, y, "API do RAG", "/api/rag", "indigo", cap, icons=("terminal",), kind="part")
db = lambda x, y, cap=None: box(x, y, "PostgreSQL", "pgvector", "red", cap, icons=("database",))
cohere = lambda x, y, cap=None: box(x, y, "Cohere", "embed · rerank", "teal", cap, icons=("search",), kind="api")
claude = lambda x, y, cap=None: box(x, y, "Claude API", "Opus 5.5 · Haiku 5.5", "teal", cap, icons=("claude",), kind="api")

# 1. subir um documento
save("1-documento", 1560, 460, "Fluxo 1 · Subir um documento",
     "O servidor faz o parse e os trechos; a Cohere só gera os vetores; tudo grava numa transação, e o mesmo conteúdo não entra duas vezes.", [
    visitor(40, 190), spa(460, 190), rag(880, 190),
    cohere(1300, 80), db(1300, 300, "documentos · trechos · vetores"),
    arrow([(260, 222), (460, 222)], "1. upload", flow="web"),
    arrow([(680, 222), (880, 222)], "2. POST /documents", flow="web"),
    arrow([(990, 190), (990, 100), (1300, 100)], "3. trechos", at=0.6, flow="rag"),
    arrow([(1300, 128), (1050, 128), (1050, 190)], "4. embeddings", at=0.55, flow="rag"),
    arrow([(990, 254), (990, 332), (1300, 332)], "5. grava numa transação", at=0.6, flow="rag"),
])

# 2. uma pergunta no chat
save("2-pergunta", 1560, 540, "Fluxo 2 · Uma pergunta no chat",
     "Um grafo do LangGraph: o Haiku desambigua e classifica; se a pergunta já foi respondida, volta do cache (passo 4); senão, Haiku ou Opus responde.", [
    spa(40, 210), rag(460, 210), cohere(880, 80), db(880, 360, "cache, busca, rastro e custo"), claude(1300, 210),
    box(40, 400, "Application Insights", "OpenTelemetry", "purple", "tempos, tokens e custo, sem o texto", icons=("activity",)),
    arrow([(260, 226), (460, 226)], "1. pergunta + perfil", flow="web", dy=-22),
    arrow([(260, 226), (460, 226)], flow="web"),
    arrow([(460, 258), (260, 258)], "10. resposta + fontes", flow="web", dy=22),
    arrow([(460, 258), (260, 258)], flow="web"),
    arrow([(500, 274), (500, 432), (260, 432)], "11. trace", at=0.5, flow="obs"),
    arrow([(570, 210), (570, 112), (880, 112)], "3. embedding · 6. rerank", at=0.6, flow="rag"),
    arrow([(570, 274), (570, 392), (880, 392)], "4. cache · 5. busca · 9. grava", at=0.52, flow="rag"),
    arrow([(680, 226), (1300, 226)], "2. análise (Haiku)", at=0.5, flow="rag", dy=-22),
    arrow([(680, 226), (1300, 226)], flow="rag"),
    arrow([(680, 258), (1300, 258)], "7. resposta (Haiku ou Opus) · 8. verificação", at=0.5, flow="rag", dy=22),
    arrow([(680, 258), (1300, 258)], flow="rag"),
])

# 3. um agente usa as tools pelo MCP
save("3-mcp", 1640, 460, "Fluxo 3 · Um agente usa as tools pelo MCP",
     "O agente descobre as tools e pede para rodar; quem chama as APIs é o servidor, com o mesmo adaptador que a tela usa.", [
    box(40, 190, "Agente de IA", "cliente MCP", "slate", icons=("claude",)),
    box(580, 190, "Servidor MCP", "/mcp · JSON-RPC 2.0", "indigo", icons=("workflow",), kind="part"),
    box(1000, 190, "Tools", "CEP · dólar", "indigo", icons=("box",), kind="part"),
    box(1380, 80, "ViaCEP", "endereço por CEP", "green", icons=("globe",), kind="api"),
    box(1380, 300, "Banco Central", "PTAX · dólar", "green", icons=("globe",), kind="api"),
    arrow([(260, 206), (580, 206)], "1. tools/list · 3. tools/call", flow="mcp", dy=-22),
    arrow([(260, 206), (580, 206)], flow="mcp"),
    arrow([(580, 238), (260, 238)], "2. catálogo · 6. resultado", flow="mcp", dy=22),
    arrow([(580, 238), (260, 238)], flow="mcp"),
    arrow([(800, 222), (1000, 222)], "4. run()", flow="mcp", dy=-22),
    arrow([(800, 222), (1000, 222)], flow="mcp"),
    arrow([(1110, 190), (1110, 112), (1380, 112)], "5. GET /ws/{cep}/json", at=0.6, flow="mcp"),
    arrow([(1110, 254), (1110, 332), (1380, 332)], "5. GET PTAX (OData)", at=0.6, flow="mcp"),
])

# 4. deploy
save("4-deploy", 1560, 460, "Fluxo 4 · Deploy",
     "Todo push na main valida e publica; o login na Azure é por OIDC, sem senha guardada, e o app sobe aplicando as migrações.", [
    box(40, 190, "Eu", "git push na main", "slate", icons=("user",)),
    box(460, 190, "GitHub Actions", "tsc · build · pacote", "slate", icons=("github",)),
    box(880, 80, "Microsoft Entra ID", "token OIDC", "slate", icons=("key",), kind="api"),
    box(880, 300, "App Service", "Node 24 · F1", "indigo", icons=("terminal",)),
    db(1300, 300, "app.schema_migrations"),
    arrow([(260, 222), (460, 222)], "1. push", flow="deploy"),
    arrow([(570, 190), (570, 112), (880, 112)], "2. login OIDC", at=0.6, flow="deploy"),
    arrow([(570, 254), (570, 332), (880, 332)], "3. pacote · 5. GET /api/health", at=0.6, flow="deploy"),
    arrow([(1100, 332), (1300, 332)], "4. migrações", flow="deploy", dy=-22),
    arrow([(1100, 332), (1300, 332)], flow="deploy"),
])
print("flows ok")
