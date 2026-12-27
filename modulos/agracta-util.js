/* AGRACTA — UTILITÁRIOS COMUNS
 *
 * Primeiro pedaço tirado do app.js (versão 480). São funções puras ou quase:
 * datas no fuso da operação (pD, fD, isoToBR, todayISO, today0, daysBetween,
 * _agDateParts, _agFormatDateTime...), texto (esc, normStr, _cortaPalavra, _nP,
 * _trilhaTextoBR), ícones (ic), identificador (uid), o aviso curto do topo
 * (_stxToast) e o texto de erro do GPS.
 *
 * Script clássico, carregado logo antes do app.js: tudo aqui continua global,
 * com o mesmo nome, e o app.js e os outros arquivos chamam como sempre
 * chamaram. Nada aqui lê o estado do app (data, mapa, login).
 */

/* ============ DATE / STAGE UTILS ============ */
function pD(d){
  if(!d)return null;
  var s=String(d).trim();
  var m=s.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/);
  if(m)return new Date(+m[3],+m[2]-1,+m[1]);
  m=s.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m?new Date(+m[1],+m[2]-1,+m[3]):null;
}
function fD(d){
  if(!d)return "";
  var dd=String(d.getDate()).padStart(2,'0');
  var mm=String(d.getMonth()+1).padStart(2,'0');
  return dd+"/"+mm+"/"+d.getFullYear();
}
function fDIso(d){
  if(!d)return "";
  var dd=String(d.getDate()).padStart(2,'0');
  var mm=String(d.getMonth()+1).padStart(2,'0');
  return d.getFullYear()+"-"+mm+"-"+dd;
}
function isoToBR(iso){
  if(!iso)return "";
  var m=String(iso).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m?m[3]+"/"+m[2]+"/"+m[1]:iso;
}
/* Trilha de auditoria: o texto gravado continua íntegro; só a EXIBIÇÃO troca
   datas ISO (2026-12-09) por dd/mm/aaaa e a seta ASCII "->" por "→". */
function _trilhaTextoBR(t){
  if(t==null)return "";
  return String(t).replace(/\b(\d{4})-(\d{2})-(\d{2})(?![\d:T])/g,function(_,y,m,d){return d+"/"+m+"/"+y;}).replace(/ -> /g," → ");
}
/* Corta texto longo sem partir palavra ("…por i…" virava ruído). Uso 8. */
function _cortaPalavra(t,max){
  t=String(t==null?'':t).replace(/\s+/g,' ').trim(); if(t.length<=max) return t;
  var c=t.slice(0,max), sp=c.lastIndexOf(' ');
  if(sp>max*0.6) c=c.slice(0,sp);
  return c.replace(/[\s,;:.\-—–(]+$/,'')+'…';
}
function brToIso(br){
  if(!br)return "";
  var m=String(br).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(!m)return "";
  return m[3]+"-"+String(m[2]).padStart(2,'0')+"-"+String(m[1]).padStart(2,'0');
}
/* O registro agronômico usa o fuso da operação, não o fuso acidental do
   navegador. Isso importa em auditorias abertas em outro país, em máquinas
   virtuais e perto da meia-noite: o mesmo evento não pode trocar de dia só
   porque foi consultado em outro aparelho. O instante continua armazenado em
   UTC (ISO/epoch); estas funções cuidam apenas da data/hora civil exibida. */
var AGRACTA_TIME_ZONE='America/Sao_Paulo';
/* Criar um Intl.DateTimeFormat custa caro (~0,25 ms num celular de entrada) e
   o mapa chama todayISO() milhares de vezes ao desenhar as quadras: só isso
   somava ~85 ms na abertura (auditoria 01/12/2026, M2). O formatador não
   guarda estado, então um por combinação de idioma, opções e fuso basta. */
function _agFormatador(locale,opts){
  var cache=_agFormatador._c||(_agFormatador._c={}), o=Object.assign({},opts,{timeZone:AGRACTA_TIME_ZONE});
  var chave=locale+'|'+JSON.stringify(o);
  return cache[chave]||(cache[chave]=new Intl.DateTimeFormat(locale,o));
}
function _agDateParts(value){
  var d=value instanceof Date?value:new Date(value==null?Date.now():value), out={};
  if(isNaN(d))return null;
  try{
    _agFormatador('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d).forEach(function(p){if(p.type!=='literal')out[p.type]=p.value;});
    return out;
  }catch(e){
    return {year:String(d.getFullYear()),month:String(d.getMonth()+1).padStart(2,'0'),day:String(d.getDate()).padStart(2,'0'),hour:String(d.getHours()).padStart(2,'0'),minute:String(d.getMinutes()).padStart(2,'0'),second:String(d.getSeconds()).padStart(2,'0')};
  }
}
function _agFormatDateTime(value,opts){
  var d=value instanceof Date?value:new Date(value); if(isNaN(d))return '';
  var o=opts?Object.assign({},opts):{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'};
  try{o.timeZone=AGRACTA_TIME_ZONE;return _agFormatador('pt-BR',o).format(d);}catch(e){return d.toLocaleString('pt-BR',o);}
}
function _agNowHHMM(){var p=_agDateParts(Date.now());return p?(p.hour+':'+p.minute):'';}
/* Converte uma data/hora civil do estudo para epoch no fuso operacional. A
   iteração também lida corretamente com mudanças históricas de offset. */
function _agLocalEpoch(iso,hhmm){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||''))||!/^\d{2}:\d{2}$/.test(String(hhmm||'')))return NaN;
  var a=String(iso).split('-'),h=String(hhmm).split(':'),target=Date.UTC(+a[0],+a[1]-1,+a[2],+h[0],+h[1],0),guess=target;
  for(var i=0;i<3;i++){var p=_agDateParts(guess);if(!p)break;var shown=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);guess+=target-shown;}
  return guess;
}
function today0(){return pD(todayISO())}
function daysBetween(a,b){return Math.round((b-a)/864e5)}

