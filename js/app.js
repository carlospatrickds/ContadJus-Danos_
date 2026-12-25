(function(){
"use strict";
let rubrics=[],deposits=[],defendantDeposits=[],series={};
// Preenchido quando o caso veio da planilha do Cálculo Rápido: {data, fonte}.
let origemFormulario=null;
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function formatDateBR(value){
 const raw=String(value||"");
 const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(m)return `${m[3]}/${m[2]}/${m[1]}`;
 const br=raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
 if(br)return raw;
 return raw||"Não informada";
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
fetch("data/series-contadjus.json").then(r=>r.json()).then(j=>{series=j.series||{};$("dataStatus").textContent="Base interna carregada: IPCA-E, IPCA, INPC, SELIC, Taxa Legal. Extração do projeto; não certificação oficial integral.";run();}).catch(()=>{$("dataStatus").textContent="Base interna não carregada. Abra a pasta extraída do ZIP em navegador que permita carregar JSON local ou use a importação manual.";});
function renderDeposits(){$("deposits").innerHTML=deposits.map((d,i)=>`<p>${esc(formatDateBR(d.date)||"Sem data")} — ${fmt(d.amount)} — Doc. ${esc(d.documentId||"não informado")} — ${esc(d.method||"Sem descrição")} <button class="btn secondary" data-deldep="${i}">Excluir</button></p>`).join("");}
function chainMemory(items,escapeFn,monthLabel){
 const corr=[],interest=[];
 const add=(target,periods)=>{(periods||[]).forEach(p=>{const key=[p.start||"",p.end||"Até o termo final",p.type||"—"].join("|");if(!target.some(x=>x.key===key))target.push({key,start:p.start,end:p.end,type:p.type});});};
 items.forEach(r=>{add(corr,r.correctionPeriods);add(interest,r.interestPeriods);});
 const describe=(title,rows)=>{
  const ordered=rows.sort((a,b)=>(a.start||"").localeCompare(b.start||""));
  const text=ordered.map(p=>`${escapeFn(p.type||"Índice não informado")} de ${escapeFn(monthLabel(p.start))} a ${escapeFn(p.end?monthLabel(p.end):"até o termo final")}`).join("; ");
  return `<p class="chain-memory-line"><strong>${title}:</strong> ${text||"Não configurada."}</p>`;
 };
 return `<div class="chain-memory-text" aria-label="Índices e períodos aplicados">${describe("Correção monetária",corr)}${describe("Juros de mora",interest)}</div>`;
}
function run(){
 try{
  const settings={cutoff:"9999-12",postMode:"NONE",compensateAuthorDeposits:document.querySelector('input[name="hasAuthorDeposit"]:checked')?.value==="yes"&&document.querySelector('input[name="compensateAuthorDeposit"]:checked')?.value==="yes",authorDepositCompensationMode:document.querySelector('input[name="authorDepositCompensationMode"]:checked')?.value||"FINAL",feesEnabled:document.querySelector('input[name="hasFees"]:checked')?.value==="yes"&&!!$("feesDocumentId").value.trim()&&Number($("feesPercent")?.value)>0&&Number($("feesPercent")?.value)<=100,feesPercent:Number($("feesPercent")?.value||0),feesBase:document.querySelector('input[name="feesBase"]:checked')?.value==="AFTER"?"AFTER":"BEFORE",defendantDeposits};
  if(!$("includeMoral").checked&&!$("includeMaterial").checked)throw Error("Selecione ao menos uma verba da condenação.");

  const activeRubrics=rubrics.filter(r=>r.kind==="moral"?$("includeMoral").checked:["material","material2"].includes(r.kind)?$("includeMaterial").checked:true);
  const res=LiquidacaoEngine.calculate(activeRubrics,$("baseDate").value,series,deposits,settings);
  const comDepositoReu=!!res.defendant?.rows?.length;
  const totalTopo=(rotulo,valor)=>`<div class="total"><small>${rotulo}</small><strong>${fmt(valor)}</strong></div>`;
  const comAutor=settings.compensateAuthorDeposits,autorAntes=comAutor&&settings.authorDepositCompensationMode==="INITIAL";
  const autorAbatido=autorAntes?res.authorInitialApplied:res.authorFinalApplied;
  // Honorários "antes": somados à condenação no primeiro depósito do réu. "Depois": somados ao saldo.
  const honorariosNaCondenacao=settings.feesEnabled&&comDepositoReu&&!res.feesAfter;
  const totalHonorarios=settings.feesEnabled?totalTopo(`Honorários (${settings.feesPercent}%)`,res.feesAmount):"";
  // Caminho até o saldo final, na ordem escolhida em Parâmetros.
  const totalAutor=comAutor?totalTopo("Depósitos do autor abatidos",autorAbatido):"";
  const caminhoSaldo=(autorAntes?totalAutor:"")
   +(honorariosNaCondenacao?totalHonorarios+totalTopo("Condenação com honorários",res.defendant.initial):"")
   +(comDepositoReu?totalTopo("Depósitos do réu abatidos",res.defendant.applied):"")
   +(res.feesAfter?totalTopo("Saldo da condenação",res.defendant.balance):"")
   +(honorariosNaCondenacao?"":totalHonorarios)
   +(autorAntes?"":totalAutor)
   +(comDepositoReu||settings.feesEnabled||comAutor?totalTopo("Saldo final",res.net):"")
   +(comDepositoReu?totalTopo("Excesso de depósitos do réu",res.defendant.excess):"")
   +(comAutor&&res.authorExcess?totalTopo("Excesso de compensação do autor",res.authorExcess):"");
  const composicaoSaldo=()=>{
   if(!(comDepositoReu||settings.feesEnabled||comAutor))return "";
   const linha=(rotulo,valor,forte)=>`<tr><td>${forte?`<strong>${rotulo}</strong>`:rotulo}</td><td>${forte?`<strong>${fmt(valor)}</strong>`:fmt(valor)}</td></tr>`;
   const doAutor=comAutor?linha("(−) Depósitos do autor, atualizados",autorAbatido):"";
   const doHonorario=settings.feesEnabled?linha(`(+) Honorários de ${settings.feesPercent}% sobre ${res.feesAfter?"o saldo da condenação":"a condenação de "+fmt(res.feesBaseAmount)+(comDepositoReu?", apurados na mesma data":"")}`,res.feesAmount):"";
   return `<div class="subpanel composicao-saldo" style="margin-top:14px"><h3>Composição do saldo final</h3><div class="summary-table-wrap"><table class="summary-table deposit-final-table"><thead><tr><th>Parcela</th><th>Valor</th></tr></thead><tbody>`
    +linha("Condenação atualizada"+(comDepositoReu?" até o primeiro depósito do réu":""),res.gross)
    +(autorAntes?doAutor:"")
    +(honorariosNaCondenacao?doHonorario+linha("(=) Condenação com honorários",res.defendant.initial,true):"")
    +(comDepositoReu?linha("(−) Depósitos do réu",res.defendant.applied)+linha("(+) Correção e juros do saldo após os depósitos do réu",res.defendant.balance-(res.defendant.initial-res.defendant.applied))+(res.feesAfter||comAutor&&!autorAntes?linha(res.feesAfter?"(=) Saldo da condenação":"(=) Saldo após os depósitos do réu",res.defendant.balance,true):""):"")
    +(honorariosNaCondenacao?"":doHonorario)
    +(autorAntes?"":doAutor)
    +linha("(=) Saldo final",res.net,true)+`</tbody></table></div></div>`;
  };
  const pct=n=>n==null?"—":Number(n).toLocaleString("pt-BR",{minimumFractionDigits:4,maximumFractionDigits:6})+"%";
  const factor=n=>n==null?"—":Number(n).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10});
  const money=n=>fmt(Number(n||0));
  const monthLabel=m=>m?`${m.slice(5,7)}/${m.slice(0,4)}`:"—";
  const categoryLabel=a=>a.category==="correction"?"Correção monetária":a.category==="interest"?"Juros de mora":a.category==="selic"?"SELIC":a.category==="taxalegal"?"Taxa Legal":"Outro";
  const monthlyDetail=(r,i,view)=>{
   const grouped=new Map();
   (r.audit||[]).forEach(a=>{if(!grouped.has(a.month))grouped.set(a.month,[]);grouped.get(a.month).push(a);});
   const months=[...grouped.keys()].sort();
   if(!months.length)return `<p class="muted">O motor não retornou trilha mensal para esta rubrica.</p>`;
   return `<div class="monthly-audit-wrap"><table class="monthly-audit"><thead><tr><th>Competência</th><th>Correção do mês</th><th>Fator de correção acumulado</th><th>Juros do mês</th><th>Juros acumulados</th><th>SELIC acumulada</th><th>Taxa Legal acumulada</th><th>Conferência</th></tr></thead><tbody>${months.map((m,mi)=>{
    const aud=grouped.get(m),corr=aud.filter(a=>a.category==="correction"),interest=aud.filter(a=>a.category==="interest"),selic=aud.filter(a=>a.category==="selic"),legal=aud.filter(a=>a.category==="taxalegal");
    const lastCorr=corr[corr.length-1],lastInt=interest[interest.length-1];
    const preSelic=selic.filter(a=>String(a.rule||"").includes("juros do período anterior ao marco"));
    const activeSelic=selic.filter(a=>!String(a.rule||"").includes("juros do período anterior ao marco"));
    const lastPreSelic=preSelic[preSelic.length-1],lastSelic=activeSelic[activeSelic.length-1],lastLegal=legal[legal.length-1];
    const detailId=`${view}-month-trace-${i}-${mi}`;
    const detailRows=aud.map(a=>`<tr><td>${esc(categoryLabel(a))}</td><td>${a.category==="correction"?factor(a.value):pct(a.nominalPct)}</td><td>${a.category==="correction"?factor(a.accumulated):pct(a.accumulated)}</td><td>${esc(a.rule||"—")}</td></tr>`).join("");
    const monthlyInterest=[...interest,...preSelic].map(a=>pct(a.nominalPct)).join(" / ")||"—";
    const accumulatedInterest=lastInt?pct(lastInt.accumulated):"—";
    // SELIC_PERCENT anterior ao marco também é SELIC: exibir seu acumulado na coluna própria.
    // A coluna de juros acumulados fica reservada aos juros classificados pelo motor como "Juros —".
    const accumulatedSelic=lastSelic?pct(lastSelic.accumulated):lastPreSelic?pct(lastPreSelic.accumulated):"—";
    return `<tr><td class="month-cell">${esc(monthLabel(m))}</td><td>${lastCorr?factor(lastCorr.value):"—"}</td><td>${lastCorr?factor(lastCorr.accumulated):"—"}</td><td>${monthlyInterest}</td><td>${accumulatedInterest}</td><td>${accumulatedSelic}</td><td>${lastLegal?pct(lastLegal.accumulated):"—"}</td><td><button class="trace-icon" type="button" data-audit-toggle="${detailId}" title="Ver índices e regras de ${esc(monthLabel(m))}" aria-label="Ver índices e regras de ${esc(monthLabel(m))}">ⓘ</button></td></tr><tr id="${detailId}" class="audit-detail-row" hidden><td colspan="8"><div class="audit-detail"><b>Detalhamento técnico — ${esc(monthLabel(m))}</b><table><thead><tr><th>Componente</th><th>Índice/percentual mensal</th><th>Acumulado</th><th>Regra aplicada pelo motor</th></tr></thead><tbody>${detailRows}</tbody></table></div></td></tr>`;
   }).join("")}</tbody></table></div>`;
  };
  const views=["parametros","moral","materiais","depositos","total"];
  views.forEach(view=>{
   const filtered=res.rows.map((r,i)=>({r,i})).filter(({r,i})=>{
    const kind=String(r.kind||rubrics[i]?.kind||"").toLowerCase();
    if(view==="moral")return kind==="moral";
    if(view==="materiais")return ["material","material2"].includes(kind);
    if(view==="total")return true;
    return false;
   });
   const rows=filtered.map(({r,i})=>{
    const detailId=`${view}-rubric-months-${i}`;
    const sourceRubric=rubrics.find(item=>item.id===r.id);
    const principalCompetence=monthLabel((sourceRubric?.principalDate||sourceRubric?.correctionDate||"").slice(0,7));
    return `<tr class="summary-rubric-row"><td><strong>${esc(r.label)}</strong><small>${esc(principalCompetence)}</small></td><td>${money(r.principal)}</td><td>${factor(r.correctionFactor)}</td><td>${money(r.correctionValue)}</td><td>${money(r.corrected)}</td><td>${pct(r.interestMoraPct)}</td><td>${money(r.interestMoraAmount)}</td><td>${pct(Number(r.selicPct||0)+Number(r.taxaLegalPct||0))}</td><td>${money(Number(r.selicAmount||0)+Number(r.taxaLegalAmount||0))}</td><td><strong>${money(r.total)}</strong></td><td><button class="btn secondary compact" data-audit-toggle="${detailId}">ⓘ Conferir meses</button> <button type="button" class="btn secondary compact" data-del-id="${esc(r.id)}" title="Excluir rubrica">Excluir</button></td></tr><tr class="rubric-months-row" id="${detailId}" hidden><td colspan="11"><div class="rubric-months-panel"><div class="rubric-months-heading"><strong>Detalhamento mensal — ${esc(r.label)}</strong><span>Índices e acumulados fornecidos pelo motor de apuração</span></div>${monthlyDetail(r,i,view)}</div></td></tr>`;
   }).join("");
   const resultEl=$("results-"+view),summaryEl=$("summary-"+view);
   if(!resultEl||!summaryEl)return;
   if(view==="parametros"){
    resultEl.innerHTML=`<div class="parameter-memory"><h4>Parâmetros do processo</h4><dl><dt>Processo</dt><dd>${esc($("processNumber").value||"Não informado")}</dd><dt>Parte autora</dt><dd>${esc($("claimantName").value||"Não informado")}</dd><dt>Réu(s)</dt><dd>${esc($("defendants").value||"Não informado")}</dd>${origemFormulario?`<dt>Origem dos dados</dt><dd>${esc(textoOrigem())}</dd>`:""}<dt>Nome do cálculo</dt><dd>${esc($("caseName").value||"Não informado")}</dd><dt>Data-base</dt><dd>${esc(formatDateBR($("baseDate").value))}</dd><dt>Verbas selecionadas</dt><dd>${$("includeMoral").checked?"Dano moral":""}${$("includeMoral").checked&&$("includeMaterial").checked?" + ":""}${$("includeMaterial").checked?"Dano material":""}</dd><dt>Honorários de sucumbência</dt><dd>${document.querySelector('input[name="hasFees"]:checked')?.value==="yes"?(settings.feesEnabled?`${settings.feesPercent}% — Doc. ${esc($("feesDocumentId").value)}${comDepositoReu?` — calculados ${res.feesAfter?"depois":"antes"} dos depósitos do réu`:""}`:"Pendente: informe ID da decisão e percentual válido") : "Não informados"}</dd><dt>Compensação de depósito do autor</dt><dd>${document.querySelector('input[name="compensateAuthorDeposit"]:checked')?.value==="yes"?(settings.compensateAuthorDeposits?`Sim — ${settings.authorDepositCompensationMode==="INITIAL"?"abatimento na condenação inicial":"abatimento no saldo final"}${$("compensationDocumentId").value.trim()?` — Doc. ${esc($("compensationDocumentId").value.trim())}`:" — sem ID informado"}`:"Não") : "Não determinada"}</dd><dt>Depósitos do réu</dt><dd>${defendantDeposits.length} registrado(s), total ${fmt(defendantDeposits.reduce((a,d)=>a+d.amount,0))}</dd></dl></div>`;
    summaryEl.innerHTML=`<div class="total"><small>Rubricas cadastradas</small><strong>${res.rows.length}</strong></div><div class="total"><small>Condenação atualizada</small><strong>${fmt(res.gross)}</strong></div>${caminhoSaldo}`;
   }else if(view==="depositos"){
    resultEl.innerHTML=`<div class="deposit-memory"><h4>Memória de depósitos</h4><div class="summary-table-wrap"><table class="summary-table"><thead><tr><th>Data</th><th>Valor original</th><th>Correção</th><th>Valor atualizado</th><th>Juros de mora</th><th>Documento</th><th>Origem</th><th>Ação</th></tr></thead><tbody>${res.depositDetails.map((d,i)=>`<tr><td>${esc(formatDateBR(d.date)||"Sem data")}</td><td>${fmt(d.original)}</td><td>${fmt(d.correctionValue)}</td><td>${fmt(d.updated)}</td><td>R$ 0,00</td><td>${esc(d.documentId||"Não informado")}</td><td>${esc(d.method||"Não informada")}</td><td><button class="btn secondary compact" data-deldep="${i}">Excluir</button></td></tr>`).join("")||'<tr><td colspan="8">Nenhum depósito registrado.</td></tr>'}</tbody></table></div></div>`;
    summaryEl.innerHTML=`<div class="total"><small>Depósitos originais</small><strong>${fmt(res.deposits)}</strong></div><div class="total"><small>Depósitos atualizados</small><strong>${fmt(res.depositsUpdated)}</strong></div><div class="total"><small>Juros de mora</small><strong>${fmt(0)}</strong></div><div class="total"><small>Compensação autorizada</small><strong>${fmt(res.compensatedDeposits)}</strong></div>`;
   }else{
    const title=view==="moral"?"Dano moral":view==="materiais"?"Danos materiais":"Totalização";
    const traceTypeLabel=type=>({IPCAE:"IPCA-E/IPCA-15",IPCA:"IPCA",INPC:"INPC",SELIC_PERCENT:"SELIC percentual",SELIC:"SELIC",SELIC_FACTOR:"SELIC (fator)",TAXA_LEGAL:"Taxa Legal",TAXA_LEGAL_PREVIDENCIARIA:"Taxa Legal previdenciária",NONE:"Sem correção"}[type]||type||"Índice não identificado");
    const traceMemory=(trace,start,end,opening,closing,label,interestPct=0,interestAmount=0)=>{
      const items=trace||[];
      if(!items.length)return `<div class="deposit-trace"><strong>${label}:</strong> sem atualização no intervalo. Juros de mora: ${Number(interestPct||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}% (${fmt(interestAmount||0)}).</div>`;
      const auditId=`deposit-audit-${view}-${String(start||"").replace(/[^0-9]/g,"")}-${String(end||"").replace(/[^0-9]/g,"")}-${Math.random().toString(36).slice(2,7)}`;
      const details=items.map(t=>t.category==="interest"?`<tr><td>${monthLabel(t.month)}</td><td>Juros — ${esc(traceTypeLabel(t.type))}</td><td>${Number(t.nominalPct||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}%</td><td>${Number(t.accumulatedPct||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}%</td></tr>`:`<tr><td>${monthLabel(t.month)}</td><td>${esc(traceTypeLabel(t.type))}</td><td>${Number(t.factor).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}</td><td>${Number(t.accumulated).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}</td></tr>`).join("");
      const lastCorrection=[...items].reverse().find(t=>t.category==="correction");
      const factor=lastCorrection?.accumulated||1;
      return `<div class="deposit-trace"><strong>${label} (${monthLabel(start)} a ${monthLabel(end)}):</strong> saldo de ${fmt(opening)} atualizado para ${fmt(closing)}. <strong>Fator de correção:</strong> ${Number(factor).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}. <strong>Juros acumulados:</strong> ${Number(interestPct||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}% (${fmt(interestAmount||0)}). <button type="button" class="btn secondary compact" data-deposit-audit="${auditId}" aria-expanded="false">ⓘ Conferir meses</button><div class="deposit-trace-months" id="${auditId}" hidden><table class="summary-table"><thead><tr><th>Competência</th><th>Regra</th><th>Fator / taxa do mês</th><th>Acumulado</th></tr></thead><tbody>${details}</tbody></table></div></div>`;
    };
    const authorDepositMemory=res.depositDetails?.length?`<div class="subpanel author-deposit-total-memory" style="margin-top:14px"><h3>Memória dos depósitos realizados pelo autor</h3><p>Atualização exclusivamente monetária pelos mesmos índices de correção da condenação, sem juros de mora.</p><p><strong>Modalidade:</strong> ${settings.compensateAuthorDeposits?(settings.authorDepositCompensationMode==="INITIAL"?"Abatimento da condenação inicial, antes dos depósitos do réu":"Abatimento do saldo final, após os depósitos do réu"):"Compensação não autorizada"}. <strong>Termo final da atualização:</strong> ${monthLabel(res.authorCompensationEnd)}.</p><div class="summary-table-wrap"><table class="summary-table"><thead><tr><th>Data do depósito</th><th>Documento</th><th>Valor original</th><th>Fator de correção</th><th>Correção (R$)</th><th>Valor atualizado</th><th>Competência final</th><th>Compensação</th></tr></thead><tbody>${res.depositDetails.map(d=>`<tr><td>${esc(formatDateBR(d.date)||"Não informada")}</td><td>${esc(d.documentId||"—")}</td><td>${fmt(d.original)}</td><td>${Number(d.correctionFactor||1).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}</td><td>${fmt(d.correctionValue)}</td><td><strong>${fmt(d.updated)}</strong></td><td>${monthLabel(d.endMonth)}</td><td>${settings.compensateAuthorDeposits?fmt(d.updated):"Não autorizada"}</td></tr>`).join("")}</tbody></table></div>${settings.compensateAuthorDeposits?`<p><strong>Total atualizado para compensação:</strong> ${fmt(res.compensatedDeposits)}. <strong>Valor efetivamente abatido:</strong> ${fmt(settings.authorDepositCompensationMode==="INITIAL"?res.authorInitialApplied:res.authorFinalApplied)}.${res.authorExcess?` <strong>Excesso de compensação:</strong> ${fmt(res.authorExcess)}.`:""}</p>`:`<p class="muted"><strong>Compensação não aplicada.</strong> ${document.querySelector('input[name="compensateAuthorDeposit"]:checked')?.value==="yes"?"Não há depósito atualizado disponível para dedução.":"A decisão não autorizou a compensação."}</p>`}</div>`:"";
    const defendantMemory=res.defendant?.rows?.length?`<div class="subpanel" style="margin-top:14px"><h3>Memória dos depósitos do réu</h3><p>Condenação inicial${honorariosNaCondenacao?" com honorários":""}${settings.compensateAuthorDeposits&&settings.authorDepositCompensationMode==="INITIAL"?" após compensação dos depósitos do autor":""}: <b>${fmt(res.defendant.initial)}</b></p>${settings.compensateAuthorDeposits&&settings.authorDepositCompensationMode==="INITIAL"?`<p>Condenação apurada antes da compensação: ${fmt(res.defendant.initialGross)} · Depósitos do autor abatidos: ${fmt(res.defendant.authorInitialDeduction)}${res.defendant.authorInitialExcess?` · Excesso: ${fmt(res.defendant.authorInitialExcess)}`:""}.</p>`:""}${honorariosNaCondenacao?`<p>Origem: ${fmt(res.defendant.initialGross-res.defendant.authorInitialDeduction)} da condenação + ${fmt(res.defendant.fees)} de honorários (${settings.feesPercent}% sobre ${fmt(res.defendant.initialGross)}), apurados na data do primeiro depósito do réu. Os abatimentos e as atualizações seguintes incidem sobre a soma.</p>`:""}<div class="summary-table-wrap"><table class="summary-table defendant-memory-table"><thead><tr><th>Depósito</th><th>Competência</th><th>Condenação antes do depósito</th><th>Índice</th><th>Valor corrigido</th><th>% Juros</th><th>R$ Juros</th><th>Valor corrigido + juros</th><th>Valor depositado</th><th>Saldo</th></tr></thead><tbody>${res.defendant.rows.map((d,i)=>`<tr><td>${esc(formatDateBR(d.date))} — ${esc(d.party)}</td><td>${monthLabel(d.competence)}</td><td>${fmt(d.opening)}</td><td>${Number(d.factor||1).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}</td><td>${fmt(d.corrected??d.opening)}</td><td>${Number(d.interestPct||0)?Number(d.interestPct).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})+"%":"—"}</td><td>${fmt(d.interestAmount||0)}</td><td>${fmt(d.updated??d.opening)}</td><td>${fmt(d.deposit)}</td><td>${fmt(d.closing)}</td></tr><tr class="deposit-trace-row"><td colspan="10">${i===0?`<div class="deposit-trace"><strong>Formação da condenação inicial:</strong> apurada pelas memórias de dano moral e/ou material até ${monthLabel(d.before)}.${settings.compensateAuthorDeposits&&settings.authorDepositCompensationMode==="INITIAL"?` Dedução prévia dos depósitos do autor: ${fmt(res.defendant.authorInitialDeduction)}. Base após compensação: ${fmt(res.defendant.initial)}.`:""} O primeiro depósito do réu é abatido sem juros entre depósitos.</div>`:traceMemory(d.trace,res.defendant.rows[i-1].competence,d.before,d.opening,d.updated,"Atualização do saldo após o depósito anterior",d.interestPct,d.interestAmount)}</td></tr>`).join("")}</tbody></table></div>${traceMemory(res.defendant.finalTrace,res.defendant.rows[res.defendant.rows.length-1].competence,res.defendant.finalEnd,res.defendant.finalOpening,res.defendant.balance,"Atualização do saldo após o último depósito",res.defendant.finalInterestPct,res.defendant.finalInterestAmount)}<h4 class="deposit-final-heading">Demonstrativo do saldo após o último depósito</h4><div class="summary-table-wrap"><table class="summary-table deposit-final-table"><thead><tr><th>Marco inicial</th><th>Saldo após o último abatimento</th><th>Fator de correção</th><th>Juros (%)</th><th>Juros (R$)</th><th>Saldo na data-base</th></tr></thead><tbody><tr><td>${monthLabel(res.defendant.rows[res.defendant.rows.length-1].competence)}</td><td>${fmt(res.defendant.finalOpening)}</td><td>${Number(res.defendant.finalFactor??1).toLocaleString("pt-BR",{minimumFractionDigits:8,maximumFractionDigits:10})}</td><td>${Number(res.defendant.finalInterestPct||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}%</td><td>${fmt(res.defendant.finalInterestAmount||0)}</td><td><b>${fmt(res.defendant.balance)}</b></td></tr></tbody></table></div><p class="deposit-closing-summary">${honorariosNaCondenacao?"Saldo atualizado na data-base, com honorários":"Saldo da condenação na data-base"}: <b>${fmt(res.defendant.balance)}</b> · Excesso acumulado: <b>${fmt(res.defendant.excess)}</b></p></div>`:"";
    resultEl.innerHTML=`<div class="summary-title"><div><h3>Memória resumida — ${title}</h3><p>Uma linha por rubrica. Abra “Conferir meses” para consultar índices e acumulados de cada competência.</p></div><span class="table-hint">Valores em R$</span></div><div class="summary-table-wrap"><table class="summary-table compact-summary"><thead><tr><th>Rubrica / Comp.</th><th>Principal</th><th>Fator correção</th><th>Correção (R$)</th><th>Valor atualizado</th><th>Juros mora (%)</th><th>Juros mora (R$)</th><th>SELIC / Taxa Legal (%)</th><th>SELIC / Taxa Legal (R$)</th><th>Total</th><th>Ações</th></tr></thead><tbody>${rows||'<tr><td colspan="11" class="empty-results">Nenhuma rubrica cadastrada nesta memória.</td></tr>'}</tbody></table></div>${chainMemory(rubrics.filter(x=>activeRubrics.includes(x)),esc,monthLabel)}${view==="total"?authorDepositMemory+defendantMemory+composicaoSaldo():""}<div class="audit-legend"><span><b>ⓘ</b> Conferência técnica por competência</span><span>Totais fornecidos pelo motor de apuração.</span></div>`;
    const sub=filtered.reduce((a,x)=>a+Number(x.r.total||0),0);

    const principal=filtered.reduce((a,x)=>a+Number(x.r.principal||0),0);
    summaryEl.innerHTML=`<div class="total"><small>Principal</small><strong>${fmt(principal)}</strong></div><div class="total"><small>Total atualizado</small><strong>${fmt(sub)}</strong></div>${view==="total"?`${caminhoSaldo}<div class="total"><small>Depósitos do autor (valor original)</small><strong>${fmt(res.deposits)}</strong></div><div class="total"><small>Depósitos do autor atualizados</small><strong>${fmt(res.depositsUpdated)}</strong></div>`:""}`;
   }
  });
  // Visibilidade de cada memória: não exibir resultados vazios após limpar tudo.
  const hasAnyData=rubrics.length>0||deposits.length>0||defendantDeposits.length>0;
  document.querySelectorAll("[data-memory-content]").forEach(panel=>{
   const view=panel.dataset.memoryContent;
   let hasContent=hasAnyData;
   if(view==="moral")hasContent=rubrics.some(r=>String(r.kind||"").toLowerCase()==="moral");
   if(view==="materiais")hasContent=rubrics.some(r=>["material","material2"].includes(String(r.kind||"").toLowerCase()));
   if(view==="depositos")hasContent=deposits.length>0;
   if(view==="total")hasContent=rubrics.length>0||defendantDeposits.length>0;
   panel.dataset.hasContent=String(hasContent);
  });
  const activeTab=document.querySelector("[data-tab].active")?.dataset.tab;
  document.querySelectorAll("[data-memory-content]").forEach(panel=>{
   const visible=panel.dataset.memoryContent===activeTab&&panel.dataset.hasContent==="true";
   panel.hidden=!visible;
   panel.classList.toggle("hidden",!visible);
   panel.setAttribute("aria-hidden",String(!visible));
  });
  // Os controles de memória usam delegação global para continuar funcionando após cada renderização.
  window.lastResult=res;
  window.lastCalculationError=null;
  return true;
 }catch(e){
  window.lastCalculationError=e && e.message ? e.message : String(e);
  ["parametros","moral","materiais","depositos","total"].forEach(v=>{if($("summary-"+v))$("summary-"+v).innerHTML="";if($("results-"+v))$("results-"+v).innerHTML=`<p class="calculation-error"><b>Não foi possível calcular:</b> ${esc(window.lastCalculationError)}</p>`;});
  window.lastResult=null;
  return false;
 }
}
function parseMoney(s){return Number(String(s).trim().replace(/\./g,"").replace(",", "."));}
function parseMonthLine(line){
 const text=String(line||"").trim(); let m, rawAmount;
 // Aceita MM/AAAA, MM/AA, MM-AAAA, MM-AA, AAAA-MM, DD/MM/AAAA e mês abreviado/completo.
 // Anos com dois dígitos são interpretados como 20AA (ex.: 08/17 = agosto/2017).
 const monthNames={jan:1,janeiro:1,fev:2,fevereiro:2,mar:3,marco:3,"março":3,abr:4,abril:4,mai:5,maio:5,jun:6,junho:6,jul:7,julho:7,ago:8,agosto:8,set:9,setembro:9,out:10,outubro:10,nov:11,novembro:11,dez:12,dezembro:12};
 let match=text.match(/^((?:\d{2}[\/-]\d{2,4})|(?:\d{4}-\d{2})|(?:\d{2}\/\d{2}\/\d{4})|(?:[\p{L}çÇ]+\s*[\/-]\s*\d{4}))\s*[;,\t ]+(.+)$/u);
 if(!match) throw Error("Formato inválido: use MM/AAAA, MM/AA, DD/MM/AAAA ou mês abreviado, seguido do valor (ex.: 01/2024 100,00; 01/24 100,00; 15/01/2024 100,00; jan/2024 100,00).");
 m=match[1].trim(); rawAmount=match[2].trim(); let date;
 if(/^\d{2}[\/-]\d{2,4}$/.test(m)){
  const [mm,yearRaw]=m.split(/[\/-]/);const yy=yearRaw.length===2?`20${yearRaw}`:yearRaw;date=`${yy}-${mm}-01`;
 }else if(/^\d{4}-\d{2}$/.test(m)){date=m+"-01";}
 else if(/^\d{2}\/\d{2}\/\d{4}$/.test(m)){const [dd,mm,yy]=m.split("/");date=`${yy}-${mm}-${dd}`;}
 else {const parts=m.toLowerCase().replace(/\s/g,"").split(/[\/-]/);const key=parts[0];const mm=monthNames[key];if(!mm)throw Error("Mês não reconhecido na competência: "+m);date=`${parts[1]}-${String(mm).padStart(2,"0")}-01`;}
 const amount=parseMoney(rawAmount);if(!Number.isFinite(amount))throw Error("Valor inválido na competência "+m+": "+rawAmount);
 const [yy,mm,dd]=date.split("-").map(Number);const parsed=new Date(Date.UTC(yy,mm-1,dd));
 if(!Number.isInteger(yy)||yy<1900||!Number.isInteger(mm)||mm<1||mm>12||!Number.isInteger(dd)||dd<1||dd>31||parsed.getUTCFullYear()!==yy||parsed.getUTCMonth()!==mm-1||parsed.getUTCDate()!==dd)throw Error("Competência/data inválida: "+m+". Use MM/AAAA, MM/AA ou DD/MM/AAAA.");
 return {date,amount};
}

