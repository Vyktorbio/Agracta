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
function brDataHora(v){const t=txt(v);if(!ISO_T.test(t))return brData(t);const d=new Date(t);if(isNaN(d))return t;const z=n=>String(n).padStart(2,'0');return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()+' '+z(d.getHours())+':'+z(d.getMinutes());}
function brNum(v,casas){if(v==null||v==='')return '';const n=typeof v==='number'?v:number(v);if(n==null)return txt(v);const k=casas==null?2:casas,f=Math.pow(10,k);let r=Math.round(n*f)/f;if(Object.is(r,-0))r=0;return r.toFixed(k).replace(/\.?0+$/,'').replace('.',',');}
/* "Plantas com dano (%)" + "%" não vira "(%) (%)"; sem unidade não vira "()". */
function varRotulo(v,u){v=txt(v);u=txt(u).trim();if(!u)return v;const low=v.toLowerCase();return low.indexOf('('+u.toLowerCase()+')')>=0||low.endsWith(' '+u.toLowerCase())?v:v+' ('+u+')';}
function avOrdem(st){return A(st&&st.avaliacoes).map((a,i)=>({a,i})).sort((x,y)=>txt(x.a.data).localeCompare(txt(y.a.data))||x.i-y.i).map(o=>o.a);}
function avRotulo(st,id){const xs=avOrdem(st),n=xs.findIndex(a=>(a.id||'')===id);if(n<0)return txt(id);const d=txt(xs[n].data);return 'AV '+(n+1)+(d?' ('+brData(d)+')':'');}
function aplRotulo(st,id){const n=A(st&&st.aplicacoes).findIndex(a=>a&&a.id===id);return n<0?txt(id):'APL '+(n+1);}
function jobRotulo(st,j){const k=txt(j&&j.jobKey),i=k.indexOf('|'),av=i>=0?k.slice(0,i):'',v=(j&&j.variavel)||(i>=0?k.slice(i+1):k);
 if(j&&j.modo==='forense'||av==='__forense__')return 'Triagem forense ao longo do tempo · '+v;
 if(j&&j.modo==='tempo'||av==='__tempo__')return 'Mortalidade no tempo · '+v;
 const id=(j&&j.avId)||av,dt=txt(j&&j.date)||((/^auto_(\d{4}-\d{2}-\d{2})/.exec(id)||[])[1]||'');const xs=avOrdem(st);const a=xs.find(x=>(x.id||'')===id)||(dt?xs.find(x=>txt(x.data)===dt):null);
 return (a?avRotulo(st,a.id||''):(dt?brData(dt):'Avaliação'))+' · '+v;}
const NOMES={study:'Estudo',context:'Contexto',quadra:'Quadra',local:'Local',solo:'Solo',analises:'Análises',resultados:'Resultados',audit:'Histórico',auditLog:'Histórico técnico',antes:'Antes',depois:'Depois',tratamentos:'Tratamentos',avaliacoes:'Avaliações',aplicacoes:'Aplicações',eventos:'Eventos',achados:'Achados',codigo:'Código',protocolo:'Protocolo',finalizacao:'Finalização',notas:'Notas',variaveis:'Variáveis',tipos:'Tipos',varcfg:'Configuração das variáveis',condicoes:'Condições',consumos:'Consumos',geometria:'Geometria',vinculos:'Vínculos',custos:'Custos',estudo:'Estudo',jobs:'Análises',results:'Resultados',pendencias:'Pendências',indisponiveis:'Sem comparação',randomizacao:'Randomização',ordem:'Ordem',dose:'Dose',produto:'Produto',data:'Data',hora:'Hora',nome:'Nome',user:'Usuário',acao:'Ação',detalhes:'Detalhes',id:'Identificador',bruto:'Dados brutos',carimbo:'Carimbo',clima:'Clima',momento:'Momento',valor:'Valor',unidade:'Unidade',action:'Ação',details:'Detalhes',autenticado:'Autenticado',timestamp:'Quando',memoriaCalculo:'Memória de cálculo',barra:'Barra',componentes:'Componentes',veiculo:'Veículo',perFrasco:'Por frasco',taxaRealLHa:'Taxa real (L/ha)',desvioPct:'Desvio (%)',resultado:'Resultado',jobKey:'Análise',avId:'Avaliação',date:'Data',datas:'Datas',modo:'Modo',variavel:'Variável',estado:'Estado',motivo:'Motivo'};
const MODOS={analise:'Análise',forense:'Triagem forense',tempo:'No tempo'},ESTADOS={pendente:'Pendente',calculado:'Calculado',erro:'Erro'};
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
 return k.replace(/_/g,' ');}).join(' › ');}
