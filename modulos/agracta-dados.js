/* =====================================================================
   AGRACTA — DADOS DE BASE
   Desenho das quadras no mapa (P), posição do rótulo de cada quadra (QPOS),
   fenologia estimada por cultura (FEN), cor de cada cultura (CC), lista de
   culturas sugeridas (CL), a extensão por grupo BBCH e o armazém de dados
   padrão (DD). É só conteúdo: nada aqui mexe na tela.
   Carregado depois de agracta-util.js e antes do app.js.
   ===================================================================== */
var P={"F1": [[604, 158], [760, 150], [761, 317], [586, 318]], "E7": [[796, 149], [852, 148], [807, 317], [791, 317]], "E6": [[867, 149], [903, 147], [877, 317], [823, 318]], "E5": [[924, 146], [975, 147], [954, 314], [899, 317]], "E4": [[996, 150], [1047, 146], [1013, 316], [972, 316]], "E3": [[1072, 147], [1111, 144], [1098, 310], [1031, 313]], "E2": [[1130, 141], [1150, 142], [1144, 312], [1117, 314]], "H2": [[129, 402], [239, 370], [254, 555], [151, 582]], "H1": [[258, 359], [345, 342], [341, 540], [271, 554]], "D3": [[405, 340], [565, 338], [553, 524], [415, 521]], "D2": [[580, 339], [707, 338], [622, 528], [571, 527]], "D1": [[723, 338], [762, 336], [766, 520], [641, 528]], "C6": [[803, 337], [878, 334], [796, 520], [790, 520]], "C5": [[894, 335], [950, 330], [887, 519], [813, 523]], "C4": [[964, 336], [1008, 333], [974, 518], [901, 520]], "C3": [[1024, 333], [1087, 332], [1063, 517], [988, 517]], "C2": [[1106, 331], [1153, 328], [1146, 512], [1084, 515]], "C1": [[1170, 330], [1193, 329], [1211, 503], [1160, 512]], "B4": [[365, 559], [549, 549], [499, 741], [367, 753]], "B2": [[630, 549], [704, 545], [629, 742], [582, 747]], "B1": [[718, 545], [777, 544], [782, 732], [646, 736]], "A5": [[796, 542], [876, 540], [811, 730], [801, 731]], "A4": [[895, 541], [965, 536], [908, 725], [831, 730]], "A3": [[982, 537], [1063, 533], [1046, 719], [926, 730]], "A2": [[1078, 534], [1145, 533], [1172, 717], [1068, 721]], "A1": [[1156, 530], [1215, 531], [1230, 710], [1190, 715]], "F2": [[432, 134], [600, 155], [586, 318], [420, 300]], "H3": [[8, 400], [125, 388], [110, 582], [2, 598]], "G1": [[130, 598], [360, 560], [350, 752], [118, 800]], "D4": [[350, 340], [400, 338], [405, 524], [355, 525]], "B3": [[468, 555], [555, 550], [540, 745], [460, 750]]};
var QPOS={"F1": [678, 236], "E7": [812, 233], "E6": [868, 233], "E5": [938, 231], "E4": [1007, 232], "E3": [1078, 228], "E2": [1135, 227], "H2": [193, 477], "H1": [304, 449], "D3": [484, 431], "D2": [620, 433], "D1": [723, 430], "C6": [817, 428], "C5": [886, 427], "C4": [962, 427], "C3": [1040, 425], "C2": [1122, 422], "C1": [1184, 418], "B4": [445, 650], "B2": [636, 646], "B1": [731, 639], "A5": [821, 636], "A4": [900, 633], "A3": [1004, 630], "A2": [1116, 626], "A1": [1198, 622], "F2": [525, 227], "H3": [76, 492], "G1": [290, 678], "D4": [378, 432], "B3": [555, 650]};