function collectInterestPeriods(containerId){
 const rows=[...document.querySelectorAll("#"+containerId+" .interest-period")];
 const periods=rows.map(el=>({start:el.querySelector(".interest-start").value,end:el.querySelector(".interest-end").value,type:el.querySelector(".interest-type").value}))
  .filter(p=>p.start);
 if(!periods.length)throw Error("Informe ao menos um período de juros.");
 periods.sort((a,b)=>a.start.localeCompare(b.start));
 for(let i=0;i<periods.length;i++){
  const p=periods[i];
  if(p.end && p.end<p.start && !defendantDeposits.length)throw Error("O final dos juros não pode ser anterior ao início.");
  if(i>0){
   const prev=periods[i-1];
   if(!prev.end)throw Error("Informe o final do período anterior antes de adicionar outro período de juros.");
   if(p.start<=prev.end)throw Error("Os períodos de juros não podem se sobrepor em nenhuma competência. Ajuste as datas para que o próximo período comece no mês seguinte ao anterior.");
  }
 }
 return periods;
}
function collectCorrectionPeriods(){
 const rows=[...document.querySelectorAll("#singleCorrectionPeriods .correction-period")];
 const periods=rows.map(el=>({start:el.querySelector(".correction-start").value,end:el.querySelector(".correction-end").value,type:el.querySelector(".correction-type").value})).filter(p=>p.start);
 if(!periods.length)throw Error("Informe ao menos um período de correção monetária.");
 periods.sort((a,b)=>a.start.localeCompare(b.start));
 for(let i=0;i<periods.length;i++){const p=periods[i];if(p.end&&p.end<p.start&&!defendantDeposits.length)throw Error("O final da correção não pode ser anterior ao início.");if(i>0){const prev=periods[i-1];if(!prev.end)throw Error("Informe o final do período anterior antes de adicionar outro índice.");if(p.start<=prev.end)throw Error("Os períodos de correção não podem se sobrepor. O próximo deve começar no mês seguinte ao anterior.");}}
 return periods;
}
function nextMonthValue(value){
 if(!/^\d{4}-\d{2}$/.test(String(value||"")))return "";
 const [y,m]=value.split("-").map(Number);const d=new Date(y,m,1);
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function syncMoralCorrectionStart(){
 const principal=$("principalDate")?.value;
 const first=correctionBox?.querySelector(".correction-start");
 if(principal&&first)first.value=principal.slice(0,7);
}
const correctionBox=$("singleCorrectionPeriods");
syncMoralCorrectionStart();
$("principalDate")?.addEventListener("change",syncMoralCorrectionStart);
correctionBox?.addEventListener("click",e=>{const add=e.target.closest(".add-correction-period");if(add){const row=add.closest(".correction-period"),start=row.querySelector(".correction-start"),end=row.querySelector(".correction-end");if(!start.value){alert("Preencha o início do período atual.");return;}if(!end.value){alert("Preencha o final do período atual antes de adicionar outro índice.");return;}if(end.value<start.value){alert("O final não pode ser anterior ao início.");return;}const clone=row.cloneNode(true);clone.querySelector(".correction-start").value=nextMonthValue(end.value);clone.querySelector(".correction-end").value="";clone.querySelector(".correction-type").value=row.querySelector(".correction-type").value;clone.querySelector(".add-correction-period").outerHTML='<button type="button" class="btn secondary remove-correction-period" title="Excluir período">×</button>';correctionBox.appendChild(clone);if(defendantDeposits.length)applyDefendantDepositDateLock();return;}const remove=e.target.closest(".remove-correction-period");if(remove&&correctionBox.querySelectorAll(".correction-period").length>1)remove.closest(".correction-period").remove();});
document.querySelectorAll(".interest-periods:not(.correction-periods)").forEach(box=>box.addEventListener("click",e=>{
 const add=e.target.closest(".add-interest-period");
 if(add){
  const row=add.closest(".interest-period");
  const end=row.querySelector(".interest-end");
  if(!row.querySelector(".interest-start").value){alert("Preencha o início do período atual.");return;}
  if(!end.value){alert("Preencha o final do período atual antes de adicionar outro.");return;}
  if(end.value<row.querySelector(".interest-start").value){alert("O final não pode ser anterior ao início.");return;}
  const clone=row.cloneNode(true);
  clone.querySelector(".interest-start").value=nextMonthValue(end.value);
  clone.querySelector(".interest-end").value="";
  clone.querySelector(".interest-type").value=row.querySelector(".interest-type").value;
  clone.querySelector(".add-interest-period").outerHTML='<button type="button" class="btn secondary remove-interest-period" title="Excluir período">×</button>';
  box.appendChild(clone);
  if(defendantDeposits.length)applyDefendantDepositDateLock();
  return;
 }
 const remove=e.target.closest(".remove-interest-period");
 if(remove){
  if(box.querySelectorAll(".interest-period").length>1)remove.closest(".interest-period").remove();
 }
}));
$("bulkValues")?.addEventListener("input",()=>{
 try{
  const lines=$("bulkValues").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length)return;
  const dates=lines.map(parseMonthLine).map(v=>v.date.slice(0,7)).sort();
  const first=$("bulkCorrectionPeriods")?.querySelector(".correction-start");
  if(first)first.value=dates[0];
 }catch(_){/* A validação completa ocorre ao adicionar os descontos. */}
});
function collectMaterialCorrectionPeriods(defaultStart, finalEnd, finalType, interestPeriods=[]){
 const rows=[...document.querySelectorAll("#bulkCorrectionPeriods .correction-period")];
 const periods=[];
 let nextStart=defaultStart;
 for(let i=0;i<rows.length;i++){
  const el=rows[i], end=el.querySelector(".correction-end").value, type=el.querySelector(".correction-type").value;
  if(!end)throw Error("Informe o final do período anterior antes de adicionar ou calcular o próximo índice.");
  if(end<nextStart)throw Error("O final do período de correção não pode ser anterior ao início.");
  periods.push({start:nextStart,end,type});
  nextStart=nextMonth(end);
 }
 if(nextStart>finalEnd)throw Error("Os períodos anteriores ultrapassam o termo final da correção.");
 periods.push({start:nextStart,end:finalEnd,type:finalType});
 // Quando a SELIC substitui integralmente a correção monetária no intervalo final,
 // não é necessário estender o índice independente até o termo final.
 const last=periods[periods.length-1];
 if(last.start>finalEnd){
  const selicTypes=new Set(["SELIC_PERCENT","SELIC","SELIC_FACTOR"]);
  const gapStart=nextMonth(periods[periods.length-2]?.end||defaultStart);
  const selicPeriods=(interestPeriods||[]).filter(p=>selicTypes.has(p.type)).map(p=>({start:p.start,end:p.end||finalEnd})).sort((a,b)=>a.start.localeCompare(b.start));
  let cursor=gapStart;
  for(const p of selicPeriods){if(p.end<cursor)continue;if(p.start>cursor)break;if(p.start<=cursor&&p.end>=cursor)cursor=nextMonth(p.end);if(cursor>finalEnd)break;}
  if(cursor<=finalEnd)throw Error("O encadeamento da correção não alcança o termo final e não há SELIC cobrindo integralmente o intervalo restante.");
 }
 return periods;
}
function nextMonth(ym){const [y,m]=ym.split("-").map(Number);const d=new Date(y,m,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;}
const bulkCorrectionBox=$("bulkCorrectionPeriods");
function updateMaterialCorrectionStarts(){
 const lines=$("bulkValues").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length)return;
 let nextStart;
 try{nextStart=lines.map(parseMonthLine).map(v=>v.date.slice(0,7)).sort()[0];}catch(_){return;}
 for(const row of bulkCorrectionBox.querySelectorAll(".correction-period")){
  const start=row.querySelector(".correction-start");
  start.value=nextStart;
  const end=row.querySelector(".correction-end").value;
  if(end)nextStart=nextMonth(end);
 }
}
function addMaterialPriorPeriod(){
 const rows=[...bulkCorrectionBox.querySelectorAll(".correction-period")];
 if(rows.length){
  const last=rows[rows.length-1], end=last.querySelector(".correction-end").value, start=last.querySelector(".correction-start").value;
  if(!end){alert("Informe o final do período anterior antes de adicionar outro índice.");return;}
  if(end<start){alert("O final não pode ser anterior ao início do período.");return;}
 }
 const row=document.createElement("div");row.className="row correction-period material-prior-period";
 row.innerHTML=`<div class="field"><label>Início do período (automático)</label><input type="month" class="correction-start" readonly></div><div class="field"><label>Final do período</label><input type="month" class="correction-end"></div><div class="field"><label>Índice de correção</label><select class="correction-type"><option value="IPCAE">IPCA-E/IPCA-15</option><option value="IPCA">IPCA</option><option value="INPC">INPC</option><option value="NONE">Sem correção</option></select></div><div class="field period-action"><label>&nbsp;</label><button type="button" class="btn secondary add-material-correction-period" title="Adicionar período seguinte">＋</button></div>`;
 bulkCorrectionBox.appendChild(row);updateMaterialCorrectionStarts();
}
bulkCorrectionBox?.addEventListener("click",e=>{
 const add=e.target.closest(".add-material-correction-period");
 if(add){addMaterialPriorPeriod();return;}
 const remove=e.target.closest(".remove-material-correction-period");
 if(remove){remove.closest(".correction-period").remove();updateMaterialCorrectionStarts();}
});
bulkCorrectionBox?.addEventListener("change",e=>{if(e.target.matches(".correction-end"))updateMaterialCorrectionStarts();});
$("bulkCorrectionType")?.closest(".select-plus")?.querySelector(".add-material-correction-period")?.addEventListener("click",addMaterialPriorPeriod);
$("bulkValues")?.addEventListener("input",updateMaterialCorrectionStarts);
// Monta as rubricas com o que está na aba 3. Usada pelo botão e pelo Cálculo Rápido.
function montarRubricasMateriais(kind){
 const lines=$("bulkValues").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length)throw Error("Cole ao menos uma linha de competência e valor.");
 const parsed=lines.map(parseMonthLine);
 const correctionEnd=$("bulkCorrectionEndDate").value;
 if(!correctionEnd)throw Error("Informe o termo final da correção (data de atualização) das parcelas materiais.");
 const baseDate=$("baseDate").value;
 if(!baseDate)throw Error("Informe a data-base na aba Parâmetros.");
 const [baseYear,baseMonth]=baseDate.slice(0,7).split("-").map(Number);
 const lastIncluded=new Date(baseYear,baseMonth-2,1);
 const lastIncludedMonth=`${lastIncluded.getFullYear()}-${String(lastIncluded.getMonth()+1).padStart(2,"0")}`;
 if(correctionEnd>lastIncludedMonth)throw Error(`O termo final da correção (${correctionEnd}) não pode ultrapassar o mês anterior à data-base (${lastIncludedMonth}).`);
 const earlier=parsed.find(v=>v.date.slice(0,7)>correctionEnd);
 if(earlier)throw Error(`O termo final da correção não pode ser anterior à competência da parcela ${earlier.date.slice(0,7)}.`);
 const periods=collectInterestPeriods("bulkInterestPeriods");
 const earliestInstallment=parsed.map(v=>v.date.slice(0,7)).sort()[0];
 const correctionPeriods=collectMaterialCorrectionPeriods(earliestInstallment,correctionEnd,$("bulkCorrectionType").value,periods);
 return parsed.map((v,i)=>({id:(globalThis.crypto?.randomUUID?.()||`${Date.now()}-${i}-${Math.random().toString(16).slice(2)}`),label:`Dano material`,kind,amount:v.amount,principalDate:v.date,correctionDate:v.date,correctionEndDate:correctionEnd,correctionPeriods,interestDate:periods[0].start+"-01",interestEndDate:periods[periods.length-1].end?periods[periods.length-1].end+"-01":"",interestPeriods:periods,correction:correctionPeriods[0].type,interest:periods[0].type,selicComposite:true}));
}
$("addBulk").onclick=()=>{try{
 rubrics.push(...montarRubricasMateriais($("kind").value));
 run();
}catch(e){alert(e.message)}};
function hasSelicCorrectionOverlap(correctionPeriods,interestPeriods){
 const selicTypes=["SELIC_PERCENT","SELIC","SELIC_FACTOR"];
 return correctionPeriods.some(c=>c.type!=="NONE"&&interestPeriods.some(p=>selicTypes.includes(p.type)&&c.start<=(c.end||"9999-12")&&p.start<=(c.end||"9999-12")&&(p.end||"9999-12")>=c.start));
}
function explainSelicModal(){
 const modal=$("selicOverlapModal");
 if(!modal)return Promise.resolve(window.confirm("A SELIC não pode ser acumulada com outro índice de correção monetária no mesmo mês. O cálculo excluirá a correção nos meses em que a SELIC incidir. Deseja continuar?"));
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 const back=$("selicModalBack"),go=$("selicModalContinue");
 return new Promise(resolve=>{
  const close=value=>{modal.hidden=true;modal.setAttribute("aria-hidden","true");back.removeEventListener("click",onBack);go.removeEventListener("click",onGo);modal.removeEventListener("keydown",onKey);resolve(value);};
  const onBack=()=>close(false),onGo=()=>close(true),onKey=e=>{if(e.key==="Escape")close(false);};
  back.addEventListener("click",onBack);go.addEventListener("click",onGo);modal.addEventListener("keydown",onKey);go.focus();
 });
}
$("addSingle").type="button";
// Monta a rubrica com o que está na aba 2. Usada pelo botão e pelo Cálculo Rápido.
function montarRubricaUnica(kind){
 const amount=Number($("amount").value);
 if(!Number.isFinite(amount)||amount<=0)throw Error("Informe um valor principal maior que zero.");
 if(!$("principalDate").value)throw Error("Informe a data do principal.");
 if(!$("correctionDate").value)throw Error("Informe o início da correção.");
 const periods=collectInterestPeriods("singleInterestPeriods");
 const correctionPeriods=collectCorrectionPeriods();
 $("correctionDate").value=correctionPeriods[0].start;
 $("correctionEndDate").value=correctionPeriods[correctionPeriods.length-1].end||"";
 const correctionType=correctionPeriods[0].type;
 const label=({moral:"Dano moral",honorarios:"Honorários",despesa:"Despesa/reembolso"})[kind]||kind;
 return {
   id:(globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`),label,kind,amount,
   principalDate:$("principalDate").value,
   correctionDate:$("correctionDate").value,
   correctionEndDate:$("correctionEndDate").value,
   interestDate:periods[0].start+"-01",
   interestEndDate:periods[periods.length-1].end?periods[periods.length-1].end+"-01":"",
   interestPeriods:periods,
   interestStartMode:kind==="moral"?(document.querySelector('input[name="moralInterestStartMode"]:checked')?.value||"parcel"):"parcel",
   correction:correctionType,
   correctionPeriods,
   interest:periods[0].type,
   selicComposite:true
 };
}
$("addSingle").onclick=async()=>{try{
 const rubric=montarRubricaUnica($("kind").value);
 if(hasSelicCorrectionOverlap(rubric.correctionPeriods,rubric.interestPeriods)){
  const proceed=await explainSelicModal();
  if(!proceed)return;
 }
 rubrics.push(rubric);
 if(!run()){
   rubrics.pop();
   const message=window.lastCalculationError||"Erro não identificado no cálculo.";
   alert("A rubrica não foi incluída. " + message);
   return;
 }
}catch(e){alert(e.message)}};
$("depositForms").onclick=e=>{const b=e.target.closest(".remove-deposit-row");if(b){const rows=$("depositForms").querySelectorAll(".deposit-form");if(rows.length>1)b.closest(".deposit-form").remove();else b.closest(".deposit-form").querySelectorAll("input").forEach(i=>i.value=i.classList.contains("depositAmount")?"0,00":"");}};
$("addDepositRow").onclick=()=>{const row=$("depositForms").querySelector(".deposit-form").cloneNode(true);row.querySelectorAll("input").forEach(i=>i.value=i.classList.contains("depositAmount")?"0,00":"");row.insertAdjacentHTML("beforeend",'<button type="button" class="btn secondary remove-deposit-row">Remover</button>');$("depositForms").appendChild(row);};
$("addDeposit").onclick=()=>{
 const rows=[...$("depositForms").querySelectorAll(".deposit-form")];
 const pending=rows.map(row=>({id:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`,amount:parseMoney(row.querySelector(".depositAmount").value),date:row.querySelector(".depositDate").value,documentId:row.querySelector(".depositDocumentId").value,method:row.querySelector(".depositMethod").value}));
 if(pending.some(d=>!Number.isFinite(d.amount)||d.amount<0))return alert("Confira os valores dos depósitos.");
 if(document.querySelector('input[name="hasAuthorDeposit"]:checked')?.value!=="yes")return alert("Na aba Parâmetros, informe primeiro que houve depósito realizado pelo autor.");
 if(pending.some(d=>d.amount>0&&!d.date))return alert("Informe a data de cada depósito.");
 if(!pending.some(d=>d.amount>0||d.date||d.method.trim()||d.documentId.trim()))return alert("Informe pelo menos um depósito.");
 deposits.push(...pending.filter(d=>d.amount>0));renderDeposits();run();
 $("depositForms").innerHTML=`<div class="deposit-form row"><div class="field"><label>Valor depositado (R$)</label><input class="depositAmount" type="text" inputmode="decimal" value="0,00" placeholder="0,00"></div><div class="field"><label>Data do depósito</label><input class="depositDate" type="date"></div><div class="field"><label>ID do comprovante nos autos (opcional)</label><input class="depositDocumentId" placeholder="Número/ID do documento (opcional)"></div><div class="field"><label>Descrição / origem</label><input class="depositMethod" placeholder="Ex.: devolução de valores recebidos"></div></div>`;
};
// O formulário de depósitos em lote não existe nesta versão do HTML.
// Só registrar o evento quando os dois elementos estiverem presentes,
// para evitar que um TypeError interrompa a inicialização de app.js.
const bulkDepositsButton = $("addBulkDeposits");
const bulkDepositsInput = $("bulkDeposits");
if (bulkDepositsButton && bulkDepositsInput) {
 bulkDepositsButton.onclick=()=>{try{const lines=bulkDepositsInput.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!lines.length)throw Error("Cole ao menos um depósito.");const added=lines.map(line=>{const p=line.split(/[;\t]/).map(x=>x.trim());if(p.length<2)throw Error("Use data; valor; critério.");const [dd,mm,yy]=p[0].split("/");if(!dd||!mm||!yy)throw Error("Data inválida: "+p[0]);return {date:`${yy}-${mm}-${dd}`,amount:parseMoney(p[1]),method:p.slice(2).join("; ")||"Critério não informado"};});deposits.push(...added);renderDeposits();run();}catch(e){alert(e.message)}};
}
function renderDefendantDeposits(){
 const el=$("defendantDeposits"); if(!el)return;
 el.innerHTML=defendantDeposits.map((d,i)=>`<div class="deposit-record"><span><b>${esc(formatDateBR(d.date))}</b> — ${fmt(d.amount)} — ${esc(d.party||"Réu não informado")} — Doc. ${esc(d.documentId||"não informado")}${d.note?` — ${esc(d.note)}`:""}</span> <button type="button" class="btn secondary compact" data-del-def-dep="${i}">Excluir</button></div>`).join("")||'<p class="muted">Nenhum depósito do réu registrado.</p>';
}
$("defendantDepositForms")?.addEventListener("click",e=>{const b=e.target.closest(".remove-def-deposit-row");if(b){const rows=$("defendantDepositForms").querySelectorAll(".defendant-deposit-form");if(rows.length>1)b.closest(".defendant-deposit-form").remove();else b.closest(".defendant-deposit-form").querySelectorAll("input").forEach(i=>i.value=i.classList.contains("defDepositAmount")?"0":"");}});
$("addDefDepositRow")?.addEventListener("click",()=>{const row=$("defendantDepositForms").querySelector(".defendant-deposit-form").cloneNode(true);row.querySelectorAll("input").forEach(i=>i.value=i.classList.contains("defDepositAmount")?"0":"");row.insertAdjacentHTML("beforeend",'<button type="button" class="btn secondary remove-def-deposit-row">Remover</button>');$("defendantDepositForms").appendChild(row);});
// Set é necessário porque o carregamento de cenário precisa limpar o estado transitório.
const manuallyUnlockedDateFields = new Set();
function ensureDateLockControl(field){
 const wrap=field.closest(".field"); if(!wrap)return;
 let control=wrap.querySelector(":scope > .date-lock-control");
 if(!control){
  control=document.createElement("button"); control.type="button"; control.className="date-lock-control";
  control.setAttribute("aria-label","Desbloquear edição excepcional da data");
  control.title="Desbloquear edição excepcional";
  control.innerHTML='<span aria-hidden="true">🔒</span>';
  field.insertAdjacentElement("afterend",control);
  control.addEventListener("click",()=>{
   const isUnlocked=manuallyUnlockedDateFields.has(field);
   if(isUnlocked){
    if(!confirm("Deseja bloquear novamente este campo e restaurar o termo final definido pelo depósito mais antigo?"))return;
    manuallyUnlockedDateFields.delete(field); applyDefendantDepositDateLock(); return;
   }
   if(!confirm("Este termo final foi definido automaticamente pelo depósito judicial mais antigo do réu. A edição é excepcional e pode alterar o resultado da liquidação. Deseja desbloquear somente este campo?"))return;
   manuallyUnlockedDateFields.add(field); field.readOnly=false; field.classList.add("date-manually-unlocked");
   control.innerHTML='<span aria-hidden="true">🔓</span>'; control.title="Campo desbloqueado — clique para bloquear novamente";
   control.setAttribute("aria-label","Bloquear novamente este campo");
  });
 }
 return control;
}
function applyDefendantDepositDateLock(){
 const correctionFields=[$("correctionEndDate"),$("bulkCorrectionEndDate"),...document.querySelectorAll(".correction-end")].filter(Boolean);
 const interestFields=[...document.querySelectorAll(".interest-end")];
 const all=[...new Set([...correctionFields,...interestFields])];
 if(!defendantDeposits.length){
  all.forEach(f=>{f.readOnly=false;f.removeAttribute("title");f.classList.remove("date-manually-unlocked");const c=f.closest(".field")?.querySelector(":scope > .date-lock-control");if(c)c.remove();manuallyUnlockedDateFields.delete(f);});
  return;
 }
 const first=defendantDeposits.map(d=>monthKey(d.date)).filter(Boolean).sort()[0];
 all.forEach(f=>{
  const control=ensureDateLockControl(f);
  if(manuallyUnlockedDateFields.has(f)){
   f.readOnly=false;f.classList.add("date-manually-unlocked");
   if(control){control.innerHTML='<span aria-hidden="true">🔓</span>';control.title="Campo desbloqueado — clique para bloquear novamente";control.setAttribute("aria-label","Bloquear novamente este campo");}
  }else{
   f.value=first;f.readOnly=true;f.title="Termo final vinculado à competência do depósito mais antigo do réu";
   f.classList.remove("date-manually-unlocked");
   if(control){control.innerHTML='<span aria-hidden="true">🔒</span>';control.title="Desbloquear edição excepcional";control.setAttribute("aria-label","Desbloquear edição excepcional da data");}
  }
 });
 // Mantém as rubricas cadastradas sincronizadas com o marco automático somente
 // quando o campo correspondente não foi excepcionalmente desbloqueado.
 const correctionUnlocked=correctionFields.some(f=>manuallyUnlockedDateFields.has(f));
 const interestUnlocked=interestFields.some(f=>manuallyUnlockedDateFields.has(f));
 rubrics.forEach(r=>{
  if(!correctionUnlocked){r.correctionEndDate=first;if(Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length){const last=r.correctionPeriods[r.correctionPeriods.length-1];if(last.start<=first)last.end=first;}}
  if(!interestUnlocked){r.interestEndDate=first+"-01";if(Array.isArray(r.interestPeriods)&&r.interestPeriods.length){const last=r.interestPeriods[r.interestPeriods.length-1];if(last.start<=first)last.end=first;}}
 });
}