/* Códigos internos ("leitura-menor-que-a-anterior") viram frase; datas viram dd/mm/aaaa. */
function valorRotulo(campo,v,st){const t=txt(v);
 if(/\/jobKey$/.test(campo)&&t.indexOf('|')>0)return jobRotulo(st,{jobKey:t});
 if(/\/avId$/.test(campo)){const xs=avOrdem(st);if(xs.some(a=>(a.id||'')===t))return avRotulo(st,t);const d=(/^auto_(\d{4}-\d{2}-\d{2})$/.exec(t)||[])[1];if(d){const a=xs.find(x=>txt(x.data)===d);return a?avRotulo(st,a.id||''):brData(d);}}
 if(/\/(ts|em|timestamp)$/.test(campo)&&/^1\d{12}$/.test(t))return brDataHora(new Date(Number(t)).toISOString());
 if(/\/modo$/.test(campo)&&MODOS[t])return MODOS[t];if(/\/estado$/.test(campo)&&ESTADOS[t])return ESTADOS[t];if(t==='true')return 'Sim';if(t==='false')return 'Não';if(t==='null')return '';
 if(ISO_T.test(t))return brDataHora(t);if(ISO_D.test(t))return brData(t);
 if(/\/codigo$/.test(campo)&&/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(t)){const f=t.replace(/-/g,' ');return f.charAt(0).toUpperCase()+f.slice(1);}
 if(/\/(action|acao)$/.test(campo)&&ACOES[t])return ACOES[t];
 /* Número com ponto (0.25, 1779.555, 1.42e-14) sai com vírgula, como no resto do relatório. */
 if(/^-?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(t)&&/[.e]/i.test(t))return brNum(Number(t),4);return t;}
function legivel(st,value){return flatten(value).map(r=>[campoRotulo(st,r.campo),valorRotulo(r.campo,r.valor,st)]);}
function note(notes,t,r,v){const key=t+'R'+r;let x=(notes[key]||{})[v];if((x==null||x==='')&&r===1)x=(notes[t]||{})[v];return x==null?'':x;}
function data(c){
 const s=c.projection,st=c.study,reps=Math.max(1,parseInt(st.numRepeticoes,10)||1),values=[],readers=[],raw=[],plots=[];
 s.tratamentos.forEach(t=>{for(let r=1;r<=reps;r++){const p=A(st.randomizado&&st.randomizacao&&st.randomizacao.ordem).find(p=>p.tratId===t.id&&Number(p.rep)===r);plots.push({tratamento:t.id,repeticao:r,parcela:p&&(p.parcela||p.campo)||'',chave:t.id+'R'+r});}});
 A(st.avaliacoes).forEach((av,ai)=>{
 const id=av.id||'av-'+ai,vars=new Set(A(av.variaveis));
 [av.notas,...Object.values(av.avaliadores||{}).map(a=>a.notas)].forEach(ns=>Object.values(ns||{}).forEach(row=>Object.keys(row||{}).forEach(v=>vars.add(v))));
 plots.forEach(p=>vars.forEach(v=>{
 const cfg=(av.varcfg||{})[v]||{},type=(av.tipos||{})[v]||'pct',base={estudo:s.codigo,estudo_id:s.sid,quadra_id:s.qid,avaliacao_id:id,data:av.data||'',hora:av.hora||'',tratamento:p.tratamento,repeticao:p.repeticao,parcela:p.parcela,chave:p.chave,variavel:v,tipo:type,unidade:cfg.unidade||(type==='pct'?'%':''),sentido:cfg.sentido||'menor'};
 function record(ns){const x=note(ns||{},p.tratamento,p.repeticao,v),n=number(x);return {...base,valor:n,valor_original:txt(x),estado:txt(x).trim()===''?'ausente':n==null?'nao_numerico':'registrado'};}
 values.push(record(av.notas));Object.entries(av.avaliadores||{}).forEach(([k,a])=>readers.push({...record(a.notas),avaliador_id:k,avaliador_nome:a.nome||''}));
 }));
 Object.entries(av.bruto||{}).forEach(([key,vs])=>Object.entries(vs||{}).forEach(([v,cell])=>{
 const p=plots.find(p=>p.chave===key)||plots.find(p=>p.tratamento===key&&p.repeticao===1);
 flatten(cell).forEach(r=>raw.push({avaliacao_id:id,data:av.data||'',chave:key,tratamento:p?p.tratamento:'',repeticao:p?p.repeticao:'',parcela:p?p.parcela:'',variavel:v,...r}));
 }));
 });
 return {parcelas:plots,observacoes:values,avaliadores:readers,subamostras:raw};
}
function responsavel(st){const f=st.finalizacao||{};if(st.responsavel||f.nome)return st.responsavel||f.nome;
 const a=A(st.audit).find(e=>e&&e.user&&e.user!=='Não identificado');return a?a.user+' (primeiro registro no histórico)':'';}
