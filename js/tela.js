// v80.35: somente apresentação. Lê a tela para mostrar o caso no topo, medir as
// faixas fixas, destacar o total principal e avisar erros. Não altera campos,
// memórias, índices nem cálculos.
(function(){
"use strict";
const porId=id=>document.getElementById(id);
const raiz=document.documentElement;
const barra=document.querySelector(".topo-barra"),nav=document.querySelector(".tabbar");
const faixas=[...document.querySelectorAll(".faixa-totais")];
const abaAtiva=()=>nav.querySelector(".tab-button.active")?.dataset.tab;

// Parte autora e processo no topo. Importar e limpar preenchem os campos sem
// disparar evento, por isso a leitura é periódica.
function mostrarCaso(){
 const autor=porId("claimantName").value.trim(),processo=porId("processNumber").value.trim();
 const textos={topoAutor:autor||"Parte autora não informada",topoProcesso:processo||"Processo não informado"};
 for(const [id,texto] of Object.entries(textos))if(porId(id).textContent!==texto)porId(id).textContent=texto;
 const impressao=[autor&&"Parte autora: "+autor,processo&&"Processo: "+processo].filter(Boolean).join(" · ");
 if(porId("cabecalhoImpressao").textContent!==impressao)porId("cabecalhoImpressao").textContent=impressao;
}
mostrarCaso();
setInterval(mostrarCaso,700);

// Alturas reais das faixas fixas.
function medir(){
 const estreita=matchMedia("(max-width:1000px)").matches;
 const faixa=faixas.find(f=>f.offsetHeight>0);
 raiz.style.setProperty("--alturaBarra",barra.offsetHeight+"px");
 raiz.style.setProperty("--alturaTopo",(estreita?nav.offsetHeight:barra.offsetHeight+nav.offsetHeight)+1+"px");
 raiz.style.setProperty("--alturaFaixa",(faixa&&getComputedStyle(faixa).position==="sticky"?faixa.offsetHeight:0)+"px");
 const cabecalho=[...document.querySelectorAll(".compact-summary > thead")].find(t=>t.offsetHeight>0);
 raiz.style.setProperty("--alturaCabecalho",(cabecalho?cabecalho.offsetHeight:0)+"px");
}
const medidor=new ResizeObserver(medir);
[barra,nav,...faixas,...document.querySelectorAll(".per-tab-memory")].forEach(el=>medidor.observe(el));
addEventListener("resize",medir);

// Total principal de cada aba. A posição fica na faixa, fora do conteúdo que o
// relatório copia.
const principais=[/^Saldo final/,/^Saldo após depósitos do réu$/,/^Condenação antes dos depósitos$/,/^Condenação atualizada$/,/^Total atualizado$/,/^Depósitos atualizados$/];
function destacar(faixa){
 const rotulos=[...faixa.querySelectorAll(".total > small")].map(s=>s.textContent.trim());
 const regra=principais.find(r=>rotulos.some(t=>r.test(t)));
 faixa.dataset.destaque=regra?rotulos.findIndex(t=>regra.test(t))+1:"";
}
faixas.forEach(f=>{destacar(f);new MutationObserver(()=>destacar(f)).observe(f,{childList:true,subtree:true});});

// Erro de cálculo quando a memória da aba está oculta e não mostraria a mensagem.
function mostrarErro(){
 const visivel=document.querySelector(".per-tab-memory:not([hidden]) .calculation-error");
 const erro=window.lastCalculationError,aviso=porId("avisoErro");
 aviso.hidden=!erro||!!visivel;
 const falta=/^Selecione ao menos uma verba/.test(erro||"");
 aviso.classList.toggle("orientacao",falta);
 aviso.textContent=!erro?"":falta?erro:"Não foi possível calcular: "+erro;
}
new MutationObserver(mostrarErro).observe(porId("results-parametros"),{childList:true});

// Mensagens do caso no topo: a memória apagada por alteração de campo pede atenção.
const situacao=porId("scenarioStatus");
new MutationObserver(()=>{situacao.title=situacao.textContent;situacao.classList.toggle("atencao",/memória anterior foi limpa/.test(situacao.textContent));}).observe(situacao,{childList:true,characterData:true,subtree:true});

let indicesLidos=false;
function aoTrocarAba(){
 scrollTo(0,0);
 mostrarErro();
 const ativo=nav.querySelector(".tab-button.active");
 if(ativo&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft=ativo.offsetLeft-nav.offsetLeft-(nav.clientWidth-ativo.offsetWidth)/2;
 if(abaAtiva()==="indices"&&!indicesLidos){indicesLidos=true;porId("loadIndexCheck").click();}
}
let ultima=abaAtiva();
new MutationObserver(()=>{const aba=abaAtiva();if(aba&&aba!==ultima){ultima=aba;aoTrocarAba();}}).observe(nav,{subtree:true,attributes:true,attributeFilter:["class"]});
medir();mostrarErro();
})();