function syncDefendantPartyOptions(){const names=($("defendants")?.value||"").split(/\n|;/).map(x=>x.trim()).filter(Boolean);document.querySelectorAll(".defDepositParty").forEach(sel=>{const old=sel.value;sel.innerHTML='<option value="">Selecione o réu</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("");if(names.includes(old))sel.value=old;});}
$("defendants")?.addEventListener("input",syncDefendantPartyOptions);syncDefendantPartyOptions();
$("registerDefDeposits")?.addEventListener("click",()=>{
 const rows=[...$("defendantDepositForms").querySelectorAll(".defendant-deposit-form")];
 const pending=rows.map(row=>({id:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`,amount:Number(row.querySelector(".defDepositAmount").value),date:row.querySelector(".defDepositDate").value,party:row.querySelector(".defDepositParty").value,documentId:row.querySelector(".defDepositDocumentId").value.trim(),note:row.querySelector(".defDepositNote").value.trim()}));
 if(pending.some(d=>!Number.isFinite(d.amount)||d.amount<0))return alert("Confira os valores dos depósitos do réu.");
 const valid=pending.filter(d=>d.amount>0);if(!valid.length)return alert("Informe ao menos um depósito do réu.");
 if(valid.some(d=>!d.date||!d.party))return alert("Informe data, valor e réu depositante para cada depósito.");
 const all=[...defendantDeposits,...valid].sort((x,y)=>monthKey(x.date).localeCompare(monthKey(y.date)));
 const keys=all.map(d=>monthKey(d.date));if(new Set(keys).size!==keys.length)return alert("Há mais de um depósito na mesma competência. Consolide os valores em um único lançamento.");
 if(!defendantDeposits.length&&!confirm("A competência (mês/ano) do depósito mais antigo do réu definirá automaticamente o termo final da correção monetária e dos juros nas rubricas de dano moral e danos materiais. Deseja continuar?"))return;
 defendantDeposits.push(...valid);defendantDeposits.sort((x,y)=>monthKey(x.date).localeCompare(monthKey(y.date)));applyDefendantDepositDateLock();renderDefendantDeposits();run();
 $("defendantDepositForms").innerHTML=`<div class="deposit-form defendant-deposit-form row"><div class="field"><label>Valor depositado (R$)</label><input class="defDepositAmount" type="number" min="0" step=".01" value="0"></div><div class="field"><label>Data do depósito</label><input class="defDepositDate" type="date"></div><div class="field"><label>Réu depositante</label><select class="defDepositParty"><option value="">Selecione o réu</option></select></div><div class="field"><label>ID do documento nos autos (opcional)</label><input class="defDepositDocumentId" placeholder="Número/ID do documento"></div><div class="field"><label>Observação (opcional)</label><input class="defDepositNote" placeholder="Informação complementar"></div></div>`;syncDefendantPartyOptions();
});
function monthKey(date){return String(date||"").slice(0,7);}
$("defendantDeposits")?.addEventListener("click",e=>{const b=e.target.closest("[data-del-def-dep]");if(b){defendantDeposits.splice(Number(b.dataset.delDefDep),1);applyDefendantDepositDateLock();renderDefendantDeposits();run();}});
function syncDefendantDepositFields(){const yes=document.querySelector('input[name="hasDefendantDeposit"]:checked')?.value==="yes";if($("defendantDepositFields"))$("defendantDepositFields").hidden=!yes;}
document.querySelectorAll('input[name="hasDefendantDeposit"]').forEach(el=>el.addEventListener("change",()=>{syncDefendantDepositFields();syncDefendantPartyOptions();run();}));
syncDefendantDepositFields();
$("importFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const j=JSON.parse(await f.text());if(!j.series||typeof j.series!=="object")throw Error("JSON deve conter objeto 'series'.");series=j.series;$("dataStatus").textContent="Base importada: "+Object.keys(series).join(", ")+". Séries ausentes/competências ausentes serão bloqueadas.";run();}catch(err){alert("Falha ao importar JSON: "+err.message);}};

const scenarioVersion=1;
function sanitizeReportScenarioHtml(html){const t=document.createElement("template");t.innerHTML=String(html||"");const allowed=new Set(["P","BR","B","STRONG","I","EM","U","H1","H2","H3","UL","OL","LI","BLOCKQUOTE","HR","TABLE","THEAD","TBODY","TR","TH","TD","DIV","FONT"]);const walk=n=>[...n.childNodes].forEach(c=>{if(c.nodeType===1){if(!allowed.has(c.tagName)){c.replaceWith(document.createTextNode(c.textContent||""));return;}[...c.attributes].forEach(a=>{if(c.tagName==="FONT"&&a.name==="size"&&/^[1-7]$/.test(a.value))return;if(a.name==="style"&&/^text-align:\s*(left|center|right|justify);?$/i.test(a.value))return;c.removeAttribute(a.name);});walk(c);}else if(c.nodeType!==3)c.remove();});walk(t.content);return t.innerHTML;}
function capturePeriodRows(containerId,rowClass){
 const box=$(containerId);if(!box)return [];
 return [...box.querySelectorAll("."+rowClass)].map(row=>({
  start:row.querySelector(".correction-start,.interest-start")?.value||"",
  end:row.querySelector(".correction-end,.interest-end")?.value||"",
  type:row.querySelector(".correction-type,.interest-type")?.value||""
 }));
}
function scenarioFormState(){
 const ids=["amount","principalDate","correctionDate","correctionEndDate","bulkValues","bulkCorrectionType","bulkCorrectionEndDate"];
 const scalars={};ids.forEach(id=>{const el=$(id);if(el)scalars[id]=el.value;});
 const radio=document.querySelector('input[name="moralInterestStartMode"]:checked');
 const singleInterestPeriods=capturePeriodRows("singleInterestPeriods","interest-period");
 const authorDepositFormRows=[...($("depositForms")?.querySelectorAll(".deposit-form")||[])].map(row=>({
  amount:row.querySelector(".depositAmount")?.value||"0,00",
  date:row.querySelector(".depositDate")?.value||"",
  documentId:row.querySelector(".depositDocumentId")?.value||"",
  method:row.querySelector(".depositMethod")?.value||""
 }));
 return {scalars,moralInterestStartMode:radio?.value||"parcel",
  // Guarda também lançamentos ainda não registrados, para não perder dados digitados ao exportar o cenário.
  authorDepositFormRows,
  moralForm:{principalDate:$("principalDate")?.value||"",interestStartMode:radio?.value||"parcel",interestPeriods:singleInterestPeriods},
  singleCorrectionPeriods:capturePeriodRows("singleCorrectionPeriods","correction-period"),
  singleInterestPeriods,
  bulkCorrectionPeriods:capturePeriodRows("bulkCorrectionPeriods","correction-period"),
  bulkInterestPeriods:capturePeriodRows("bulkInterestPeriods","interest-period")};
}
function scenarioPayload(){
 const fields={};
 document.querySelectorAll("#parametros input[id],#parametros select[id],#parametros textarea[id], [data-tab-content=parametros] input[id], [data-tab-content=parametros] select[id], [data-tab-content=parametros] textarea[id]").forEach(el=>{if(el.type==="file"||el.type==="button")return;fields[el.id]={value:el.type==="checkbox"?el.checked:el.value,type:el.type};});
 document.querySelectorAll('input[type=radio][name]').forEach(el=>{if(el.checked)fields["radio:"+el.name]={value:el.value,type:"radio"};});
 return {format:"ContadJusScenario",formatVersion:scenarioVersion,savedAt:new Date().toISOString(),fields,formState:scenarioFormState(),rubrics:JSON.parse(JSON.stringify(rubrics)),authorDeposits:JSON.parse(JSON.stringify(deposits)),deposits:JSON.parse(JSON.stringify(deposits)),defendantDeposits:JSON.parse(JSON.stringify(defendantDeposits)),reportText:sanitizeReportScenarioHtml(document.getElementById("reportEditor")?.innerHTML||""),...(origemFormulario?{origemFormulario}:{})};
}
function restorePeriodRows(containerId,rowClass,rows,kind){
 const box=$(containerId);if(!box||!Array.isArray(rows)||!rows.length)return;
 let current=[...box.querySelectorAll("."+rowClass)];
 if(containerId==="bulkCorrectionPeriods"){
  current.forEach(row=>row.remove());
  rows.forEach((item,index)=>{
   addMaterialPriorPeriod();
   const row=box.querySelectorAll(".correction-period")[index];
   if(row){row.querySelector(".correction-end").value=item.end||"";row.querySelector(".correction-type").value=item.type||"IPCAE";}
  });
  updateMaterialCorrectionStarts();return;
 }
 if(!current.length)return;
 while(current.length>rows.length){current.pop().remove();}
 while(current.length<rows.length){
  const clone=current[0].cloneNode(true);const action=clone.querySelector(".add-correction-period,.add-interest-period");
  if(action)action.outerHTML=`<button type="button" class="btn secondary ${kind==="correction"?"remove-correction-period":"remove-interest-period"}" title="Excluir período">×</button>`;
  box.appendChild(clone);current=[...box.querySelectorAll("."+rowClass)];
 }
 current.forEach((row,index)=>{const item=rows[index]||{};const start=row.querySelector(".correction-start,.interest-start"),end=row.querySelector(".correction-end,.interest-end"),type=row.querySelector(".correction-type,.interest-type");if(start)start.value=item.start||"";if(end)end.value=item.end||"";if(type)type.value=item.type||type.value;});
}
function restoreScenarioFormState(state){
 if(!state||typeof state!=="object")return;
 Object.entries(state.scalars||{}).forEach(([id,value])=>{if($(id))$(id).value=value??"";});
 const draftRows=Array.isArray(state.authorDepositFormRows)?state.authorDepositFormRows:[];
 if($("depositForms")&&draftRows.length){
  const box=$("depositForms");box.innerHTML="";
  draftRows.forEach((item,index)=>{
   const row=document.createElement("div");row.className="deposit-form row";
   row.innerHTML='<div class="field"><label>Valor depositado (R$)</label><input class="depositAmount" type="text" inputmode="decimal" value="0,00" placeholder="0,00"></div><div class="field"><label>Data do depósito</label><input class="depositDate" type="date"></div><div class="field"><label>ID do comprovante nos autos (opcional)</label><input class="depositDocumentId" placeholder="Número/ID do documento (opcional)"></div><div class="field"><label>Descrição / origem</label><input class="depositMethod" placeholder="Ex.: devolução de valores recebidos"></div>';
   row.querySelector(".depositAmount").value=item.amount??"0,00";row.querySelector(".depositDate").value=item.date||"";row.querySelector(".depositDocumentId").value=item.documentId||"";row.querySelector(".depositMethod").value=item.method||"";
   if(index>0)row.insertAdjacentHTML("beforeend",'<button type="button" class="btn secondary remove-deposit-row">Remover</button>');
   box.appendChild(row);
  });
 }
 const moral=state.moralForm||{};
 // Restaura explicitamente a data principal e o encadeamento de juros do dano moral.
 const principalDate=moral.principalDate??state.scalars?.principalDate;
 if(principalDate!=null&&$("principalDate"))$("principalDate").value=principalDate;
 const modeValue=moral.interestStartMode||state.moralInterestStartMode||"parcel";
 const mode=document.querySelector(`input[name="moralInterestStartMode"][value="${modeValue}"]`);if(mode)mode.checked=true;
 restorePeriodRows("singleCorrectionPeriods","correction-period",state.singleCorrectionPeriods,"correction");
 const interestRows=Array.isArray(moral.interestPeriods)?moral.interestPeriods:state.singleInterestPeriods;
 restorePeriodRows("singleInterestPeriods","interest-period",interestRows,"interest");
 restorePeriodRows("bulkCorrectionPeriods","correction-period",state.bulkCorrectionPeriods,"correction");
 restorePeriodRows("bulkInterestPeriods","interest-period",state.bulkInterestPeriods,"interest");
 // Reaplica os valores após reconstruir as linhas para evitar que a inicialização
 // dos controles substitua o tipo de juros escolhido no JSON.
 if(Array.isArray(interestRows)){
  const rows=[...document.querySelectorAll("#singleInterestPeriods .interest-period")];
  interestRows.forEach((item,index)=>{const row=rows[index];if(!row)return;const start=row.querySelector(".interest-start"),end=row.querySelector(".interest-end"),type=row.querySelector(".interest-type");if(start)start.value=item.start||"";if(end)end.value=item.end||"";if(type&&item.type)type.value=item.type;});
 }
}
function saveScenario(){const payload=scenarioPayload();const name=($("caseName").value||"Cenario").trim().replace(/[^a-z0-9_-]+/gi,"_");download(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),`ContadJus_${name}.dmmcalc`);$("scenarioStatus").textContent="Arquivo .dmmcalc exportado. Resultados de cálculo não foram incluídos.";}
function lerOrigem(o){
 if(!o||typeof o!=="object")return null;
 return {data:/^\d{2}\/\d{2}\/\d{4}$/.test(o.data)?o.data:"",fonte:o.fonte==="arquivo"?"arquivo":"preenchimento"};
}
function textoOrigem(){
 const o=origemFormulario;
 if(!o)return "";
 if(!o.data)return "Formulário (data de preenchimento não informada)";
 return o.fonte==="arquivo"?`Formulário salvo em ${o.data} (data de preenchimento não informada)`:`Formulário preenchido em ${o.data}`;
}
function loadScenarioObject(j){
 // Aceita o formato oficial de cenário e também o JSON legado gerado por
 // "Exportar cálculo (JSON)". Ambos precisam restaurar os depósitos.
 const isScenario=j?.format==="ContadJusScenario"&&j?.formatVersion===scenarioVersion;
 const isLegacy=!!j&&typeof j==="object"&&Array.isArray(j.rubrics)&&
   (Array.isArray(j.defendantDeposits)||Array.isArray(j.deposits)||Array.isArray(j.authorDeposits));
 if(!isScenario&&!isLegacy)throw Error("Formato de JSON incompatível ou incompleto.");
 const fields=isScenario?(j.fields||{}):{};
 if(isScenario&&(!Array.isArray(j.rubrics)||!Array.isArray(j.authorDeposits)||!Array.isArray(j.defendantDeposits)))throw Error("Arquivo de cenário incompleto: confira rubricas e depósitos.");
 // Arquivos anteriores à v80.44 não têm esta opção: valem honorários antes dos depósitos.
 document.querySelector('input[name="feesBase"][value="BEFORE"]').checked=true;
 // Restaura os campos do cenário oficial e os parâmetros dos formulários de rubricas.
 Object.entries(fields).forEach(([key,obj])=>{if(key.startsWith("radio:")){const el=document.querySelector(`input[type=radio][name="${key.slice(6)}"][value="${CSS.escape(String(obj.value))}"]`);if(el)el.checked=true;return;}const el=$(key);if(!el)return;if(el.type==="checkbox")el.checked=!!obj.value;else if(el.type!=="file")el.value=obj.value??"";});
 if(isScenario)restoreScenarioFormState(j.formState);
 // Compatibilidade com o JSON de cálculo antigo, cujos campos ficam na raiz.
 if(isLegacy&&!isScenario){
  ["caseName","processNumber","claimantName","defendants","debtorNature","debtorBasis","legalBasis","profile","baseDate"].forEach(k=>{if($(k)&&j[k]!=null)$(k).value=j[k];});
  const st=j.settings||{};
  if($("includeMoral")&&st.includeMoral!=null)$("includeMoral").checked=!!st.includeMoral;
  if($("includeMaterial")&&st.includeMaterial!=null)$("includeMaterial").checked=!!st.includeMaterial;
  if(st.feesEnabled!=null){const r=document.querySelector(`input[name="hasFees"][value="${st.feesEnabled?"yes":"no"}"]`);if(r)r.checked=true;}
  if($("feesDocumentId"))$("feesDocumentId").value=st.feesDocumentId||"";
  if($("feesPercent"))$("feesPercent").value=st.feesPercent??"";
  if(st.feesBase==="AFTER")document.querySelector('input[name="feesBase"][value="AFTER"]').checked=true;
  if(st.authorDepositCompensation!=null){const r=document.querySelector(`input[name="hasAuthorDeposit"][value="${(j.deposits||j.authorDeposits||[]).length?"yes":"no"}"]`);if(r)r.checked=true;const c=document.querySelector(`input[name="compensateAuthorDeposit"][value="${st.authorDepositCompensation?"yes":"no"}"]`);if(c)c.checked=true;}
  if($("compensationDocumentId"))$("compensationDocumentId").value=st.compensationDocumentId||"";const mode=document.querySelector(`input[name="authorDepositCompensationMode"][value="${st.authorDepositCompensationMode==="INITIAL"?"INITIAL":"FINAL"}"]`);if(mode)mode.checked=true;
 }
 rubrics=JSON.parse(JSON.stringify(j.rubrics||[]));
 deposits=JSON.parse(JSON.stringify(j.authorDeposits||j.deposits||[]));
 defendantDeposits=JSON.parse(JSON.stringify(j.defendantDeposits||[]));
 const reportEditor=document.getElementById("reportEditor");if(reportEditor)reportEditor.innerHTML=sanitizeReportScenarioHtml(typeof j.reportText==="string"?j.reportText:"");
 origemFormulario=lerOrigem(j.origemFormulario);
 manuallyUnlockedDateFields.clear();
 renderDeposits();renderDefendantDeposits();syncParameterControls();syncDefendantDepositFields();syncDefendantPartyOptions();
 applyDefendantDepositDateLock();run();
 $("scenarioStatus").textContent=`JSON carregado: ${rubrics.length} rubrica(s), ${deposits.length} depósito(s) do autor e ${defendantDeposits.length} depósito(s) do réu. Memórias recalculadas.`;
}
$("saveScenario")?.addEventListener("click",saveScenario);
$("loadScenario")?.addEventListener("click",()=>{if((rubrics.length||deposits.length||defendantDeposits.length||[...($("depositForms")?.querySelectorAll("input")||[])].some(x=>x.value&&x.value!=="0,00"))&&!confirm("Carregar o cenário substituirá os dados atualmente preenchidos. Continuar?"))return;$("scenarioFile").click();});
$("scenarioFile")?.addEventListener("change",async ev=>{const f=ev.target.files?.[0];if(!f)return;try{const j=JSON.parse(await f.text());loadScenarioObject(j);}catch(err){alert("Não foi possível carregar o cenário: "+err.message);}finally{ev.target.value="";}});
$("clearScenario")?.addEventListener("click",()=>{if(!confirm("Limpar todos os parâmetros, rubricas e depósitos deste cenário?"))return;document.querySelectorAll("[data-tab-content=parametros] input, [data-tab-content=parametros] textarea").forEach(el=>{if(el.type==="checkbox")el.checked=false;else if(el.type!=="radio")el.value="";});document.querySelector('input[name="feesBase"][value="BEFORE"]').checked=true;rubrics=[];deposits=[];defendantDeposits=[];origemFormulario=null;if($("depositForms"))$("depositForms").innerHTML=`<div class="deposit-form row"><div class="field"><label>Valor depositado (R$)</label><input class="depositAmount" type="text" inputmode="decimal" value="0,00" placeholder="0,00"></div><div class="field"><label>Data do depósito</label><input class="depositDate" type="date"></div><div class="field"><label>ID do comprovante nos autos (opcional)</label><input class="depositDocumentId" placeholder="Número/ID do documento (opcional)"></div><div class="field"><label>Descrição / origem</label><input class="depositMethod" placeholder="Ex.: devolução de valores recebidos"></div></div>`;const reportEditor=document.getElementById("reportEditor");if(reportEditor)reportEditor.innerHTML="";renderDeposits();renderDefendantDeposits();applyDefendantDepositDateLock();run();$("scenarioStatus").textContent="Cenário limpo.";});
$("export").onclick=()=>{const blob=new Blob([JSON.stringify({...(origemFormulario?{origemFormulario}:{}),caseName:$("caseName").value,processNumber:$("processNumber").value,claimantName:$("claimantName").value,defendants:$("defendants").value,debtorNature:$("debtorNature").value,debtorBasis:$("debtorBasis").value,legalBasis:$("legalBasis").value,profile:$("profile").value,settings:{cutoff:"9999-12",postMode:"NONE"},baseDate:$("baseDate").value,rubrics,deposits,defendantDeposits,settings:{includeMoral:$("includeMoral").checked,includeMaterial:$("includeMaterial").checked,feesEnabled:document.querySelector('input[name="hasFees"]:checked')?.value==="yes",feesDocumentId:$("feesDocumentId").value,feesPercent:$("feesPercent").value,feesBase:document.querySelector('input[name="feesBase"]:checked')?.value||"BEFORE",authorDepositCompensation:document.querySelector('input[name="compensateAuthorDeposit"]:checked')?.value==="yes",authorDepositCompensationMode:document.querySelector('input[name="authorDepositCompensationMode"]:checked')?.value||"FINAL",compensationDocumentId:$("compensationDocumentId").value},series,result:window.lastResult},null,2)],{type:"application/json"});download(blob,"liquidacao-contadjus.json");};
// Os antigos botões globais #csv e #print não existem na interface por abas.
// Não tentar vincular onclick em elementos ausentes: isso interrompia a inicialização do restante do app.
const legacyCsvButton=$("csv");
if(legacyCsvButton)legacyCsvButton.onclick=()=>{if(!window.lastResult)return alert("Calcule antes de exportar.");const lines=[["Rubrica","Principal","Correção monetária (R$)","Valor corrigido (R$)","Juros/SELIC (%)","Juros/SELIC (R$)","Total (R$)"],...window.lastResult.rows.map(r=>[r.label,r.principal,r.correctionValue,r.corrected,r.effectiveRatePct,r.interest,r.total])];download(new Blob(["\ufeff"+lines.map(x=>x.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),"memoria-liquidacao.csv");};
const legacyPrintButton=$("print");
if(legacyPrintButton)legacyPrintButton.onclick=()=>window.print();
$("deposits").onclick=e=>{const b=e.target.closest("[data-deldep]");if(b){deposits.splice(Number(b.dataset.deldep),1);renderDeposits();run();}};
document.addEventListener("click",e=>{
 const depositAudit=e.target.closest("[data-deposit-audit]");
 if(depositAudit){
  e.preventDefault();
  const panel=document.getElementById(depositAudit.dataset.depositAudit);
  if(panel){const opening=panel.hidden;panel.hidden=!opening;depositAudit.textContent=opening?"▴ Ocultar meses":"ⓘ Conferir meses";depositAudit.setAttribute("aria-expanded",String(opening));}
  return;
 }
 const audit=e.target.closest("[data-audit-toggle]");
 if(audit){
  e.preventDefault();
  const row=document.getElementById(audit.dataset.auditToggle);
  if(row){
   const opening=row.hidden || row.style.display==="none";
   row.hidden=!opening;
   row.style.display=opening?"table-row":"none";
   audit.classList.toggle("is-open",opening);
   audit.setAttribute("aria-expanded",String(opening));
   if(audit.closest(".summary-rubric-row"))audit.textContent=opening?"▴ Ocultar meses":"ⓘ Conferir meses";
   if(opening)row.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  return;
 }
 const del=e.target.closest("[data-del-id]");
 if(del){
  e.preventDefault();
  e.stopPropagation();
  const id=String(del.dataset.delId);
  const index=rubrics.findIndex(r=>String(r.id)===id);
  if(index>=0){
   rubrics.splice(index,1);
   run();
  }
  return;
 }
 const dep=e.target.closest("[data-deldep]");
 if(dep){deposits.splice(Number(dep.dataset.deldep),1);renderDeposits();run();return;}
 const delDef=e.target.closest("[data-del-def-dep]");if(delDef){defendantDeposits.splice(Number(delDef.dataset.delDefDep),1);renderDefendantDeposits();run();return;}
 const clear=e.target.closest("[data-clear-all-memory]");
 if(clear){if(confirm("Isso apagará todas as rubricas e todos os depósitos. Deseja continuar?")){rubrics=[];deposits=[];defendantDeposits=[];renderDeposits();renderDefendantDeposits();applyDefendantDepositDateLock();run();}return;}
 const ex=e.target.closest("[data-export-memory]");
 if(ex){const view=ex.dataset.exportMemory;const lines=[["Rubrica","Principal","Correção (R$)","Valor atualizado","Juros (R$)","Total"],...((window.lastResult?.rows||[]).filter(r=>view==="total"||(view==="moral"&&r.kind==="moral")||(view==="materiais"&&["material","material2"].includes(r.kind))).map(r=>[r.label,r.principal,r.correctionValue,r.corrected,r.interestMoraAmount,r.total]))];download(new Blob(["\ufeff"+lines.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),`memoria-${view}.csv`);return;}
 const pr=e.target.closest("[data-print-memory]");
 if(pr){const view=pr.dataset.printMemory;document.querySelectorAll("[data-memory-content]").forEach(p=>p.dataset.printActive=String(p.dataset.memoryContent===view));window.print();document.querySelectorAll("[data-memory-content]").forEach(p=>delete p.dataset.printActive);}
});
function syncParameterControls(){
 const fees=document.querySelector('input[name="hasFees"]:checked')?.value==="yes";
 const hasDep=document.querySelector('input[name="hasAuthorDeposit"]:checked')?.value==="yes";
 const compensate=document.querySelector('input[name="compensateAuthorDeposit"]:checked')?.value==="yes";
 $("feesFields").hidden=!fees;$("authorDepositDecisionFields").hidden=!hasDep;$("compensationDocumentField").hidden=!(hasDep&&compensate);$("authorCompensationModeField").hidden=!(hasDep&&compensate);
 const moral=$("includeMoral").checked,material=$("includeMaterial").checked;
 document.querySelector('[data-tab="moral"]').hidden=!moral;document.querySelector('[data-tab="materiais"]').hidden=!material;
 document.querySelector('[data-tab-content="moral"]').hidden=!moral;document.querySelector('[data-tab-content="materiais"]').hidden=!material;
 if(!moral&&document.querySelector('[data-tab].active')?.dataset.tab==="moral")document.querySelector('[data-tab="parametros"]').click();
 if(!material&&document.querySelector('[data-tab].active')?.dataset.tab==="materiais")document.querySelector('[data-tab="parametros"]').click();
}
// Invalida memórias já calculadas quando os parâmetros do formulário são alterados.
// A memória é um retrato dos dados usados na inclusão da rubrica; não deve permanecer
// visível como se refletisse alterações posteriores feitas no formulário.
function invalidateRubricMemoryForForm(formKind){
 const isMaterial=r=>["material","material2"].includes(r.kind);
 const affected=rubrics.filter(r=>formKind==="materiais"?isMaterial(r):!isMaterial(r));
 if(!affected.length)return;
 rubrics=rubrics.filter(r=>formKind==="materiais"?!isMaterial(r):isMaterial(r));
 run();
 const status=$("scenarioStatus");
 if(status)status.textContent=formKind==="materiais"
  ?"Parâmetros dos danos materiais alterados. A memória anterior foi limpa; adicione novamente as rubricas para recalcular."
  :"Parâmetros do dano moral alterados. A memória anterior foi limpa; adicione novamente a rubrica para recalcular.";
}
function installMemoryInvalidation(){
 const forms=[
  {selector:'[data-tab-content="moral"]',kind:"moral"},
  {selector:'[data-tab-content="materiais"]',kind:"materiais"}
 ];
 for(const item of forms){
  const panel=document.querySelector(item.selector);
  if(!panel)continue;
  const invalidate=e=>{
   const target=e.target;
   if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement||target instanceof HTMLTextAreaElement))return;
   if(target.closest("[data-memory-content]"))return;
   if(target.type==="button"||target.type==="submit"||target.type==="hidden")return;
   invalidateRubricMemoryForForm(item.kind);
  };
  panel.addEventListener("input",invalidate);
  panel.addEventListener("change",invalidate);
 }
}
installMemoryInvalidation();

function updateCaseDescription(){
 const moral=$("includeMoral").checked,material=$("includeMaterial").checked;
 const value=moral&&material?"Danos materiais e morais":moral?"Danos morais":material?"Danos materiais":"";
 if(value) $("caseName").value=value;
}
function maskProcessNumber(value){
 const d=String(value||"").replace(/\D/g,"").slice(0,20);
 const parts=[d.slice(0,7),d.slice(7,9),d.slice(9,13),d.slice(13,14),d.slice(14,16),d.slice(16,20)];
 let out=parts[0];
 if(parts[1])out+="-"+parts[1];
 if(parts[2])out+="."+parts[2];
 if(parts[3])out+="."+parts[3];
 if(parts[4])out+="."+parts[4];
 if(parts[5])out+="."+parts[5];
 return out;
}
$("processNumber").addEventListener("input",e=>{const start=e.target.selectionStart,old=e.target.value;e.target.value=maskProcessNumber(old);const pos=Math.min(e.target.value.length,start||e.target.value.length);e.target.setSelectionRange(pos,pos);});
$("includeMoral").addEventListener("change",updateCaseDescription);
$("includeMaterial").addEventListener("change",updateCaseDescription);
document.querySelectorAll('input[name="hasFees"],input[name="feesBase"],input[name="hasAuthorDeposit"],input[name="compensateAuthorDeposit"],input[name="authorDepositCompensationMode"],#includeMoral,#includeMaterial').forEach(el=>el.addEventListener("change",()=>{syncParameterControls();run();}));
["feesPercent","feesDocumentId","compensationDocumentId"].forEach(id=>$(id).addEventListener("input",run));
syncParameterControls();
$("baseDate").onchange=run;
function download(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href);}
run();

// Usado pelo Cálculo Rápido (js/calculo-rapido.js). Preenche os campos das abas e
// monta as rubricas com as mesmas funções dos botões. Se algo falhar, o caso que
// estava aberto volta.
window.contadjusCaso={
 atual:scenarioPayload,
 origem:textoOrigem,
 temDados:()=>!!(rubrics.length||deposits.length||defendantDeposits.length||$("claimantName").value.trim()||$("processNumber").value.trim()),
 preencher({cenario,moral,material,depositosAutor,depositosReu}){
  const anterior=scenarioPayload();
  try{
   loadScenarioObject({...cenario,rubrics:[],authorDeposits:[],deposits:[],defendantDeposits:[]});
   if(moral)rubrics.push(montarRubricaUnica("moral"));
   if(material)rubrics.push(...montarRubricasMateriais("material"));
   deposits.push(...depositosAutor);
   defendantDeposits.push(...depositosReu);
   defendantDeposits.sort((x,y)=>monthKey(x.date).localeCompare(monthKey(y.date)));
   applyDefendantDepositDateLock();renderDeposits();renderDefendantDeposits();
   if(!run())throw Error(window.lastCalculationError||"Erro não identificado no cálculo.");
   $("scenarioStatus").textContent="Caso preenchido pelo Cálculo Rápido.";
  }catch(e){loadScenarioObject(anterior);$("scenarioStatus").textContent="";throw e;}
 }
};
})();