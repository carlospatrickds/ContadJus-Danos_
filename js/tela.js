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
const principais=[/^Saldo final$/,/^Condenação atualizada$/,/^Total atualizado$/,/^Depósitos atualizados$/];
// Na tela, a faixa mostra só o caminho até o total. Ficam de fora os valores
// zerados, os repetidos e os que já estão nas memórias. A regra vai numa folha de
// estilo à parte: o conteúdo, o relatório e a impressão continuam com todos.
const dispensaveis=/^(Depósitos do autor \(valor original\)|Depósitos do autor atualizados)$/;
const folhas=new Map(faixas.map(f=>[f,document.head.appendChild(document.createElement("style"))]));
function enxugar(faixa,totais,principal){
 const zerado=t=>/^R\$\s*0,00$/.test(t.querySelector("strong").textContent.trim());
 const rotulo=t=>t.querySelector("small").textContent.trim();
 // Na aba de depósitos, compensação zerada com depósito registrado é informação.
 const naoCompensado=t=>faixa.dataset.memoryContent==="depositos"&&rotulo(t)==="Compensação autorizada"&&!zerado(totais[0]);
 const fora=totais.map((t,i)=>i!==principal&&(dispensaveis.test(rotulo(t))||zerado(t)&&!naoCompensado(t)&&!/^(Honorários|Depósitos do autor abatidos)/.test(rotulo(t)))?i+1:0).filter(Boolean);
 const id=faixa.firstElementChild.id;
 const alvo=n=>"#"+id+" .total:nth-child("+n+")";
 // Até 5 valores em uma linha (3 em telas médias). Acima disso, duas linhas iguais.
 const quantos=totais.length-fora.length-(principal<0?0:1);
 const grade=limite=>{const linhas=quantos>limite?2:1;return "#"+id+"{--colunas:"+Math.max(1,Math.ceil(quantos/linhas))+";--linhas:"+linhas+"}";};
 let css=grade(5)+"@media (max-width:1100px){"+grade(3)+"}";
 if(fora.length)css+=fora.map(alvo).join(",")+"{display:none}";
 if(principal>=0){const p=alvo(principal+1);
  css+=p+"{grid-column:-2/-1;grid-row:1/-1;justify-content:center;padding:10px 20px;text-align:right;background:var(--navy);color:#fff}"+p+" small{color:#c3d3e8}"+p+" strong{font-size:24px;line-height:1.2;font-weight:700}"
   +"@media (max-width:640px){"+p+"{grid-column:1/-1;grid-row:auto;order:9;text-align:left}}";}
 folhas.get(faixa).textContent="@media screen{"+css+"}";
}
function destacar(faixa){
 const totais=[...faixa.querySelectorAll(".total")];
 const rotulos=totais.map(t=>t.querySelector("small").textContent.trim());
 const regra=principais.find(r=>rotulos.some(t=>r.test(t)));
 const principal=regra?rotulos.findIndex(t=>regra.test(t)):-1;
 enxugar(faixa,totais,principal);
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
 // Compensação marcada em Parâmetros sem depósito do autor registrado na aba 4.
 const semDeposito=!erro&&["parametros","depositos","total"].includes(abaAtiva())&&window.lastResult?.settings?.compensateAuthorDeposits&&!window.lastResult.depositDetails.length;
 if(semDeposito){
  const digitado=[...document.querySelectorAll(".depositAmount")].some(c=>/[1-9]/.test(c.value));
  aviso.hidden=false;aviso.classList.add("orientacao");
  aviso.textContent=digitado?"O depósito do autor foi digitado na aba 4, mas ainda não entrou no cálculo. Clique em “Registrar depósitos” naquela aba para abatê-lo."
   :"A compensação do depósito do autor está marcada em Parâmetros, mas não há depósito registrado. Lance o valor na aba 4 e clique em “Registrar depósitos”.";
 }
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
