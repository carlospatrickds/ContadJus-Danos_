# Padrão visual (v80.35)

Segue o guia do ContadJus (`CONTADJUS_PADRAO_DESIGN.md`).

| Uso | Cor |
|---|---|
| Topo, títulos, botão principal, cabeçalho de tabela | `#002b66` |
| Aba ativa e destaque do total | `#00a8b5` |
| Rótulos | `#475569` |
| Texto | `#1e293b` |
| Fundo / bordas / zebra | `#f8fafc` / `#cbd5e1` / `#f1f5f9` |

- `css/style.css` é a única folha de estilo da tela. Não criar camadas novas por cima.
- `js/tela.js` só lê a tela: caso no topo, altura das faixas fixas, total em destaque e avisos. Não deve calcular nada.
- Os `id`, `name` e classes usados por `js/app.js` não podem ser renomeados.
- O PDF institucional tem estilo próprio, dentro do `index.html`, e não usa esta folha.
