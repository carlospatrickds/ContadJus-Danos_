# ContadJus v80.44: base dos honorários e valores do topo

## Honorários
- Nova opção em Parâmetros, dentro de honorários: calcular **antes** do abatimento dos depósitos do réu, sobre a condenação atualizada (padrão, a regra que já valia), ou **depois**, sobre o saldo na data-base que restar dos depósitos do réu.
- Na opção "depois", os honorários são somados ao saldo no fim. O depósito do autor abatido do saldo final é descontado depois de somados os honorários.
- Sem depósito do réu, as duas opções dão o mesmo valor.
- A opção é salva no `.dmmcalc` e no JSON. Arquivos antigos abrem com "antes" e mantêm o resultado.
- Os honorários continuam dependendo do ID do documento e do percentual.

## Tela e relatório
- O topo da Totalização mostra principal, total atualizado, honorários, depósitos do réu abatidos, depósitos do autor abatidos (se houver) e o saldo final.
- Com honorários e sem depósito, aparece o "Saldo final com honorários", que antes não era mostrado.
- A memória dos depósitos do réu informa a base e o valor dos honorários.

Mudaram `js/engine.js`, `js/app.js`, `js/tela.js` e `index.html`. Com a opção padrão, todos os resultados são os da v80.43.
