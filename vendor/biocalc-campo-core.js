(function(root,factory){
  var api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  root.BioCalculoCampo=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";

  function parseNum(value){
    if(value===null||value===undefined||value==="")return 0;
    if(typeof value==='number')return Number.isFinite(value)?value:0;
    var cleaned=String(value).trim().replace(/\s+/g,"");
    var mPt=cleaned.match(/^([+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?)(?=$|[^\d.,])/);
    var mEn=!mPt&&cleaned.match(/^([+-]?[1-9]\d{0,2}(?:,\d{3})+\.\d+)(?=$|[^\d.,])/);
    if(mPt)cleaned=mPt[1].replace(/\./g,"");
    else if(mEn)cleaned=mEn[1].replace(/,/g,"");
    cleaned=cleaned.replace(",",".");
    var number=Number.parseFloat(cleaned);
    return Number.isFinite(number)?number:0;
  }

  /* Entradas numéricas de receita não admitem sufixos nem conversão parcial.
     O zero inicial distingue 0.033 (decimal) de 1.500 (milhar PT-BR).
     Em porcentagem o ponto é sempre decimal. */
  function parseStrictNumber(value,decimalOnly){
    if(typeof value==='number')return Number.isFinite(value)?value:NaN;
    var s=String(value==null?'':value).trim().replace(/\s+/g,'');
    if(!decimalOnly && /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(s))s=s.replace(/\./g,'');
    else if(!decimalOnly && /^[+-]?[1-9]\d{0,2}(?:,\d{3})+\.\d+$/.test(s))s=s.replace(/,/g,'');
    if(!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s))return NaN;
    var n=Number(s.replace(',','.'));
    return Number.isFinite(n)?n:NaN;
  }

  function round(value,places){
    var factor=Math.pow(10,places===undefined?8:places);
    return Math.round((value+Number.EPSILON)*factor)/factor;
  }

  /* Só campos realmente ausentes recebem padrão. Zero, negativo, fração de
     frasco e texto inválido precisam ser corrigidos, nunca arredondados. */
  function recipeInput(input){
    var out=Object.assign({},input||{});
    var fields=[['sprayVolume','volume de calda',null,false],
      ['plotLength','comprimento da parcela',null,true],['plotWidth','largura da parcela',null,true],
      ['numPlots','número de parcelas',1,false],['numBottles','número de frascos',1,false],
      ['deadVolumeMl','volume morto',0,false],['bottleCapacity','capacidade do frasco',0,false],
      ['minimumOperatingMl','carga mínima inicial',0,false]];
    fields.forEach(function(f){
      var raw=out[f[0]],missing=raw==null||String(raw).trim()==='';
      var n=missing&&f[2]!==null?f[2]:parseStrictNumber(raw,f[3]);
      var positive=f[2]===null||f[2]===1;
      if(!Number.isFinite(n)||(positive?n<=0:n<0))throw new Error('Confira '+f[1]+': informe um número '+(positive?'maior que zero':'igual ou maior que zero')+'.');
      if(f[2]===1&&!Number.isInteger(n))throw new Error('O '+f[1]+' deve ser inteiro.');
      out[f[0]]=n;
    });
    if(!Number.isFinite(out.plotLength*out.plotWidth*out.sprayVolume*out.numPlots+out.deadVolumeMl))throw new Error('Os valores excedem o limite numérico do cálculo.');
    return out;
  }

  /* Uma mesma unidade chega do protocolo de vários jeitos ("%", "%v/v",
     "% v/v", "ml/ha"). O núcleo trabalha com um identificador único para que
     uma grafia diferente nunca transforme adjuvante em dose por hectare. */
  function normalizeDoseUnit(unit){
    var raw=String(unit==null?"":unit).trim();
    var s=raw.toLowerCase().replace(/\s+/g,"");
    if(s==="%"||s==="%v/v"||s==="%vv")return"%";
    if(s==="l"||s==="l/ha"||s==="lha")return"L/ha";
    if(s==="ml"||s==="ml/ha"||s==="mlha")return"mL/ha";
    if(s==="kg"||s==="kg/ha"||s==="kgha")return"kg/ha";
    if(s==="g"||s==="g/ha"||s==="gha")return"g/ha";
    if(s==="mg"||s==="mg/ha"||s==="mgha")return"mg/ha";
    return raw;
  }

  function doseConfig(dose,unit){
    var numeric=parseNum(dose);
    unit=normalizeDoseUnit(unit);
    if(unit==="L/ha")return{perHa:numeric*1000,productUnit:"mL",concentrationUnit:"mL/L",liquid:true};
    if(unit==="mL/ha")return{perHa:numeric,productUnit:"mL",concentrationUnit:"mL/L",liquid:true};
    if(unit==="kg/ha")return{perHa:numeric*1000,productUnit:"g",concentrationUnit:"g/L",liquid:false};
    /* mg/ha segue a mesma base em GRAMA do g/ha: todo o resto do motor (lote,
       frasco, memória) já pensa em g, e formatAmount mostra em mg o que for
       menor que 1 g — 500 mg/ha numa parcela de 15 m² sai "0,75 mg". */
    if(unit==="mg/ha")return{perHa:numeric/1000,productUnit:"g",concentrationUnit:"g/L",liquid:false};
    return{perHa:numeric,productUnit:"g",concentrationUnit:"g/L",liquid:false};
  }

  function calculateTreatment(input){
    input=recipeInput(input);
    var unit=normalizeDoseUnit(input.doseUnit||"L/ha");
    if(['L/ha','mL/ha','g/ha','kg/ha','mg/ha'].indexOf(unit)<0)throw new Error('Unidade da dose não reconhecida.');
    var dose=parseStrictNumber(input.doseHa,false);
    if(!(dose>0))throw new Error('A dose deve ser um número maior que zero.');
    var cfg=doseConfig(dose,unit);
    var sprayVolume=parseNum(input.sprayVolume);
    var plotLength=parseNum(input.plotLength);
    var plotWidth=parseNum(input.plotWidth);
    var numPlots=Math.max(1,Math.round(parseNum(input.numPlots))||1);
    var numBottles=Math.max(1,Math.round(parseNum(input.numBottles))||1);
    var deadVolumeMl=Math.max(0,parseNum(input.deadVolumeMl));
    var bottleCapacity=Math.max(0,parseNum(input.bottleCapacity));

    if(cfg.perHa<=0)throw new Error("A dose deve ser maior que zero.");
    if(sprayVolume<=0)throw new Error("O volume de calda deve ser maior que zero.");
    if(plotLength<=0||plotWidth<=0)throw new Error("As dimensões da parcela devem ser maiores que zero.");

    var plotAreaM2=plotLength*plotWidth;
    var plotAreaHa=plotAreaM2/10000;
    var concentration=cfg.perHa/sprayVolume;
    var sprayPerPlotMl=sprayVolume*plotAreaHa*1000;
    var productPerPlot=cfg.perHa*plotAreaHa;
    var sprayPlotsOnlyMl=sprayPerPlotMl*numPlots;
    var productPlotsOnly=productPerPlot*numPlots;
    var deadProduct=concentration*(deadVolumeMl/1000);
    var minimumOperatingMl=Math.max(0,parseNum(input.minimumOperatingMl));
    var sprayTotalMl=Math.max(sprayPlotsOnlyMl+deadVolumeMl,minimumOperatingMl);
    var minimumAdditionMl=sprayTotalMl-sprayPlotsOnlyMl-deadVolumeMl;
    var productTotal=concentration*sprayTotalMl/1000;
    var sprayPerBottleMl=sprayTotalMl/numBottles;
    var productPerBottle=productTotal/numBottles;
    var waterPerBottleMl=cfg.liquid?Math.max(sprayPerBottleMl-productPerBottle,0):sprayPerBottleMl;
    var minBottles=bottleCapacity>0?Math.ceil(sprayTotalMl/(bottleCapacity*1000)):0;

    return{
      plotAreaM2:round(plotAreaM2),
      plotAreaHa:round(plotAreaHa),
      concentration:round(concentration),
      sprayPerPlotMl:round(sprayPerPlotMl),
      productPerPlot:round(productPerPlot),
      sprayPlotsOnlyMl:round(sprayPlotsOnlyMl),
      productPlotsOnly:round(productPlotsOnly),
      deadVolumeMl:round(deadVolumeMl),
      deadProduct:round(deadProduct),
      minimumOperatingMl:round(minimumOperatingMl),
      minimumAdditionMl:round(minimumAdditionMl),
      residualMl:round(sprayTotalMl-sprayPlotsOnlyMl),
      sprayTotalMl:round(sprayTotalMl),
      productTotal:round(productTotal),
      sprayPerBottleMl:round(sprayPerBottleMl),
      productPerBottle:round(productPerBottle),
      waterPerBottleMl:round(waterPerBottleMl),
      minBottles:minBottles,
      requestedBottles:numBottles,
      bottleCapacityL:round(bottleCapacity),
      productUnit:cfg.productUnit,
      concentrationUnit:cfg.concentrationUnit,
      liquid:cfg.liquid,
      liquidFits:!cfg.liquid||productTotal<=sprayTotalMl+1e-9,
      canPrepare:(!cfg.liquid||productTotal<=sprayTotalMl+1e-9)&&(minBottles===0||numBottles>=minBottles),
      bottleCapacityOk:minBottles===0||numBottles>=minBottles,
      /* Este retorno nunca teve lista de avisos; o campo é próprio para não
         mudar a forma do objeto para quem já o consome. */
      bottleCapacityWarning:bottleTooLargeWarning(sprayTotalMl,bottleCapacity,formatAmount)
    };
  }

  /* CAPACIDADE IMPLAUSÍVEL. O motor só sabia reclamar de frasco PEQUENO demais —
     o que não cabe. Frasco grande demais passava calado, e é justamente por ali
     que entra o erro de unidade: "1900" digitado pensando em mililitros vira
     1.900 L, o preparo de 318 mL cabe folgado e nada denuncia.

     APONTA, NÃO BLOQUEIA: um frasco muito maior que o preparo pode ser
     legítimo (1 L num costal de 20 L são 20×). Só quando o recipiente comporta
     mais de cem preparos inteiros é que a unidade vira a explicação mais
     provável — e ainda assim o texto pergunta, não afirma. */
  function bottleTooLargeWarning(sprayTotalMl,bottleCapacityL,formatAmount){
    if(!(bottleCapacityL>0)||!(sprayTotalMl>0))return null;
    var capMl=bottleCapacityL*1000;
    /* "mais de cem preparos" é para valer: exatamente cem ainda passa. O
       epsilon existe porque 31,8 L × 1000 não dá 31800 redondo em ponto
       flutuante, e um limite que oscila com o arredondamento não é limite. */
    if(capMl <= sprayTotalMl*100*(1+1e-9)) return null;
    return "O frasco declarado ("+formatAmount(capMl,"mL")+") comporta "+
      Math.floor(capMl/sprayTotalMl)+" preparos inteiros deste. Se o número foi digitado em mililitros, "+
      "a capacidade seria "+formatAmount(bottleCapacityL,"mL")+" — confira a unidade antes de preparar.";
  }

  function calculateCalibration(input){
    input=input||{};
    var measured=Math.max(1,Math.min(6,Math.round(parseNum(input.measuredNozzles))||1));
    var totalNozzles=Math.max(1,Math.round(parseNum(input.totalNozzles))||1);
    var spacing=parseNum(input.nozzleSpacing);
    var sprayVolume=parseNum(input.sprayVolume);
    var plotLength=parseNum(input.plotLength);
    var readings=Array.isArray(input.readings)?input.readings:[];
    var perNozzle=[];

    for(var i=0;i<measured;i++){
      var row=Array.isArray(readings[i])?readings[i]:[];
      var valid=row.map(parseNum).filter(function(value){return value>0;});
      var average30=valid.length?valid.reduce(function(sum,value){return sum+value;},0)/valid.length:0;
      perNozzle.push({
        nozzle:i+1,
        readings:row.map(parseNum),
        validReadings:valid.length,
        averageMl30s:round(average30),
        averageLmin:round(average30*2/1000)
      });
    }

    var validNozzles=perNozzle.filter(function(item){return item.averageMl30s>0;});
    var generalAverageMl30s=validNozzles.length?
      validNozzles.reduce(function(sum,item){return sum+item.averageMl30s;},0)/validNozzles.length:0;
    var generalAverageLmin=generalAverageMl30s*2/1000;
    var cv=null;
    if(validNozzles.length>=2){
      var variance=validNozzles.reduce(function(sum,item){
        return sum+Math.pow(item.averageMl30s-generalAverageMl30s,2);
      },0)/validNozzles.length;
      cv=generalAverageMl30s>0?(Math.sqrt(variance)/generalAverageMl30s)*100:null;
    }
    var totalFlow=generalAverageLmin*totalNozzles;
    var boomWidth=totalNozzles*spacing;
    var speedKmh=sprayVolume>0&&spacing>0?(600*generalAverageLmin)/(sprayVolume*spacing):0;
    var speedMs=speedKmh/3.6;
    var passTimeSeconds=speedMs>0&&plotLength>0?plotLength/speedMs:0;

    return{
      measuredNozzles:measured,
      totalNozzles:totalNozzles,
      perNozzle:perNozzle,
      validNozzles:validNozzles.length,
      generalAverageMl30s:round(generalAverageMl30s),
      generalAverageLmin:round(generalAverageLmin),
      coefficientVariationPct:cv===null?null:round(cv),
      estimatedTotalFlowLmin:round(totalFlow),
      boomWidthM:round(boomWidth),
      speedKmh:round(speedKmh),
      speedMs:round(speedMs),
      passTimeSeconds:round(passTimeSeconds)
    };
  }

  /* ======================= MISTURA (dois ou mais componentes) =======================
     O app já escreve mistura como texto, com " + " separando: produto
     "Sankari + Silwet", dose "1,5 L + 0,033%". Só a conta é que não sabia ler:
     parseNum("1,5 L + 0,033%") devolve 1,5 e o adjuvante sumia CALADO — e uma
     dose "0,20%" virava 0,2 L/ha, 33× a real. O que falta é isto:

       1. ler cada componente com a SUA base;
       2. aceitar % v/v, que é como todo adjuvante é dosado;
       3. deixar o veículo (o que completa o volume) ser óleo, não só água.

     Base de cada componente:
       "area" — L/ha, mL/ha, g/ha, kg/ha, mg/ha: dose por hectare, independe da calda.
       "pct"  — % v/v SOBRE A CALDA FINAL. 0,2% em 3 L/ha de calda = 6 mL/ha.

     O veículo não é dose: é o resto. Volume de calda menos a soma dos líquidos.
     É por isso que ele precisa ser nomeado — em metade dos tratamentos de drone
     o resto é óleo de soja, e chamar isso de "água" no preparo é erro de bancada. */

  var DOSE_UNITS=["L/ha","mL/ha","g/ha","kg/ha","mg/ha","%"];

  /* Uma dose isolada: "1,5 L" -> {valor:1.5, unidade:"L/ha"}; "0,033%" -> pct.
     Sem unidade escrita, cai em `fallbackUnit` (o que o estudo declarou). */
  function parseDose(raw,fallbackUnit){
    var s=String(raw==null?"":raw).trim();
    if(!s)return null;
    var m=s.replace(/\s/g,'').match(/^([+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:e[+-]?\d+)?)(.*)$/i);
    if(!m)return{valor:NaN,unidade:'',texto:s,erro:'Dose inválida: "'+s+'".'};
    /* Sem `||'L/ha'`. O fallback é o que o ESTUDO declarou; quando o estudo não
       declarou nada ele chega vazio, e vazio tem de virar recusa, não litro.
       Era este `||'L/ha'`, no fundo do motor, que fazia uma dose de 10 g/ha
       ser preparada como 10 L/ha mesmo depois de a tela parar de chutar. */
    var unidade=normalizeDoseUnit(m[2]||fallbackUnit||'');
    var valor=parseStrictNumber(m[1],unidade==='%');
    var erro=null;
    if(!unidade) erro='A dose "'+s+'" está sem unidade e o estudo não declarou nenhuma. '+
      'Declare a unidade da dose (L/ha, mL/ha, g/ha, kg/ha ou mg/ha) — entre L/ha e g/ha há mil vezes de diferença.';
    else if(DOSE_UNITS.indexOf(unidade)<0) erro='Unidade não reconhecida em "'+s+'". Use L/ha, mL/ha, g/ha, kg/ha, mg/ha ou % v/v.';
    if(!Number.isFinite(valor))erro='Número inválido na dose "'+s+'".';
    return{valor:valor,unidade:unidade,texto:s,erro:erro};
  }

  /* Casa "A + B" com "1,5 L + 0,033%". Devolve {components, problems}.
     NUNCA adivinha: se a contagem não bate, o problema é relatado e quem chama
     decide — o pecado antigo era justamente seguir em frente em silêncio. */
  function partesTopo(txt,nomesConhecidos){
    var s=String(txt==null?"":txt);
    var protegidos=false;
    if(Array.isArray(nomesConhecidos)&&nomesConhecidos.length){
      var lista=nomesConhecidos.map(function(n){return String(n==null?"":n).trim();})
        .filter(function(n){return n.indexOf("+")>=0;})
        .sort(function(a,b){return b.length-a.length;});
      lista.forEach(function(nome){
        var escNome=nome.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
        var re=new RegExp("(^|[+\\s])("+escNome+")(?=($|\\s*\\+|\\s))","gi");
        s=s.replace(re,function(_,pre,hit){
          protegidos=true;
          return pre+hit.replace(/\+/g,"\uE000");
        });
      });
    }
    var temBinarioEsp=false,nivel=0;
    for(var j=0;j<s.length;j++){
      var c0=s.charAt(j);
      if(c0==="("||c0==="[")nivel++;else if((c0===")"||c0==="]")&&nivel>0)nivel--;
      else if(c0==="+"&&nivel===0&&j>0&&/\s/.test(s.charAt(j-1))&&j+1<s.length&&/\s/.test(s.charAt(j+1))){
        temBinarioEsp=true;break;
      }
    }
    var out=[],cur="";nivel=0;
    for(var k=0;k<s.length;k++){
      var ch=s.charAt(k);
      if(ch==="("||ch==="[")nivel++;else if((ch===")"||ch==="]")&&nivel>0)nivel--;
      var sep=false;
      if(ch==="+"&&nivel===0){
        if(temBinarioEsp) sep=(k>0&&/\s/.test(s.charAt(k-1))&&k+1<s.length&&/\s/.test(s.charAt(k+1)));
        else sep=!/^\s*$/.test(s.slice(k+1));
      }
      if(sep){out.push(cur);cur="";}else cur+=ch;
    }
    out.push(cur);
    return out.map(function(x){return (protegidos?x.replace(/\uE000/g,"+"):x).trim();}).filter(function(x){return x!=="";});
  }
  function parseComponents(produtoTxt,doseTxt,fallbackUnit,opts){
    var SEP=/\s\+\s|\s*\+\s*/;
    /* "+" dentro de parênteses é composição do produto, não mistura:
       "Padrão comercial (protioconazol + trifloxistrobina)" é UM produto, e
       virava dois — o segundo, "trifloxistrobina)", sem dose e com aviso. */
    var nomes=partesTopo(String(produtoTxt==null?"":produtoTxt),opts&&opts.itensConhecidos)
      .map(function(x){return x.trim();}).filter(function(x){return x!=="";});
    var doses=String(doseTxt==null?"":doseTxt).split(SEP)
      .map(function(x){return x.trim();}).filter(function(x){return x!=="";});
    /* PRODUTO DO BANCO DE ITENS É UM PRODUTO SÓ, qualquer que seja o nome.
       "Azoxistrobina + Ciproconazol SC Albaugh 02" escolhido no banco virava dois
       componentes, o segundo sem dose: o tratamento saía "não prepare", a memória
       gravava o tratamento sem preparo e o lote não era baixado (rodada de
       22/12). Quem chama diz `umProduto` quando o tratamento aponta um item. */
    if(opts&&opts.umProduto&&doses.length<=1&&nomes.length>1){
      nomes=[String(produtoTxt).trim()];
    }
    var problems=[];
    if(doses.length===0)return{components:[],problems:["Sem dose."]};
    if(nomes.length===0)nomes=doses.map(function(_,i){return"Componente "+(i+1);});
    if(nomes.length!==doses.length){
      problems.push("A mistura tem "+nomes.length+" produto(s) e "+doses.length+
        " dose(s). Escreva na mesma ordem, separados por \" + \".");
    }
    var n=Math.max(nomes.length,doses.length);
    var comps=[],semDose=[];
    for(var i=0;i<n;i++){
      var d=parseDose(doses[i],fallbackUnit);
      if(!d){
        /* NOME DECLARADO SEM DOSE AO LADO. Ele não entra na conta — dose nenhuma
           é quantidade nenhuma, e arbitrar uma seria o pecado que este motor não
           comete. Mas ele também não pode SUMIR, e sumia: "Azoxistrobina +
           Benzovindiflupir 300 SC" com uma dose só virava, na receita da
           bancada, a linha "Azoxistrobina" — metade do nome, sem nada dizendo
           que era metade. Quem lê prepara o que está escrito.

           Sai daqui NOMEADO, separado dos componentes, para a tela poder
           mostrá-lo sem quantidade nenhuma. */
        if(nomes[i])semDose.push(nomes[i]);
        continue;
      }
      if(d.erro)problems.push(d.erro);
      if(!(d.valor>0))problems.push("Dose \""+(doses[i]||"")+"\" não é um número maior que zero.");
      comps.push({nome:nomes[i]||("Componente "+(i+1)),valor:d.valor,unidade:d.unidade,texto:d.texto});
    }
    if(semDose.length){
      problems.push("Sem dose ao lado: "+semDose.map(function(x){return '"'+x+'"';}).join(", ")+
        ". Não entra no cálculo: sem dose não há quantidade, e arbitrar uma seria inventar.");
    }
    return{components:comps,problems:problems,semDose:semDose};
  }

  /* Receita nova do Agracta: cada componente já tem identidade, dose e unidade.
     Ela manda sobre as strings legadas `produto` e `dose`. Além de evitar partir
     texto de novo, conserva item, lote e origem da dose até a memória BPL. */
  function parseStructuredComponents(source,fallbackUnit){
    var list=Array.isArray(source)?source:[];
    var problems=[],comps=[];
    if(!list.length)return{components:[],problems:["Sem componentes na receita."],source:"structured"};
    list.forEach(function(c,i){
      c=c||{};
      var nome=String(c.nome||c.name||("Componente "+(i+1))).trim()||("Componente "+(i+1));
      var raw=(c.valor!==undefined&&c.valor!==null)?c.valor:c.dose;
      var unidade=normalizeDoseUnit(c.unidade||c.unit||c.type||fallbackUnit);
      var valor=parseStrictNumber(raw,unidade==='%');
      if(DOSE_UNITS.indexOf(unidade)<0){
        var _escrita=String(c.unidade||c.unit||c.type||"").trim();
        problems.push(_escrita
          ? "Unidade \""+_escrita+"\" não reconhecida em "+nome+"."
          : "O componente "+nome+" está sem unidade e o estudo não declarou nenhuma. "+
            "Declare a unidade da dose (L/ha, mL/ha, g/ha, kg/ha ou mg/ha).");
        /* Antes o último recurso era `unidade="L/ha"`: o problema ia para a
           lista E a conta seguia em litros assim mesmo. Componente sem unidade
           reconhecida fica SEM unidade; `problems` já barra o preparo, e agora
           nenhum número sai calculado por baixo do aviso. */
        unidade=normalizeDoseUnit(fallbackUnit);
        if(DOSE_UNITS.indexOf(unidade)<0)unidade="";
      }
      if(!(valor>0))problems.push("A dose de "+nome+" deve ser maior que zero.");
      comps.push({
        id:c.id||null,itemId:c.itemId||null,nome:nome,valor:valor,unidade:unidade,
        texto:String(raw==null?"":raw)+(unidade?(" "+(unidade==="%"?"% v/v":unidade)):""),
        doseRef:c.doseRef||null,loteRef:c.loteRef||null
      });
    });
    return{components:comps,problems:problems,source:"structured"};
  }

  /* mL (ou g) por hectare de UM componente, dado o volume de calda em L/ha. */
  function perHaOf(comp,sprayVolumeLha){
    if(comp.unidade==="%")return{perHa:parseNum(comp.valor)*10*parseNum(sprayVolumeLha),unit:"mL",liquid:true};
    var cfg=doseConfig(comp.valor,comp.unidade);
    return{perHa:cfg.perHa,unit:cfg.productUnit,liquid:cfg.liquid};
  }

  function calculateMixture(input){
    input=recipeInput(input);
    var comps=Array.isArray(input.components)?input.components:[];
    var sprayVolume=parseNum(input.sprayVolume);
    var plotLength=parseNum(input.plotLength);
    var plotWidth=parseNum(input.plotWidth);
    var numPlots=Math.max(1,Math.round(parseNum(input.numPlots))||1);
    var numBottles=Math.max(1,Math.round(parseNum(input.numBottles))||1);
    var deadVolumeMl=Math.max(0,parseNum(input.deadVolumeMl));
    var bottleCapacity=Math.max(0,parseNum(input.bottleCapacity));
    var carrier=String(input.carrier||"Água").trim()||"Água";

    if(!comps.length)throw new Error("Nenhum componente para calcular.");
    comps=comps.map(function(c){return Object.assign({},c,{
      valor:c.valor!=null?c.valor:c.dose,
      unidade:normalizeDoseUnit(c.unidade||c.unit||c.type)
    });});
    comps.forEach(function(c){
      var un=normalizeDoseUnit(c.unidade);
      if(DOSE_UNITS.indexOf(un)<0)throw new Error('Unidade não reconhecida em '+(c.nome||'componente')+'.');
      if(!(parseStrictNumber(c.valor,un==='%')>0))throw new Error('A dose de '+(c.nome||'componente')+' precisa ser um número válido maior que zero.');
    });
    comps=comps.map(function(c){return Object.assign({},c,{valor:parseStrictNumber(c.valor,normalizeDoseUnit(c.unidade)==='%'),unidade:normalizeDoseUnit(c.unidade)});});
    if(sprayVolume<=0)throw new Error("O volume de calda deve ser maior que zero.");
    if(plotLength<=0||plotWidth<=0)throw new Error("As dimensões da parcela devem ser maiores que zero.");

    var plotAreaHa=(plotLength*plotWidth)/10000;
    var sprayPerPlotMl=sprayVolume*plotAreaHa*1000;
    var minimumOperatingMl=Math.max(0,parseNum(input.minimumOperatingMl));
    var appliedMl=sprayPerPlotMl*numPlots;
    var sprayTotalMl=Math.max(appliedMl+deadVolumeMl,minimumOperatingMl);
    var sprayPerBottleMl=sprayTotalMl/numBottles;
    var haTotal=sprayVolume>0?(sprayTotalMl/1000)/sprayVolume:0; /* ha equivalentes na calda preparada */

    var liquidoMl=0,itens=[];
    comps.forEach(function(c){
      var p=perHaOf(c,sprayVolume);
      var total=p.perHa*haTotal;
      if(p.liquid)liquidoMl+=total;
      itens.push({
        id:c.id||null,itemId:c.itemId||null,doseRef:c.doseRef||null,loteRef:c.loteRef||null,
        nome:c.nome,unidade:normalizeDoseUnit(c.unidade),dose:parseNum(c.valor),liquid:p.liquid,
        perHa:round(p.perHa),unit:p.unit,
        concentration:round(sprayVolume>0?p.perHa/sprayVolume:0),
        concentrationUnit:p.liquid?"mL/L":"g/L",
        /* A MESMA dose lida do outro jeito. Uma % só vira quantidade depois de
           saber o volume: 0,25% é 7,5 mL/ha a 3 L/ha e 375 mL/ha a 150 L/ha —
           50× de diferença escrevendo igual. E uma dose por área tem uma % que
           lhe corresponde naquele volume. Guardar as duas leituras deixa a
           troca de volume visível em vez de silenciosa.
           Só faz sentido para líquido: sólido não tem v/v. */
        pctCalda:p.liquid&&sprayVolume>0?round((p.perHa/(sprayVolume*1000))*100):null,
        perPlot:round(p.perHa*plotAreaHa),
        total:round(total),
        perBottle:round(total/numBottles)
      });
    });

    var carrierTotalMl=sprayTotalMl-liquidoMl;
    var warnings=[];
    if(carrierTotalMl<0){
      warnings.push("Os líquidos somam "+round(liquidoMl/1000,3)+" L e a calda tem só "+
        round(sprayTotalMl/1000,3)+" L. Não cabe "+carrier.toLowerCase()+" nenhum: revise dose ou volume de calda.");
    }
    var minBottles=bottleCapacity>0?Math.ceil(sprayTotalMl/(bottleCapacity*1000)):0;
    itens.forEach(function(c){
      if(c.liquid&&c.perBottle>0&&c.perBottle<0.02){
        warnings.push(c.nome+": "+formatAmount(c.perBottle,"mL")+
          " por frasco é um volume muito pequeno. Confira se o instrumento mede essa faixa ou use uma diluição intermediária validada.");
      }
    });
    var _big=bottleTooLargeWarning(sprayTotalMl,bottleCapacity,formatAmount);
    if(_big) warnings.push(_big);
    var liquidFits=carrierTotalMl>=-0.000001;
    var bottleCapacityOk=minBottles===0||numBottles>=minBottles;

    return{
      components:itens,
      carrier:{nome:carrier,total:round(Math.max(carrierTotalMl,0)),
               perBottle:round(Math.max(carrierTotalMl,0)/numBottles),unit:"mL"},
      liquidTotalMl:round(liquidoMl),
      liquidFractionPct:round(sprayTotalMl>0?(liquidoMl/sprayTotalMl)*100:0),
      plotAreaHa:round(plotAreaHa),
      sprayPerPlotMl:round(sprayPerPlotMl),
      sprayTotalMl:round(sprayTotalMl),
      sprayPerBottleMl:round(sprayPerBottleMl),
      deadVolumeMl:round(deadVolumeMl),
      minimumOperatingMl:round(minimumOperatingMl),
      minimumAdditionMl:round(sprayTotalMl-appliedMl-deadVolumeMl),
      appliedMl:round(appliedMl),
      residualMl:round(sprayTotalMl-appliedMl),
      hectaresTotal:round(haTotal),
      minBottles:minBottles,
      requestedBottles:numBottles,
      liquidFits:liquidFits,
      bottleCapacityOk:bottleCapacityOk,
      canPrepare:liquidFits&&bottleCapacityOk,
      warnings:warnings
    };
  }

  function stableStringify(value){
    if(value===null||typeof value!=="object")return JSON.stringify(value);
    if(Array.isArray(value))return"["+value.map(stableStringify).join(",")+"]";
    return"{"+Object.keys(value).sort().map(function(key){
      return JSON.stringify(key)+":"+stableStringify(value[key]);
    }).join(",")+"}";
  }

  function formatBR(value,places){
    if(value===null||value===undefined||!Number.isFinite(Number(value)))return"-";
    return Number(value).toLocaleString("pt-BR",{
      minimumFractionDigits:places,
      maximumFractionDigits:places
    });
  }

  /* Formatação operacional: precisão interna não muda, mas a bancada deixa de ver
     "0,54 mL" ou "6,600 mL" quando o instrumento real lê 540 µL e 6,6 mL. */
  function formatSmartBR(value,maxPlaces){
    if(value===null||value===undefined||!Number.isFinite(Number(value)))return"-";
    var n=Number(value),lim=(maxPlaces==null?3:Math.max(0,maxPlaces));
    if(Math.abs(n)<1e-12)n=0;
    return n.toLocaleString("pt-BR",{minimumFractionDigits:0,maximumFractionDigits:lim});
  }

  function formatAmount(value,unit){
    var n=Number(value);
    if(!Number.isFinite(n))return"-";
    var a=Math.abs(n),u=String(unit||"");
    if(u==="mL"){
      if(a>=1000)return formatSmartBR(n/1000,3)+" L";
      if(a>0&&a<1)return formatSmartBR(n*1000,3)+" µL";
      return formatSmartBR(n,3)+" mL";
    }
    if(u==="g"){
      if(a>=1000)return formatSmartBR(n/1000,3)+" kg";
      if(a>0&&a<1)return formatSmartBR(n*1000,3)+" mg";
      return formatSmartBR(n,3)+" g";
    }
    return formatSmartBR(n,3)+(u?(" "+u):"");
  }

  function doseUnitLabel(unit){ return normalizeDoseUnit(unit)==="%"?"% v/v":normalizeDoseUnit(unit); }

  /* Versao do motor. Vai gravada na memoria de calculo de cada aplicacao: sem
     ela, um resultado guardado em 2026 nao teria como ser reconferido depois que
     a formula mudasse. Subir aqui sempre que o calculo mudar de resultado. */
  var VERSION="1.4.0";

  return{
    VERSION:VERSION,
    parseNum:parseNum,
    parseStrictNumber:parseStrictNumber,
    calculateTreatment:calculateTreatment,
    calculateCalibration:calculateCalibration,
    parseDose:parseDose,
    parseComponents:parseComponents,
    partesMistura:partesTopo,
    parseStructuredComponents:parseStructuredComponents,
    normalizeDoseUnit:normalizeDoseUnit,
    doseUnitLabel:doseUnitLabel,
    calculateMixture:calculateMixture,
    DOSE_UNITS:DOSE_UNITS,
    stableStringify:stableStringify,
    formatBR:formatBR,
    formatSmartBR:formatSmartBR,
    formatAmount:formatAmount
  };
});
