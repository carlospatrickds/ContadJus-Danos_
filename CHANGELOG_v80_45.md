# ContadJus v80.45: composição do saldo final

- Honorários separados do saldo da condenação. Saldo final = condenação atualizada, menos depósitos do réu, mais honorários, menos depósitos do autor, na ordem escolhida em Parâmetros.
- Os honorários calculados antes dos depósitos do réu são atualizados até a data-base pelos mesmos índices e juros do saldo. O saldo final é o mesmo da v80.44, com diferença de no máximo centavos por arredondamento.
- A sobra dos depósitos do réu, depois de quitada a condenação, continua quitando os honorários. Só o que passar disso é excesso.
- Novo quadro "Composição do saldo final" na Totalização, que também sai no relatório.
- "Depósitos do autor abatidos" aparece sempre que a compensação estiver marcada, mesmo zerado, e um aviso informa quando o depósito não foi registrado na aba 4.

Mudaram `js/engine.js`, `js/app.js`, `js/tela.js` e o número da versão no `index.html`.
