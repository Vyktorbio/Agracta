/* ============================================================================
   FotosDriveCore — cópia das fotos no Google Drive de cada pessoa (lacuna L9)
   ----------------------------------------------------------------------------
   As fotos do estudo moram no aparelho (vendor/fotos-store.js) e o servidor do
   Agracta não guarda foto nenhuma: "eu não posso sobrecarregar o servidor".
   Perder o aparelho era perder as fotos. Esta peça manda uma CÓPIA de cada foto
   para o Google Drive da própria pessoa, quando ela liga a opção (vem
   desligada) e toca em Enviar.

   - Escopo drive.file: o Agracta só enxerga as pastas e arquivos que ele mesmo
     criou no Drive. Não lê nem lista o resto do Drive da pessoa.
   - A foto no aparelho não muda: o Drive é cópia. Apagar de um lado não apaga
     do outro.
   - Pastas: "Agracta - fotos" / <código do estudo>. Nome do arquivo:
     <estudo>_<tratamento>_R<rep>_<data>_<id>.jpg — dá para achar sem o app.
   - O que já foi enviado fica anotado no aparelho (chave da foto → id no
     Drive), e foto anotada não sobe de novo.

   Motor puro: recebe fetch, o token e onde anotar; o teste roda no Node.
   ============================================================================ */
