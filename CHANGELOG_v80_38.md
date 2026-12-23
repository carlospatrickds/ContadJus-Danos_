# ContadJus v80.38: correção do depósito do autor até a data-base

Alteração no motor (`js/engine.js`, função `updateAuthorDeposits`), aprovada em 23/12/2026.

- **Problema:** registrar um depósito do réu encerra o último período de correção naquela competência. O depósito do autor usava os mesmos períodos e parava de ser corrigido ali, embora a regra da v80.20 mande corrigir até a competência anterior à data-base.
- **Correção:** com depósito do réu registrado e abatimento no saldo final, o último índice de correção continua até a competência anterior à data-base. É a mesma regra que o motor já usa no saldo após os depósitos do réu.
- **Não muda:** abatimento na condenação inicial, casos sem depósito do réu, rubricas, honorários e saldo antes da compensação.
- Exemplo: R$ 1.250,40 em 06/2025, réu em 02/2025, data-base 11/2026: de R$ 1.250,40 para R$ 1.322,71.

## SELIC como índice único, 11/2024 a 06/2026

Dados (`data/series-contadjus.json`), aprovado em 23/12/2026. Os 20 meses passam a usar as taxas da SELIC percentual da própria base (BCB, SGS 4390).

| Mês | Antes | Agora |
|---|---|---|
| 11/2024 | 1.0083 | 1.0079 |
| 12/2024 | 1.0089 | 1.0093 |
| 01/2025 | 1.0090 | 1.0101 |
| 02/2025 | 1.0081 | 1.0099 |
| 03/2025 | 1.0091 | 1.0096 |
| 04/2025 | 1.0091 | 1.0106 |
| 05/2025 | 1.0091 | 1.0114 |
| 06/2025 | 1.0088 | 1.0110 |
| 07/2025 | 1.0091 | 1.0128 |
| 08/2025 | 1.0091 | 1.0116 |
| 09/2025 | 1.0091 | 1.0122 |
| 10/2025 | 1.0091 | 1.0128 |
| 11/2025 | 1.0088 | 1.0105 |
| 12/2025 | 1.0091 | 1.0122 |
| 01/2026 | 1.0091 | 1.0116 |
| 02/2026 | 1.0082 | 1.0100 |
| 03/2026 | 1.0091 | 1.0121 |
| 04/2026 | 1.0091 | 1.0109 |
| 05/2026 | 1.0091 | 1.0107 |
| 06/2026 | 1.0091 | 1.0112 |

Seguem como estavam 06, 07, 08, 10 e 11/2008 e 02 e 04/2009, com 0,01 ponto de diferença.