var FEN={
Soja:[{m:7,s:"09",l:"Emergência",c:"#66bb6a"},{m:20,s:"12",l:"Veg. inicial",c:"#43a047"},{m:40,s:"15",l:"Desenv. veg.",c:"#2e7d32"},{m:55,s:"61",l:"Floração",c:"#fdd835"},{m:70,s:"71",l:"Form. vagens",c:"#ffb300"},{m:95,s:"79",l:"Ench. grãos",c:"#f57c00"},{m:120,s:"87",l:"Mat. fisiol.",c:"#d84315"},{m:9999,s:"99",l:"Mat. colheita",c:"#8d6e63"}],
"Algodão":[{m:10,s:"09",l:"Emergência",c:"#66bb6a"},{m:30,s:"14",l:"Desenv. veg.",c:"#2e7d32"},{m:55,s:"51",l:"Botão floral",c:"#9ccc65"},{m:75,s:"65",l:"Floração",c:"#fdd835"},{m:110,s:"71",l:"Form. capulho",c:"#ffb300"},{m:140,s:"85",l:"Mat. capulho",c:"#efebe9"},{m:180,s:"89",l:"Colheita",c:"#a1887f"},{m:9999,s:"99",l:"Pós-colheita",c:"#9e9e9e"}],
Café:[{m:60,s:"19",l:"Cresc. veg.",c:"#2e7d32"},{m:120,s:"65",l:"Floração",c:"#fdd835"},{m:210,s:"73",l:"Granação",c:"#8bc34a"},{m:270,s:"85",l:"Maturação",c:"#d84315"},{m:9999,s:"91",l:"Repouso",c:"#6d4c41"}],
Milho:[{m:7,s:"09",l:"Emergência",c:"#66bb6a"},{m:25,s:"14",l:"Veg. inicial",c:"#43a047"},{m:50,s:"18",l:"Desenv. veg.",c:"#2e7d32"},{m:60,s:"51",l:"Pendoamento",c:"#fdd835"},{m:75,s:"63",l:"Polinização",c:"#ffb300"},{m:100,s:"73",l:"Grão pastoso",c:"#f57c00"},{m:130,s:"85",l:"Maturação",c:"#d84315"},{m:9999,s:"99",l:"Colheita",c:"#8d6e63"}],
"Feijão":[{m:7,s:"09",l:"Germinação",c:"#66bb6a"},{m:20,s:"13",l:"Desenv. veg.",c:"#2e7d32"},{m:35,s:"51",l:"Pré-floração",c:"#c0ca33"},{m:45,s:"61",l:"Floração",c:"#fdd835"},{m:60,s:"71",l:"Form. vagens",c:"#ffb300"},{m:75,s:"79",l:"Ench. grãos",c:"#f57c00"},{m:90,s:"89",l:"Maturação",c:"#8d6e63"},{m:9999,s:"99",l:"Colheita",c:"#9e9e9e"}],
Tomate:[{m:15,s:"13",l:"Transplante",c:"#66bb6a"},{m:35,s:"19",l:"Vegetativo",c:"#2e7d32"},{m:55,s:"61",l:"Floração",c:"#fdd835"},{m:80,s:"71",l:"Frutificação",c:"#f57c00"},{m:120,s:"89",l:"Colheita",c:"#e53935"},{m:9999,s:"97",l:"Fim ciclo",c:"#9e9e9e"}],
Morango:[{m:20,s:"11",l:"Estabelecimento",c:"#66bb6a"},{m:50,s:"19",l:"Vegetativo",c:"#2e7d32"},{m:70,s:"61",l:"Floração",c:"#fdd835"},{m:120,s:"87",l:"Produção",c:"#e53935"},{m:9999,s:"97",l:"Declínio",c:"#9e9e9e"}],
"Melão":[{m:10,s:"09",l:"Emergência",c:"#66bb6a"},{m:25,s:"19",l:"Vegetativo",c:"#2e7d32"},{m:40,s:"61",l:"Floração",c:"#fdd835"},{m:65,s:"71",l:"Frutificação",c:"#f57c00"},{m:80,s:"89",l:"Colheita",c:"#c0ca33"},{m:9999,s:"97",l:"Fim ciclo",c:"#9e9e9e"}],
"Cana de açúcar":[{m:30,s:"09",l:"Brotação",c:"#66bb6a"},{m:120,s:"25",l:"Perfilhamento",c:"#43a047"},{m:270,s:"34",l:"Grand. cresc.",c:"#2e7d32"},{m:365,s:"85",l:"Maturação",c:"#ffb300"},{m:9999,s:"99",l:"Corte/soca",c:"#6d4c41"}],
Pastagem:[{m:9999,s:"EST",l:"Pastagem estab.",c:"#66bb6a"}],
CITROS:[{m:9999,s:"PER",l:"Pomar perene",c:"#f57c00"}],
ESTUFAS:[{m:9999,s:"\u2014",l:"Estrutura",c:"#78909c"}],
_:[{m:20,s:"09",l:"Inicial",c:"#66bb6a"},{m:60,s:"19",l:"Vegetativo",c:"#2e7d32"},{m:90,s:"61",l:"Reprodutivo",c:"#fdd835"},{m:130,s:"85",l:"Maturação",c:"#f57c00"},{m:9999,s:"97",l:"Fim ciclo",c:"#9e9e9e"}]
};
var CC={Soja:"#4caf50","Algodão":"#bcaaa4",Café:"#8d6e63",Milho:"#fbc02d","Feijão":"#7cb342",Tomate:"#ef5350",Morango:"#ec407a","Melão":"#ffca28","Cana de açúcar":"#43a047",Pastagem:"#66bb6a",CITROS:"#ff9800",ESTUFAS:"#78909c",Pousio:"#757575",_:"#66bb6a"};
var CL=["Soja","Algodão","Milho","Café","Feijão","Tomate","Morango","Melão","Cana de açúcar","Pastagem","Citros","Estufas","Pousio"];
/* "CITROS"/"ESTUFAS" eram as únicas em caixa alta na lista. Os valores antigos
   continuam valendo (cor e fenologia), só a sugestão mudou de grafia. */
