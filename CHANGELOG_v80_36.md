# ContadJus v80.36: importação do .dmmcalc

Ao importar um `.dmmcalc`, o bloco de compatibilidade com o JSON antigo também rodava e apagava o ID e o percentual dos honorários e o ID da decisão de compensação, e voltava a modalidade do depósito do autor para "saldo final". Agora ele roda só para o JSON antigo.

- Uma linha alterada em `js/app.js` (`loadScenarioObject`). `js/engine.js` e os índices não mudaram.
- `index.html`: número da versão.
- Arquivos `.dmmcalc` já exportados têm esses dados e voltam completos ao serem importados.
