// =====================================================================
// CÁLCULO RÁPIDO (v80.47), trazido do ContadJus v131
// ---------------------------------------------------------------------
// Lê a planilha preenchida pela parte, confere e preenche o caso.
// Não contém regra de cálculo: preenche as abas e usa as mesmas funções dos
// botões, por window.contadjusCaso (js/app.js).
// A planilha é lida no próprio navegador; nada é enviado para a internet.
// =====================================================================

(function () {
    'use strict';
    const FORM = window.FORMULARIO_CALCULO_RAPIDO;
    const TAMANHO_MAXIMO = 5 * 1024 * 1024;
    const porId = id => document.getElementById(id);
    const irPara = aba => document.querySelector(`.tab-button[data-tab="${aba}"]`).click();
    const CAMPOS = FORM.secoes.flatMap(s => s.campos);
    const REUS = ['reu1', 'reu2', 'reu3'];

    // --------------------------- Leitura do xlsx -----------------------

    // O xlsx é um zip com arquivos XML dentro.
    async function abrirZip(buffer) {
        const v = new DataView(buffer);
        let fim = buffer.byteLength - 22;
        while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
        if (fim < 0) throw new Error('zip');
        const arquivos = {};
        let p = v.getUint32(fim + 16, true);
        for (let n = v.getUint16(fim + 10, true); n > 0; n--) {
            if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
            const tamNome = v.getUint16(p + 28, true);
            const nome = new TextDecoder().decode(new Uint8Array(buffer, p + 46, tamNome));
            arquivos[nome] = { metodo: v.getUint16(p + 10, true), tamanho: v.getUint32(p + 20, true), inicio: v.getUint32(p + 42, true) };
            p += 46 + tamNome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
        }
        return async nome => {
            const a = arquivos[nome];
            if (!a) return null;
            const inicio = a.inicio + 30 + v.getUint16(a.inicio + 26, true) + v.getUint16(a.inicio + 28, true);
            const dados = new Blob([new Uint8Array(buffer, inicio, a.tamanho)]);
            if (a.metodo !== 0 && a.metodo !== 8) throw new Error('zip');
            const fluxo = a.metodo === 8 ? dados.stream().pipeThrough(new DecompressionStream('deflate-raw')) : dados.stream();
            // Limite contra arquivo que cresce sem fim ao ser aberto.
            const leitor = fluxo.getReader();
            const partes = [];
            let total = 0;
            for (;;) {
                const { done, value } = await leitor.read();
                if (done) break;
                total += value.length;
                if (total > 40 * 1024 * 1024) throw new Error('grande');
                partes.push(value);
            }
            const xml = new DOMParser().parseFromString(await new Blob(partes).text(), 'application/xml');
            if (xml.getElementsByTagName('parsererror').length) throw new Error('xml');
            return xml;
        };
    }

    const tags = (no, nome) => Array.from(no.getElementsByTagNameNS('*', nome));
    // Ignora <rPh>, a leitura fonética que alguns programas guardam junto.
    const textoDe = no => tags(no, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');

    // Devolve as abas como listas de linhas: { numero, celulas: { A: valor } }.
    async function lerPlanilha(arquivo) {
        if (arquivo.size > TAMANHO_MAXIMO) throw new Error('O arquivo é grande demais para ser um formulário. Confira se escolheu a planilha certa.');
        const ler = await abrirZip(await arquivo.arrayBuffer());
        const livro = await ler('xl/workbook.xml');
        const relacoes = await ler('xl/_rels/workbook.xml.rels');
        if (!livro || !relacoes) throw new Error('zip');
        const base1904 = /^(1|true)$/.test(tags(livro, 'workbookPr')[0]?.getAttribute('date1904') || '');
        const textos = await ler('xl/sharedStrings.xml');
        const compartilhados = textos ? tags(textos, 'si').map(textoDe) : [];
        const caminhos = {};
        tags(relacoes, 'Relationship').forEach(r => {
            const alvo = r.getAttribute('Target');
            caminhos[r.getAttribute('Id')] = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '');
        });
        const abas = [];
        for (const s of tags(livro, 'sheet')) {
            const id = Array.from(s.attributes).find(a => a.localName === 'id' && a.name !== 'id')?.value;
            const xml = caminhos[id] && await ler(caminhos[id]);
            if (!xml) continue;
            abas.push(tags(xml, 'row').map((linha, i) => {
                const celulas = {};
                tags(linha, 'c').forEach(c => {
                    const tipo = c.getAttribute('t');
                    const v = tags(c, 'v')[0]?.textContent;
                    let valor = '';
                    if (tipo === 's') valor = compartilhados[Number(v)] ?? '';
                    else if (tipo === 'inlineStr') valor = textoDe(c);
                    else if (tipo === 'e') valor = '';
                    else if (v === undefined || v === '') valor = '';
                    else if (!tipo || tipo === 'n') valor = Number(v);
                    else valor = v;
                    if (typeof valor === 'string') valor = valor.replace(/[\u00a0\s]+/g, ' ').trim();
                    if (valor !== '') celulas[(c.getAttribute('r') || '').replace(/\d/g, '')] = valor;
                });
                return { numero: Number(linha.getAttribute('r')) || i + 1, celulas };
            }));
        }
        // Data em que o arquivo foi salvo, para quando o formulário não traz a de preenchimento.
        let salvoEm = '';
        try {
            const propriedades = await ler('docProps/core.xml');
            const d = new Date(propriedades ? tags(propriedades, 'modified')[0]?.textContent : NaN);
            if (!isNaN(d)) salvoEm = dataBR({ dia: d.getDate(), mes: d.getMonth() + 1, ano: d.getFullYear() });
        } catch (e) { /* o arquivo não informa */ }
        return { abas, base1904, salvoEm };
    }

    const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const chaveRotulo = t => semAcento(t).replace(/[^a-z0-9]/g, '');
    const CAMPO_POR_ROTULO = new Map(CAMPOS.map(c => [chaveRotulo(c.rotulo), c]));

    // Campos: pergunta na coluna A e resposta na B. Tabelas: a linha com os títulos
    // das colunas marca o começo. Nos dois casos, vale o texto, não a posição.
    function localizarRespostas(abas) {
        const brutos = {}, tabelas = {};
        let achados = 0;
        abas.forEach(linhas => {
            let temTabela = false;
            Object.entries(FORM.tabelas).forEach(([id, t]) => {
                if (tabelas[id]) return;
                const titulos = linhas.map(l => t.colunas.map(c =>
                    Object.keys(l.celulas).find(k => chaveRotulo(l.celulas[k]) === chaveRotulo(c.rotulo))));
                const i = titulos.findIndex(cols => cols.every(Boolean));
                if (i < 0) return;
                temTabela = true;
                tabelas[id] = linhas.slice(i + 1).map(l => ({
                    numero: l.numero,
                    brutos: Object.fromEntries(t.colunas.map((c, k) => [c.id, l.celulas[titulos[i][k]]]).filter(([, v]) => v !== undefined))
                })).filter(l => Object.keys(l.brutos).length);
            });
            // Na aba Depósitos, "Réu 1" é resposta, não a pergunta de mesmo texto.
            if (temTabela) return;
            linhas.forEach(l => {
                const campo = CAMPO_POR_ROTULO.get(chaveRotulo(l.celulas.A ?? ''));
                if (!campo) return;
                achados++;
                if ('B' in l.celulas) brutos[campo.id] = l.celulas.B;
            });
        });
        if (achados < 5) return null;
        const faltam = Object.keys(FORM.tabelas).filter(id => !tabelas[id]).map(id => FORM.tabelas[id].aba);
        if (faltam.length) throw new Error(`Não encontrei a aba ${faltam.join(' nem a aba ')} com os títulos das colunas. Use o modelo baixado aqui, sem apagar abas nem títulos.`);
        return { brutos, tabelas, vazio: !Object.keys(brutos).length && Object.values(tabelas).every(t => !t.length) };
    }

    // ------------------------- Conversão dos valores --------------------

    const dois = n => String(n).padStart(2, '0');
    const dataBR = d => `${dois(d.dia)}/${dois(d.mes)}/${d.ano}`;
    const numeroData = d => d.ano * 10000 + d.mes * 100 + (d.dia || 1);

    function deSerial(n, base1904) {
        const d = new Date(Date.UTC(1899, 11, 30) + (Math.floor(n) + (base1904 ? 1462 : 0)) * 86400000);
        return { dia: d.getUTCDate(), mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear() };
    }

    function lerData(bruto, base1904, soMes) {
        let d = null;
        const digitos = String(bruto).replace(/\D/g, '');
        if (typeof bruto === 'number' && bruto > 366 && bruto < 100000) {
            d = deSerial(bruto, base1904);
        } else if (typeof bruto === 'number') {
            // Digitada sem barras: 15032022, ou 5032022 quando o Excel tira o zero.
            const t = digitos.length === 7 || (soMes && digitos.length === 5) ? '0' + digitos : digitos;
            if (t.length === 8) d = { dia: +t.slice(0, 2), mes: +t.slice(2, 4), ano: +t.slice(4) };
            else if (soMes && t.length === 6) d = { dia: 1, mes: +t.slice(0, 2), ano: +t.slice(2) };
        } else {
            const t = bruto.replace(/\s*[/.\-]\s*/g, '/').replace(/ \d{1,2}:.*$/, '');
            let m;
            if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) d = { dia: +m[1], mes: +m[2], ano: +m[3] };
            else if ((m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(t))) d = { dia: +m[3], mes: +m[2], ano: +m[1] };
            else if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) d = { dia: +m[1], mes: +m[2], ano: +m[3] };
            else if (soMes && (m = /^(\d{1,2})\/(\d{4})$/.exec(t))) d = { dia: 1, mes: +m[1], ano: +m[2] };
        }
        if (d) {
            const t = new Date(d.ano, d.mes - 1, d.dia);
            if (d.ano < 1900 || d.ano > 2100 || t.getMonth() !== d.mes - 1 || t.getDate() !== d.dia) d = null;
        }
        if (!d) throw new Error(soMes ? 'mês não reconhecido; use MM/AAAA' : 'data não reconhecida; use dia, mês e ano, como 15/03/2022');
        return soMes ? { mes: d.mes, ano: d.ano } : d;
    }

    function lerNumero(bruto) {
        if (typeof bruto === 'number') return bruto;
        let t = bruto.replace(/R\$|%|\s/g, '');
        if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^\d+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
        else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, '');
        else if (!/^\d+\.\d{1,2}$/.test(t)) return NaN;
        return Number(t);
    }

    const emReais = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const iso = d => `${d.ano}-${dois(d.mes)}-${dois(d.dia || 1)}`;
    const mesIso = d => iso(d).slice(0, 7);
    const mesBR = m => `${m.slice(5)}/${m.slice(0, 4)}`;
    function somarMes(m, n) {
        const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + n;
        return `${Math.floor(t / 12)}-${dois(t % 12 + 1)}`;
    }

    // Devolve { valor, texto }: o valor já no formato do sistema e o que aparece na conferência.
    function converter(campo, bruto, base1904) {
        switch (campo.tipo) {
            case 'data': { const d = lerData(bruto, base1904); return { valor: iso(d), texto: dataBR(d) }; }
            case 'mes': { const m = mesIso(lerData(bruto, base1904, true)); return { valor: m, texto: mesBR(m) }; }
            case 'moeda': {
                const n = Math.round(lerNumero(bruto) * 100) / 100;
                if (!(n > 0)) throw new Error('valor não reconhecido; use o formato 2.345,67');
                return { valor: n, texto: 'R$ ' + emReais(n) };
            }
            case 'percentual': {
                let n = lerNumero(bruto);
                if (typeof bruto === 'number' && n > 0 && n <= 1) n *= 100; // célula em formato de porcentagem
                n = Math.round(n * 100) / 100;
                if (!(n > 0 && n <= 100)) throw new Error('percentual precisa ficar entre 0 e 100');
                return { valor: n, texto: emReais(n) + '%' };
            }
            case 'simnao': {
                const t = chaveRotulo(bruto);
                if (t !== 's' && t !== 'sim' && t !== 'n' && t !== 'nao') throw new Error('responda Sim ou Não');
                return { valor: t[0] === 's', texto: t[0] === 's' ? 'Sim' : 'Não' };
            }
            case 'lista': {
                const opcao = campo.opcoes.find(o => chaveRotulo(o) === chaveRotulo(bruto));
                if (!opcao) throw new Error('escolha uma das opções: ' + campo.opcoes.join(', '));
                return { valor: opcao, texto: opcao };
            }
            case 'processo': {
                const t = String(bruto).slice(0, 60), d = t.replace(/\D/g, '');
                if (d.length !== 20) throw new Error('o número do processo precisa ter 20 números');
                const f = d.replace(/(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})/, '$1-$2.$3.$4.$5.$6');
                return { valor: f, texto: f };
            }
            default: {
                const t = String(bruto).slice(0, 200);
                return { valor: t, texto: t };
            }
        }
    }

    // ----------------------------- Conferência --------------------------

    function hojeIso() {
        const h = new Date();
        return iso({ dia: h.getDate(), mes: h.getMonth() + 1, ano: h.getFullYear() });
    }

    // Devolve as linhas da conferência e os dados já convertidos.
    function conferir({ brutos, tabelas }, dataBase) {
        const linhas = [], lidos = {}, hoje = hojeIso();
        const limite = dataBase ? somarMes(dataBase.slice(0, 7), -1) : ''; // último mês que entra no cálculo
        const itens = {};
        const item = (id, rotulo, texto) => (itens[id] = { rotulo, texto: texto || '—', erros: [], avisos: [] }, linhas.push(itens[id]), itens[id]);
        const naoLido = (bruto, e) => `"${String(bruto).slice(0, 60)}": ${e.message}.`;

        CAMPOS.forEach(c => {
            const i = item(c.id, c.rotulo);
            i.informado = c.id in brutos;
            if (!i.informado) { if (c.obrigatorio) i.erros.push('Falta preencher.'); return; }
            try {
                lidos[c.id] = converter(c, brutos[c.id], base1904).valor;
                i.texto = converter(c, brutos[c.id], base1904).texto;
                if (c.tipo === 'data' && c.id !== 'dataBase' && lidos[c.id] > hoje) i.erros.push(`A data ${i.texto} ainda não chegou.`);
            } catch (e) { i.erros.push(naoLido(brutos[c.id], e)); }
        });
        const erro = (id, t) => { if (!itens[id].erros.length) itens[id].erros.push(t); };
        const avisar = (id, t) => itens[id].avisos.push(t);

        if (!itens.preenchimento.informado) {
            avisar('preenchimento', salvoEm
                ? `Não foi informada. O relatório vai mostrar a data em que a planilha foi salva, ${salvoEm}.`
                : 'Não foi informada. O relatório vai dizer que os dados vieram de formulário, sem a data.');
        }
        if (!itens.processo.informado) avisar('processo', 'Não foi informado. O cálculo sai sem o número.');
        if (itens.dataBase.informado && dataBase && lidos.dataBase && lidos.dataBase !== dataBase) avisar('dataBase', 'A data-base escolhida abaixo é outra, e é ela que vale.');

        // Dano moral
        const moral = ['moralValor', 'moralData', 'moralJuros'].some(id => itens[id].informado);
        if (moral) {
            if (!itens.moralValor.informado) erro('moralValor', 'Falta preencher, porque há outros dados do dano moral.');
            if (!itens.moralData.informado) erro('moralData', 'Falta preencher, porque há dano moral.');
            if (itens.moralData.informado && !itens.moralJuros.informado) avisar('moralJuros', 'Em branco: os juros começam na data em que o valor foi fixado.');
            ['moralData', 'moralJuros'].forEach(id => {
                if (lidos[id] && limite && lidos[id].slice(0, 7) > limite) erro(id, `É posterior ao último mês do cálculo (${mesBR(limite)}).`);
            });
        }

        // Descontos: cada linha pode valer por vários meses.
        const [cIni, cFim, cVal] = FORM.tabelas.descontos.colunas, parcelas = [];
        tabelas.descontos.forEach(l => {
            const r = {};
            const i = { rotulo: `Descontos, linha ${l.numero}`, texto: '', erros: [], avisos: [] };
            [cIni, cFim, cVal].forEach(c => {
                if (!(c.id in l.brutos)) return;
                try { r[c.id] = converter(c, l.brutos[c.id], base1904); } catch (e) { i.erros.push(naoLido(l.brutos[c.id], e)); }
            });
            if (!i.erros.length && !r.inicio) i.erros.push('Falta o primeiro mês.');
            if (!i.erros.length && !r.valor) i.erros.push('Falta o valor.');
            if (!i.erros.length && r.fim && r.fim.valor < r.inicio.valor) i.erros.push('O último mês é anterior ao primeiro.');
            const fim = r.fim?.valor || r.inicio?.valor;
            if (!i.erros.length && limite && fim > limite) i.erros.push(`Há mês posterior ao último do cálculo (${mesBR(limite)}).`);
            if (i.erros.length) {
                i.texto = [r.inicio, r.fim, r.valor].filter(Boolean).map(x => x.texto).join(' · ') || '—';
                linhas.push(i);
                return;
            }
            for (let m = r.inicio.valor; m <= fim; m = somarMes(m, 1)) parcelas.push({ mes: m, valor: r.valor.valor });
        });
        if (lidos.materialDobroDesde && !lidos.materialDobro) erro('materialDobroDesde', 'A pergunta anterior precisa ser Sim para valer este mês.');
        let dobradas = 0;
        parcelas.forEach(p => {
            if (!lidos.materialDobro || p.mes < (lidos.materialDobroDesde || '')) return;
            p.valor = Math.round(p.valor * 200) / 100;
            dobradas++;
        });
        parcelas.sort((a, b) => a.mes.localeCompare(b.mes));
        if (parcelas.length) {
            const soma = parcelas.reduce((s, p) => s + Math.round(p.valor * 100), 0) / 100;
            const i = item('descontos', 'Descontos', `${parcelas.length === 1 ? '1 valor' : parcelas.length + ' valores'}, de ${mesBR(parcelas[0].mes)} a ${mesBR(parcelas.at(-1).mes)}, somando R$ ${emReais(soma)}`);
            if (dobradas) i.avisos.push(dobradas === parcelas.length ? 'A soma já está em dobro. Na aba 3, os valores também aparecem em dobro.' : `A soma já traz ${dobradas === 1 ? '1 valor' : dobradas + ' valores'} em dobro. Na aba 3 é igual.`);
            const vezes = {};
            parcelas.forEach(p => { vezes[p.mes] = (vezes[p.mes] || 0) + 1; });
            const repetidos = Object.keys(vezes).filter(m => vezes[m] > 1);
            if (repetidos.length) i.avisos.push(`Há mais de um desconto em ${repetidos.slice(0, 3).map(mesBR).join(', ')}${repetidos.length > 3 ? ` e em mais ${repetidos.length - 3}` : ''}. Todos entram no cálculo. Confira se não é repetição.`);
        } else if (lidos.materialDobro || lidos.materialJuros) {
            item('descontos', 'Descontos').erros.push('Há respostas sobre danos materiais, mas a aba Descontos está vazia ou com erro.');
        }
        const material = parcelas.length > 0;
        if (material && !itens.materialJuros.informado) avisar('materialJuros', 'Em branco: os juros começam no mês de cada desconto.');
        if (lidos.materialJuros && limite && lidos.materialJuros.slice(0, 7) > limite) erro('materialJuros', `É posterior ao último mês do cálculo (${mesBR(limite)}).`);
        if (!moral && !tabelas.descontos.length && !itens.descontos) item('descontos', 'Condenação').erros.push('Não há dano moral nem descontos preenchidos.');

        // Depósitos
        const reus = [], autor = [];
        tabelas.depositos.forEach(l => {
            const i = { rotulo: `Depósitos, linha ${l.numero}`, texto: '', erros: [], avisos: [] }, r = {};
            FORM.tabelas.depositos.colunas.forEach(c => {
                if (!(c.id in l.brutos)) return;
                try { r[c.id] = converter(c, l.brutos[c.id], base1904); } catch (e) { i.erros.push(naoLido(l.brutos[c.id], e)); }
            });
            i.texto = [r.quem, r.data, r.valor].filter(Boolean).map(x => x.texto).join(' · ') || '—';
            linhas.push(i);
            if (i.erros.length) return;
            const falta = [['quem', 'quem depositou'], ['data', 'a data'], ['valor', 'o valor']].filter(([id]) => !r[id]).map(([, t]) => t);
            if (falta.length) { i.erros.push(`Falta ${falta.join(' e ')}.`); return; }
            const data = r.data.valor, mes = data.slice(0, 7);
            if (data > hoje) { i.erros.push(`A data ${r.data.texto} ainda não chegou.`); return; }
            if (limite && mes > limite) { i.erros.push(`É posterior ao último mês do cálculo (${mesBR(limite)}).`); return; }
            const base = { amount: r.valor.valor, date: data, documentId: r.documento?.valor || '' };
            if (r.quem.valor === 'Parte autora') { autor.push({ ...base, method: r.observacao?.valor || '' }); return; }
            const party = lidos['reu' + r.quem.valor.slice(-1)];
            if (!party) { i.erros.push(`O nome do ${r.quem.valor} não foi preenchido na primeira aba.`); return; }
            if (reus.some(d => d.date.slice(0, 7) === mes)) { i.erros.push('Já há depósito de réu neste mês. Some os valores em uma linha só.'); return; }
            i.texto += ` · ${party}`;
            reus.push({ ...base, party, note: r.observacao?.valor || '' });
        });
        const primeiro = reus.map(d => d.date.slice(0, 7)).sort()[0];
        if (primeiro) {
            const depois = `É posterior ao primeiro depósito do réu (${mesBR(primeiro)}), que encerra a apuração da condenação. O sistema não calcula este caso.`;
            if (material && parcelas.at(-1).mes > primeiro) itens.descontos.erros.push('Há desconto posterior ao primeiro depósito do réu (' + mesBR(primeiro) + '), que encerra a apuração da condenação. O sistema não calcula este caso.');
            ['moralData', 'moralJuros', 'materialJuros'].forEach(id => { if (lidos[id] && lidos[id].slice(0, 7) > primeiro) erro(id, depois); });
        }

        // Honorários
        if (itens.honorarios.informado && !itens.honorariosDocumento.informado) avisar('honorariosDocumento', 'Sem o número do documento, os honorários não entram no cálculo.');
        if (!itens.honorarios.informado && itens.honorariosDocumento.informado) erro('honorarios', 'Falta o percentual, porque há documento dos honorários.');

        const visiveis = linhas.filter(i => i.informado !== false || i.erros.length || i.avisos.length);
        return { linhas: visiveis, lidos, moral, material, parcelas, reus, autor, nErros: visiveis.filter(i => i.erros.length).length };
    }

    // ------------------------------ Critérios ---------------------------

    function lerCriterios(c) {
        const v = id => porId(id).value, falta = [];
        const criterio = (id, nome) => {
            if (!v(id)) falta.push(nome);
            if (v(id + '2') && !v(id + 'Desde')) falta.push(`o mês em que ${nome === 'os juros' ? 'os juros mudaram' : 'a correção mudou'}`);
            return { tipo: v(id), depois: v(id + '2'), desde: v(id + 'Desde') };
        };
        const correcao = criterio('crCorrecao', 'a correção monetária'), juros = criterio('crJuros', 'os juros');
        if (!v('crDataBase')) falta.push('a data-base');
        if (c.autor.length && !v('crAutor')) falta.push('o que fazer com o depósito da parte autora');
        return { correcao, juros, dataBase: v('crDataBase'), autor: v('crAutor'), honorarios: v('crHonorarios'), falta };
    }

    // Um período, ou dois quando o critério mudou no caminho.
    function periodos({ tipo, depois, desde }, inicio, fim) {
        if (!depois || desde > fim) return [{ start: inicio, end: fim, type: tipo }];
        if (desde <= inicio) return [{ start: inicio, end: fim, type: depois }];
        return [{ start: inicio, end: somarMes(desde, -1), type: tipo }, { start: desde, end: fim, type: depois }];
    }

    // ------------------------- Preenchimento do caso --------------------

    function montarCaso(c, criterios) {
        const l = c.lidos, cenario = window.contadjusCaso.atual();
        const fim = somarMes(criterios.dataBase.slice(0, 7), -1);
        const radio = (nome, valor) => { cenario.fields['radio:' + nome] = { value: valor, type: 'radio' }; };
        const campos = {
            processNumber: l.processo || '', claimantName: l.autor, defendants: REUS.map(id => l[id]).filter(Boolean).join('\n'),
            baseDate: criterios.dataBase, includeMoral: c.moral, includeMaterial: c.material,
            caseName: c.moral && c.material ? 'Danos materiais e morais' : c.moral ? 'Danos morais' : 'Danos materiais',
            debtorNature: 'fazenda', debtorBasis: '', profile: 'manual', legalBasis: '',
            feesDocumentId: l.honorariosDocumento || '', feesPercent: l.honorarios ?? '', compensationDocumentId: ''
        };
        Object.entries(campos).forEach(([id, value]) => { cenario.fields[id] = { value, type: typeof value === 'boolean' ? 'checkbox' : 'text' }; });
        radio('hasDefendantDeposit', c.reus.length ? 'yes' : 'no');
        radio('hasAuthorDeposit', c.autor.length ? 'yes' : 'no');
        radio('compensateAuthorDeposit', c.autor.length && criterios.autor !== 'NAO' ? 'yes' : 'no');
        radio('authorDepositCompensationMode', criterios.autor === 'INITIAL' ? 'INITIAL' : 'FINAL');
        radio('hasFees', l.honorarios ? 'yes' : 'no');
        radio('feesBase', criterios.honorarios);

        const estado = cenario.formState;
        estado.authorDepositFormRows = [{ amount: '0,00', date: '', documentId: '', method: '' }];
        estado.scalars.bulkValues = '';
        if (c.moral) {
            const correcao = periodos(criterios.correcao, l.moralData.slice(0, 7), fim);
            const juros = periodos(criterios.juros, (l.moralJuros || l.moralData).slice(0, 7), fim);
            Object.assign(estado.scalars, { amount: String(l.moralValor), principalDate: l.moralData, correctionDate: correcao[0].start, correctionEndDate: fim });
            // Os juros começam no mês informado, mesmo que seja anterior à fixação do valor.
            estado.moralForm = { principalDate: l.moralData, interestStartMode: 'period', interestPeriods: juros };
            estado.moralInterestStartMode = 'period';
            estado.singleCorrectionPeriods = correcao;
            estado.singleInterestPeriods = juros;
        }
        if (c.material) {
            const inicio = c.parcelas[0].mes, correcao = periodos(criterios.correcao, inicio, fim);
            estado.scalars.bulkValues = c.parcelas.map(p => `${mesBR(p.mes)}; ${emReais(p.valor)}`).join('\n');
            estado.scalars.bulkCorrectionType = correcao.at(-1).type;
            estado.scalars.bulkCorrectionEndDate = fim;
            estado.bulkCorrectionPeriods = correcao.slice(0, -1);
            estado.bulkInterestPeriods = periodos(criterios.juros, l.materialJuros ? l.materialJuros.slice(0, 7) : inicio, fim);
        }
        cenario.reportText = '';
        cenario.origemFormulario = l.preenchimento
            ? { data: l.preenchimento.split('-').reverse().join('/'), fonte: 'preenchimento' }
            : { data: salvoEm, fonte: 'arquivo' };
        const comId = d => ({ id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, ...d });
        return { cenario, moral: c.moral, material: c.material, depositosAutor: c.autor.map(comId), depositosReu: c.reus.map(comId) };
    }

    // -------------------------------- Tela ------------------------------

    let respostas = null, base1904 = false, salvoEm = '', conferencia = null, leitura = 0;

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        if (classe) el.className = classe;
        if (texto !== undefined) el.textContent = texto;
        return el;
    }

    function mensagem(texto) {
        porId('crMensagem').textContent = texto || '';
        porId('crMensagem').hidden = !texto;
    }

    function mostrarConferencia() {
        if (!respostas) return;
        conferencia = conferir(respostas, porId('crDataBase').value);
        const { linhas, nErros } = conferencia, corpo = porId('crCorpo');
        corpo.textContent = '';
        // Primeiro o que precisa de atenção, depois o restante na ordem do formulário.
        const peso = i => i.erros.length ? 0 : i.avisos.length ? 1 : 2;
        linhas.map((i, n) => [peso(i), n, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([p, , i]) => {
            const tr = criar('tr', ['cr-erro', 'cr-aviso', ''][p]);
            tr.append(criar('td', '', i.rotulo), criar('td', '', i.texto), criar('td', '', [...i.erros, ...i.avisos].join(' ') || 'Certo'));
            corpo.appendChild(tr);
        });
        const nAvisos = linhas.filter(i => peso(i) === 1).length, partes = [];
        if (nErros) partes.push(nErros === 1 ? '1 item impede o cálculo.' : `${nErros} itens impedem o cálculo.`, 'Corrija na planilha e escolha o arquivo de novo.');
        if (nAvisos) partes.push(nAvisos === 1 ? '1 ponto para conferir.' : `${nAvisos} pontos para conferir.`);
        porId('crResumo').textContent = partes.join(' ') || 'Todos os campos foram lidos sem pendência.';
        porId('crResumo').className = 'cr-faixa ' + (nErros ? 'cr-erro' : nAvisos ? 'cr-aviso' : 'cr-certo');
        porId('crCampoAutor').hidden = !conferencia.autor.length;
        porId('crCampoHonorarios').hidden = !(conferencia.reus.length && conferencia.lidos.honorarios);
        porId('crConferencia').hidden = false;
        porId('crResultado').hidden = true;
        mostrarFalta();
    }

    function mostrarFalta() {
        const { falta } = lerCriterios(conferencia), pronto = !conferencia.nErros && !falta.length;
        porId('crCalcular').disabled = !pronto;
        porId('crFalta').textContent = conferencia.nErros ? 'Corrija os itens em vermelho para calcular.'
            : falta.length ? `Falta informar ${falta.length > 1 ? falta.slice(0, -1).join(', ') + ' e ' : ''}${falta.at(-1)}.`
            : window.contadjusCaso.temDados() ? 'O caso que está aberto será substituído.' : '';
    }

    async function receberArquivo(arquivo) {
        if (!arquivo) return;
        const minha = ++leitura;
        mensagem('');
        respostas = null;
        porId('crConferencia').hidden = true;
        porId('crResultado').hidden = true;
        try {
            if (/\.(xls|ods|csv)$/i.test(arquivo.name)) throw new Error('Este formato não é aceito. Abra o arquivo no Excel e salve como "Pasta de Trabalho do Excel (.xlsx)".');
            const planilha = await lerPlanilha(arquivo);
            if (minha !== leitura) return;
            const achadas = localizarRespostas(planilha.abas);
            if (!achadas) throw new Error('Não encontrei os campos do formulário nesta planilha. Use o modelo baixado aqui, sem mudar o texto das perguntas.');
            if (achadas.vazio) throw new Error('O formulário está em branco.');
            respostas = achadas;
            base1904 = planilha.base1904;
            salvoEm = planilha.salvoEm;
            porId('crArquivo').textContent = arquivo.name;
            // Critérios são da decisão deste caso: não aproveita os do anterior.
            porId('crCriterios').querySelectorAll('select').forEach(s => { s.selectedIndex = 0; });
            ['crCorrecaoDesde', 'crJurosDesde'].forEach(id => { porId(id).value = ''; porId(id).disabled = true; });
            let base = hojeIso().slice(0, 7) + '-01';
            try { if ('dataBase' in achadas.brutos) base = converter({ tipo: 'data' }, achadas.brutos.dataBase, base1904).valor; } catch (e) { /* aparece na conferência */ }
            porId('crDataBase').value = base;
            mostrarConferencia();
        } catch (e) {
            if (minha !== leitura) return;
            console.warn('[CÁLCULO RÁPIDO]', e);
            const conhecida = e instanceof Error && /[ .]/.test(e.message) && e.constructor === Error;
            mensagem(conhecida ? e.message : 'Não consegui abrir este arquivo. Confira se é uma planilha .xlsx e se ela não tem senha.');
        }
    }

    function mostrarResultado() {
        const r = window.lastResult, erro = window.lastCalculationError, grade = porId('crValores'), problemas = [];
        grade.textContent = '';
        const item = (rotulo, valor, destaque) => {
            const d = criar('div', destaque ? 'cr-total' : '');
            d.append(criar('dt', '', rotulo), criar('dd', '', 'R$ ' + emReais(valor)));
            grade.appendChild(d);
        };
        if (erro) problemas.push('Não foi possível calcular: ' + erro);
        else if (r) {
            const s = r.settings, autor = r.authorInitialApplied + r.authorFinalApplied;
            item('Condenação atualizada', r.defendant.rows.length ? r.defendant.initialGross : r.gross);
            if (s.feesEnabled) item(`Honorários (${s.feesPercent}%)`, r.feesAmount);
            if (r.defendant.rows.length) item('Depósitos do réu abatidos', r.defendant.applied);
            if (autor) item('Depósitos do autor abatidos', autor);
            item('Saldo final', r.net, true);
            if (porId('feesPercent').value && !s.feesEnabled) problemas.push('Os honorários não entraram, porque falta o ID do documento. Preencha em Parâmetros.');
            if (r.deposits && !s.compensateAuthorDeposits) problemas.push('O depósito da parte autora foi registrado, mas não foi abatido.');
        }
        const lista = porId('crProblemas');
        lista.textContent = '';
        problemas.forEach(p => lista.appendChild(criar('li', '', p)));
        lista.hidden = !problemas.length;
        porId('crTitulo').textContent = erro ? 'Cálculo com erro' : problemas.length ? 'Cálculo pronto, com pontos para conferir' : 'Cálculo pronto';
        porId('crCaso').textContent = [porId('claimantName').value, porId('processNumber').value, window.contadjusCaso.origem()].filter(Boolean).join(' · ');
        porId('crResultado').hidden = false;
    }

    function aoCalcular() {
        if (!conferencia || conferencia.nErros) return;
        const criterios = lerCriterios(conferencia);
        if (criterios.falta.length) return;
        if (window.contadjusCaso.temDados() && !confirm('O caso que está aberto será substituído pelo da planilha. Continuar?')) return;
        mensagem('');
        try {
            window.contadjusCaso.preencher(montarCaso(conferencia, criterios));
            porId('crConferencia').hidden = true;
            mostrarResultado();
            porId('crResultado').focus();
        } catch (e) {
            console.error('[CÁLCULO RÁPIDO]', e);
            mensagem('Não foi possível calcular: ' + e.message.replace(/\.$/, '') + '. O caso que estava aberto foi mantido.');
            porId('crMensagem').scrollIntoView({ block: 'center' });
        }
    }

    // --------------------------- Palavra-chave --------------------------

    // A mesma do ContadJus. A aba só aparece depois dela e fica visível até sair da
    // conta. O código guarda só o resumo da palavra: ela não está escrita aqui, mas
    // isto esconde a aba, não protege o acesso.
    const CHAVE_LIBERACAO = 'contadjus.calculoRapido';
    const RESUMO = '836ab394afdac03dac1683949a4d4bba11ee95e6ee238351b3c06fc128b9c531';

    async function palavraCerta(palavra) {
        const texto = semAcento(palavra).replace(/\s/g, '');
        const bytes = t => new TextEncoder().encode(t);
        const chave = await crypto.subtle.importKey('raw', bytes(texto), 'PBKDF2', false, ['deriveBits']);
        const bits = await crypto.subtle.deriveBits(
            { name: 'PBKDF2', hash: 'SHA-256', salt: bytes('contadjus-calculo-rapido'), iterations: 600000 }, chave, 256);
        return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('') === RESUMO;
    }

    function prepararPalavraChave() {
        const raiz = document.documentElement, botaoGuia = document.querySelector('[data-tab="rapido"]'), overlay = porId('authOverlay');
        const janela = porId('crChave'), palavra = porId('crPalavra'), erro = porId('crChaveErro'), entrar = porId('crChaveEntrar');
        const visivel = () => raiz.classList.contains('com-calculo-rapido');
        const logado = () => overlay.classList.contains('auth-hidden');
        const usuario = async () => (await CONTADJUS.supabase.auth.getSession()).data?.session?.user?.id;

        function esconder() {
            localStorage.removeItem(CHAVE_LIBERACAO);
            esconderNaTela();
        }
        function esconderNaTela() {
            raiz.classList.remove('com-calculo-rapido');
            if (botaoGuia.classList.contains('active')) irPara('parametros');
        }

        // Rascunho salvo nesta guia, reaberto com ela escondida: volta para Parâmetros.
        new MutationObserver(() => { if (botaoGuia.classList.contains('active') && !visivel()) irPara('parametros'); })
            .observe(botaoGuia, { attributes: true, attributeFilter: ['class'] });

        // Ctrl+Shift+F. Sem Alt, porque AltGr equivale a Ctrl+Alt.
        document.addEventListener('keydown', e => {
            if (e.code !== 'KeyF' || !e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return;
            e.preventDefault();
            if (e.repeat || !logado() || janela.open) return;
            if (visivel()) { esconder(); return; }
            palavra.value = '';
            erro.textContent = '';
            janela.showModal();
            palavra.focus();
        });
        porId('crChaveCancelar').addEventListener('click', () => janela.close());
        porId('crChaveForm').addEventListener('submit', async e => {
            e.preventDefault();
            if (entrar.disabled) return;
            erro.textContent = '';
            entrar.disabled = true;
            try {
                const certa = await palavraCerta(palavra.value);
                if (!janela.open || !logado()) return;
                if (!certa) {
                    erro.textContent = 'Palavra-chave incorreta.';
                    palavra.select();
                    return;
                }
                const id = await usuario();
                if (!id || !janela.open || !logado()) return;
                localStorage.setItem(CHAVE_LIBERACAO, id);
                raiz.classList.add('com-calculo-rapido');
                janela.close();
                irPara('rapido');
            } catch (falha) {
                console.warn('[CÁLCULO RÁPIDO]', falha);
                erro.textContent = window.isSecureContext
                    ? 'Não foi possível conferir a palavra-chave. Tente de novo.'
                    : 'Abra o site pelo endereço com https:// para usar a palavra-chave.';
            } finally {
                entrar.disabled = false;
            }
        });

        // Ao sair da conta, a guia volta a ficar escondida. Ao entrar, confere se a
        // liberação é da mesma conta.
        let estava = false;
        const conferirConta = async () => {
            const agora = logado();
            if (agora === estava) return;
            estava = agora;
            if (!agora) {
                if (janela.open) janela.close();
                esconder();
                return;
            }
            const id = await usuario();
            const liberada = localStorage.getItem(CHAVE_LIBERACAO);
            if (id && liberada && liberada !== id) esconder();
        };
        new MutationObserver(conferirConta).observe(overlay, { attributes: true, attributeFilter: ['class'] });
        conferirConta();
        // Escondida em outra janela do navegador.
        window.addEventListener('storage', e => {
            if (e.key === CHAVE_LIBERACAO && !e.newValue) esconderNaTela();
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (CONTADJUS.supabase) prepararPalavraChave();

        const area = porId('crArea'), entrada = porId('crEntrada');
        entrada.addEventListener('change', () => {
            const arquivo = entrada.files[0];
            receberArquivo(arquivo).finally(() => { entrada.value = ''; });
        });
        ['dragenter', 'dragover'].forEach(t => area.addEventListener(t, e => { e.preventDefault(); area.classList.add('cr-solta'); }));
        ['dragleave', 'drop'].forEach(t => area.addEventListener(t, e => { e.preventDefault(); area.classList.remove('cr-solta'); }));
        area.addEventListener('drop', e => receberArquivo(e.dataTransfer.files[0]));
        ['crCorrecao', 'crJuros'].forEach(id => porId(id + '2').addEventListener('change', e => {
            const desde = porId(id + 'Desde');
            desde.disabled = !e.target.value;
            if (desde.disabled) desde.value = '';
        }));
        porId('crCriterios').addEventListener('change', e => {
            if (!conferencia) return;
            if (e.target.id === 'crDataBase') mostrarConferencia(); else mostrarFalta();
        });
        porId('crCalcular').addEventListener('click', aoCalcular);
        document.querySelectorAll('[data-cr-ir]').forEach(b => b.addEventListener('click', () => irPara(b.dataset.crIr)));
        // Ao voltar à aba, os totais acompanham o que foi alterado nas outras.
        document.querySelector('[data-tab="rapido"]').addEventListener('click', () => {
            if (!porId('crResultado').hidden) mostrarResultado();
            if (!porId('crConferencia').hidden) mostrarFalta();
        });
    });
})();