/* "3 avaliações", "1 avaliação" — no lugar de "avaliação(ões)". */
/* Erro do GPS em português e com a causa certa: "Timeout expired (precisa de
   https/app)" misturava sinal fraco com permissão. */
function _gpsErroTexto(err){
  var c=err&&err.code;
  if(c===1) return 'GPS sem permissão — libere a localização para o Agracta nas configurações do navegador ou do app.';
  if(c===3) return 'GPS ainda sem sinal — vá para céu aberto e aguarde; continua tentando.';
  if(c===2) return 'GPS indisponível — confira se a localização do aparelho está ligada.';
  return 'GPS sem sinal.';
}
function _nP(n,s,p){
  return (Number(n)===1||Number(n)===-1)?s:p;
}
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}
/* Texto que vai DENTRO de uma string JS entre aspas simples num atributo HTML
   (onclick="f('...')"). esc() não serve: o navegador desfaz &#39; antes de
   rodar o JS, e um id vindo da nuvem com aspa saía da string e virava código.
   Aqui cada caractere perigoso vira \uXXXX, que o HTML não toca e o JS lê de
   volta como o mesmo caractere: o id chega idêntico à função. */
function _jsArg(v){ return String(v==null?'':v).replace(/[\\'"&<>\r\n\u2028\u2029]/g,function(c){ return '\\u'+('000'+c.charCodeAt(0).toString(16)).slice(-4); }); }
function uid(){ try{ if(window.crypto&&crypto.randomUUID) return 's'+crypto.randomUUID(); }catch(e){} return 's'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+Math.random().toString(36).slice(2,6); }
/* Ícones SVG (estilo Lucide, monocromáticos, herdam a cor do texto via currentColor) */
function ic(n,sz){ var P={
  camadas:'<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  menu:'<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
  /* 6.2.0: ficha do estudo, aplicação e avaliação. */
  pontos:'<path d="M12 5h.01"/><path d="M12 12h.01"/><path d="M12 19h.01"/>',
  seta:'<path d="m9 18 6-6-6-6"/>',
  volta:'<path d="m15 18-6-6 6-6"/>',
  doc:'<path d="M14 2H6v20h12V6z"/><path d="M14 2v4h4"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  calc:'<rect x="4" y="2" width="16" height="20"/><path d="M8 6h8v4H8z"/><path d="M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  qr:'<rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="3" y="15" width="6" height="6"/><path d="M15 15h2v2h-2z"/><path d="M21 15v6h-6"/>',
  calor:'<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8" fill="currentColor"/><rect x="3" y="13" width="8" height="8" fill="currentColor"/><rect x="13" y="13" width="8" height="8"/>',
  tocar:'<path d="M7 4v16l13-8z"/>',
  parar:'<rect x="6" y="6" width="12" height="12"/>',
  ordem:'<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M4 4v5"/><path d="M3 19h3l-3-4h3"/>',
  sorteio:'<path d="M3 7h4l10 10h4"/><path d="M3 17h4l3-3M14 10l3-3h4"/><path d="m18 4 3 3-3 3M18 14l3 3-3 3"/>',
  equipe:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M19 15c2 1 3 3 3 6"/>',
  selo:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  barras:'<path d="M4 20V10"/><path d="M12 20V4"/><path d="M20 20v-7"/>',
  aviso:'<path d="M12 4 2.5 20h19Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  foto:'<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  proibido:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  curve:'<path d="M3 3v18h18"/><path d="M6 17c5 0 5-11 14-11"/>',
  pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  sheet:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  archive:'<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  maximize:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  sat:'<path d="M4 10a7.31 7.31 0 0 0 10 10Z"/><path d="m9 15 3-3"/><path d="M17 13a6 6 0 0 0-6-6"/><path d="M21 13A10 10 0 0 0 11 3"/>',
  weather:'<path d="M12 2v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="M20 12h2"/><path d="m17.7 6.3 1.4-1.4"/><path d="M16 12a4 4 0 1 0-8 0"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
  globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  /* Cadeado e lixeira entram no lugar dos emojis de cadeado e lixeira (estudo finalizado,
     assinatura e remover amostra). */
  lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  trash:'<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  refresh:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  thermo:'<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z"/>',
  droplet:'<path d="M12 2.7s6 5.5 6 10.3a6 6 0 0 1-12 0C6 8.2 12 2.7 12 2.7Z"/>',
  wind:'<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/>',
  rain:'<path d="M16 13a5 5 0 0 0-1-9.9A6 6 0 0 0 4 8a4 4 0 0 0 .5 8H16Z"/><path d="M8 19v2M12 19v2M16 19v2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sunrise:'<path d="M12 2v6M4.9 10.9l1.4 1.4M2 18h2M20 18h2M17.7 12.3l1.4-1.4M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
  sunset:'<path d="M12 10V2M4.9 10.9l1.4 1.4M2 18h2M20 18h2M17.7 12.3l1.4-1.4M22 22H2"/><path d="m16 5-4 5-4-5"/><path d="M16 18a4 4 0 0 0-8 0"/>',
  calendar:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  ruler:'<path d="M21.3 8.7 8.7 21.3a1 1 0 0 1-1.4 0l-4.6-4.6a1 1 0 0 1 0-1.4L15.3 2.7a1 1 0 0 1 1.4 0l4.6 4.6a1 1 0 0 1 0 1.4Z"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/><path d="m4.5 13.5 2 2"/>',
  gauge:'<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  /* O laboratório era um emoji de tubo de ensaio, e emoji quem desenha é o sistema do
     aparelho: saía colorido e brilhante no iPhone, chapado no Android, e
     diferente do resto do app em todos. Agora é desenho daqui, no mesmo traço
     dos outros — e, por herdar currentColor, veste a cor da especialidade.

     E É SÓ O CONTORNO, DE PROPÓSITO: o primeiro microscópio tinha seis
     traços, dois de duas unidades, e virava borrão a 13-14px ao lado dos
     vizinhos de duas ou três formas grandes. A régua que saiu dali (poucos
     traços, nenhum solto menor que quatro unidades) vale para o desenho de
     hoje, abaixo. */
  /* O LABORATÓRIO EM GERAL é um ciliado (protozoário): corpo oval, cílios em
     volta e um flagelo atrás. Relato de uso, com uma ilustração de ciliado em
     anexo: "acho que esse fica melhor pra laboratório, fica geral". O
     microscópio dizia "equipamento"; o ciliado diz "o que se estuda aqui",
     sem tomar partido de inseto, fungo ou nematoide, que têm desenho próprio.
     Os cílios são UM traço só, que vai e volta em cada pelo: assim o desenho
     cabe na régua do conjunto (poucos traços, nenhum miúdo solto). */
  ciliado:'<path stroke-width="1.8" d="M5.7 7A6.2 3.1 38 1 1 15.5 14.6A6.2 3.1 38 1 1 5.7 7Z"/><path stroke-width="1" d="M13.6 15.3 12.4 18.5 13.6 15.3 11.7 15 9.6 17.6 11.7 15 9.7 13.9 7 16.1 9.7 13.9 7.8 12.5 4.8 14 7.8 12.5 6.3 10.7 3 11.6 6.3 10.7 5.5 9 2.1 8.8 5.5 9 5.4 7.5 2.7 5.6 5.4 7.5 6.2 6.6 5.5 3.3 6.2 6.6 7.6 6.3 8.8 3.1 7.6 6.3 9.5 6.6 11.6 4 9.5 6.6 11.5 7.7 14.2 5.5 11.5 7.7 13.4 9.1 16.4 7.6 13.4 9.1 14.9 10.9 18.2 10 14.9 10.9 15.7 12.6 19.1 12.8 15.7 12.6"/><path stroke-width="1.4" d="M15.5 14.6 16.8 16.2 18.4 16.4 19.6 18.7"/>',
  /* A ESPECIALIDADE GANHA DESENHO, NÃO SÓ COR.
     O mapa já pintava Entomologia de âmbar, Fitopatologia de roxo e
     Nematologia de azul, e os três pinos eram o mesmo microscópio. Cor
     sozinha é um canal fraco: no sol, no vidro sujo, para quem não distingue
     bem as três, a única diferença sumia. Com forma, a diferença sobrevive ao
     campo — e quem enxerga cor ganha os dois sinais somados.

     O microscópio CONTINUA sendo o laboratório em geral: é ele que aparece na
     escolha "Campo ou Laboratório", onde ainda não há especialidade nenhuma.
     Estes três só entram onde a especialidade já é conhecida.

     Folha e nematoide obedecem à mesma régua do microscópio
     (test_lab_icone.js): no máximo o número de traços do vizinho mais cheio,
     e nenhum traço solto com menos de quatro unidades. */
  /* Entomologia: um frasco de laboratório (balão com líquido e bolhas).
     Relato de uso: "não gostei do percevejo, vamos usar um erlenmeyer e
     pronto", com uma ilustração de balão em anexo. Desenho do próprio app,
     no traço do conjunto: boca, gargalo e bojo em contorno, o líquido cheio
     e duas bolhas. A folha da ilustração ficou de fora: folha já é o desenho
     da Fitopatologia, e os dois pinos ficariam parecidos. */
  frasco:'<path d="M8.5 1.6h7v2.2h-7z"/><path d="M10 3.8V8.2A7.3 7.3 0 1 0 14 8.2V3.8"/><path fill="currentColor" stroke="none" d="M5.9 16.4H18.1A6.2 6.2 0 0 1 5.9 16.4Z"/><circle stroke-width="1.5" cx="10" cy="13.2" r="1.2"/><circle stroke-width="1.5" cx="13.8" cy="11" r="1"/>',
  /* Folha com a nervura. A LESÃO FICA DE FORA de propósito: uma mancha no
     meio da folha, em qualquer tamanho que sobreviva, lê como OLHO. */
  leaf:'<path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16z"/><path d="M4 20 15 9"/>',
  /* Nematoide. As versões enroladas viravam a letra G, e a reta virava um
     risco fino que sumia ao lado do bicho e da folha. Esta tem a ondulação do
     verme e o peso dos outros dois. */
  nematode:'<path d="M5 19c8 0 3-7 8-9s6 3 6 3"/><path d="M5 19c-1-2 1-4 3-4"/>',
  /* Campo anda junto com o laboratório: os dois aparecem lado a lado na
     escolha do tipo de quadra, e trocar só um deixaria o par desirmanado. */
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15"/><path d="M15 6v15"/>',
  /* Meia-lua cheia: o desenho clássico de opacidade/contraste. */
  contrast:'<circle cx="12" cy="12" r="10"/><path d="M12 18a6 6 0 0 0 0-12v12Z"/>'
}; var s=sz||16; return '<svg class="ic" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(P[n]||'')+'</svg>'; }
function todayISO(){var p=_agDateParts(Date.now());return p?(p.year+'-'+p.month+'-'+p.day):''}
function normStr(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")}

/* Aviso curto no topo da tela ("✓ salvo", "copiado"). Usado no app todo. */
function _stxToast(msg, ms){ var t=document.getElementById('stxToast'); if(!t){ t=document.createElement('div'); t.id='stxToast'; t.style.cssText='position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:3000;background:var(--acao-bg);color:var(--acao-ink);padding:9px 16px;border-radius:999px;font:600 13px system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.4);transition:opacity .3s;pointer-events:none;max-width:min(92vw,520px);white-space:normal;text-align:center;line-height:1.35'; document.body.appendChild(t);} t.textContent=msg; t.style.visibility='visible'; t.removeAttribute('aria-hidden'); t.style.opacity='1'; clearTimeout(window._stxTt); clearTimeout(window._stxTh);
  /* 1,9 s dá para "✓ salvo". Não dá para uma frase que explica algo e pede uma
     ação — some antes de ser lida, e aí o aviso é o mesmo que silêncio. Quem
     precisa de mais tempo pede; ninguém mais muda de comportamento. */
  var _ms=(typeof ms==='number' && ms>0)?ms:1900;
  /* Apagado só pela opacidade, o aviso ficava na página e o leitor de tela
     (e a conferência) seguia lendo o aviso de outro estudo (rodada 22/12). */
  window._stxTt=setTimeout(function(){t.style.opacity='0'; window._stxTh=setTimeout(function(){ t.style.visibility='hidden'; t.setAttribute('aria-hidden','true'); },350);},_ms); }
/* Dia que existe no calendário: 31/02 e 12/25 (mês 25) entravam como data. */
function _protoDiaReal(iso){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||''); if(!m) return '';
  var d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  return (d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3])?iso:'';
}
