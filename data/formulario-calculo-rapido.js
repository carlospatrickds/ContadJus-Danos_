// Campos do formulário do Cálculo Rápido (v80.47).
// Fonte única: a aba lê a planilha por estes rótulos, e
// ferramentas/gerar_formulario_calculo_rapido.py cria o modelo do Excel com eles.
// Depois do sinal de igual, só JSON. Mudou um rótulo? Gere o modelo de novo.
window.FORMULARIO_CALCULO_RAPIDO = {
  "secoes": [
    { "titulo": "1. Dados do processo", "campos": [
      { "id": "preenchimento", "rotulo": "Data do preenchimento deste formulário", "tipo": "data", "dica": "Dia em que você preencheu. Exemplo: 20/12/2026" },
      { "id": "processo", "rotulo": "Número do processo", "tipo": "processo", "dica": "Exemplo: 0001234-56.2022.4.05.8300" },
      { "id": "autor", "rotulo": "Nome completo da parte autora", "tipo": "texto", "obrigatorio": true, "dica": "Como está no processo." },
      { "id": "reu1", "rotulo": "Réu 1", "tipo": "texto", "obrigatorio": true, "dica": "Nome da empresa, banco ou órgão condenado." },
      { "id": "reu2", "rotulo": "Réu 2", "tipo": "texto", "dica": "Só se houver mais de um réu condenado." },
      { "id": "reu3", "rotulo": "Réu 3", "tipo": "texto", "dica": "Só se houver um terceiro réu condenado." },
      { "id": "dataBase", "rotulo": "Data-base do cálculo", "tipo": "data", "dica": "Só se o juiz fixou uma data. Se não souber, deixe em branco." }
    ] },
    { "titulo": "2. Dano moral (preencha só se houve condenação)", "campos": [
      { "id": "moralValor", "rotulo": "Valor do dano moral (R$)", "tipo": "moeda", "dica": "Valor fixado na decisão. Exemplo: 5.000,00" },
      { "id": "moralData", "rotulo": "Data em que o valor foi fixado", "tipo": "data", "dica": "Data da sentença ou do acórdão que fixou o valor. A correção começa nesse mês." },
      { "id": "moralJuros", "rotulo": "Início dos juros do dano moral", "tipo": "data", "dica": "Data definida na decisão, como a citação ou o primeiro desconto. Em branco, vale a data de cima." }
    ] },
    { "titulo": "3. Danos materiais (liste os valores na aba Descontos)", "campos": [
      { "id": "materialDobro", "rotulo": "A decisão mandou devolver em dobro?", "tipo": "simnao", "dica": "Em branco, vale Não. Na aba Descontos, escreva sempre o valor simples." },
      { "id": "materialDobroDesde", "rotulo": "Em dobro só a partir do mês", "tipo": "mes", "dica": "Só se a decisão limitou a devolução em dobro. Exemplo: 04/2021" },
      { "id": "materialJuros", "rotulo": "Início dos juros dos danos materiais", "tipo": "data", "dica": "Data definida na decisão, como a citação. Em branco, os juros começam no mês de cada desconto." }
    ] },
    { "titulo": "4. Honorários de sucumbência (preencha só se houve condenação)", "campos": [
      { "id": "honorarios", "rotulo": "Percentual dos honorários (%)", "tipo": "percentual", "dica": "Exemplo: 10" },
      { "id": "honorariosDocumento", "rotulo": "Número (ID) do documento que fixou os honorários", "tipo": "texto", "dica": "Número da sentença ou do acórdão nos autos. Sem ele, os honorários não entram no cálculo." }
    ] }
  ],
  "tabelas": {
    "descontos": { "aba": "Descontos", "linhas": 150, "titulo": "Descontos ou valores a devolver",
      "instrucao": "Escreva um desconto por linha. Se o mesmo valor se repetiu todo mês, use uma linha só, com o primeiro e o último mês. Meses como 01/2024 e valores como 1.234,56.",
      "colunas": [
        { "id": "inicio", "rotulo": "Primeiro mês", "tipo": "mes" },
        { "id": "fim", "rotulo": "Último mês (só se repetiu)", "tipo": "mes" },
        { "id": "valor", "rotulo": "Valor de cada mês (R$)", "tipo": "moeda" }
      ] },
    "depositos": { "aba": "Depósitos", "linhas": 20, "titulo": "Depósitos já feitos",
      "instrucao": "Preencha só se houve depósito. Do réu: valores depositados para pagar a condenação. Do autor: valores que a parte autora devolveu, como um empréstimo não pedido.",
      "colunas": [
        { "id": "quem", "rotulo": "Quem depositou", "tipo": "lista", "opcoes": ["Réu 1", "Réu 2", "Réu 3", "Parte autora"] },
        { "id": "data", "rotulo": "Data do depósito", "tipo": "data" },
        { "id": "valor", "rotulo": "Valor depositado (R$)", "tipo": "moeda" },
        { "id": "documento", "rotulo": "Número (ID) do comprovante", "tipo": "texto" },
        { "id": "observacao", "rotulo": "Observação", "tipo": "texto" }
      ] }
  }
};
