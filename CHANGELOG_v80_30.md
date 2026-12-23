# ContadJus v80.30 — Aba 08: Conferência de Índices

- Criada a aba 08 — Conferência de índices.
- Incluído botão para consultar os três registros mais recentes de cada indexador.
- A consulta lê diretamente `data/series-contadjus.json`, sem criar base paralela.
- Exibição de competência e valor, com distinção entre fatores mensais e percentuais mensais.
- Valores neutros cadastrados (fator 1,000000 ou percentual 0,000000) são mantidos e sinalizados, sem serem confundidos com ausência de registro.
- Nenhuma alteração em `js/engine.js`, `js/app.js` ou no conteúdo dos índices.
