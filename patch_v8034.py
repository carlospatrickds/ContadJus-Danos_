from pathlib import Path
p=Path('/mnt/data/v8034work/contadjus_redesign/index.html')
s=p.read_text(encoding='utf-8')
s=s.replace('v80.33 - inclusão de 1,000 (neutro) em dez-2026 IPCAE','v80.34 - consulta dos últimos 12 índices e fontes de referência')
s=s.replace('Consulte os três últimos registros de cada indexador diretamente do arquivo','Consulte os registros recentes de cada indexador diretamente do arquivo')
old='''<div id="indexCheckResults" class="index-check-grid" aria-live="polite"></div>
</section>'''
new='''<div id="indexCheckResults" class="index-check-grid" aria-live="polite"></div>
</section>'''
assert old in s
# Modal para histórico dos 12 registros
modal='''
<div id="indexHistoryModal" class="modal-backdrop" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="indexHistoryTitle">
 <div class="modal-card index-history-modal-card">
  <div class="modal-eyebrow">CONSULTA DA BASE INTERNA</div>
  <h2 id="indexHistoryTitle">Últimos 12 índices</h2>
  <p id="indexHistorySubtitle" class="muted"></p>
  <div id="indexHistoryContent" class="index-history-content"></div>
  <div class="modal-actions"><button type="button" class="btn secondary" id="closeIndexHistory">Fechar</button></div>
 </div>
</div>
'''
needle='<div id="reportSettingsModal"'
assert needle in s
s=s.replace(needle,modal+needle,1)
# substituir script final da conferência
start=s.rfind('<script>\n(function(){\n const button=document.getElementById(\'loadIndexCheck\');')
assert start!=-1
end=s.index('</script>',start)+len('</script>')
script=r'''<script>
(function(){
 const button=document.getElementById('loadIndexCheck');
 const status=document.getElementById('indexCheckStatus');
 const results=document.getElementById('indexCheckResults');
 const modal=document.getElementById('indexHistoryModal');
 const modalTitle=document.getElementById('indexHistoryTitle');
 const modalSubtitle=document.getElementById('indexHistorySubtitle');
 const modalContent=document.getElementById('indexHistoryContent');
 const closeModal=document.getElementById('closeIndexHistory');
 if(!button||!status||!results||!modal)return;
 const labels={IPCAE:'IPCA-E',IPCA:'IPCA',INPC:'INPC',SELIC_FACTOR:'Fator SELIC',TAXA_LEGAL:'Taxa Legal',TAXA_LEGAL_PREVIDENCIARIA:'Taxa Legal Previdenciária',SELIC_PERCENT:'SELIC percentual'};
 const sources={
  IPCAE:{label:'Consultar IPCA-E — Debit',url:'https://www.debit.com.br/tabelas/ipcae-indice-de-precos-ao-consumidor-amplo-especial'},
  IPCA:{label:'Consultar IPCA — Debit',url:'https://www.debit.com.br/tabelas/ipca-indice-nacional-de-precos-ao-consumidor-amplo'},
  INPC:{label:'Consultar INPC — Debit',url:'https://www.debit.com.br/tabelas/inpc-indice-nacional-de-precos-ao-consumidor'},
  TAXA_LEGAL:{label:'Consultar Taxa Legal — Debit',url:'https://www.debit.com.br/tabelas/taxaLegal'},
  TAXA_LEGAL_PREVIDENCIARIA:{label:'Consultar Taxa Legal Previdenciária — CJF',url:'https://sicom.cjf.jus.br/tabelaBPrev.php'},
  SELIC_FACTOR:{label:'Consultar SELIC — Debit',url:'https://www.debit.com.br/tabelas/selic'},
  SELIC_PERCENT:{label:'Consultar SELIC — Debit',url:'https://www.debit.com.br/tabelas/selic'}
 };
 const isPercent=k=>['TAXA_LEGAL','TAXA_LEGAL_PREVIDENCIARIA','SELIC_PERCENT'].includes(k);
 const fmt=(v,k)=>isPercent(k)?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:6})+'%':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:4,maximumFractionDigits:10});
 const month=k=>{const [y,m]=k.split('-');return m+'/'+y;};
 const neutral=(key,value)=>(key==='SELIC_FACTOR'||['IPCAE','IPCA','INPC'].includes(key))&&Number(value)===1 || isPercent(key)&&Number(value)===0;
 let loadedSeries={};
 function openHistory(key){
  const entries=Object.entries(loadedSeries[key]||{}).filter(([period,value])=>/^\d{4}-\d{2}$/.test(period)&&Number.isFinite(Number(value))).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12);
  modalTitle.textContent='Últimos 12 índices — '+(labels[key]||key);
  modalSubtitle.textContent=(isPercent(key)?'Percentual mensal':'Fator mensal')+' · Dados lidos diretamente de data/series-contadjus.json.';
  modalContent.innerHTML='<table class="index-history-table"><thead><tr><th>Competência</th><th>Valor</th><th>Situação</th></tr></thead><tbody>'+(entries.length?entries.map(([period,value])=>'<tr><td>'+month(period)+'</td><td>'+fmt(value,key)+'</td><td>'+(neutral(key,value)?'<span class="index-check-neutral">Neutro</span>':'Publicado/cadastrado')+'</td></tr>').join(''):'<tr><td colspan="3">Sem registros disponíveis.</td></tr>')+'</tbody></table>';
  modal.hidden=false;modal.setAttribute('aria-hidden','false');closeModal.focus();
 }
 function hideHistory(){modal.hidden=true;modal.setAttribute('aria-hidden','true');}
 closeModal?.addEventListener('click',hideHistory);
 modal.addEventListener('click',e=>{if(e.target===modal)hideHistory();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)hideHistory();});
 button.addEventListener('click',async()=>{
  button.disabled=true;status.textContent='Lendo arquivo de índices…';results.innerHTML='';
  try{
   const response=await fetch('data/series-contadjus.json',{cache:'no-store'});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const data=await response.json();loadedSeries=data.series||{};const keys=Object.keys(loadedSeries);
   if(!keys.length)throw new Error('Nenhuma série foi encontrada no JSON.');
   results.innerHTML=keys.map(key=>{
    const entries=Object.entries(loadedSeries[key]||{}).filter(([period,value])=>/^\d{4}-\d{2}$/.test(period)&&Number.isFinite(Number(value))).sort((a,b)=>a[0].localeCompare(b[0])).slice(-3).reverse();
    const rows=entries.length?entries.map(([period,value])=>'<tr><td>'+month(period)+'</td><td>'+fmt(value,key)+(neutral(key,value)?'<span class="index-check-neutral">Valor neutro cadastrado</span>':'')+'</td></tr>').join(''):'<tr><td colspan="2">Sem registros disponíveis</td></tr>';
    const source=sources[key];
    const actions='<div class="index-card-actions"><button type="button" class="index-mini-button" data-history-key="'+key+'" title="Consultar os últimos 12 índices">◷ Últimos 12</button>'+(source?'<a class="index-mini-button index-source-button" href="'+source.url+'" target="_blank" rel="noopener noreferrer" title="Abrir fonte de consulta">↗ Fonte</a>':'')+'</div>';
    return '<article class="index-check-card"><div class="index-card-heading"><h3>'+ (labels[key]||key)+' <span class="index-check-unit">('+ (isPercent(key)?'percentual mensal':'fator mensal')+')</span></h3>'+actions+'</div><table><thead><tr><th>Competência</th><th>Valor</th></tr></thead><tbody>'+rows+'</tbody></table></article>';
   }).join('');
   results.querySelectorAll('[data-history-key]').forEach(el=>el.addEventListener('click',()=>openHistory(el.dataset.historyKey)));
   const updated=data.meta?.last_user_data_update||'não informado';
   status.textContent='Base consultada com sucesso. Última atualização registrada nos metadados: '+updated+'.';
  }catch(error){status.textContent='Não foi possível consultar a base de índices: '+error.message+'. Verifique se o sistema está sendo executado por servidor local.';}
  finally{button.disabled=false;}
 });
})();
</script>'''
s=s[:start]+script+s[end:]
# acrescentar estilos antes do style de conferência
css='''
.index-card-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#f0f5f2;border-bottom:1px solid #e1e9e4;flex-wrap:wrap}
.index-card-heading h3{margin:0;padding:0;background:transparent;flex:1;min-width:120px}
.index-card-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.index-mini-button{display:inline-flex;align-items:center;justify-content:center;border:1px solid #cbd9d1;border-radius:7px;background:#fff;color:#28513f;padding:5px 8px;font:600 11px/1.2 inherit;text-decoration:none;cursor:pointer;white-space:nowrap}
.index-mini-button:hover{background:#e8f1eb;border-color:#9eb8a8}
.index-source-button{color:#315d78;border-color:#c9dce7}
.index-history-modal-card{width:min(620px,calc(100vw - 28px));max-height:85vh;overflow:auto}
.index-history-content{max-height:55vh;overflow:auto;border:1px solid #e1e8e3;border-radius:9px;margin-top:12px}
.index-history-table{width:100%;border-collapse:collapse;font-size:13px}
.index-history-table th,.index-history-table td{padding:9px 12px;text-align:left;border-bottom:1px solid #e7ece9}
.index-history-table th{position:sticky;top:0;background:#f0f5f2;color:#42594e;font-size:11px;text-transform:uppercase;z-index:1}
.index-history-table td:nth-child(2){text-align:right;font-variant-numeric:tabular-nums;font-weight:650}
.index-history-table tr:last-child td{border-bottom:0}
'''
needle='</style>\n<script>\n(function(){\n const button=document.getElementById(\'loadIndexCheck\');'
assert needle in s
s=s.replace(needle,css+'</style>\n<script>\n(function(){\n const button=document.getElementById(\'loadIndexCheck\');',1)
p.write_text(s,encoding='utf-8')