FEN.Citros=FEN.CITROS; FEN.Estufas=FEN.ESTUFAS; CC.Citros=CC.CITROS; CC.Estufas=CC.ESTUFAS;
/* ===== Culturas adicionais por GRUPO BBCH (estende FEN/CC/CL de forma aditiva) ===== */
function _fenRamp(a){ var r=["#66bb6a","#43a047","#2e7d32","#9ccc65","#cddc39","#fdd835","#ffb300","#f57c00","#d84315","#8d6e63"]; var n=a.length;
  return a.map(function(s,i){ return {m:s[0],s:s[1],l:s[2],c:r[Math.min(r.length-1,Math.round(i*(r.length-1)/Math.max(1,n-1)))]}; }); }
var _GT={
  cereais:_fenRamp([[10,"09","Emergência"],[30,"21","Perfilhamento"],[55,"31","Alongamento"],[75,"55","Espigamento"],[90,"65","Floração"],[110,"75","Grão leitoso"],[130,"87","Grão duro"],[9999,"99","Colheita"]]),
  arroz:_fenRamp([[12,"09","Emergência"],[35,"21","Perfilhamento"],[60,"30","Elongação"],[80,"45","Emborrachamento"],[95,"65","Floração"],[115,"75","Grão leitoso"],[135,"87","Grão duro"],[9999,"99","Colheita"]]),
  sorgo:_fenRamp([[8,"09","Emergência"],[28,"14","Veg. inicial"],[55,"30","Elongação"],[70,"51","Emborrachamento"],[85,"65","Floração"],[110,"75","Grão leitoso"],[130,"87","Grão duro"],[9999,"99","Colheita"]]),
  leguminosas:_fenRamp([[8,"09","Emergência"],[22,"13","Desenv. veg."],[40,"51","Pré-floração"],[50,"61","Floração"],[65,"71","Form. vagens"],[85,"79","Ench. grãos"],[105,"89","Maturação"],[9999,"99","Colheita"]]),
  oleaginosas:_fenRamp([[10,"09","Emergência"],[30,"16","Desenv. veg."],[55,"51","Botão floral"],[70,"61","Floração"],[95,"71","Form. frutos"],[120,"79","Enchimento"],[9999,"89","Maturação"]]),
  solanaceas:_fenRamp([[12,"11","Mudas/Transpl."],[35,"19","Vegetativo"],[55,"61","Floração"],[80,"71","Frutificação"],[110,"81","Mat. frutos"],[9999,"89","Colheita"]]),
  raizes:_fenRamp([[15,"09","Emergência"],[35,"20","Parte aérea"],[55,"40","Engross. raiz/tubérculo"],[80,"60","Floração"],[110,"80","Enchimento"],[9999,"95","Colheita"]]),
  cucurbitaceas:_fenRamp([[8,"09","Emergência"],[25,"19","Vegetativo"],[40,"61","Floração"],[60,"71","Frutificação"],[9999,"89","Colheita"]]),
  brassicas:_fenRamp([[12,"11","Mudas/Transpl."],[35,"19","Vegetativo"],[60,"41","Form. cabeça"],[90,"49","Cabeça desenv."],[9999,"89","Colheita"]]),
  allium:_fenRamp([[15,"09","Emergência"],[45,"13","Desenv. folhas"],[90,"41","Form. bulbo"],[130,"47","Bulbo desenv."],[9999,"49","Colheita"]]),
  folhosas:_fenRamp([[10,"11","Mudas"],[25,"19","Vegetativo"],[40,"41","Form. cabeça/roseta"],[9999,"49","Colheita"]]),
  forrageira:[{m:9999,s:"EST",l:"Forrageira estab.",c:"#66bb6a"}],
  perene:[{m:9999,s:"PER",l:"Perene",c:"#f57c00"}]
};
var _GRPCOR={cereais:"#cda434",arroz:"#aed581",sorgo:"#c17900",leguminosas:"#7cb342",oleaginosas:"#fbc02d",solanaceas:"#ef5350",raizes:"#a1887f",cucurbitaceas:"#9ccc65",brassicas:"#4db6ac",allium:"#ce93d8",folhosas:"#81c784",forrageira:"#66bb6a",perene:"#ff9800"};
var _NEWC={
  cereais:["Trigo","Cevada","Aveia","Centeio","Triticale"],
  arroz:["Arroz"],
  sorgo:["Sorgo","Milheto"],
  leguminosas:["Caupi","Ervilha","Grão-de-bico","Lentilha"],
  oleaginosas:["Girassol","Canola","Amendoim","Gergelim"],
  solanaceas:["Pimentão","Pimenta","Berinjela"],
  raizes:["Batata","Batata-doce","Mandioca","Cenoura","Beterraba"],
  cucurbitaceas:["Melancia","Pepino","Abóbora","Abobrinha"],
  brassicas:["Brócolis","Couve-flor","Repolho","Couve"],
  allium:["Cebola","Alho"],
  folhosas:["Alface","Rúcula","Espinafre"],
  forrageira:["Braquiária","Urochloa","Mombaça","Panicum","Tifton","Cynodon","Azevém","Alfafa","Aveia forrageira"],
  perene:["Uva","Maçã","Pera","Pêssego","Ameixa","Banana","Manga","Abacate","Goiaba","Mamão","Maracujá","Abacaxi","Coco","Caqui","Cacau","Seringueira","Dendê","Oliveira","Erva-mate","Chá","Eucalipto"]
};
Object.keys(_NEWC).forEach(function(g){ _NEWC[g].forEach(function(name){
  if(!FEN[name]) FEN[name]=_GT[g];
  if(!CC[name]) CC[name]=_GRPCOR[g]||"#66bb6a";
  if(CL.indexOf(name)<0) CL.push(name);
}); });
/* Dados operacionais não pertencem ao pacote público. Aparelhos existentes
   continuam lendo seu armazenamento local; aparelhos novos recebem quadras,
   culturas e estudos somente depois da leitura autenticada do workspace. */
var DD={};
