"""Cria assets/formulario-calculo-rapido.xlsx a partir de data/formulario-calculo-rapido.js.

Uso, na raiz do projeto: pip install xlsxwriter && python ferramentas/gerar_formulario_calculo_rapido.py
"""
import json
from pathlib import Path

import xlsxwriter

raiz = Path(__file__).resolve().parent.parent
texto = (raiz / "data/formulario-calculo-rapido.js").read_text(encoding="utf-8")
form = json.loads(texto[texto.index("= {") + 2:].strip().rstrip(";"))

livro = xlsxwriter.Workbook(raiz / "assets/formulario-calculo-rapido.xlsx")
livro.set_properties({"title": "Formulário para cálculo de danos morais e materiais", "author": "ContadJus"})
f = lambda **k: livro.add_format({"font_name": "Calibri", "font_size": 11, "valign": "vcenter", "text_wrap": True, **k})
titulo = f(bold=True, font_size=16, font_color="#002B66", text_wrap=False)
texto_f = f(font_color="#334155")
secao = f(bold=True, font_size=12, bg_color="#002B66", font_color="#FFFFFF")
rotulo = f(border=1, border_color="#CBD5E1")
obrig = f(border=1, border_color="#CBD5E1", bold=True)
dica = f(border=1, border_color="#CBD5E1", font_color="#475569", font_size=10)
# Texto puro: o Excel não troca dia por mês nem apaga zeros à esquerda.
resposta = f(border=1, border_color="#94A3B8", bg_color="#FFF9E5", num_format="@", locked=False, align="left")


def lista(aba, l1, c, l2, opcoes):
    aba.data_validation(l1, c, l2, c, {"validate": "list", "source": opcoes, "error_title": "Escolha na lista",
                                       "error_message": "Escolha uma das opções da lista."})


def preparar(aba, larguras, topo, instrucao, altura, retrato=True):
    aba.hide_gridlines(2)
    for i, largura in enumerate(larguras):
        aba.set_column(i, i, largura)
    aba.set_row(0, 28)
    aba.write(0, 0, topo, titulo)
    aba.merge_range(1, 0, 1, len(larguras) - 1, instrucao, texto_f)
    aba.set_row(1, altura)
    aba.protect("", {"format_columns": True, "format_rows": True})
    aba.set_portrait() if retrato else aba.set_landscape()
    aba.set_paper(9)
    aba.fit_to_pages(1, 0)


aba = livro.add_worksheet("Formulário")
preparar(aba, [46, 38, 62], "Formulário para cálculo de danos morais e materiais",
         "Preencha só as células amarelas desta aba e das abas Descontos e Depósitos, e salve o arquivo. Os campos em "
         "negrito são obrigatórios. Escreva as datas como 15/03/2022 e os valores como 2.345,67. Se não souber, deixe em branco.", 50)
linha = 3
for s in form["secoes"]:
    aba.merge_range(linha, 0, linha, 2, s["titulo"], secao)
    aba.set_row(linha, 22)
    linha += 1
    for c in s["campos"]:
        aba.set_row(linha, 32)
        aba.write(linha, 0, c["rotulo"], obrig if c.get("obrigatorio") else rotulo)
        aba.write_blank(linha, 1, None, resposta)
        aba.write(linha, 2, c["dica"], dica)
        if c["tipo"] == "simnao":
            lista(aba, linha, 1, linha, ["Sim", "Não"])
        linha += 1
    linha += 1
aba.ignore_errors({"number_stored_as_text": f"B4:B{linha}"})
aba.freeze_panes(2, 0)
aba.repeat_rows(0, 1)
aba.set_selection("B5")

for t, larguras in ((form["tabelas"]["descontos"], [24, 28, 28]), (form["tabelas"]["depositos"], [20, 20, 24, 32, 46])):
    aba = livro.add_worksheet(t["aba"])
    preparar(aba, larguras, t["titulo"], t["instrucao"], 66 if len(larguras) == 3 else 36, len(larguras) == 3)
    primeira, ultima = 4, 3 + t["linhas"]
    aba.set_row(3, 22)
    for i, c in enumerate(t["colunas"]):
        aba.write(3, i, c["rotulo"], secao)
        for n in range(primeira, ultima + 1):
            aba.write_blank(n, i, None, resposta)
        if c.get("opcoes"):
            lista(aba, primeira, i, ultima, c["opcoes"])
    aba.ignore_errors({"number_stored_as_text": f"A5:{chr(64 + len(larguras))}{ultima + 1}"})
    aba.freeze_panes(4, 0)
    aba.repeat_rows(0, 3)
    aba.set_selection("A5")

livro.close()
