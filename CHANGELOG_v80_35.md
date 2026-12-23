# ContadJus v80.35: visual no padrão do ContadJus v124

Só a apresentação mudou. `js/engine.js`, `js/app.js` e `data/series-contadjus.json` são idênticos aos da v80.34.

## Arquivos

- Trocar: `index.html`, `css/style.css`
- Novos: `js/tela.js`, `assets/contadjus-header.png`
- Sem uso, pode apagar: `css/redesign-v80-23.css`

## O que mudou

1. Topo compacto e fixo: logo, parte autora, processo, avisos, Exportar, Importar e Novo caso / Limpar. As oito abas ficam em uma linha.
2. Totais sempre à vista em cada aba, com o valor principal em destaque, e cabeçalho das tabelas preso na rolagem (também no detalhamento mensal). Em telas de até 1000 px, os totais não ficam presos.
3. Uma só paleta (azul `#002b66`, ciano `#00a8b5`) no lugar de uma cor por aba.
4. Parâmetros: data-base e composição da condenação saíram do bloco recolhido. Depósitos e honorários abrem só quando a resposta é "Sim".
5. Dano moral e danos materiais: correção e juros em blocos próprios, com menos rolagem.
6. Totalização: a memória vem primeiro. Importar base e exportar JSON ficam em "Base de índices e exportação técnica".
7. Conferência de índices: a consulta abre sozinha ao entrar na aba.
8. "Imprimir / salvar PDF" de cada memória sai em A4 paisagem, só com o caso, os totais e as tabelas.
9. Aviso no topo quando a memória é apagada por alteração de campo, e erro de cálculo visível mesmo sem memória na aba.

## Conferência com a v80.34

Oito casos nas duas versões: dano moral com SELIC e Taxa Legal, dano moral com 1% ao mês e honorários, 30 parcelas materiais com dois índices, moral e material com honorários, dobra com depósito do autor, depósitos do réu com compensação no saldo final, compensação na condenação inicial e nenhuma verba marcada. Resultado do motor, memórias, totais, PDF institucional, CSV, JSON e conteúdo do .dmmcalc iguais.
