# ContadJus v80.47: Cálculo Rápido por planilha

- Nova aba Cálculo Rápido, escondida até Ctrl+Shift+F e a palavra-chave (a mesma do ContadJus). Fica visível até sair da conta. Isto esconde a aba, não protege o acesso.
- A parte preenche `assets/formulario-calculo-rapido.xlsx` (abas Formulário, Descontos e Depósitos). A planilha é lida no navegador e nada é enviado.
- Os campos são reconhecidos pelo texto das perguntas, em `data/formulario-calculo-rapido.js`. Mudou um texto? Rode `ferramentas/gerar_formulario_calculo_rapido.py`.
- Correção, juros, data-base e abatimentos são escolhidos na tela, por serem da decisão. Não há critério pré-escolhido para correção, juros e depósito do autor.
- Devolução em dobro: os valores entram na aba 3 já dobrados.
- O relatório, a memória dos parâmetros e os arquivos exportados informam que os dados vieram do formulário.
- `js/app.js`: a montagem das rubricas virou função, usada pelos botões e pelo Cálculo Rápido. Motor e índices não mudaram.
