/* ============================================================================
   BackupCripto — o cofre do backup automático do banco (lacuna L6)
   ----------------------------------------------------------------------------
   O backup diário (tools/backup-banco.cjs, rodando no GitHub Actions) lê o
   Firestore inteiro e guarda o resultado como artefato da execução. O
   repositório é público: qualquer pessoa com conta no GitHub baixa o artefato.
   Por isso o conteúdo vai cifrado e o arquivo só abre com a senha do backup,
   que fica num segredo do repositório e com o responsável.

   O MESMO código cifra (no Node, no CI) e decifra (no Node e no navegador, em
   Menu → Backup (arquivo) → Importar). Só usa o que os dois têm igual:
   WebCrypto (crypto.subtle) e CompressionStream.

     senha ──PBKDF2-SHA256 (600 000 voltas, sal aleatório)──▶ chave AES-256
     JSON ──gzip──▶ AES-256-GCM (iv aleatório) ──▶ base64

   O GCM confere a integridade: senha errada ou arquivo alterado dão erro, não
   um backup estragado. O cabeçalho em claro tem só o que a escolha do backup
   anterior precisa (data, revisão do banco, projeto) — nenhum dado de estudo.
   ============================================================================ */
(function(root){
  'use strict';
  var FORMATO=1, VOLTAS=600000, SENHA_MINIMA=16;

  function cripto(){
    var c=(typeof globalThis!=='undefined'&&globalThis.crypto)||root.crypto;
    if(!c||!c.subtle) throw new Error('Este navegador não abre backup cifrado (falta WebCrypto). Use um navegador atualizado.');
    return c;
  }
  function paraBase64(bytes){
    if(typeof Buffer!=='undefined') return Buffer.from(bytes).toString('base64');
    var s='', i, passo=0x8000;
    for(i=0;i<bytes.length;i+=passo) s+=String.fromCharCode.apply(null, bytes.subarray(i,i+passo));
    return btoa(s);
  }
  function deBase64(txt){
    if(typeof Buffer!=='undefined') return new Uint8Array(Buffer.from(String(txt),'base64'));
    var s=atob(String(txt)), out=new Uint8Array(s.length);
    for(var i=0;i<s.length;i++) out[i]=s.charCodeAt(i);
    return out;
  }
  function passarPor(bytes, fluxo){
    var resp=new Response(new Blob([bytes]).stream().pipeThrough(fluxo));
    return resp.arrayBuffer().then(function(b){ return new Uint8Array(b); });
  }
  function comprimir(bytes){ return passarPor(bytes, new CompressionStream('gzip')); }
  function descomprimir(bytes){ return passarPor(bytes, new DecompressionStream('gzip')); }
  function chave(senha, sal, voltas){
    var c=cripto();
    return c.subtle.importKey('raw', new TextEncoder().encode(String(senha)), 'PBKDF2', false, ['deriveKey'])
      .then(function(base){
        return c.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt:sal, iterations:voltas},
          base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
      });
  }

  /* O cabeçalho é autenticado junto (additionalData): trocar a data ou a
     revisão em claro também dá erro ao abrir. */
  function dadosAdicionais(cab){
    return new TextEncoder().encode(JSON.stringify([cab.formato, cab.projeto||'', cab.criadoEm||'', cab.rev==null?null:cab.rev]));
  }

  function ehBackupCifrado(obj){
    return !!(obj && typeof obj==='object' && obj._agractaBackupBanco===FORMATO && obj.cifra && obj.dados);
  }

  function cifrar(conteudo, senha, cab, opcoes){
    opcoes=opcoes||{};
    if(String(senha||'').length<SENHA_MINIMA) return Promise.reject(new Error('A senha do backup precisa ter pelo menos '+SENHA_MINIMA+' caracteres.'));
    var c=cripto(), voltas=opcoes.voltas||VOLTAS;
    var sal=c.getRandomValues(new Uint8Array(16)), iv=c.getRandomValues(new Uint8Array(12));
    var cabecalho={_agractaBackupBanco:FORMATO, formato:FORMATO, projeto:(cab&&cab.projeto)||'',
      criadoEm:(cab&&cab.criadoEm)||new Date().toISOString(), rev:(cab&&cab.rev!=null)?cab.rev:null};
    var json=new TextEncoder().encode(JSON.stringify(conteudo));
    return Promise.all([comprimir(json), chave(senha, sal, voltas)]).then(function(r){
      return c.subtle.encrypt({name:'AES-GCM', iv:iv, additionalData:dadosAdicionais(cabecalho)}, r[1], r[0]);
    }).then(function(cifrado){
      cabecalho.kdf={nome:'PBKDF2-SHA256', voltas:voltas, sal:paraBase64(sal)};
      cabecalho.cifra={nome:'AES-256-GCM', iv:paraBase64(iv)};
      cabecalho.dados=paraBase64(new Uint8Array(cifrado));
      return cabecalho;
    });
  }

  function decifrar(arquivo, senha){
    if(!ehBackupCifrado(arquivo)) return Promise.reject(new Error('Este arquivo não é um backup cifrado do banco.'));
    var kdf=arquivo.kdf||{};
    if(kdf.nome!=='PBKDF2-SHA256' || !(kdf.voltas>=100000) || (arquivo.cifra||{}).nome!=='AES-256-GCM')
      return Promise.reject(new Error('Formato de cifra desconhecido.'));
    return chave(senha, deBase64(kdf.sal), kdf.voltas).then(function(k){
      return cripto().subtle.decrypt({name:'AES-GCM', iv:deBase64(arquivo.cifra.iv), additionalData:dadosAdicionais(arquivo)},
        k, deBase64(arquivo.dados));
    }).then(function(claro){
      return descomprimir(new Uint8Array(claro));
    }, function(){
      throw new Error('Senha errada ou arquivo alterado: o backup não abriu.');
    }).then(function(json){
      return JSON.parse(new TextDecoder().decode(json));
    });
  }

  var API={FORMATO:FORMATO, VOLTAS:VOLTAS, SENHA_MINIMA:SENHA_MINIMA,
    ehBackupCifrado:ehBackupCifrado, cifrar:cifrar, decifrar:decifrar};
  root.BackupCripto=API;
  if(typeof module!=='undefined' && module.exports) module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