function inicioReal(st){const ds=A(st.aplicacoes).map(a=>txt(a&&a.data)).filter(d=>ISO_D.test(d)).sort();return ds[0]||'';}
function sections(c,d){const s=c.projection,st=c.study;
 /* Laboratório não tem cultura nem quadra de campo: diz a área e o lab. */
 const lab=s.ambiente==='laboratorio';
 const missing=[['Objetivo',st.objetivo||st.descricao],lab?['Área do laboratório',s.labTipo]:['Cultura',s.cultura],['Alvo',s.alvo],['Início',brData(inicioReal(st)||s.inicio)],['Delineamento',s.desenho&&s.desenho!=='Não informado'?s.desenho:''],['Responsável',responsavel(st)]];
 const sections=[{title:'Identificação e escopo',text:'Relatório dos registros disponíveis do estudo. Campos não registrados e análises pendentes permanecem explícitos. A interpretação e a aprovação científica cabem ao responsável.',headers:['Campo','Registro'],rows:[['Estudo',s.codigo],['Local',s.local],[lab?'Laboratório':'Quadra',s.quadra],['Situação',s.finalizado?'Finalizado':'Em execução'],['Gerado em',brDataHora(c.generated)],...missing.map(([k,v])=>[k,v||'Não registrado'])]},
 {title:'Tratamentos e protocolo',headers:['Tratamento','Produto','Dose','Método'],rows:s.tratamentos.map(t=>[t.id,t.testemunha?(t.produto||'Testemunha')+' (testemunha)':t.produto,t.testemunha&&/^0([.,]0+)?$/.test(txt(t.dose).trim())?'—':t.dose,t.metodo])},
 {title:lab?'Unidades e repetições':'Parcelas e repetições',text:lab?'Célula vazia significa que a unidade não foi identificada no registro.':'A identificação de campo é a randomização registrada. Célula vazia significa que a parcela não foi identificada no registro.',headers:['Tratamento','Repetição',lab?'Unidade':'Parcela','Chave'],rows:d.parcelas.map(p=>[p.tratamento,p.repeticao,p.parcela,p.chave])},
 {title:'Aplicações e condução',text:'Os registros completos de clima, preparo, calibração e execução estão discriminados no anexo.',headers:['Aplicação','Data','Hora','Responsável'],rows:A(st.aplicacoes).map((a,i)=>['APL '+(i+1),brData(a.data),a.hora||a.inicio&&a.inicio.hora||'',a.nome||a.responsavel||a.condicoes&&a.condicoes.aplicador||a.carimbo&&a.carimbo.user||'Não registrado'])},
 {title:'Avaliações',text:'Preenchimento operacional no instante da exportação. Uma nota parcial não conclui a avaliação; finalizar o estudo preserva as lacunas registradas.',headers:['Avaliação','Data','Variáveis','Preenchimento','Valores completos','Observações'],rows:A(st.avaliacoes).map((a,i)=>{
   const id=a.id||'av-'+i,p=(A(s.avaliacoes).find(x=>x.id===id)||{}).progresso;
   return [avRotulo(st,a.id||''),brData(a.data),A(a.variaveis).join(', '),p?(p.complete?'Completa':p.started?'Parcial':'Pendente'):'Não conferido',p?(p.total?p.filled+' de '+p.total:'Sem grade definida'):'Não conferido',a.obs||''];
 })},
 {title:'Resultados por tratamento e data',text:'Médias descritivas dos valores disponíveis. Uma repetição é mantida. Controle por Abbott somente quando disponível no Agracta. Em medida (altura, produtividade, peso) não há controle: a coluna traz a diferença sobre a testemunha, (tratado − testemunha) ÷ testemunha, com sinal. Ausência não equivale a zero; ranking descritivo não comprova diferença estatística.',headers:['Avaliação e variável','Tratamento','n','Média','DP','Controle % / diferença sobre a testemunha'],rows:s.resultados.map(r=>[[avRotulo(st,r.avaliacao),r.eficacia==='previa'?'Prévia':r.momento,varRotulo(r.variavel,r.unidade)].filter(Boolean).join(' · '),r.tratamento,r.n,brNum(r.media),brNum(r.dp),r.controle==null?'':r.eficacia==='ganho'?(r.controle>0?'+':'')+brNum(r.controle,1)+'% sobre a testemunha':brNum(r.controle,1)+'%'])},
 ...A(c.bioensaio&&c.bioensaio.secoes).map(b=>({title:txt(b.title),text:txt(b.text),headers:A(b.headers),rows:A(b.rows)})),
 {title:'Estatística e investigação forense',text:'Resultados preservados na finalização ou disponíveis no momento da exportação. Alertas são sinais para revisão e não comprovam fraude. Não há cálculo novo nesta exportação.',headers:['Análise','Situação'],rows:A(c.analysis&&c.analysis.jobs).map(j=>{const r=(c.analysis.results||{})[j.jobKey];return [jobRotulo(st,j),!r?'Pendente':r.ok?'Calculado':r.erro||'Erro'];})},
 {title:'Dados individuais das parcelas',text:'Valores registrados antes de transformações estatísticas. O pacote para R inclui também avaliadores e subamostras separados.',headers:['Avaliação e variável','Tratamento','Rep.','Parcela','Valor','Estado'],rows:d.observacoes.map(r=>[avRotulo(st,r.avaliacao_id)+' · '+r.variavel,r.tratamento,r.repeticao,r.parcela,r.valor==null?r.valor_original:brNum(r.valor,4),{registrado:'Registrado',ausente:'Ausente',nao_numerico:'Não numérico'}[r.estado]||r.estado])}];
 for(const [title,value] of [['Protocolo registrado',st.protocolo],['Contexto ambiente e custos',c.context],['Resultados estatísticos completos',c.analysis],['Estatística do fechamento',st.estatisticaFinal],['Conferência dos registros',c.forensics],['Histórico e finalização',{audit:st.audit,auditLog:st.auditLog,finalizacao:st.finalizacao}]])sections.push({title,headers:['Campo','Registro'],rows:value?legivel(st,value):[],text:value?'':'Não registrado ou indisponível.'});
 sections.push({title:'Anexo completo dos registros do estudo',text:'Todos os campos exportáveis do estudo e do contexto vinculado estão discriminados abaixo. Identidades cegadas permanecem protegidas. Dados de outros estudos e credenciais não integram o relatório.',headers:['Campo','Registro'],rows:legivel(st,{study:st,context:c.context})});
 return sections;
}
function csv(rows,headers){headers=headers||Object.keys(rows[0]||{});const cell=v=>'"'+txt(v).replace(/"/g,'""')+'"';return headers.map(cell).join(',')+'\r\n'+rows.map(r=>headers.map(k=>cell(r[k])).join(',')).join('\r\n')+'\r\n';}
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
function rFiles(c,d){const headers={observacoes:['estudo','estudo_id','quadra_id','avaliacao_id','data','hora','tratamento','repeticao','parcela','chave','variavel','tipo','unidade','sentido','valor','valor_original','estado'],avaliadores:['avaliacao_id','data','tratamento','repeticao','parcela','variavel','tipo','unidade','valor','valor_original','estado','avaliador_id','avaliador_nome'],subamostras:['avaliacao_id','data','chave','tratamento','repeticao','parcela','variavel','campo','valor'],parcelas:['tratamento','repeticao','parcela','chave'],tratamentos:['id','produto','dose','metodo','testemunha'],resultados:['avaliacao','data','hora','tratamento','variavel','tipo','unidade','sentido','n','media','dp','controle']};
 headers.metadados=['campo','valor'];
 const tables={...d,metadados:flatten({study:c.study,context:c.context,analysis:c.analysis}),tratamentos:c.projection.tratamentos,resultados:c.projection.resultados};return [...Object.keys(headers).map(k=>({nome:k+'.csv',text:csv(tables[k],headers[k])})),{nome:'registros_completos.json',text:JSON.stringify(c.bioensaio?{...c,bioensaio:{...c.bioensaio,figuras:A(c.bioensaio.figuras).map(f=>({legenda:f.legenda}))}}:c,null,2)},{nome:'importar.R',text:rScript},{nome:'LEIA-ME.md',text:'# Exportação Agracta para R\n\nExtraia o ZIP, abra um projeto R nessa pasta e execute source("importar.R"). Não requer pacotes adicionais.\n\nobservacoes.csv: uma linha por parcela, avaliação e variável, incluindo ausências. valor tem ponto decimal; valor_original preserva a escrita. estado distingue registrado, ausente e nao_numerico. IDs são texto.\n\navaliadores.csv mantém leituras independentes separadas. subamostras.csv contém o dado bruto em caminhos JSON Pointer (campo e índice dentro da célula; sub começa no índice 0); ~1 representa / e ~0 representa ~. Não são novas repetições.\n\nparcelas.csv conserva a ordem registrada; parcela vazia significa não identificada. resultados.csv contém médias descritivas, não observações independentes. metadados.csv discrimina os campos registrados. Registros não tabulados, notas legadas e metadados estão integralmente em registros_completos.json.\n\nNão aplicar ANOVA sem escolher avaliação, variável e modelo adequado ao delineamento. Fotos permanecem fora deste pacote.\n'}];}
function markdown(c,ss,images=[]){const m=v=>txt(v).replace(/\\/g,'\\\\').replace(/([|*_`<>\[\]])/g,'\\$1').replace(/[\r\n]+/g,' ');return '# Relatório do estudo '+m(c.projection.codigo)+'\n\n'+ss.map(s=>'## '+s.title+'\n\n'+(s.text?s.text+'\n\n':'')+(s.rows.length?'| '+s.headers.map(m).join(' | ')+' |\n| '+s.headers.map(()=>'---').join(' | ')+' |\n'+s.rows.map(r=>'| '+r.map(m).join(' | ')+' |').join('\n'):'Sem registros disponíveis.')+'\n').join('\n')+'\n## Figuras e fotos\n\n'+images.map((im,i)=>'!['+m(im.caption)+'](imagens/figura-'+(i+1)+'.jpg)\n\n'+m(im.caption)).join('\n\n');}
function html(ss){return ss.map(s=>'<section><h2>'+esc(s.title)+'</h2>'+(s.text?'<p>'+esc(s.text)+'</p>':'')+(s.rows.length?'<table><thead><tr>'+s.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v==null?'—':v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Sem registros disponíveis.</p>')+'</section>').join('');}
const api={brData,brDataHora,brNum,varRotulo,campoRotulo,valorRotulo,data,sections,flatten,number,csv,rFiles,markdown,html,esc};if(typeof module==='object'&&module.exports)module.exports=api;else root.RelatorioCore=api;
})(typeof window==='object'?window:this);
