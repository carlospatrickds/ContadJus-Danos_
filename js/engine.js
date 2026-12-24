(function(g){"use strict";
const money=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const parseAmount=value=>{
 if(typeof value==="number")return Number.isFinite(value)?value:0;
 let s=String(value??"").trim().replace(/\s/g,"").replace(/^R\$/i,"");
 if(!s)return 0;
 if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");
 const n=Number(s);return Number.isFinite(n)?n:0;
};
const month=d=>String(d||"").slice(0,7);
function months(start,end){if(!start||!end||start>end)throw Error("Confira os termos inicial e final.");let [y,m]=month(start).split("-").map(Number),[Y,M]=month(end).split("-").map(Number),a=[];while(y<Y||(y===Y&&m<=M)){a.push(`${y}-${String(m).padStart(2,"0")}`);if(++m===13){m=1;y++;}}return a;}
function factorFor(series,key,m){const s=series[key]||{};if(s[m]==null)throw Error("Falta "+key+" na competência "+m+". Importe a série correta ou ajuste o encadeamento.");const f=+s[m];const percentage=["TAXA_LEGAL","TAXA_LEGAL_PREVIDENCIARIA","SELIC_PERCENT"].includes(key);if(!Number.isFinite(f)||(percentage?f<0:f<=0))throw Error("Valor inválido em "+key+" na competência "+m+": "+s[m]);return f;}
function calc(r,base,series,settings){
 if(!r.correctionDate||!r.interestDate||!base)throw Error("Informe a data-base e os termos iniciais.");
 const baseMonth=month(base);
 const previousMonth=(ym)=>{let [y,m]=ym.split("-").map(Number);m--;if(m===0){m=12;y--;}return `${y}-${String(m).padStart(2,"0")}`;};
 // A data-base mensal é o limite de referência, mas sua competência não entra no cálculo.
 const baseLimit=previousMonth(baseMonth);
 const requestedCorrEnd=r.correctionEndDate||baseLimit;
 const requestedIntEnd=r.interestEndDate||baseLimit;
 // REGRA OBRIGATÓRIA: o mês da data-base nunca entra no cálculo.
 // O limite efetivo é o menor entre o fim escolhido e o mês anterior à data-base.
 const corrEnd=month(requestedCorrEnd)>baseLimit?baseLimit:month(requestedCorrEnd);
 const intEnd=month(requestedIntEnd)>baseLimit?baseLimit:month(requestedIntEnd);
 // Compare competências normalizadas (YYYY-MM), nunca strings de datas completas
 // com campos mensais. Isso evita rejeitar encadeamentos válidos como
 // correção 01/2024–05/2025 seguida de SELIC 06/2025–10/2026.
 const correctionStartMonth=month(r.correctionDate);
 const interestStartMonth=month(r.interestDate);
 const allowTruncatedPeriods=!!settings?.allowTruncatedPeriods;
 // Em apurações intermediárias (ex.: imediatamente antes do primeiro depósito),
 // períodos que ainda não começaram devem simplesmente não incidir. Não são erro.
 if(!allowTruncatedPeriods){
  if(correctionStartMonth>baseLimit||interestStartMonth>baseLimit)throw Error("O termo inicial é posterior ao último mês incluído na atualização.");
  if(correctionStartMonth>corrEnd||interestStartMonth>intEnd)throw Error("O termo final da atualização é anterior ao termo inicial.");
  if(month(requestedCorrEnd)>baseMonth||month(requestedIntEnd)>baseMonth)throw Error("Uma das datas finais é posterior à data-base.");
 }
 if(!Number.isFinite(+r.amount)||+r.amount<0)throw Error("Principal inválido.");
 const principal=+r.amount*(r.kind==="material2"?2:1);
 const cutoff=(["material","material2"].includes(r.kind)&&Array.isArray(r.interestPeriods)&&r.interestPeriods.length) ? "9999-12" : (settings?.cutoff || "2021-12");
 const postMode=settings?.postMode || "SELIC";
 const preCorrection=r.correction||"IPCAE";
 const correctionPeriods=Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length?r.correctionPeriods:null;
 if(correctionPeriods){const orderedPeriods=[...correctionPeriods].sort((a,b)=>a.start.localeCompare(b.start));for(let i=0;i<orderedPeriods.length;i++){const p=orderedPeriods[i];if(!p.start||!p.type)throw Error("Período de correção incompleto.");if(p.end&&p.end<p.start)throw Error("Final de correção anterior ao início.");if(i>0){const prev=orderedPeriods[i-1];if(!prev.end||p.start<=prev.end)throw Error("Os períodos de correção monetária não podem se sobrepor.");}}}
 const correctionTypeForMonth=m=>correctionPeriods?(correctionPeriods.find(p=>m>=p.start&&m<=(p.end||month(corrEnd)) )?.type||"NONE"):preCorrection;
 const preInterest=r.interest||"NONE";
 const interestPeriods=Array.isArray(r.interestPeriods)&&r.interestPeriods.length?r.interestPeriods:null;
 let corrected=principal, interest=0, trace=[], corrFactor=1, intPct=0, preSelicPct=0, singleFactor=1, postInterestFactor=1, hasSingleRegime=false;
 const allMonths=new Set([
  ...(correctionStartMonth<=corrEnd?months(r.correctionDate,corrEnd):[]),
  ...(interestStartMonth<=intEnd?months(r.interestDate,intEnd):[])
 ].filter(m=>m<=baseLimit));
 const ordered=[...allMonths].sort();
 const postInterestByMonth=[];
 for(const m of ordered){
  const post=m>=cutoff;
  const monthCorrection=correctionTypeForMonth(m);
  const corrActive=correctionPeriods?(m>=month(r.correctionDate)&&monthCorrection!=="NONE"):m>=month(r.correctionDate)&&m<=month(corrEnd);
  // Em parcelas materiais, nenhum encargo pode incidir antes de a própria parcela existir.
  // O período cadastrado define o regime; o termo inicial efetivo é individualizado
  // pela competência da parcela, sem alterar os períodos gerais configurados.
  const parcelStart=month(r.principalDate||r.correctionDate);
  const selectedPeriod=interestPeriods?interestPeriods.find(p=>m>=p.start&&m<=(p.end||month(intEnd))):null;
  const monthInterest=selectedPeriod?selectedPeriod.type:preInterest;
  // No dano moral, o usuário pode optar por iniciar os juros no começo do
  // período de juros, independentemente da data principal. O padrão mantém
  // a regra histórica: juros somente a partir da competência da parcela.
  const interestFromPeriod = r.interestStartMode === "period";
  const intActive=interestPeriods?!!selectedPeriod&&(interestFromPeriod||m>=parcelStart):(m>=month(r.interestDate)&&m<=month(intEnd)&&(interestFromPeriod||m>=parcelStart));
  // A competência final é o mês da atualização/pagamento em dia:
  // não recebe fator de correção nem juros de mora. Mantemos lançamentos
  // neutros na trilha para que a memória mostre 1,00000000 e 0,0000%.
  const correctionDue=corrActive&&m<corrEnd;
  const correctionTerminal=corrActive&&m===corrEnd;
  const interestDue=intActive&&m<intEnd;
  const interestTerminal=intActive&&m===intEnd;
  if(correctionTerminal)trace.push({month:m,rule:"Correção — competência final sem atualização",value:1});
  if(interestTerminal)trace.push({month:m,rule:"Juros — competência final sem mora",value:0});
  if(!post){
   // SELIC é regime composto: nos meses em que ela incide como juros/índice,
   // não aplicar simultaneamente outro índice de correção monetária.
   const selicExclusiveMonth = interestDue && ["SELIC_PERCENT","SELIC","SELIC_FACTOR"].includes(monthInterest);
   if(correctionDue&&monthCorrection!=="NONE"&&!selicExclusiveMonth){
    const f=factorFor(series,monthCorrection,m);corrected*=f;corrFactor*=f;
    trace.push({month:m,rule:"Correção — "+monthCorrection,value:f});
   }
   if(interestDue&&monthInterest!=="NONE"){
    let pct;
    if(monthInterest==="FIX05")pct=0.5;
    else if(monthInterest==="FIX1")pct=1;
    else if(monthInterest==="SELIC_FACTOR" || monthInterest==="SELIC"){
     const f=factorFor(series,"SELIC_FACTOR",m);pct=(f-1)*100;
     preSelicPct+=pct/100;trace.push({month:m,rule:"SELIC — juros do período anterior ao marco",value:pct});continue;
    } else if(monthInterest==="SELIC_PERCENT"){
     pct=factorFor(series,"SELIC_PERCENT",m);
     preSelicPct+=pct/100;trace.push({month:m,rule:"SELIC_PERCENT — juros do período anterior ao marco",value:pct});continue;
    } else pct=factorFor(series,monthInterest,m);
    intPct+=pct/100;trace.push({month:m,rule:"Juros — "+monthInterest,value:pct});
   }
  } else {
   // No período posterior ao marco, aplica-se exclusivamente o regime escolhido.
   // SELIC termina no mês anterior ao marco da Taxa Legal; os dois regimes nunca se sobrepõem.
   if(postMode==="TAXA_LEGAL" || postMode==="TAXA_LEGAL_PREVIDENCIARIA"){
    if(correctionDue && monthCorrection!=="NONE"){
     const f=factorFor(series,monthCorrection,m);corrected*=f;corrFactor*=f;
     trace.push({month:m,rule:"Correção — "+monthCorrection,value:f});
    }
    const postInterestActive = interestDue && m>=cutoff && m<=baseLimit && (postMode==="TAXA_LEGAL" || postMode==="TAXA_LEGAL_PREVIDENCIARIA");
    if(postInterestActive){
     const v=factorFor(series,postMode,m);
     postInterestFactor*=1+v/100;
     postInterestByMonth.push({month:m,value:v,rule:postMode+" — juros do regime posterior (percentual mensal)"});
     trace.push(postInterestByMonth[postInterestByMonth.length-1]);
    }
   } else if(postMode==="SELIC" || postMode==="SELIC_FACTOR" || postMode==="SELIC_PERCENT"){
    if((correctionDue||interestDue) && postMode!=="NONE"){
     const key=postMode==="SELIC_PERCENT"?"SELIC_PERCENT":"SELIC_FACTOR";
     const v=factorFor(series,key,m);
     hasSingleRegime=true;
     const regimeFactor=key==="SELIC_FACTOR"?v:1+v/100;
     singleFactor*=regimeFactor;
     trace.push({month:m,rule:key==="SELIC_FACTOR"?"SELIC como índice único (fator mensal)":key+" como regime único (percentual mensal)",value:v});
    }
   }
  }
 }
 // Juros pré-corte calculados de forma simples sobre o principal atualizado até a data-base.
 // Para SELIC pós-corte, o índice único já está incorporado no montante; não somar juros adicionais.
 const preInterestSum=intPct;
 // Separa juros pré-marco de SELIC/Taxa Legal do regime único posterior.
 // O valor de juros de mora pré-marco é calculado sobre o principal corrigido pelo fator de correção independente.
 const interestBase=principal*corrFactor;
 const interestMoraAmount=interestBase*preInterestSum;
 const preSelicAmount=interestBase*preSelicPct;
 const postInterestAmount=postInterestFactor>1?(principal*corrFactor)*(postInterestFactor-1):0;
 const singleRegimeAmount=hasSingleRegime?Math.max(0,(principal*corrFactor)*(singleFactor-1)):0;
 const correctedPrincipal=principal*corrFactor;
 const correctionValue=correctedPrincipal-principal;
 const singleRegimePct=hasSingleRegime?(singleFactor-1)*100:0;
 const selicAmount=hasSingleRegime?singleRegimeAmount:preSelicAmount;
 const taxaLegalPct=(postInterestFactor-1)*100;
 const taxaLegalAmount=postInterestFactor>1?(principal*corrFactor)*(postInterestFactor-1):0;
 const total=correctedPrincipal+interestMoraAmount+selicAmount+taxaLegalAmount;
 // Auditing columns: monthly nominal values and accumulated indices/rates by component.
 const auditState={correctionFactor:1,interestPct:0,selicFactor:1,taxaLegalFactor:1,taxaLegalPct:0,preSelicPct:0};
 const audit=[...trace].sort((a,b)=>a.month.localeCompare(b.month)).map(t=>{
  const rule=String(t.rule||""); const v=Number(t.value);
  let category="other",nominalPct=null,accumulated=null;
  if(rule.startsWith("Correção")){
   category="correction"; nominalPct=(v-1)*100; auditState.correctionFactor*=v; accumulated=auditState.correctionFactor;
  } else if(rule.startsWith("Juros —")){
   category="interest"; nominalPct=v; auditState.interestPct+=v; accumulated=auditState.interestPct;
  } else if(rule.includes("TAXA_LEGAL") || rule.includes("TAXA_LEGAL_PREVIDENCIARIA")){
   category="taxalegal"; nominalPct=v; auditState.taxaLegalFactor*=1+v/100; accumulated=(auditState.taxaLegalFactor-1)*100;
  } else if(rule.includes("SELIC")){
   category="selic";
   if(rule.includes("juros do período anterior ao marco")){nominalPct=v; auditState.preSelicPct+=v; accumulated=auditState.preSelicPct;}
   else if(/percentual|SELIC_PERCENT/.test(rule)){nominalPct=v; auditState.selicFactor*=1+v/100;}
   else {nominalPct=(v-1)*100; auditState.selicFactor*=v;}
   if(!rule.includes("juros do período anterior ao marco")) accumulated=(auditState.selicFactor-1)*100;
  }
  return {...t,category,nominalPct,accumulated};
 });
 return {id:r.id,label:r.label,kind:r.kind,principal:money(principal),factor:principal!==0?total/principal:1,correctionFactor:corrFactor,correctionValue:money(correctionValue),corrected:money(correctedPrincipal),interest:money(interestMoraAmount),interestMoraPct:preInterestSum*100,interestMoraAmount:money(interestMoraAmount),selicPct:hasSingleRegime?singleRegimePct:preSelicPct*100,selicAmount:money(selicAmount),taxaLegalPct, taxaLegalAmount:money(taxaLegalAmount),interestPct:singleRegimePct+preInterestSum*100+taxaLegalPct,effectiveRatePct:singleRegimePct+preInterestSum*100+taxaLegalPct,total:money(total),trace,audit,cutoff,postMode};
}
function updateAuthorDeposits(deposits,base,series,rubrics,endOverride,extendLast=false){
 const baseMonth=month(base);let [by,bm]=baseMonth.split("-").map(Number);bm--;if(bm===0){bm=12;by--;}
 const end=endOverride||`${by}-${String(bm).padStart(2,"0")}`;
 const materialRubrics=(rubrics||[]).filter(r=>["material","material2"].includes(String(r.kind||"").toLowerCase()));
 const reference=materialRubrics.find(r=>Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length)||(rubrics||[]).find(r=>Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length)||materialRubrics[0]||(rubrics||[])[0];
 const periods=reference&&Array.isArray(reference.correctionPeriods)?[...reference.correctionPeriods].sort((a,b)=>a.start.localeCompare(b.start)):[];
 return (deposits||[]).map(d=>{
  const original=money(parseAmount(d.amount));if(!d.date)return {...d,original,correctionFactor:1,correctionValue:0,updated:original,interest:0,audit:[],endMonth:end};
  const start=month(d.date);if(start>end)return {...d,original,correctionFactor:1,correctionValue:0,updated:original,interest:0,audit:[],endMonth:end};
  let factor=1;const audit=[];
  for(const m of months(start,end)){
   let period=periods.find(p=>m>=p.start&&m<=(p.end||end));
   const last=periods[periods.length-1];
   if(!period&&extendLast&&last&&m>String(last.end||last.start))period=last;
   if(!period||period.type==="NONE")continue;
   const f=factorFor(series,period.type,m);factor*=f;audit.push({month:m,type:period.type,factor:f,accumulated:factor});
  }
  return {...d,original,correctionFactor:factor,correctionValue:money(original*(factor-1)),updated:money(original*factor),interest:0,audit,endMonth:end};
 });
}
function previousMonth(ym){let [y,m]=ym.split("-").map(Number);m--;if(m===0){m=12;y--;}return `${y}-${String(m).padStart(2,"0")}`;}
function nextMonth(ym){let [y,m]=ym.split("-").map(Number);m++;if(m===13){m=1;y++;}return `${y}-${String(m).padStart(2,"0")}`;}
function updateDefendantDeposits(defendantDeposits,base,series,rubrics,settings,feesPercent,authorInitialDeduction=0){
 const ordered=[...(defendantDeposits||[])].sort((a,b)=>month(a.date).localeCompare(month(b.date)));
 if(!ordered.length)return {rows:[],balance:0,excess:0,initial:0,initialGross:0,authorInitialDeduction:0,authorInitialExcess:0};
 const first=month(ordered[0].date);
 // A condenação inicial é apurada até a competência imediatamente anterior ao primeiro depósito.
 const initialBase=nextMonth(first)+'-01';
 const initialSettings={...settings,allowTruncatedPeriods:true};
 const initialRows=rubrics.map(r=>calc({...r,correctionEndDate:first,interestEndDate:first},initialBase,series,initialSettings));
 const initialGross=money(initialRows.reduce((a,r)=>a+r.total,0));
 // Os honorários ficam fora do saldo da condenação: os depósitos do réu abatem só a condenação.
 // Base BEFORE: calculados sobre a condenação e atualizados nos mesmos trechos do saldo.
 // Base AFTER: calculados em calculate(), sobre o saldo na data-base.
 const fees=money(settings.feesEnabled&&settings.feesBase!=="AFTER"?initialGross*(Number(feesPercent)||0)/100:0);
 // O que o depósito do réu passar da condenação quita os honorários; só o resto é excesso.
 let feesUpdated=fees,feesPaid=0;
 const payFees=surplus=>{const used=Math.min(feesUpdated,surplus);feesUpdated=money(feesUpdated-used);feesPaid=money(feesPaid+used);return used;};
 const authorApplied=money(Math.min(initialGross,Math.max(0,authorInitialDeduction)));
 const authorExcess=money(Math.max(0,authorInitialDeduction-authorApplied));
 const initialAfterAuthor=money(initialGross-authorApplied);
 let balance=initialAfterAuthor, excess=0, cursor=first, rows=[];
 const materialRubrics=rubrics.filter(r=>["material","material2"].includes(String(r.kind||"").toLowerCase()));
 const correctionRubric=materialRubrics.find(r=>Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length)||rubrics.find(r=>Array.isArray(r.correctionPeriods)&&r.correctionPeriods.length)||rubrics[0]||{};
 const interestRubric=materialRubrics.find(r=>Array.isArray(r.interestPeriods)&&r.interestPeriods.length)||materialRubrics.find(r=>r.interest&&r.interest!=="NONE")||rubrics.find(r=>Array.isArray(r.interestPeriods)&&r.interestPeriods.length)||rubrics.find(r=>r.interest&&r.interest!=="NONE")||rubrics[0]||{};
 const correctionPeriods=Array.isArray(correctionRubric.correctionPeriods)&&correctionRubric.correctionPeriods.length?[...correctionRubric.correctionPeriods].sort((a,b)=>a.start.localeCompare(b.start)):[];
 const interestPeriods=Array.isArray(interestRubric.interestPeriods)&&interestRubric.interestPeriods.length?[...interestRubric.interestPeriods].sort((a,b)=>a.start.localeCompare(b.start)):[];
 const lastCorrectionPeriod=correctionPeriods[correctionPeriods.length-1];
 const lastInterestPeriod=interestPeriods[interestPeriods.length-1];
 function update(amount,start,end){
  const opening=money(amount);let factor=1,trace=[],interestPct=0;
  if(!start||!end||start>end)return {value:opening,corrected:opening,factor,correctionValue:0,interestPct:0,interestAmount:0,trace};
  for(const m of months(start,end)){
   let cp=correctionPeriods.find(p=>m>=p.start&&m<=(p.end||end));
   if(!cp&&lastCorrectionPeriod&&m>String(lastCorrectionPeriod.end||lastCorrectionPeriod.start))cp=lastCorrectionPeriod;
   let ip=interestPeriods.find(p=>m>=p.start&&m<=(p.end||end));
   if(!ip&&lastInterestPeriod&&m>String(lastInterestPeriod.end||lastInterestPeriod.start))ip=lastInterestPeriod;
   const interestType=ip?.type||(interestPeriods.length?"NONE":(interestRubric.interest||"NONE"));
   const selicInterest=["SELIC","SELIC_FACTOR","SELIC_PERCENT"].includes(interestType);
   if(cp&&cp.type!=="NONE"&&!selicInterest){
    let f;
    if(cp.type==="SELIC_PERCENT"){const v=factorFor(series,cp.type,m);f=1+v/100;}
    else if(cp.type==="SELIC"||cp.type==="SELIC_FACTOR")f=factorFor(series,"SELIC_FACTOR",m);
    else if(cp.type==="TAXA_LEGAL"||cp.type==="TAXA_LEGAL_PREVIDENCIARIA"){const v=factorFor(series,cp.type,m);f=1+v/100;}
    else f=factorFor(series,cp.type,m);
    factor*=f;trace.push({month:m,category:"correction",type:cp.type,factor:f,accumulated:factor,nominalPct:(f-1)*100});
   }
   if(interestType&&interestType!=="NONE"){
    let pct=0;
    if(interestType==="FIX05")pct=0.5;
    else if(interestType==="FIX1")pct=1;
    else if(interestType==="SELIC_FACTOR"||interestType==="SELIC")pct=(factorFor(series,"SELIC_FACTOR",m)-1)*100;
    else if(interestType==="SELIC_PERCENT"||interestType==="TAXA_LEGAL"||interestType==="TAXA_LEGAL_PREVIDENCIARIA")pct=factorFor(series,interestType,m);
    else pct=factorFor(series,interestType,m);
    interestPct+=pct;
    trace.push({month:m,category:"interest",type:interestType,nominalPct:pct,accumulatedPct:interestPct});
   }
  }
  // A correção é aplicada primeiro; os juros simples acumulados incidem sobre o valor corrigido,
  // reproduzindo a metodologia utilizada nas rubricas de danos materiais.
  const corrected=money(opening*factor);
  const interestAmount=money(corrected*(interestPct/100));
  const value=money(corrected+interestAmount);
  return {opening,value,corrected,factor,correctionValue:money(corrected-opening),interestPct,interestAmount,trace};
 }
 ordered.forEach((d,i)=>{
  const comp=month(d.date);if(!/^\d{4}-\d{2}$/.test(comp))throw Error("Data inválida em depósito do réu.");
  const before=previousMonth(comp);
  if(i===0){
   const paid=money(parseAmount(d.amount)),applied=Math.min(balance,paid);balance=money(balance-applied);const toFees=payFees(money(paid-applied));excess=money(excess+paid-applied-toFees);
   rows.push({date:d.date,competence:comp,before,opening:initialAfterAuthor,corrected:initialAfterAuthor,correctionValue:0,deposit:paid,applied,appliedFees:toFees,closing:balance,excess:money(paid-applied-toFees),factor:1,interestPct:0,interestAmount:0,updated:initialAfterAuthor,trace:[],party:d.party||"",documentId:d.documentId||"",note:d.note||"",initialGross,authorInitialDeduction:authorApplied,authorInitialExcess:authorExcess});
  } else {
   const upd=update(balance,cursor,before);balance=upd.value;feesUpdated=update(feesUpdated,cursor,before).value;
   const paid=money(parseAmount(d.amount)),applied=Math.min(balance,paid);balance=money(balance-applied);const toFees=payFees(money(paid-applied));excess=money(excess+paid-applied-toFees);
   rows.push({date:d.date,competence:comp,before,opening:upd.opening,corrected:upd.corrected,correctionValue:upd.correctionValue,deposit:paid,applied,appliedFees:toFees,closing:balance,excess:money(paid-applied-toFees),factor:upd.factor,interestPct:upd.interestPct,interestAmount:upd.interestAmount,updated:upd.value,trace:upd.trace,party:d.party||"",documentId:d.documentId||"",note:d.note||""});
  }
  cursor=comp;
 });
 const end=previousMonth(month(base)),finalOpening=balance,finalUpdate=update(balance,cursor,end);balance=finalUpdate.value;feesUpdated=update(feesUpdated,cursor,end).value;
 return {rows,fees,feesUpdated,feesPaid,applied:money(rows.reduce((a,r)=>a+r.applied,0)),balance:money(balance),excess:money(excess),initial:money(initialAfterAuthor),initialGross:money(initialGross),authorInitialDeduction:authorApplied,authorInitialExcess:authorExcess,finalOpening:money(finalOpening),finalEnd:end,finalFactor:finalUpdate.factor,finalCorrectionValue:finalUpdate.correctionValue,finalCorrected:finalUpdate.corrected,finalInterestPct:finalUpdate.interestPct,finalInterestAmount:finalUpdate.interestAmount,finalUpdated:finalUpdate.value,finalTrace:finalUpdate.trace};
}
function calculate(rubrics,base,series,deposits,settings={}){
 const rows=rubrics.map(r=>calc(r,base,series,settings));
 const gross=money(rows.reduce((a,r)=>a+r.total,0));
 const compensate=!!settings.compensateAuthorDeposits;
 const requestedMode=settings.authorDepositCompensationMode==="INITIAL"?"INITIAL":"FINAL";
 const mode=compensate?requestedMode:"FINAL";
 const orderedDef=[...(settings.defendantDeposits||[])].sort((a,b)=>month(a.date).localeCompare(month(b.date)));
 const firstDefMonth=orderedDef.length?month(orderedDef[0].date):null;
 const baseMonth=month(base);
 const authorEnd=mode==="INITIAL"&&firstDefMonth?previousMonth(firstDefMonth):previousMonth(baseMonth);
 if(compensate&&mode==="INITIAL"&&firstDefMonth){
  const invalid=(deposits||[]).find(d=>d.date&&month(d.date)>=firstDefMonth);
  if(invalid)throw Error("A modalidade ‘Abater da condenação inicial’ exige que todos os depósitos do autor sejam anteriores à competência do primeiro depósito do réu. Para depósito do autor na mesma competência ou depois do primeiro depósito do réu, selecione ‘Abater do saldo final’.");
 }
 const depositDetails=updateAuthorDeposits(deposits,base,series,rubrics,authorEnd,mode==="FINAL"&&!!firstDefMonth);
 const depOriginal=money(depositDetails.reduce((a,d)=>a+d.original,0));
 const depUpdated=money(depositDetails.reduce((a,d)=>a+d.updated,0));
 const authorInitialRequested=compensate&&mode==="INITIAL"?depUpdated:0;
 const defendant=updateDefendantDeposits(settings.defendantDeposits,base,series,rubrics,settings,settings.feesPercent,authorInitialRequested);
 // Honorários: antes dos depósitos do réu (padrão), sobre a condenação; depois, sobre o
 // saldo na data-base após os depósitos do réu. Sem depósito do réu não há diferença.
 const feesAfter=!!settings.feesEnabled&&settings.feesBase==="AFTER"&&defendant.rows.length>0;
 const feesBaseAmount=feesAfter?defendant.balance:gross;
 const feesInitial=money(settings.feesEnabled?feesBaseAmount*(Number(settings.feesPercent)||0)/100:0);
 const feesAmount=defendant.rows.length&&!feesAfter?defendant.feesUpdated:feesInitial;
 const authorInitialApplied=compensate&&mode==="INITIAL"?money(defendant.rows.length?defendant.authorInitialDeduction:Math.min(gross,depUpdated)):0;
 const defendantBalance=defendant.rows.length?money(defendant.balance+feesAmount):money(gross+feesAmount-authorInitialApplied);
 const authorFinalApplied=compensate&&mode==="FINAL"?money(Math.min(defendantBalance,depUpdated)):0;
 const authorExcess=compensate?money(Math.max(0,depUpdated-(mode==="INITIAL"?authorInitialApplied:authorFinalApplied))):0;
 const finalNet=mode==="INITIAL"?defendantBalance:money(defendantBalance-authorFinalApplied);
 const initialNetWithoutDefendant=money(gross+feesAmount-(mode==="INITIAL"?authorInitialApplied:0));
 return {baseDate:base,rows,gross,feesAmount,feesInitial,feesAfter,feesBaseAmount,deposits:depOriginal,depositsUpdated:depUpdated,depositDetails,compensatedDeposits:compensate?depUpdated:0,authorCompensationMode:mode,authorCompensationEnd:authorEnd,authorInitialApplied,authorFinalApplied,authorExcess,initialNetWithoutDefendant,net:finalNet,defendant,settings};
}
g.LiquidacaoEngine={calculate,months,money};
})(window);