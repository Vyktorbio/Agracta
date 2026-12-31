/* ============================================================================
   GrausDiaCore — graus-dia e índices de estresse a partir do clima diário
   ----------------------------------------------------------------------------
   Pedido de uso: "calcular graus-dia e índices de estresse a partir do clima
   do estudo, para explicar atraso de sintoma ou de estádio".

   Um estádio que chega atrasado, ou um sintoma que demora a aparecer, quase
   sempre se explica pela temperatura que a planta (ou o patógeno) acumulou, e
   não pelos dias do calendário. Vinte dias a 18 °C não são vinte dias a 28 °C.
   Graus-dia põem os dois na mesma régua.

   Motor puro: entra a lista de dias da estação {data, temp_max, temp_min, ur,
   chuva} e a base da cultura; saem os números. Não lê estudo, não grava, não
   busca nada na rede.

   FÓRMULAS E FONTES

   1. Graus-dia, método de Ometto (padrão).
      OMETTO, J. C. Bioclimatologia vegetal. São Paulo: Agronômica Ceres, 1981.
      Tb = temperatura basal inferior, TB = superior, TM = máxima, Tm = mínima.
        Tb ≤ Tm < TM ≤ TB : GD = (TM − Tm)/2 + Tm − Tb
        Tm < Tb < TM ≤ TB : GD = (TM − Tb)² / [2 (TM − Tm)]
        TM ≤ Tb           : GD = 0
        Tb ≤ Tm < TB < TM : GD = [2 (TM − Tm)(Tm − Tb) + (TM − Tm)² − (TM − TB)²] / [2 (TM − Tm)]
        Tm < Tb < TB < TM : GD = [(TM − Tb)² − (TM − TB)²] / [2 (TM − Tm)]
      As cinco são a média de (T − Tb), com T limitada a TB, quando a
      temperatura anda em linha reta da mínima à máxima — o teste confere cada
      caso contra essa integral feita à mão, em passos de 0,001 °C. Dia
      inteiro acima de TB (Tm ≥ TB), que a tabela não lista, sai da mesma
      integral: GD = TB − Tb. Sem TB, conta-se como TB infinita.

   2. Graus-dia, método da média com cortes (alternativa).
      McMASTER, G. S.; WILHELM, W. W. Growing degree-days: one equation, two
      interpretations. Agricultural and Forest Meteorology, v. 87, p. 291-300,
      1997 — "método 2": a máxima e a mínima abaixo de Tb viram Tb antes da
      média. O corte superior (máxima acima de TB vira TB) é o do método
      modificado, 86/50 °F, do milho (GILMORE, E. C.; ROGERS, J. S. Heat units
      as a method of measuring maturity in corn. Agronomy Journal, v. 50,
      p. 611-615, 1958).
        GD = (min(max(TM, Tb), TB) + min(max(Tm, Tb), TB)) / 2 − Tb

   3. Temperaturas-base sugeridas (o técnico confere e troca no estudo).
      Milho 10 / 30 °C, soja 10 °C, algodão 15,6 °C, amendoim 13,3 °C, trigo
      4,4 °C: tabela 1 de FRAISSE, C. W.; PAULA-MORAES, S. V. Degree-days:
      growing, heating, and cooling. UF/IFAS Extension, publicação AE428, que
      usa 30 °C (86 °F) como corte do método modificado. Cana-de-açúcar
      18 / 38 °C: TERUEL et al. (1997), Scientia Agricola, valores usados nos
      estudos de graus-dia de cana com o método de Ometto.
      Cultivar e região mudam a base: o valor sugerido é ponto de partida,
      nunca verdade da cultivar.

   4. Déficit de pressão de vapor (DPV), em kPa.
      ALLEN, R. G. et al. Crop evapotranspiration. FAO Irrigation and Drainage
      Paper 56. Roma: FAO, 1998.
        e°(T) = 0,6108 · exp(17,27 T / (T + 237,3))      (eq. 11)
        es    = [e°(TM) + e°(Tm)] / 2                      (eq. 12)
        ea    = UR média / 100 · es                        (eq. 19)
        DPV   = es − ea
      A eq. 19 é a "menos recomendada" do boletim (usa só a UR média); é a
      que cabe no resumo diário da estação, e o texto diz isso.

   5. Maior sequência seca: o índice CDD da ETCCDI — maior número de dias
      seguidos com chuva abaixo de 1 mm.
      ZHANG, X. et al. Indices for monitoring changes in extremes based on
      daily temperature and precipitation data. WIREs Climate Change, v. 2,
      p. 851-870, 2011.

   6. Dias de calor e de frio para a cultura: dias com máxima acima de TB e
      dias com mínima abaixo de Tb. São contagens dos limites que a própria
      base declara, não um índice de literatura à parte.

   REGRAS

   1. DIA SEM LEITURA NÃO VIRA ZERO. Os graus-dia de um dia que a estação não
      registrou não entram, e o resultado diz quantos dias faltaram. Somar
      zero no lugar seria afirmar que fez frio.
   2. SEQUÊNCIA SECA NÃO ATRAVESSA BURACO. Um dia sem leitura interrompe a
      contagem: não se sabe se choveu. O resultado diz quando a maior
      sequência encostou num buraco ("pelo menos N dias").
   3. AS DUAS PONTAS ENTRAM, como na janela ambiental do proxy.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1';
  var LIMIAR_CHUVA=1.0;            /* mm — ETCCDI: dia seco é dia com menos de 1 mm */

  var FONTES={
    ometto:'Ometto (1981), Bioclimatologia vegetal',
    media:'McMaster & Wilhelm (1997), método 2, com corte superior de Gilmore & Rogers (1958)',
    ifas:'Fraisse & Paula-Moraes, UF/IFAS Extension AE428, tabela 1',
    teruel:'Teruel et al. (1997), Scientia Agricola',
    fao56:'FAO-56, Allen et al. (1998), eq. 11, 12 e 19',
    cdd:'Índice CDD da ETCCDI, Zhang et al. (2011)'
  };

  /* Chave sem acento, minúscula. "Algodão" -> "algodao"; "Cana-de-açúcar" -> "canadeacucar". */
  function chave(t){
    return String(t==null?'':t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
  }

  var BASES=[
    {cultura:'Milho', chaves:['milho','milhosafrinha','milhoverao','milhopipoca','milhodoce'], tb:10, tB:30, fonte:FONTES.ifas},
    {cultura:'Soja', chaves:['soja'], tb:10, tB:null, fonte:FONTES.ifas},
    {cultura:'Algodão', chaves:['algodao','algodoeiro'], tb:15.6, tB:null, fonte:FONTES.ifas},
    {cultura:'Amendoim', chaves:['amendoim'], tb:13.3, tB:null, fonte:FONTES.ifas},
    {cultura:'Trigo', chaves:['trigo'], tb:4.4, tB:null, fonte:FONTES.ifas},
    {cultura:'Cana-de-açúcar', chaves:['canadeacucar','cana','canaacucar'], tb:18, tB:38, fonte:FONTES.teruel}
  ];

  function baseDaCultura(nome){
    var k=chave(nome);
    if(!k) return null;
    for(var i=0;i<BASES.length;i++){
      var b=BASES[i];
      for(var j=0;j<b.chaves.length;j++){
        /* "Soja RR" e "Milho 2ª safra" também são soja e milho: o nome começa com a chave. */
        if(k===b.chaves[j] || k.indexOf(b.chaves[j])===0)
          return {cultura:b.cultura, tb:b.tb, tB:b.tB, fonte:b.fonte, sugerida:true};
      }
    }
    return null;
  }

  function num(v){
    if(v==null||v===''||typeof v==='boolean') return null;
    var x=(typeof v==='number')?v:Number(String(v).replace(',','.'));
    return isFinite(x)?x:null;
  }

  /* Base normalizada: Tb obrigatória; TB opcional e, se vier, maior que Tb. */
  function normalizarBase(b){
    if(!b) return null;
    var tb=num(b.tb), tB=num(b.tB);
    if(tb==null) return null;
    if(tB!=null && !(tB>tb)) tB=null;
    var metodo=(b.metodo==='media')?'media':'ometto';
    return {tb:tb, tB:tB, metodo:metodo, fonte:b.fonte||null, cultura:b.cultura||null, sugerida:!!b.sugerida};
  }

  function gdOmetto(TM, Tm, Tb, TB){
    if(TB==null) TB=Infinity;
    if(TM<Tm){ var t=TM; TM=Tm; Tm=t; }
    if(TM<=Tb) return 0;                                   /* dia inteiro abaixo da base */
    if(Tm>=TB) return TB-Tb;                               /* dia inteiro acima da superior */
    if(TM===Tm) return Math.min(TM,TB)-Tb;                 /* sem amplitude: a própria temperatura */
    var A=TM-Tm;
    if(Tm>=Tb && TM<=TB) return A/2+Tm-Tb;                                         /* caso 1 */
    if(Tm<Tb && TM<=TB) return (TM-Tb)*(TM-Tb)/(2*A);                              /* caso 2 */
    if(Tm>=Tb && TM>TB) return (2*A*(Tm-Tb)+A*A-(TM-TB)*(TM-TB))/(2*A);            /* caso 4 */
    return ((TM-Tb)*(TM-Tb)-(TM-TB)*(TM-TB))/(2*A);                                /* caso 5 */
  }

  function gdMedia(TM, Tm, Tb, TB){
    function corta(t){ t=Math.max(t,Tb); if(TB!=null) t=Math.min(t,TB); return t; }
    return (corta(TM)+corta(Tm))/2-Tb;
  }

  /* Graus-dia de um dia. null quando falta a máxima ou a mínima: sem as duas,
     nenhum dos métodos é o que a fonte descreve. */
  function gdDia(tmax, tmin, base){
    var b=normalizarBase(base); if(!b) return null;
    var TM=num(tmax), Tm=num(tmin);
    if(TM==null||Tm==null) return null;
    return b.metodo==='media'?gdMedia(TM,Tm,b.tb,b.tB):gdOmetto(TM,Tm,b.tb,b.tB);
  }

  function eSat(T){ return 0.6108*Math.exp(17.27*T/(T+237.3)); }   /* FAO-56 eq. 11, kPa */

  function dpvDia(tmax, tmin, ur){
    var TM=num(tmax), Tm=num(tmin), U=num(ur);
    if(TM==null||Tm==null||U==null||U<0||U>100) return null;
    var es=(eSat(TM)+eSat(Tm))/2;                                    /* eq. 12 */
    var ea=U/100*es;                                                 /* eq. 19 */
    return es-ea;
  }

  /* ---- datas (AAAA-MM-DD, sem fuso: só o calendário) ---- */
  function valida(iso){ return /^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')); }
  function _utc(iso){ return Date.UTC(+iso.slice(0,4), +iso.slice(5,7)-1, +iso.slice(8,10)); }
  function diasEntre(a, b){ return Math.round((_utc(b)-_utc(a))/86400000); }
  function somaDias(iso, n){
    var d=new Date(_utc(iso)+n*86400000);
    return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
  }
  function calendario(de, ate){
    var out=[]; if(!valida(de)||!valida(ate)||ate<de) return out;
    for(var d=de; d<=ate && out.length<4000; d=somaDias(d,1)) out.push(d);
    return out;
  }

  /* Lista do proxy -> mapa por data. Aceita os nomes do proxy (temp_max...) e
     os curtos (tmax...). Linhas sem data válida são ignoradas. */
  function porData(diario){
    var m={};
    (diario||[]).forEach(function(d){
      if(!d||!valida(d.data)) return;
      m[d.data]={
        tmax:num(d.temp_max!=null?d.temp_max:d.tmax),
        tmin:num(d.temp_min!=null?d.temp_min:d.tmin),
        ur:num(d.ur!=null?d.ur:d.humidity),
        chuva:num(d.chuva!=null?d.chuva:d.rain_day)
      };
    });
    return m;
  }

  function r1(v){ return v==null?null:Math.round(v*10)/10; }
  function r2(v){ return v==null?null:Math.round(v*100)/100; }

  /* Resumo de um intervalo [de, ate], as duas pontas inclusive. */
  function resumo(diario, base, de, ate){
    var b=normalizarBase(base);
    var m=porData(diario);
    var dias=calendario(de, ate);
    var gd=0, diasGd=0, semTemp=[], acima=0, abaixo=0, diasTemp=0;
    var dpvs=[], seca=0, maiorSeca=0, secaBorda=false, corrida=0, corridaBorda=false, diasChuvaLidos=0;
    dias.forEach(function(d, i){
      var x=m[d];
      if(x && x.tmax!=null && x.tmin!=null){
        diasTemp++;
        if(b){ gd+=gdDia(x.tmax, x.tmin, b); diasGd++; }
        if(b && b.tB!=null && x.tmax>b.tB) acima++;
        if(b && x.tmin<b.tb) abaixo++;
        var v=dpvDia(x.tmax, x.tmin, x.ur); if(v!=null) dpvs.push(v);
      } else semTemp.push(d);
      /* CDD: dia lido com menos de 1 mm soma; dia lido com chuva zera; dia sem
         leitura zera e marca que a sequência encostou num buraco. */
      if(x && x.chuva!=null){
        diasChuvaLidos++;
        if(x.chuva<LIMIAR_CHUVA){
          if(corrida===0) corridaBorda=(i===0)?false:!(m[dias[i-1]]&&m[dias[i-1]].chuva!=null);
          corrida++;
          var bordaFim=(i<dias.length-1)&&!(m[dias[i+1]]&&m[dias[i+1]].chuva!=null);
          if(corrida>maiorSeca || (corrida===maiorSeca && (corridaBorda||bordaFim) && !secaBorda)){
            maiorSeca=corrida; secaBorda=corridaBorda||bordaFim;
          }
        } else { corrida=0; corridaBorda=false; }
      } else { corrida=0; corridaBorda=false; }
    });
    var dpvMed=dpvs.length?dpvs.reduce(function(a,c){return a+c;},0)/dpvs.length:null;
    return {
      de:de, ate:ate, dias:dias.length,
      diasComTemperatura:diasTemp, diasSemTemperatura:semTemp,
      base:b,
      gd:(b&&diasGd?r1(gd):(b?0:null)),
      gdCompleto:(semTemp.length===0 && dias.length>0),
      diasAcimaTB:(b&&b.tB!=null?acima:null),
      diasAbaixoTb:(b?abaixo:null),
      dpvMedio:r2(dpvMed),
      dpvMax:(dpvs.length?r2(Math.max.apply(null,dpvs)):null),
      diasComDpv:dpvs.length,
      maiorSecaDias:(diasChuvaLidos?maiorSeca:null),
      maiorSecaEncostaEmFalha:!!secaBorda,
      diasComChuvaLida:diasChuvaLidos
    };
  }

  /* Graus-dia acumulados de `de` até cada data pedida (inclusive). */
  function acumulado(diario, base, de, datas){
    var b=normalizarBase(base); if(!b||!valida(de)) return {};
    var m=porData(diario), out={};
    var ordenadas=(datas||[]).filter(valida).slice().sort();
    if(!ordenadas.length) return out;
    var fim=ordenadas[ordenadas.length-1];
    var soma=0, faltas=0, k=0, cal=calendario(de, fim);
    while(k<ordenadas.length && ordenadas[k]<de){ out[ordenadas[k]]=null; k++; }
    for(var i=0;i<cal.length;i++){
      var d=cal[i], x=m[d];
      if(x && x.tmax!=null && x.tmin!=null) soma+=gdDia(x.tmax, x.tmin, b); else faltas++;
      while(k<ordenadas.length && ordenadas[k]===d){
        out[d]={gd:r1(soma), dias:i+1, diasSemLeitura:faltas};
        k++;
      }
    }
    ordenadas.forEach(function(d){ if(d<de && !out[d]) out[d]=null; });
    return out;
  }

  var API={VERSION:VERSION, FONTES:FONTES, BASES:BASES, LIMIAR_CHUVA:LIMIAR_CHUVA,
           chave:chave, baseDaCultura:baseDaCultura, normalizarBase:normalizarBase,
           gdOmetto:gdOmetto, gdMedia:gdMedia, gdDia:gdDia, eSat:eSat, dpvDia:dpvDia,
           valida:valida, diasEntre:diasEntre, somaDias:somaDias, calendario:calendario,
           porData:porData, resumo:resumo, acumulado:acumulado};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.GrausDiaCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
