/* Exportações do estudo no aparelho. Sem rede, sem alteração do acervo. */
(function(root){
'use strict';
const A=x=>Array.isArray(x)?x:[],txt=x=>x==null?'':String(x),esc=x=>txt(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function number(v){if(v==null||typeof v==='boolean'||txt(v).trim()==='')return null;const n=Number(txt(v).trim().replace(',','.'));return Number.isFinite(n)?n:null;}
function flatten(value,path='',out=[]){
 if(value&&typeof value==='object'){const keys=Object.keys(value);if(!keys.length)out.push({campo:path,valor:Array.isArray(value)?'[]':'{}'});else keys.forEach(k=>flatten(value[k],path+'/'+k.replace(/~/g,'~0').replace(/\//g,'~1'),out));}
 else out.push({campo:path,valor:value==null?'null':txt(value)});return out;
}
/* Texto para gente ler (Word, Markdown, HTML). O pacote para R continua cru:
   ISO, ponto decimal e ids, que é o que um script espera. */
const ISO_D=/^(\d{4})-(\d{2})-(\d{2})$/,ISO_T=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
function brData(v){const t=txt(v),m=ISO_D.exec(t);return m?m[3]+'/'+m[2]+'/'+m[1]:t;}
function brDataHora(v){const t=txt(v);if(!ISO_T.test(t))return brData(t);const d=new Date(t);if(isNaN(d))return t;/* fuso da operação, como a trilha: o do aparelho mudava a hora do registro */try{const o={};new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).forEach(x=>{o[x.type]=x.value;});return o.day+'/'+o.month+'/'+o.year+' '+o.hour+':'+o.minute;}catch(_e){}const z=n=>String(n).padStart(2,'0');return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()+' '+z(d.getHours())+':'+z(d.getMinutes());}
const decimais=typeof module==='object' && module.exports ? require('../modulos/decimais.js') : root.AgractaDecimais;
function brNum(v,casas){if(v==null||v==='')return '';const n=number(v);return n==null?txt(v):decimais.formatar(n,casas==null?2:casas,'pt');}
function pSinal(p){const t=pTxt(p);return /^[<>≤≥]/.test(t)?'p'+t:'p='+t;}
/* "Plantas com dano (%)" + "%" não vira "(%) (%)"; sem unidade não vira "()". */
function varRotulo(v,u){v=txt(v);u=txt(u).trim();if(!u)return v;const low=v.toLowerCase();return low.indexOf('('+u.toLowerCase()+')')>=0||low.endsWith(' '+u.toLowerCase())?v:v+' ('+u+')';}
function avOrdem(st){return A(st&&st.avaliacoes).map((a,i)=>({a,i})).sort((x,y)=>txt(x.a.data).localeCompare(txt(y.a.data))||x.i-y.i).map(o=>o.a);}
function avRotulo(st,id){const xs=avOrdem(st),n=xs.findIndex(a=>(a.id||'')===id);if(n<0)return txt(id);const d=txt(xs[n].data);return 'AV '+(n+1)+momTxt(xs[n],st)+(d?' ('+brData(d)+')':'');}
/* Título do gráfico: o rótulo da avaliação já traz a data em dd/mm/aaaa. O id
   ("auto_2026-12-09") saía ao lado da data crua. Avaliação antiga sem id: só a data. */
function avTitulo(st,id,dt){const r=avRotulo(st,id);return r&&r!==txt(id)?r:brData(dt)||txt(id);}
/* Objetivo do estudo: a descrição é o campo que o cadastro edita. "objetivo" só
   vem da planilha importada e ficava com o texto antigo. */
function objetivoEstudo(st){return txt(st&&st.descricao).trim()||txt(st&&st.objetivo).trim();}
/* Bancada conta em horas: "AV 1 · 24 HAT (02/12/2026)", não só a data.
   Com mais de uma aplicação, o momento diz de qual: "7 DAT (APL 2)", a mesma
   regra da prancha e da planilha (_aplRefMomento; 2ª rodada, QA-13 a QA-17). */
function _dia(v){const m=ISO_D.exec(txt(v).slice(0,10));return m?Date.UTC(+m[1],+m[2]-1,+m[3])/864e5:null;}
function aplRef(st,a){const m=a&&a.momento,d=_dia(a&&a.data);if(!m||d==null)return -1;
 const apls=A(st&&st.aplicacoes).map(x=>_dia(x&&x.data)).filter(x=>x!=null).sort((x,y)=>x-y);if(apls.length<2)return -1;
 const v=Number(m.valor);
 if(m.unidade==='DAT')for(let i=apls.length-1;i>=0;i--)if(d-apls[i]===v)return i;
 if(m.unidade==='HAT'&&isFinite(v)&&v>=0){const dd=Math.floor(v/24);for(let k=0;k<2;k++)for(let j=apls.length-1;j>=0;j--)if(d-apls[j]===dd+k)return j;}
 let r=-1;apls.forEach((x,i)=>{if(x<=d)r=i;});return r;}
/* DAA no relatório, igual à tela (escolha do Victor, 27/12). Estudo já
   finalizado sai como foi entregue: DAT. */
function momTxt(a,st){const m=a&&a.momento;if(!(m&&m.valor!=null&&m.unidade))return '';const r=st?aplRef(st,a):-1;
 const un=txt(m.unidade)==='DAT'&&!(st&&st.finalizacao)?'DAA':txt(m.unidade);
 return ' · '+brNum(m.valor,1)+' '+un+(r>0?' (APL '+(r+1)+')':'');}
function aplRotulo(st,id){const n=A(st&&st.aplicacoes).findIndex(a=>a&&a.id===id);return n<0?txt(id):'APL '+(n+1);}
function jobRotulo(st,j){const k=txt(j&&j.jobKey),i=k.indexOf('|'),av=i>=0?k.slice(0,i):'',v=(j&&j.variavel)||(i>=0?k.slice(i+1):k);
 if(j&&j.modo==='forense'||av==='__forense__')return 'Triagem forense ao longo do tempo · '+v;
 if(j&&j.modo==='tempo'||av==='__tempo__')return 'Mortalidade no tempo · '+v;
 const id=(j&&j.avId)||av,dt=txt(j&&j.date)||((/^auto_(\d{4}-\d{2}-\d{2})/.exec(id)||[])[1]||'');const xs=avOrdem(st);const a=xs.find(x=>(x.id||'')===id)||(dt?xs.find(x=>txt(x.data)===dt):null);
 return (a?avRotulo(st,a.id||''):(dt?brData(dt):'Avaliação'))+' · '+v;}
const NOMES={study:'Estudo',context:'Contexto',quadra:'Quadra',local:'Local',solo:'Solo',analises:'Análises',resultados:'Resultados',audit:'Histórico',auditLog:'Histórico técnico',antes:'Antes',depois:'Depois',tratamentos:'Tratamentos',avaliacoes:'Avaliações',aplicacoes:'Aplicações',eventos:'Eventos',achados:'Achados',codigo:'Código',protocolo:'Protocolo',finalizacao:'Finalização',notas:'Notas',variaveis:'Variáveis',tipos:'Tipos',varcfg:'Configuração das variáveis',condicoes:'Condições',consumos:'Consumos',geometria:'Geometria',vinculos:'Vínculos',custos:'Custos',estudo:'Estudo',jobs:'Análises',results:'Resultados',pendencias:'Pendências',indisponiveis:'Sem comparação',randomizacao:'Randomização',ordem:'Ordem',dose:'Dose',produto:'Produto',data:'Data',hora:'Hora',nome:'Nome',user:'Usuário',acao:'Ação',detalhes:'Detalhes',id:'Identificador',bruto:'Dados brutos',carimbo:'Leitura automática',clima:'Clima',tamanhoParcela:'Tamanho da parcela',versao:'Versão',geradoEm:'Gerado em',motor:'Motor',assinaturaAnalise:'Código de conferência da análise',cartografico:'Mapa de solos',classe:'Classe',fonte:'Fonte',escala:'Escala',papelControle:'Papel no ensaio',notasMeta:'Registro de cada valor lançado',metodoAplicacao:'Método de aplicação',desenho:'Delineamento',_ts:'Gravado em',ts:'Quando',criadoEm:'Criado em',atualizadoEm:'Atualizado em',rubricaEm:'Rubricado em',corrigidaEm:'Corrigida em',desfeitaEm:'Desfeita em',desde:'Desde',numRepeticoes:'Repetições',dataInicio:'Início',testemunha:'Testemunha',ingredienteAtivo:'Ingrediente ativo',concentracaoAtivo:'Concentração do ativo',parcelasPerdidas:'Parcelas perdidas',temp:'Temperatura (°C)',umidade:'Umidade relativa (%)',vento:'Vento (km/h)',ventoDir:'Direção do vento',ceu:'Céu',aplicador:'Aplicador',equipamento:'Equipamento',bicos:'Bicos',pressao:'Pressão',momento:'Momento',valor:'Valor',unidade:'Unidade',action:'Ação',details:'Detalhes',autenticado:'Autenticado',timestamp:'Quando',memoriaCalculo:'Memória de cálculo',barra:'Barra',componentes:'Componentes',veiculo:'Veículo',perFrasco:'Por frasco',taxaRealLHa:'Taxa real (L/ha)',desvioPct:'Desvio (%)',resultado:'Resultado',jobKey:'Análise',avId:'Avaliação',date:'Data',datas:'Datas',modo:'Modo',variavel:'Variável',estado:'Estado',motivo:'Motivo'};
const MODOS={analise:'Análise',forense:'Triagem forense',tempo:'No tempo'},ESTADOS={pendente:'Pendente',calculado:'Calculado',erro:'Erro',sem_variacao:'Sem variação',
 /* situação do equipamento gravada na aplicação: mesmos nomes da ficha (equipamentos-core) */
 apto:'Em dia',atencao:'Vence em breve',nao_apto:'Pendente',fora_de_uso:'Fora de uso',manutencao:'Em manutenção',baixado:'Baixado'};
/* Ações da trilha gravadas com chave técnica: o registro fica, o relatório mostra o nome. */
const ACOES={'aplicacao.memoriaCalculo':'Memória de cálculo'};
/* "/audit/1/antes/tratamentos/0/id" → "Histórico › 2 › Antes › Tratamentos › 1 › Identificador";
   "auto_2026-12-09|Severidade" e "__forense__|X" → o rótulo que a tela usa. */
function campoRotulo(st,path){return txt(path).split('/').filter(Boolean).map(k=>k.replace(/~1/g,'/').replace(/~0/g,'~')).map(k=>{
 if(/^\d+$/.test(k))return String(Number(k)+1);
 if(k.indexOf('|')>0)return jobRotulo(st,{jobKey:k});
 if(NOMES[k])return NOMES[k];
 const ap=A(st&&st.aplicacoes).findIndex(a=>a&&a.id===k);if(ap>=0)return 'APL '+(ap+1);
 if(A(st&&st.avaliacoes).some(a=>a&&a.id===k))return avRotulo(st,k);
 return chaveLegivel(k);}).join(' › ');}
/* Códigos internos ("leitura-menor-que-a-anterior") viram frase; datas viram dd/mm/aaaa. */
/* Anexo sem chave crua (testadores 26/12): "papelControle", "co2", "dbc" e
   datas em milissegundos saíam como gravados. */
const DESENHOS={dbc:'Blocos ao acaso (DBC)',dic:'Inteiramente casualizado (DIC)',dql:'Quadrado latino (DQL)',faixas:'Faixas',subdividida:'Parcelas subdivididas'};
const PAPEIS={positivo:'Padrão (controle positivo)',negativo:'Testemunha (controle negativo)',sem_intervencao:'Testemunha (sem intervenção)',sem_alvo:'Testemunha não infestada',experimental:'Experimental',testemunha:'Testemunha',tratamento:'Tratamento'};
function chaveLegivel(k){k=String(k);if(!/^_?[a-z]{2,}[A-Z][a-z]/.test(k))return k.replace(/_/g,' ');const f=k.replace(/^_+/,'').replace(/_/g,' ').replace(/([a-zà-ú0-9])([A-Z])/g,'$1 $2').toLowerCase().trim();return f?f.charAt(0).toUpperCase()+f.slice(1):k;}
function valorRotulo(campo,v,st){const t=txt(v);
 if(/\/(?:_?ts|timestamp|[a-z]+Em|em)$/.test(campo)&&/^1\d{12}$/.test(t))return brDataHora(new Date(Number(t)).toISOString());
 if(/\/(?:metodoAplicacao|metodo)$/.test(campo)&&METODO[t])return METODO[t];
 if(/\/desenho$/.test(campo)&&DESENHOS[t])return DESENHOS[t];
 if(/\/papelControle$/.test(campo)&&PAPEIS[t])return PAPEIS[t];
 if(/\/jobKey$/.test(campo)&&t.indexOf('|')>0)return jobRotulo(st,{jobKey:t});
 if(/\/avId$/.test(campo)){const xs=avOrdem(st);if(xs.some(a=>(a.id||'')===t))return avRotulo(st,t);const d=(/^auto_(\d{4}-\d{2}-\d{2})$/.exec(t)||[])[1];if(d){const a=xs.find(x=>txt(x.data)===d);return a?avRotulo(st,a.id||''):brData(d);}}
 if(/\/(ts|em|timestamp)$/.test(campo)&&/^1\d{12}$/.test(t))return brDataHora(new Date(Number(t)).toISOString());
 if(/\/modo$/.test(campo)&&MODOS[t])return MODOS[t];if(/\/estado$/.test(campo)&&ESTADOS[t])return ESTADOS[t];if(t==='true')return 'Sim';if(t==='false')return 'Não';if(t==='null')return '';
 if(ISO_T.test(t))return brDataHora(t);if(ISO_D.test(t))return brData(t);
 if(/\/codigo$/.test(campo)&&/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(t)){const f=t.replace(/-/g,' ');return f.charAt(0).toUpperCase()+f.slice(1);}
 if(/\/(action|acao)$/.test(campo)&&ACOES[t])return ACOES[t];
 /* Identificação não é número: o lote "25E12" saía 25000000000000 e "24.10", 24,1. */
 if(/\/(\w*id|lote|codigo|registro|serie|versao|nome|produto|patrimonio|proposta|ret|quadra)$/i.test(campo))return t;
 /* Dose escrita no protocolo: "1.000" é mil, como a calculadora lê. */
 if(/\/tratamentos\/\d+\/(dose|volume)$/.test(campo)&&/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(t))return t;
 /* Número com ponto (0.25, 1779.555, 1.42e-14) sai com vírgula, como no resto do relatório. */
 if(/^-?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(t)&&/[.e]/i.test(t))return brNum(Number(t),4);return t;}
function legivel(st,value){return flatten(value).map(r=>[campoRotulo(st,r.campo),valorRotulo(r.campo,r.valor,st)]);}
function note(notes,t,r,v){const key=t+'R'+r;let x=(notes[key]||{})[v];if((x==null||x==='')&&r===1)x=(notes[t]||{})[v];return x==null?'':x;}
/* Mesma regra da grade e da estatística: marca da avaliação ou datas do
   protocolo de avaliação (avaliação gravada antes do protocolo não tem a marca). */
function naoPrevista(st,av,v,tratId){const cfg=((av&&av.varcfg)||{})[v]||{};
 if(cfg.naoAvaliar===true||(tratId&&A(cfg.naTratamentos).indexOf(tratId)>=0))return true;
 if(!av||av.protocoloIgnorar||!st||!st.avaliacaoProtocolo||!av.data)return false;
 const r=A(st.avaliacaoProtocolo.variaveis).find(x=>x&&x.nome===v);return !!(r&&Array.isArray(r.datas)&&r.datas.length&&r.datas.indexOf(av.data)<0);}
function gqLinhas(st){const G=typeof GqCore!=='undefined'?GqCore:(typeof root!=='undefined'&&root&&root.GqCore);
 const ins=A(st&&st.gq&&st.gq.inspecoes).filter(i=>i&&i.realizada&&!i.cancelada);
 return ins.map(i=>{const l=G&&G.linhasDeclaracao?(G.linhasDeclaracao({inspecoes:[i]})[0]||{}):{};
  return [txt(l.tipoRotulo||i.tipo)+(l.fase||i.escopo?' · '+txt(l.fase||i.escopo):''),brData(i.realizada.data),i.relatoDE?brData(i.relatoDE):'—',i.relatoGerencia?brData(i.relatoGerencia):'—'];});}
function avEmCegamento(st,av){
 if(!av)return false;
 if(av._emCegamento)return true;
 const A=typeof AvaliacaoCore!=='undefined'?AvaliacaoCore:(typeof root!=='undefined'&&root&&root.AvaliacaoCore);
 return !!(av.duplaLeitura&&A&&typeof A.emCegamento==='function'&&A.emCegamento(st,av));
}
function estudoSanitizadoCegamento(st){
 if(!st||!A(st.avaliacoes).some(av=>avEmCegamento(st,av)))return st;
 const out={...st,avaliacoes:A(st.avaliacoes).map(av=>avEmCegamento(st,av)?{...av,notas:{},bruto:{},avaliadores:{},_emCegamento:true}:av),audit:[],auditLog:[]};
 delete out.estatisticaFinal;
 return out;
}
function data(c){
 const s=c.projection,st=c.study,reps=Math.max(1,parseInt(st.numRepeticoes,10)||1),values=[],readers=[],raw=[],plots=[];
 s.tratamentos.forEach(t=>{for(let r=1;r<=reps;r++){const p=A(st.randomizado&&st.randomizacao&&st.randomizacao.ordem).find(p=>p.tratId===t.id&&Number(p.rep)===r);plots.push({tratamento:t.id,repeticao:r,parcela:p&&(p.parcela||p.campo)||'',chave:t.id+'R'+r});}});
 A(st.avaliacoes).forEach((av,ai)=>{
 const id=av.id||'av-'+ai,cego=avEmCegamento(st,av),vars=new Set(A(av.variaveis));
 if(!cego)[av.notas,...Object.values(av.avaliadores||{}).map(a=>a.notas)].forEach(ns=>Object.values(ns||{}).forEach(row=>Object.keys(row||{}).forEach(v=>vars.add(v))));
 plots.forEach(p=>vars.forEach(v=>{
 const cfg=(av.varcfg||{})[v]||{},type=(av.tipos||{})[v]||'pct',base={estudo:s.codigo,estudo_id:s.sid,quadra_id:s.qid,avaliacao_id:id,data:av.data||'',hora:av.hora||'',tratamento:p.tratamento,repeticao:p.repeticao,parcela:p.parcela,chave:p.chave,variavel:v,tipo:type,unidade:cfg.unidade||(type==='pct'?'%':''),sentido:cfg.sentido||'menor'};
 if(cego){values.push({...base,valor:null,valor_original:'',estado:'em_cegamento'});return;}
 /* Parcela perdida desde esta data: estado "perdida", sem valor. Uma nota
    antiga que ficou na célula não conta, como no mapa e na grade; o texto
    gravado segue em valor_original (2ª rodada do Antigravity, QA-16). */
 const perd=A(st.parcelasPerdidas).some(q=>q&&String(q.key)===p.chave&&!q.desfeitaEm&&(!q.desde||!av.data||String(q.desde)<=String(av.data))&&(!q.ate||!av.data||String(av.data)<String(q.ate)));
 /* Variável não prevista nesta data ou neste tratamento não é nota que falta
    (testadores 26/12, D3): sai "Não prevista", não "Ausente". */
 const naoPrev=naoPrevista(st,av,v,p.tratamento);
 function record(ns){const x=note(ns||{},p.tratamento,p.repeticao,v),n=number(x);return {...base,valor:perd?null:n,valor_original:txt(x),estado:perd?'perdida':txt(x).trim()===''?(naoPrev?'nao_prevista':'ausente'):n==null?'nao_numerico':'registrado'};}
 values.push(record(av.notas));Object.entries(av.avaliadores||{}).forEach(([k,a])=>readers.push({...record(a.notas),avaliador_id:k,avaliador_nome:a.nome||''}));
 }));
 if(!cego)Object.entries(av.bruto||{}).forEach(([key,vs])=>Object.entries(vs||{}).forEach(([v,cell])=>{
 const p=plots.find(p=>p.chave===key)||plots.find(p=>p.tratamento===key&&p.repeticao===1);
 flatten(cell).forEach(r=>raw.push({avaliacao_id:id,data:av.data||'',chave:key,tratamento:p?p.tratamento:'',repeticao:p?p.repeticao:'',parcela:p?p.parcela:'',variavel:v,...r}));
 }));
 });
 return {parcelas:plots,observacoes:values,avaliadores:readers,subamostras:raw};
}
function responsavel(st){const f=st.finalizacao||{};if(st.responsavel||f.nome)return st.responsavel||f.nome;
 const a=A(st.audit).find(e=>e&&e.user&&e.user!=='Não identificado');return a?a.user+' (primeiro registro no histórico)':'';}
function inicioReal(st){const ds=A(st.aplicacoes).map(a=>txt(a&&a.data)).filter(d=>ISO_D.test(d)).sort();return ds[0]||'';}
/* Estatística legível: o resultado do motor vinha despejado campo a campo
   ("Resultados › AV 1 › analise › tabela anova › 1 › F"), cerca de 8 mil
   linhas e centenas de páginas num estudo de 8 datas. Cada resultado que tem
   forma conhecida vira quadro; o que não tem continua no registro completo. O
   JSON inteiro segue no pacote para R. */
function pTxt(p){const n=typeof p==='number'?p:number(p);if(n==null)return '';return n<0.001?'<0,001':brNum(n,3);}
function estatLegivel(st,an,proj){
 const out=[],jobs=A(an&&an.jobs),res=(an&&an.results)||{},usados={};
 /* Quadrado latino (linha, coluna) e parcela subdividida (erro a, erro b; F1 e
    F2 com os nomes que o estudo deu aos dois fatores). */
 const fs=st&&st.desenho==='subdividida'?(st.fatoresSub||{}):null,nA=fs&&txt(fs.a)||'Parcela principal',nB=fs&&txt(fs.b)||'Subparcela';
 const fonte=f=>(fs?{F1:nA,F2:nB,'F1:F2':nA+' × '+nB,bloco:'Bloco','Erro a':'Erro a (bloco × '+nA+')','Erro b':'Erro b'}:{})[f]
   ||({F1:'Tratamento',bloco:'Bloco',linha:'Linha',coluna:'Coluna',Residual:'Resíduo'}[f]||f);
 const cvTxt=a=>a.cv_a_percent!=null&&a.cv_b_percent!=null?'a: '+brNum(a.cv_a_percent,2)+' · b: '+brNum(a.cv_b_percent,2):(a.cv_percent==null?'—':brNum(a.cv_percent,2));
 const comAnova=jobs.filter(j=>{const r=res[j.jobKey];return r&&r.ok&&r.analise&&A(r.analise.tabela_anova).length;});
 if(comAnova.length){
  comAnova.forEach(j=>usados[j.jobKey]=1);
  out.push({title:'Análise de variância',text:'Uma análise por avaliação, na escala indicada em Pressupostos. Motor '+txt(an.motor)+'.',headers:['Avaliação','Fonte','GL','SQ','QM','F','p'],
   rows:[].concat(...comAnova.map(j=>A(res[j.jobKey].analise.tabela_anova).map(l=>[jobRotulo(st,j),fonte(l.fonte),txt(l.gl),brNum(l.sq,4),brNum(l.qm,4),l.F==null?'':brNum(l.F,2),l.p==null?'':pTxt(l.p)])))});
  out.push({title:'Pressupostos e transformação',headers:['Avaliação','Análise','Transformação','CV (%)','Normalidade dos resíduos','Homogeneidade'],
   rows:comAnova.map(j=>{const a=res[j.jobKey].analise,nm=a.normalidade||{},h=a.homogeneidade||{};
    return [jobRotulo(st,j),txt(a.tipo_analise),txt(a.transformacao)||'Nenhuma',cvTxt(a),
     nm.teste?nm.teste+' '+pSinal(nm.p):'—',h.teste?h.teste+' '+pSinal(h.p):'—'];})});
  /* Prévia: médias sim, letras não (nada foi aplicado ainda). */
  const previas=A(an&&an.previas).map(String);
  const ehPrevia=j=>{const k=txt(j&&j.jobKey),i=k.indexOf('|');const id=txt((j&&j.avId)||(i>=0?k.slice(0,i):''));return !!id&&previas.indexOf(id)>=0;};
  /* Dado desbalanceado (parcela perdida) guarda o Tukey em "ajustadas"; a via
     não paramétrica guarda o Dunn com medianas. Antes o relatório lia só
     tukey/snk/scott_knott e a avaliação sumia da tabela sem aviso. */
  let usaAjustada=false,usaLida=false;const linhas=[];comAnova.forEach(j=>{const cm=res[j.jobKey].comparacao_medias||{},tk=cm.tukey||cm.ajustadas||{},sk=cm.scott_knott||{},sn=cm.snk||{},dn=cm.dunn||{},pv=ehPrevia(j);
   const base=tk.medias_exibicao?tk:(sn.medias_exibicao?sn:(sk.medias_exibicao?sk:null));
   if(!base&&dn.medianas){const ids=A(dn.ordem).length?A(dn.ordem):Object.keys(dn.medianas);
    ids.forEach(t=>linhas.push([jobRotulo(st,j)+(pv?' (prévia)':''),t,brNum(dn.medianas[t],2)+' (mediana)',pv?'':(txt((dn.letras||{})[t])?txt((dn.letras||{})[t])+' (Dunn)':''),'','']));return;}
   const b2=base||{},ids=A(b2.ordem).length?A(b2.ordem):Object.keys(b2.medias_exibicao||{});
   /* Média ajustada (parcela perdida) dita como tal: a mesma média saía 44,65
      aqui e 46 em outra tabela, sem explicação (testadores 26/12, D4). */
   /* Com transformação, a média mostrada é a das parcelas lidas: não leva o rótulo. */
   const aj0=base===tk&&!cm.tukey&&!!cm.ajustadas,tr=!!txt((res[j.jobKey].analise||{}).transformacao),aj=aj0&&!tr;if(aj)usaAjustada=true;if(aj0&&tr)usaLida=true;
   /* "(ajustada)" só onde a média ajustada difere da média das parcelas lidas:
      com uma parcela perdida no DBC, os tratamentos completos têm as duas
      iguais (rodada de confirmação 6.4.8, N5). */
   const _k=txt(j&&j.jobKey),_ix=_k.indexOf('|'),_avj=_ix>=0?_k.slice(0,_ix):'',_vj=(j&&j.variavel)||(_ix>=0?_k.slice(_ix+1):'');
   const _lida=t=>{const r=A(proj&&proj.resultados).find(x=>x&&x.tratamento===t&&String(x.avaliacao)===_avj&&String(x.variavel)===String(_vj));return r&&Number.isFinite(+r.media)?+r.media:null;};
   const _ajT=t=>{if(!aj)return false;const l=_lida(t),m=+(b2.medias_exibicao||{})[t];return l==null||!Number.isFinite(m)||Math.abs(l-m)>=0.005;};
   ids.forEach(t=>linhas.push([jobRotulo(st,j)+(pv?' (prévia)':''),t,brNum((b2.medias_exibicao||{})[t],2)+(_ajT(t)?' (ajustada)':''),pv?'':txt((tk.letras||{})[t]),pv?'':txt((sn.letras||{})[t]),pv?'':txt((sk.letras||{})[t])]));});
  /* Tukey é o padrão; as colunas de SNK e Scott-Knott só entram quando algum
     resultado as tem (escolhidos no cadastro do estudo, ou estudo calculado
     antes da 4.7.2, que trazia o Scott-Knott sempre). */
  /* Parcela perdida: até o motor agracta-32 as médias ajustadas saíam por t com Holm, não
     por Tukey. A coluna diz o método que de fato deu as letras. */
  const comHolm=comAnova.some(j=>{const cm=res[j.jobKey].comparacao_medias||{};return !cm.tukey&&cm.ajustadas&&/holm/i.test(txt(cm.ajustadas.metodo));});
  const comSN=linhas.some(l=>l[4]!==''), comSK=linhas.some(l=>l[5]!=='');
  const cols=[0,1,2,3].concat(comSN?[4]:[],comSK?[5]:[]);
  const comCov=comAnova.some(j=>{const a=res[j.jobKey].analise||{};return a.covariavel&&!a.transformacao;});
  const notaSub=comAnova.map(j=>((res[j.jobKey].comparacao_medias||{}).subdividida||{}).nota).find(Boolean);
  if(linhas.length)out.push({title:'Médias e agrupamentos',text:(comCov?'Médias ajustadas pela covariável (ANCOVA), no valor médio dela. ':'Médias na escala original. ')+(usaAjustada?'Com parcela perdida, "ajustada" é a média de mínimos quadrados da ANOVA sem a parcela; a média das parcelas lidas está em "Resultados por tratamento e data". ':'')+(usaLida?'Com parcela perdida e transformação, a média mostrada é a das parcelas lidas e as letras comparam as médias ajustadas. ':'')+'Letras iguais na mesma avaliação não diferem (α = 0,05); o teste roda na escala da análise.'+(comHolm?' Avaliação com parcela perdida: letras por contrastes t das médias ajustadas, com correção de Holm.':'')+(notaSub?' Parcelas subdivididas: '+notaSub:''),headers:['Avaliação','Tratamento','Média',comHolm?'Tukey / Holm':'Tukey'].concat(comSN?['SNK']:[],comSK?['Scott-Knott']:[]),rows:linhas.map(l=>cols.map(i=>l[i]))});
 }
 const probit=jobs.filter(j=>{const r=res[j.jobKey];return r&&r.ok&&r.analise&&A(r.analise.doses_letais).length;});
 if(probit.length){probit.forEach(j=>usados[j.jobKey]=1);
  out.push({title:'Dose-resposta (probit)',text:'Doses letais com intervalo de 95%. Heterogeneidade alarga o intervalo.',headers:['Avaliação','Dose letal','Estimativa','IC 95%','Inclinação ± EP','χ² por repetição (p)'],
   rows:[].concat(...probit.map(j=>{const a=res[j.jobKey].analise,u=a.unidade?' '+a.unidade:'';
    return A(a.doses_letais).filter(d=>d.p===0.5||d.p===0.9).map(d=>[jobRotulo(st,j),'CL'+Math.round(d.p*100),brNum(d.dose,2)+u,
     d.ic_inf==null?'—':brNum(d.ic_inf,2)+' – '+brNum(d.ic_sup,2)+u,brNum(a.slope,2)+' ± '+brNum(a.slope_se,2),brNum(a.qui_quadrado,2)+' ('+pTxt(a.p_qui_quadrado)+')']);}))});}
 /* Variável toda igual não tem análise: uma linha diz por quê, em vez de ~45
    linhas técnicas do motor (testadores 26/12, D7). */
 const semVar=[];const resto={};jobs.forEach(j=>{const r=res[j.jobKey];if(usados[j.jobKey]||!r)return;
  if(r.ok===false&&/Sem varia[çc][ãa]o residual/i.test(txt(r.erro))){semVar.push([jobRotulo(st,j),txt(r.erro)]);return;}resto[j.jobKey]=r;});
 if(semVar.length)out.push({title:'Variáveis sem variação',text:'Parcelas todas iguais, ou sem diferença depois de descontar tratamento e bloco: não há variação para o teste F nem para as letras.',headers:['Análise','Motivo'],rows:semVar});
 const lista=x=>Array.isArray(x)?(x.length?x:'Nenhuma'):x;
 const meta={versao:an&&an.versao,geradoEm:an&&an.geradoEm,motor:an&&an.motor,assinaturaAnalise:an&&an.assinatura,pendencias:lista(an&&an.pendencias),indisponiveis:lista(an&&an.indisponiveis)};
 out.push({title:'Demais resultados estatísticos',text:'Registro completo do que não tem quadro próprio acima.',headers:['Campo','Registro'],rows:semVazios(legivel(st,Object.keys(resto).length?{...meta,results:resto}:meta))});
 return out;
}
/* O anexo repetia o histórico inteiro (já está em "Histórico e finalização")
   e as notas das parcelas (já em "Dados individuais das parcelas"): num estudo
   de 8 avaliações eram mais de 3 mil linhas iguais. Só os repetidos saem. */
/* Rodada 5.9.9 (N5): o anexo repetia todo o contexto (já na seção própria) e
   o contexto trazia o mapa de solos campo a campo (iso, ts, escalaN, camada,
   unidades) e cada vértice da quadra: quase 200 mil caracteres num estudo de
   12 parcelas. Fica o que a pessoa lê; o integral segue no pacote para R. */
function semVazios(rows){return rows.filter(r=>txt(r[1]).trim()!==''&&r[1]!=='{}');}
function contextoEnxuto(ctx){if(!ctx||typeof ctx!=='object')return ctx;const o={...ctx};
 if(o.local&&typeof o.local==='object'){o.local={...o.local};delete o.local.id;}
 if(o.quadra&&typeof o.quadra==='object'){o.quadra={...o.quadra};delete o.quadra.id;
  const so=o.quadra.solo;if(so&&typeof so==='object'&&so.cartografico&&typeof so.cartografico==='object'){const k=so.cartografico;
   o.quadra={...o.quadra,solo:{...so,cartografico:{classe:k.classe,ordem:k.Ordem||k.ordem,fonte:k.titulo||k.fonte,escala:k.escala}}};}}
 if(Array.isArray(o.geometria))o.geometria=o.geometria.length+' vértices registrados (coordenadas no pacote para R)';
 return o;}
function semRepetidos(st){const o={...st};delete o.audit;delete o.auditLog;delete o.finalizacao;
 if(Array.isArray(st.aplicacoes))o.aplicacoes=st.aplicacoes.map(a=>{if(!a||!a.memoriaCalculo||typeof a!=='object')return a;const m={...a.memoriaCalculo};delete m.tratamentos;return {...a,memoriaCalculo:m};});
 if(Array.isArray(st.avaliacoes))o.avaliacoes=st.avaliacoes.map(a=>{if(!a||typeof a!=='object')return a;const x={...a};delete x.notas;return x;});return o;}
/* Memória de cálculo da aplicação em quadro: era ~370 linhas soltas por
   aplicação no anexo ("Aplicações › 1 › Memória de cálculo › Tratamentos ›
   2 › Componentes › 1 › Por frasco"). */
const METODO={co2:'Costal CO₂',drone:'Drone',trator:'Trator',tractor:'Trator',atomizer:'Atomizador costal motorizado',lab:'Torre de Potter',costal:'Costal',manual:'Manual'};
function preparoLab(st){const out=[];A(st.aplicacoes).forEach((a,i)=>{const m=a&&a.memoriaCalculo;if(!m||m.contexto!=='laboratorio')return;
 A(m.tratamentos).forEach(t=>{if(!t)return;const ul=Number(t.produtoUl),ml=Number(t.produtoMl);
  const prod=t.testemunha?'—':Number.isFinite(ul)&&ul<1000?brNum(ul,2)+' µL':Number.isFinite(ml)?brNum(ml,3)+' mL':'—';
  out.push(['APL '+(i+1),txt(t.id),t.testemunha?'—':txt(t.dose)+(t.doseModo?' '+txt(t.doseModo):''),prod,t.solventeMl==null?'—':brNum(t.solventeMl,2),t.volumePoteMl==null?'—':brNum(t.volumePoteMl,1),
   t.sugestaoMae&&t.sugestaoMae.msg?txt(t.sugestaoMae.msg):'',t.testemunha?'Testemunha':t.liberado?'Liberado':'Não liberado']);});});return out;}
function preparoLinhas(st){const out=[];A(st.aplicacoes).forEach((a,i)=>{const m=a&&a.memoriaCalculo;if(!m||m.contexto==='laboratorio')return;
 A(m.tratamentos).forEach(t=>{if(!t)return;const un=c=>txt(c.unidadeMassa||'mL');
  const prod=A(t.componentes).map(c=>txt(c.nome)+' '+brNum(c.perFrasco,2)+' '+un(c)).join(' + ');
  const sit=t.testemunha&&t.semPreparo?'Sem aplicação':t.erro?txt(t.erro):t.liberado?'Liberado':t.semPreparo?'Sem preparo':'Não liberado';
  out.push(['APL '+(i+1),txt(t.id),METODO[t.metodo]||txt(t.metodo),t.volumeCaldaLHa==null?'—':brNum(t.volumeCaldaLHa,1),prod||'—',
   t.veiculo&&t.veiculo.perFrasco!=null?brNum(t.veiculo.perFrasco,1):'—',t.caldaTotalMl==null?'—':brNum(t.caldaTotalMl,1),sit]);});});return out;}
/* Rodada 5.9.9 (F1): temperatura, UR ou vento digitados são a medição da
   aplicação; o clima do ▶ Iniciar ou do carimbo (estação, modelo) vem depois,
   identificado como referência. Mesma regra do dossiê e da planilha. */
function climaFonteTxt(f){f=txt(f);if(/esta/i.test(f))return 'estação';if(/openmeteo|modelo/i.test(f))return 'modelo meteorológico';if(f==='manual')return 'medição manual';return f;}
function climaValTxt(c){const v=[];if(number(c.temp)!=null)v.push(brNum(number(c.temp),1)+' °C');if(number(c.umidade)!=null)v.push(brNum(number(c.umidade),0)+'% UR');if(number(c.vento)!=null)v.push('vento '+brNum(number(c.vento),1)+' km/h'+(c.ventoDir?' '+txt(c.ventoDir):''));else if(c.ventoDir)v.push('vento '+txt(c.ventoDir));return v.join(' · ');}
function climaAplTxt(a){if(!a)return '';const co=a.condicoes||null,ci=a.inicio&&a.inicio.clima,cc=a.carimbo&&a.carimbo.clima;
 const tem=c=>!!c&&(number(c.temp)!=null||number(c.umidade)!=null||number(c.vento)!=null);
 const auto=tem(ci)&&!ci.clima_falhou?ci:(tem(cc)?cc:null);
 const manual=!!co&&['temp','umidade','vento'].some(k=>co[k]!=null&&co[k]!==''&&(!co.fonte||!co.fonte[k]||co.fonte[k]==='manual'));
 if(manual){const r=auto?' (referência automática, '+climaFonteTxt(auto.fonte)+': '+climaValTxt(auto)+')':'';return climaValTxt(co)+' · medição manual'+r;}
 if(auto)return climaValTxt(auto)+' · '+climaFonteTxt(auto.fonte);
 if(tem(co))return climaValTxt(co)+' · '+climaFonteTxt((co.fonte&&(co.fonte.temp||co.fonte.umidade||co.fonte.vento))||'');
 return 'Não registradas';}
/* A triagem forense é conferência interna (Victor, 27/12): fica no dossiê do
   app e não vai no relatório nem no pacote para R. Nada muda no estudo: só a
   cópia que sai. O fechamento antigo guarda a triagem junto da estatística. */
const FORENSE=/^(?:__forense__|Triagem ao longo do tempo)/;
function ehForense(v){return typeof v==='string'?FORENSE.test(v):!!v&&typeof v==='object'&&(v.modo==='forense'||FORENSE.test(txt(v.jobKey))||!!v.veredito&&Array.isArray(v.achados));}
function tiraForense(v){if(Array.isArray(v))return v.filter(x=>!ehForense(x)).map(tiraForense);
 if(!v||typeof v!=='object')return v;const o={};Object.keys(v).forEach(k=>{if(!FORENSE.test(k)&&!ehForense(v[k]))o[k]=tiraForense(v[k]);});return o;}
function semForense(c){const o={...c,study:tiraForense(c.study),analysis:c.analysis?tiraForense(c.analysis):c.analysis};delete o.forensics;return o;}
/* Ordem das avaliações no relatório: pela data (e hora), não pela ordem em
   que foram criadas (rodada de confirmação 6.4.8, N4). */
function ordemAv(st){const L=A(st&&st.avaliacoes).map((a,i)=>({id:a&&a.id||'av-'+i,k:String((a&&a.data)||'9999')+' '+String((a&&(a.hora||a.horaLeitura))||''),i}));
 L.sort((x,y)=>x.k<y.k?-1:x.k>y.k?1:x.i-y.i);const m={};L.forEach((x,n)=>{m[x.id]=n;});return m;}
function porAv(st,lista,campo){const m=ordemAv(st);return A(lista).map((r,i)=>[r,i]).sort((x,y)=>{const a=m[x[0]&&x[0][campo]],b=m[y[0]&&y[0][campo]];return (a==null?1e9:a)-(b==null?1e9:b)||x[1]-y[1];}).map(x=>x[0]);}
function sections(c,d){c=semForense(c);const s=c.projection,st=c.study,stLimpo=estudoSanitizadoCegamento(st);
 /* Laboratório não tem cultura nem quadra de campo: diz a área e o lab. */
 const lab=s.ambiente==='laboratorio';
 const missing=[['Objetivo',objetivoEstudo(st)],lab?['Tipo de ensaio',s.labTipo]:['Cultura',s.cultura],['Alvo',s.alvo],['Início',brData(inicioReal(st)||s.inicio)],['Delineamento',s.desenho&&s.desenho!=='Não informado'?s.desenho:''],['Responsável',responsavel(stLimpo)]];
 const sections=[{title:'Identificação e escopo',text:'Relatório dos registros disponíveis do estudo. Campos não registrados e análises pendentes permanecem explícitos. A interpretação e a aprovação científica cabem ao responsável.',headers:['Campo','Registro'],rows:[['Estudo',s.codigo],['Local',s.local],[lab?'Laboratório':'Quadra',s.quadra],['Situação',s.finalizado?'Finalizado':'Em execução'],['Gerado em',brDataHora(c.generated)],...missing.map(([k,v])=>[k,v||'Não registrado'])]},
 {title:'Tratamentos e protocolo',headers:['Tratamento','Produto','Dose','Método'],rows:s.tratamentos.map(t=>[t.id,t.testemunha?(/testemunha/i.test(txt(t.produto))||!txt(t.produto)?(t.produto||'Testemunha'):t.produto+' (testemunha)'):t.produto,t.testemunha&&/^0([.,]0+)?(\s*[^\d\s][^\d]*)?$/.test(txt(t.dose).trim())?'—':t.dose,METODO[t.metodo]||t.metodo])},
 {title:lab?'Unidades e repetições':'Parcelas e repetições',text:lab?'Célula vazia significa que a unidade não foi identificada no registro.':'A identificação de campo é a randomização registrada. Célula vazia significa que a parcela não foi identificada no registro.',headers:['Tratamento','Repetição',lab?'Unidade':'Parcela','Chave'],rows:d.parcelas.map(p=>[p.tratamento,p.repeticao,p.parcela,p.chave])},
 {title:'Aplicações e condução',text:'Condições no início da aplicação. A medição digitada vale sobre o registro automático, que aparece só como referência. Preparo, calibração e execução completos estão no anexo.',headers:['Aplicação','Data','Hora','Responsável','Condições'],rows:A(st.aplicacoes).map((a,i)=>['APL '+(i+1),brData(a.data),a.hora||a.inicio&&a.inicio.hora||'',a.nome||a.responsavel||a.condicoes&&a.condicoes.aplicador||a.carimbo&&a.carimbo.user||'Não registrado',climaAplTxt(a)])},
 ...(preparoLab(st).length?[{title:'Preparo das soluções',text:'Memória de cálculo registrada no tratamento: quantidade de produto por pote.',headers:['Aplicação','Tratamento','Concentração','Produto','Solvente (mL)','Volume (mL)','Solução-mãe','Situação'],rows:preparoLab(st)}]:[]),
 ...(preparoLinhas(st).length?[{title:'Preparo da calda',text:'Memória de cálculo registrada em cada aplicação: quantidades por frasco de preparo.',headers:['Aplicação','Tratamento','Método','Calda (L/ha)','Produto por frasco','Água (mL)','Calda total (mL)','Situação'],rows:preparoLinhas(st)}]:[]),
 {title:'Avaliações',text:'Preenchimento operacional no instante da exportação. Uma nota parcial não conclui a avaliação; finalizar o estudo preserva as lacunas registradas.',headers:['Avaliação','Data','Variáveis','Preenchimento','Valores completos','Observações'],rows:(o=>A(st.avaliacoes).map((a,i)=>[a,i]).sort((x,y)=>o[x[0]&&x[0].id||'av-'+x[1]]-o[y[0]&&y[0].id||'av-'+y[1]]))(ordemAv(st)).map(([a,i])=>{
   const id=a.id||'av-'+i,p=(A(s.avaliacoes).find(x=>x.id===id)||{}).progresso;
   const _prev=A(a.variaveis).filter(v=>!naoPrevista(st,a,v));
   return [avRotulo(st,a.id||''),brData(a.data),(_prev.length?_prev:A(a.variaveis)).join(', '),p?(p.complete?'Completa':p.started?'Parcial':'Pendente'):'Não conferido',p?(p.total?p.filled+' de '+p.total:'Sem grade definida'):'Não conferido',a.obs||''];
 })},
 /* Desvios, emendas e GQ no corpo do relatório: saíam só no anexo, com chave
    crua (testadores 26/12, E7). */
 ...(A(st.desvios).length?[{title:'Desvios do protocolo',text:'Registrados durante a execução. O protocolo continua valendo.',headers:['Data do fato','O que saiu do protocolo','Impacto','Ação','Registrado'],
   rows:A(st.desvios).map(d=>[d.data?brData(d.data):'Não informada',txt(d.descricao),txt(d.impacto)||'Não avaliado',txt(d.acao)||'—',(d.registradoEm?brDataHora(d.registradoEm):'')+(d.nome||d.por?' · '+txt(d.nome||d.por):'')])}]:[]),
 ...(A(st.emendas).length?[{title:'Emendas ao protocolo',text:'Mudanças no protocolo depois da aprovação.',headers:['Emenda','Versão','Motivo','Mudanças','Quando'],
   rows:A(st.emendas).map(m=>['Emenda '+txt(m.n),'v'+txt(m.versaoDe)+' → v'+txt(m.versaoPara),txt(m.motivo),A(m.mudancas).map(x=>x&&typeof x==='object'?(txt(x.rotulo||x.campo)+(x.de!=null||x.para!=null?': '+txt(x.de)+' → '+txt(x.para):'')):txt(x)).join('; ')||'—',(m.em?brDataHora(m.em):'')+(m.nome||m.por?' · '+txt(m.nome||m.por):'')])}]:[]),
 ...(gqLinhas(st).length?[{title:'Inspeções da Garantia da Qualidade',text:'Inspeções realizadas e datas de relato.',headers:['Inspeção','Data','Relatado ao Diretor de Estudo','Relatado à gerência'],rows:gqLinhas(st)}]:[]),
 {title:'Resultados por tratamento e data',text:'Médias descritivas dos valores disponíveis. Uma repetição é mantida. Controle por Abbott somente quando disponível no Agracta. Em medida (altura, produtividade, peso) não há controle: a coluna traz a diferença sobre a testemunha, (tratado − testemunha) ÷ testemunha, com sinal. Ausência não equivale a zero; ranking descritivo não comprova diferença estatística.',headers:['Avaliação e variável','Tratamento','n','Média','DP','Controle % / diferença sobre a testemunha'],rows:porAv(st,s.resultados,'avaliacao').map(r=>[[avRotulo(st,r.avaliacao),r.eficacia==='previa'?'Prévia':(r.momento&&avRotulo(st,r.avaliacao).indexOf(' · '+txt(r.momento)+' ')>=0?'':r.momento),varRotulo(r.variavel,r.unidade)].filter(Boolean).join(' · '),r.tratamento,r.n,brNum(r.media),brNum(r.dp),r.controle==null?'':r.eficacia==='ganho'?(r.controle>0?'+':'')+brNum(r.controle,1)+'% sobre a testemunha':brNum(r.controle,1)+'%'])},
 ...A(c.bioensaio&&c.bioensaio.secoes).map(b=>({title:txt(b.title),text:txt(b.text),headers:A(b.headers),rows:A(b.rows)})),
 {title:'Situação das análises estatísticas',text:'Resultados preservados na finalização ou disponíveis no momento da exportação. Não há cálculo novo nesta exportação.',headers:['Análise','Situação'],rows:A(c.analysis&&c.analysis.jobs).map(j=>{const r=(c.analysis.results||{})[j.jobKey];return [jobRotulo(st,j),!r?'Pendente':r.ok?'Calculado':r.erro||'Erro'];})},
  {title:'Dados individuais das parcelas',text:'Valores registrados antes de transformações estatísticas. O pacote para R inclui também avaliadores e subamostras separados.',headers:['Avaliação e variável','Tratamento','Rep.','Parcela','Valor','Estado'],rows:d.observacoes.map(r=>[avRotulo(st,r.avaliacao_id)+' · '+r.variavel,r.tratamento,r.repeticao,r.parcela,r.estado==='perdida'||r.estado==='em_cegamento'?'—':r.valor==null?r.valor_original:brNum(r.valor,4),{registrado:'Registrado',ausente:'Ausente',nao_numerico:'Não numérico',perdida:'Parcela perdida',nao_prevista:'Não prevista',em_cegamento:'Leitura dupla em andamento'}[r.estado]||r.estado])}];
  if(c.analysis&&stLimpo===st){const i=sections.findIndex(x=>x.title==='Dados individuais das parcelas');sections.splice(i<0?sections.length:i,0,...estatLegivel(st,c.analysis,c.projection));}
  for(const [title,value] of [['Protocolo registrado',stLimpo.protocolo],['Contexto, ambiente e custos',contextoEnxuto(c.context)],['Estatística do fechamento',stLimpo.estatisticaFinal],['Histórico e finalização',{audit:stLimpo.audit,auditLog:stLimpo.auditLog,finalizacao:stLimpo.finalizacao}]])sections.push({title,headers:['Campo','Registro'],rows:value?semVazios(legivel(stLimpo,value)):[],text:!value?'Não registrado ou indisponível.':title==='Estatística do fechamento'&&c.analysis?'Cálculo imediato, na escala original, guardado ao finalizar. A análise completa está em "Médias e agrupamentos" e escolhe a escala pelos dados: as letras podem diferir.':''});
  sections.push({title:'Anexo completo dos registros do estudo',text:'Todos os campos exportáveis do estudo estão discriminados abaixo; o contexto vinculado está na sua seção. Identidades cegadas permanecem protegidas. Dados de outros estudos e credenciais não integram o relatório. O registro integral, sem cortes, vai no pacote para R.',headers:['Campo','Registro'],rows:semVazios(legivel(stLimpo,{study:semRepetidos(stLimpo)}))});
  return sections;
 }
 /* Texto que começa com = + - ou @ vira fórmula no Excel: vai com apóstrofo. Número segue número. */
 function csv(rows,headers){headers=headers||Object.keys(rows[0]||{});const cell=v=>{let x=txt(v);if((/^[\t\r\n ]*[=+@-]|^[\t\r]/.test(x))&&!/^[+-]?\d*[.,]?\d+(?:e[+-]?\d+)?$/i.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';};return headers.map(cell).join(',')+'\r\n'+rows.map(r=>headers.map(k=>cell(r[k])).join(',')).join('\r\n')+'\r\n';}
 const rScript=`# Agracta: execute este script dentro da pasta extraída.
# CSV UTF-8, separador vírgula, ponto decimal. IDs sempre como texto.
base <- getwd()
ler <- function(nome) read.csv(file.path(base, nome), colClasses="character", check.names=FALSE, na.strings=NULL, fileEncoding="UTF-8", stringsAsFactors=FALSE)
observacoes <- ler("observacoes.csv")
tratamentos <- ler("tratamentos.csv")
parcelas <- ler("parcelas.csv")
resultados <- ler("resultados.csv")
avaliadores <- ler("avaliadores.csv")
subamostras <- ler("subamostras.csv")
metadados <- ler("metadados.csv")
# valor_original preserva o registro. Ausência e não numérico estão em estado.
observacoes$valor <- suppressWarnings(as.numeric(observacoes$valor))
observacoes$data <- as.Date(observacoes$data, format="%Y-%m-%d")
observacoes$tratamento <- factor(observacoes$tratamento, levels=tratamentos$id)
observacoes$repeticao <- factor(observacoes$repeticao)
print(table(observacoes$estado, useNA="ifany"))
# Escolha uma avaliação e variável antes de analisar. Não trate datas, leituras
# de avaliadores ou subamostras como repetições independentes.
# O delineamento e os pressupostos devem orientar o modelo; não há ANOVA automática.
`;
 function rFiles(c,d){c=semForense(c);const stLimpo=estudoSanitizadoCegamento(c.study),cLimpo=stLimpo===c.study?c:{...c,study:stLimpo,analysis:null,bioensaio:null};const headers={observacoes:['estudo','estudo_id','quadra_id','avaliacao_id','data','hora','tratamento','repeticao','parcela','chave','variavel','tipo','unidade','sentido','valor','valor_original','estado'],avaliadores:['avaliacao_id','data','tratamento','repeticao','parcela','variavel','tipo','unidade','valor','valor_original','estado','avaliador_id','avaliador_nome'],subamostras:['avaliacao_id','data','chave','tratamento','repeticao','parcela','variavel','campo','valor'],parcelas:['tratamento','repeticao','parcela','chave'],tratamentos:['id','produto','dose','metodo','testemunha'],resultados:['avaliacao','data','hora','tratamento','variavel','tipo','unidade','sentido','n','media','dp','controle']};
  headers.metadados=['campo','valor'];
  const tables={...d,metadados:flatten({study:cLimpo.study,context:cLimpo.context,analysis:cLimpo.analysis}),tratamentos:cLimpo.projection.tratamentos,resultados:cLimpo.projection.resultados};return [...Object.keys(headers).map(k=>({nome:k+'.csv',text:csv(tables[k],headers[k])})),{nome:'registros_completos.json',text:JSON.stringify(cLimpo.bioensaio?{...cLimpo,bioensaio:{...cLimpo.bioensaio,figuras:A(cLimpo.bioensaio.figuras).map(f=>({legenda:f.legenda}))}}:cLimpo,null,2)},{nome:'importar.R',text:rScript},{nome:'LEIA-ME.md',text:'# Exportação Agracta para R\n\nExtraia o ZIP, abra um projeto R nessa pasta e execute source("importar.R"). Não requer pacotes adicionais.\n\nobservacoes.csv: uma linha por parcela, avaliação e variável, incluindo ausências. valor tem ponto decimal; valor_original preserva a escrita. estado distingue registrado, ausente, nao_numerico e perdida (parcela perdida a partir da data declarada; valor fica vazio e valor_original guarda o que estava escrito). IDs são texto.\n\navaliadores.csv mantém leituras independentes separadas. subamostras.csv contém o dado bruto em caminhos JSON Pointer (campo e índice dentro da célula; sub começa no índice 0); ~1 representa / e ~0 representa ~. Não são novas repetições.\n\nparcelas.csv conserva a ordem registrada; parcela vazia significa não identificada. resultados.csv contém médias descritivas, não observações independentes. metadados.csv discrimina os campos registrados. Registros não tabulados, notas legadas e metadados estão integralmente em registros_completos.json.\n\nNão aplicar ANOVA sem escolher avaliação, variável e modelo adequado ao delineamento. Fotos permanecem fora deste pacote.\n'}];}
function markdown(c,ss,images=[]){const m=v=>txt(v).replace(/\\/g,'\\\\').replace(/([|*_`<>\[\]])/g,'\\$1').replace(/[\r\n]+/g,' ');return '# Relatório do estudo '+m(c.projection.codigo)+'\n\n'+ss.map(s=>'## '+s.title+'\n\n'+(s.text?s.text+'\n\n':'')+(s.rows.length?'| '+s.headers.map(m).join(' | ')+' |\n| '+s.headers.map(()=>'---').join(' | ')+' |\n'+s.rows.map(r=>'| '+r.map(m).join(' | ')+' |').join('\n'):'Sem registros disponíveis.')+'\n').join('\n')+'\n## Figuras e fotos\n\n'+images.map((im,i)=>'!['+m(im.caption)+'](imagens/figura-'+(i+1)+'.jpg)\n\n'+m(im.caption)).join('\n\n');}
/* Prévia e PDF: a avaliação vira uma linha de grupo em vez de se repetir em cada
   linha, e coluna só de números alinha à direita. Word, Markdown e o pacote para
   R não passam por aqui. */
const NUM_CEL=/^(?:[<>≤≥]\s?)?[+−-]?\d[\d.]*(?:,\d+)?\s?%?$/;
function html(ss){return ss.map(s=>{
 const cab=s.headers,chaves=[...new Set(s.rows.map(r=>r[0]))],grupo=cab.length>3&&/^Avaliação/.test(cab[0])&&chaves.length<s.rows.length,de=grupo?1:0;
 const rows=grupo?chaves.flatMap(k=>s.rows.filter(r=>r[0]===k)):s.rows;
 const vaz=v=>v==null||v===''||v==='—',num=cab.map((h,c)=>!/^Rep/.test(h)&&rows.some(r=>!vaz(r[c]))&&rows.every(r=>vaz(r[c])||NUM_CEL.test(txt(r[c]).trim()))),k=c=>num[c]?' class="num"':'';
 return '<section><h2>'+esc(s.title)+'</h2>'+(s.text?'<p>'+esc(s.text)+'</p>':'')+(rows.length?'<table'+(cab.length===2?' class="pares"':'')+'><thead><tr>'+cab.slice(de).map((h,c)=>'<th'+k(c+de)+'>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>(grupo&&(!i||r[0]!==rows[i-1][0])?'<tr class="grupo"><th colspan="'+(cab.length-1)+'">'+esc(r[0]==null?'—':r[0])+'</th></tr>':'')+'<tr>'+r.slice(de).map((v,c)=>'<td'+k(c+de)+'>'+esc(v==null?'—':v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Sem registros disponíveis.</p>')+'</section>';}).join('');}
const api={semForense,brData,brDataHora,brNum,varRotulo,campoRotulo,valorRotulo,avRotulo,avTitulo,objetivoEstudo,data,sections,flatten,number,csv,rFiles,markdown,html,esc};if(typeof module==='object'&&module.exports)module.exports=api;else root.RelatorioCore=api;
})(typeof window==='object'?window:this);