(function(root){
  'use strict';
  var API='https://www.googleapis.com/drive/v3/files';
  var UPLOAD='https://www.googleapis.com/upload/drive/v3/files';
  var PASTA_RAIZ='Agracta - fotos';
  var PASTA_MIME='application/vnd.google-apps.folder';
  var MULTIPART_MAX=5*1024*1024;

  function limpo(s, max){
    return String(s==null?'':s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'-').replace(/\s+/g,' ').trim().slice(0, max||80);
  }
  function extensao(tipo){
    return ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/heic':'heic','image/heif':'heif'})[String(tipo||'').toLowerCase()]||'jpg';
  }
  function nomeArquivo(foto, codigo){
    var p=[limpo(codigo||'estudo',40)];
    if(foto.treatment!=null && foto.treatment!=='') p.push(limpo(/^\d+$/.test(String(foto.treatment))?'T'+foto.treatment:foto.treatment,20));
    if(foto.rep!=null && foto.rep!=='') p.push('R'+limpo(foto.rep,8));
    var dia=String(foto.date||foto.createdAt||'').slice(0,10);
    if(dia) p.push(limpo(dia,10));
    p.push(limpo(String(foto.id||'').slice(0,8),8));
    return p.filter(Boolean).join('_')+'.'+extensao(foto.type||(foto.blob&&foto.blob.type));
  }
  function descricao(foto, codigo){
    var l=['Agracta · estudo '+(codigo||'')];
    if(foto.treatment!=null) l.push('Tratamento '+foto.treatment+(foto.rep!=null?' · repetição '+foto.rep:''));
    if(foto.plot) l.push('Parcela '+foto.plot);
    if(foto.date) l.push('Data '+foto.date);
    if(foto.createdAt) l.push('Tirada em '+foto.createdAt);
    return l.join('\n');
  }
  function aspas(s){ return "'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'"; }

  function ErroDrive(msg, status, parar){ var e=new Error(msg); e.status=status; e.parar=!!parar; return e; }
  function explicar(status, corpo){
    var m=((corpo||{}).error||{}).message||'', r=(((corpo||{}).error||{}).errors||[{}])[0].reason||'';
    if(status===403 && /storageQuota|quotaExceeded/i.test(r+m)) return ErroDrive('O Google Drive desta conta está cheio. Libere espaço no Drive e tente de novo.', status, true);
    if(status===403 && /accessNotConfigured|has not been used|disabled/i.test(r+m)) return ErroDrive('A API do Google Drive não está ligada no projeto do Agracta. O administrador precisa ligá-la.', status, true);
    if(status===403 && /rateLimit|userRateLimit/i.test(r+m)) return ErroDrive('O Google pediu para ir mais devagar. Tente de novo em alguns minutos.', status, true);
    if(status===401) return ErroDrive('A autorização do Google expirou.', status, false);
    return ErroDrive('O Google Drive recusou ('+status+(m?': '+m:'')+').', status, status>=400 && status<500 && status!==408 && status!==429 ? false : true);
  }

  function criar(o){
    var fetchFn=o.fetch, obterToken=o.token, anotacoes=o.anotacoes;
    var token=null;
    if(!anotacoes.pastas) anotacoes.pastas={};
    if(!anotacoes.enviadas) anotacoes.enviadas={};

    /* Sem autorização (a pessoa fechou a janela do Google, por exemplo) para
       tudo: não adianta pedir de novo a cada foto. */
    function pedirToken(renovar){
      return Promise.resolve().then(function(){ return obterToken(renovar); }).then(function(t){
        if(!t) throw new Error('sem token');
        return t;
      }).catch(function(e){
        throw ErroDrive('Sem autorização do Google Drive'+(e&&e.message&&e.message!=='sem token'?' ('+e.message+')':'')+'.', 401, true);
      });
    }
    function chamar(url, opcoes, renovou){
      return (token?Promise.resolve(token):pedirToken(false)).then(function(t){
        token=t;
        var h=Object.assign({}, opcoes.headers||{}, {Authorization:'Bearer '+t});
        return fetchFn(url, Object.assign({}, opcoes, {headers:h}));
      }).then(function(r){
        if(r.status===401 && !renovou){
          token=null;
          return pedirToken(true).then(function(t){ token=t; return chamar(url, opcoes, true); });
        }
        return r;
      });
    }
    function json(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(!r.ok) throw explicar(r.status, j);
        return j;
      });
    }
    /* Pasta pelo nome, dentro de `pai` (ou na raiz). Só acha as que o próprio
       Agracta criou (drive.file); se não acha, cria. Fica anotada. */
    function pasta(nome, pai){
      var chave=(pai||'raiz')+'/'+nome;
      if(anotacoes.pastas[chave]) return Promise.resolve(anotacoes.pastas[chave]);
      var q='name = '+aspas(nome)+" and mimeType = '"+PASTA_MIME+"' and trashed = false"+(pai?' and '+aspas(pai)+' in parents':'');
      return chamar(API+'?q='+encodeURIComponent(q)+'&fields=files(id)&spaces=drive&pageSize=1', {method:'GET'}).then(json).then(function(j){
        if(j.files && j.files[0]) return j.files[0].id;
        var meta={name:nome, mimeType:PASTA_MIME};
        if(pai) meta.parents=[pai];
        return chamar(API+'?fields=id', {method:'POST', headers:{'Content-Type':'application/json; charset=UTF-8'}, body:JSON.stringify(meta)})
          .then(json).then(function(c){ return c.id; });
      }).then(function(id){ anotacoes.pastas[chave]=id; return id; });
    }
    function multipart(blob, meta, tipo){
      var b='agracta'+Math.random().toString(36).slice(2);
      var corpo=new Blob(['--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+b+'\r\nContent-Type: '+tipo+'\r\n\r\n', blob, '\r\n--'+b+'--\r\n']);
      return chamar(UPLOAD+'?uploadType=multipart&fields=id', {method:'POST', headers:{'Content-Type':'multipart/related; boundary='+b}, body:corpo}).then(json);
    }
    /* Foto grande: envio em duas etapas (o Google pede acima de 5 MB). Se o
       navegador não entregar o endereço da segunda etapa, vai inteira. */
    function retomavel(blob, meta, tipo){
      return chamar(UPLOAD+'?uploadType=resumable&fields=id', {method:'POST', headers:{'Content-Type':'application/json; charset=UTF-8',
        'X-Upload-Content-Type':tipo}, body:JSON.stringify(meta)}).then(function(r){
        if(!r.ok) return json(r);
        var onde=r.headers && r.headers.get && r.headers.get('Location');
        if(!onde) return multipart(blob, meta, tipo);
        return fetchFn(onde, {method:'PUT', headers:{'Content-Type':tipo}, body:blob}).then(json);
      });
    }
    function enviarFoto(foto, codigo){
      var tipo=foto.type||(foto.blob&&foto.blob.type)||'image/jpeg';
      return pasta(PASTA_RAIZ, null).then(function(raiz){ return pasta(limpo(codigo||'Sem estudo',80), raiz); }).then(function(p){
        var meta={name:nomeArquivo(foto, codigo), parents:[p], description:descricao(foto, codigo)};
        return (foto.blob.size>MULTIPART_MAX?retomavel:multipart)(foto.blob, meta, tipo);
      }).then(function(j){ return j.id; });
    }

    /* `pendentes`: [{chave, codigo, ler: () => Promise<linha da foto>}]. Lê e
       envia uma de cada vez (o celular não segura cem fotos na memória). */
    function enviarPendentes(pendentes, aoProgresso){
      var feitas=0, falhas=[], parou=null, i=0;
      function proxima(){
        if(parou || i>=pendentes.length) return Promise.resolve({enviadas:feitas, falhas:falhas, parou:parou});
        var p=pendentes[i++];
        if(anotacoes.enviadas[p.chave]) return proxima();
        return Promise.resolve(p.ler()).then(function(foto){
          if(!foto || !foto.blob) throw ErroDrive('A foto não está mais neste aparelho.', 0, false);
          return enviarFoto(foto, p.codigo);
        }).then(function(id){
          anotacoes.enviadas[p.chave]=id; feitas++;
          if(o.salvar) o.salvar(anotacoes);
        }, function(e){
          falhas.push({chave:p.chave, erro:e.message});
          if(e.parar || e.status===401) parou=e.message;
        }).then(function(){
          if(aoProgresso) aoProgresso({feitas:feitas, falhas:falhas.length, total:pendentes.length, i:i});
          return proxima();
        });
      }
      return proxima();
    }
    return {pasta:pasta, enviarFoto:enviarFoto, enviarPendentes:enviarPendentes};
  }

  var API_PUB={PASTA_RAIZ:PASTA_RAIZ, MULTIPART_MAX:MULTIPART_MAX, nomeArquivo:nomeArquivo, descricao:descricao, criar:criar};
  root.FotosDriveCore=API_PUB;
  if(typeof module!=='undefined' && module.exports) module.exports=API_PUB;
})(typeof window!=='undefined'?window:globalThis);
