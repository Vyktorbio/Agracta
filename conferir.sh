#!/bin/bash
# Portão antes de publicar — Agracta
#
# O Agracta é publicado arrastando arquivos no GitHub, e não existe nada entre
# "arrastar" e "no ar". Um erro de sintaxe no app.js derruba o app inteiro para
# todo mundo, e a descoberta vem de alguém no campo que não consegue abrir.
#
# Este script é esse portão. Roda tudo que dá para checar sem navegador e
# responde uma coisa só: PODE SUBIR, ou NÃO SUBA e por quê.
#
# Chamado pelo "Conferir antes de publicar.command" (duplo clique).
#
# Ele responde DUAS perguntas diferentes, e só uma delas é sobre publicar:
#
#   sem argumento      "vou arrastar estes arquivos agora" — inclui a pergunta
#                      da publicação: o CACHE do sw.js precisa estar diferente
#                      do que está no ar, senão o aparelho instalado não troca.
#   --pull-request     "este código está sadio" — o CI de pull request. Aqui
#                      nada está sendo publicado, e o CACHE igual ao do ar é o
#                      comportamento CORRETO de um PR que não mexe em arquivo
#                      publicado. Continua aparecendo como aviso, não reprova.
#
# A distinção existe porque o CI reprovava PRs sadios: um PR que só corrige um
# teste nunca sobe o CACHE, e não deveria subir. Reprovar por isso é o mesmo
# vício de reprovar por biblioteca de teste ausente — o portão gritando por
# motivo que não é o app, e ensinando a pessoa a ignorar o grito seguinte.

cd "$(dirname "$0")" || exit 1

MODO_PR=0
for arg in "$@"; do
  case "$arg" in
    --pull-request|--pr) MODO_PR=1 ;;
    "") ;;
    *) printf "uso: conferir.sh [--pull-request]\n" >&2; exit 2 ;;
  esac
done

VERDE=$'\033[0;32m'; VERM=$'\033[0;31m'; AMAR=$'\033[0;33m'; NEG=$'\033[1m'; ZERO=$'\033[0m'
PROBLEMAS=0
PULADOS=0
avisar(){ printf "   %s%s%s\n" "$VERM" "$1" "$ZERO"; PROBLEMAS=$((PROBLEMAS+1)); }
ok(){     printf "   %sok%s   %s\n" "$VERDE" "$ZERO" "$1"; }
# Teste que nao rodou nao e teste que passou. Um arquivo que se declara PULADO
# (dependencia ausente, por exemplo) saia com codigo 0 e este portao imprimia
# "ok" -- foi assim que o unico teste do controle de acesso passou meses sem
# rodar, com o portao dizendo que estava tudo certo. Nao bloqueia a publicacao,
# porque biblioteca faltando nao e app quebrado, mas nunca mais se parece com ok.
pulado(){ printf "   %spulado%s  %s — este teste NAO rodou, o portao nao sabe nada sobre ele\n" "$AMAR" "$ZERO" "$1"; PULADOS=$((PULADOS+1)); }
# Aviso que se resolve sozinho: dizer QUAL comando liga o teste vale mais que
# dizer que ele esta desligado.
COMO_LIGAR="npm install"

titulo(){ printf "\n%s%s%s\n" "$NEG" "$1" "$ZERO"; }

printf "%s\n" "======================================================"
printf "%s\n" "  AGRACTA — conferindo antes de publicar"
printf "%s\n" "  $(date '+%d/%m/%Y %H:%M')"
printf "%s\n" "======================================================"

# ---------------------------------------------------------------- 1. sintaxe
titulo "1. Os arquivos abrem sem erro de sintaxe?"
if ! command -v node >/dev/null 2>&1; then
  avisar "node não encontrado — não dá para conferir sintaxe nem rodar teste."
else
  # Todo arquivo .js do app, nao uma lista escrita a mao: a lista fixa tinha
  # ficado sem uns 50 arquivos (probit.js, estudo-pagina.js, croqui-parcelas.js,
  # o proprio sw.js...) e ainda citava dois que ja nao existem. Arquivo novo
  # entra sozinho.
  # modulos/ (o app dividido desde a 480) também: um erro de sintaxe ali
  # derruba o app igual (achados, 23/12). O agente (mcp/) vem logo abaixo.
  for f in *.js vendor/*.js estatistica/*.js modulos/*.js; do
    [ -f "$f" ] || continue
    if node -e "new Function(require('fs').readFileSync('$f','utf8'))" 2>/dev/null; then
      ok "$f"
    else
      avisar "$f TEM ERRO DE SINTAXE — publicar isto quebra o app:"
      node -e "new Function(require('fs').readFileSync('$f','utf8'))" 2>&1 | head -3 | sed 's/^/        /'
    fi
  done
  # O agente (servidor MCP) roda no Node e começa com #!: node --check.
  for f in mcp/*.cjs; do
    [ -f "$f" ] || continue
    if node --check "$f" 2>/dev/null; then
      ok "$f"
    else
      avisar "$f TEM ERRO DE SINTAXE — publicar isto derruba o agente:"
      node --check "$f" 2>&1 | head -3 | sed 's/^/        /'
    fi
  done
  # As folhas têm o script embutido no HTML
  for f in prancha.html croqui.html; do
    [ -f "$f" ] || continue
    if node -e "
      var s=require('fs').readFileSync('$f','utf8');
      var re=/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g, m, n=0;
      while((m=re.exec(s))!==null){ new Function(m[1]); n++; }
      if(!n) throw new Error('nenhum script embutido encontrado');
    " 2>/dev/null; then
      ok "$f"
    else
      avisar "$f TEM ERRO DE SINTAXE no script embutido:"
      node -e "
        var s=require('fs').readFileSync('$f','utf8');
        var re=/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g, m;
        while((m=re.exec(s))!==null){ new Function(m[1]); }
      " 2>&1 | head -3 | sed 's/^/        /'
    fi
  done
fi

if command -v python3 >/dev/null 2>&1; then
  for f in ndvi-proxy.py satelites_backend.py agroapi_backend.py tools/verificar-satelites.py; do
    if python3 -c "import ast,io; ast.parse(io.open('$f',encoding='utf-8').read())" 2>/dev/null; then
      ok "$f"
    else
      avisar "$f TEM ERRO DE SINTAXE — o serviço de mapas não sobe:"
      python3 -c "import ast,io; ast.parse(io.open('$f',encoding='utf-8').read())" 2>&1 | tail -3 | sed 's/^/        /'
    fi
  done
fi

# ------------------------------------------------------------------ 2. testes
titulo "2. Os testes passam?"
# Os testes moram em tests/ e rodam DA RAIZ: e dela que leem app.js, vendor/ e o
# resto pelo caminho relativo. Se aparecer um test_*.js solto na raiz, ele nao
# roda calado: o portao reclama (ver logo abaixo).
for t in test_*.js test_*.py; do
  [ -f "$t" ] || continue
  avisar "$t está na raiz — os testes moram em tests/. Mova com: git mv $t tests/"
done
if command -v node >/dev/null 2>&1; then
  for t in tests/test_*.js; do
    [ -f "$t" ] || continue
    if node "$t" >/tmp/agracta_teste.log 2>&1; then
      if grep -q "^PULADO" /tmp/agracta_teste.log; then pulado "$t"; else ok "$t"; fi
    else
      avisar "$t FALHOU:"
      grep -E "FALHA|Error" /tmp/agracta_teste.log | head -4 | sed 's/^/        /'
    fi
  done
fi
if command -v python3 >/dev/null 2>&1; then
  for t in tests/test_*.py; do
    [ -f "$t" ] || continue
    if python3 "$t" >/tmp/agracta_teste.log 2>&1; then
      if grep -q "^PULADO" /tmp/agracta_teste.log; then pulado "$t"; else ok "$t"; fi
    else
      avisar "$t FALHOU:"
      grep -E "FALHA|Error" /tmp/agracta_teste.log | head -4 | sed 's/^/        /'
    fi
  done
  PY_MOTOR="${AGRACTA_PYTHON:-}"
  if [ -z "$PY_MOTOR" ]; then
    for cand in python3 "$HOME/.claude-science/conda/envs/python/bin/python3"; do
      if command -v "$cand" >/dev/null 2>&1 && "$cand" -c "import numpy,scipy,pandas,statsmodels" >/dev/null 2>&1; then
        PY_MOTOR="$cand"; break
      fi
    done
  fi
  if [ -n "$PY_MOTOR" ]; then
    for t in tests/motor_*.py; do
      [ -f "$t" ] || continue
      if PYTHONPATH=estatistica "$PY_MOTOR" "$t" >/tmp/agracta_teste.log 2>&1; then
        ok "$t"
      else
        avisar "$t FALHOU:"
        tail -n 6 /tmp/agracta_teste.log | sed 's/^/        /'
      fi
    done
  else
    pulado "tests/motor_*.py (numpy/scipy/pandas/statsmodels ausentes; instale com: pip install -r tests/requirements-motor.txt)"
  fi
fi

# ------------------------------------------------- 3. cache: o erro silencioso
titulo "3. O aparelho vai pegar a versão nova?"
# Este é o erro que não dá tela vermelha: publica tudo certo e o Chrome App
# continua servindo o cache velho. Ninguém desconfia, porque "não mudou nada".
CSS_HTML=$(grep -o 'styles\.css?v=[0-9]*' index.html 2>/dev/null | head -1)
JS_HTML=$(grep -o 'app\.js?v=[0-9]*'    index.html 2>/dev/null | head -1)
CSS_SW=$(grep -o 'styles\.css?v=[0-9]*'  sw.js      2>/dev/null | head -1)
JS_SW=$(grep -o 'app\.js?v=[0-9]*'       sw.js      2>/dev/null | head -1)
CACHE=$(grep -o "agracta-app-v[0-9]*"    sw.js      2>/dev/null | head -1)
SW_REG=$(grep -o "sw\.js?v=[0-9]*"       index.html 2>/dev/null | head -1)

if [ -z "$CSS_HTML" ] || [ -z "$JS_HTML" ]; then
  avisar "não achei as versões (?v=) no index.html"
else
  if [ "$CSS_HTML" = "$CSS_SW" ]; then ok "sw.js pré-carrega o mesmo $CSS_HTML"
  else avisar "index.html pede '$CSS_HTML' mas o sw.js pré-carrega '$CSS_SW' — corrija a lista ASSETS do sw.js"; fi
  if [ "$JS_HTML" = "$JS_SW" ]; then ok "sw.js pré-carrega o mesmo $JS_HTML"
  else avisar "index.html pede '$JS_HTML' mas o sw.js pré-carrega '$JS_SW' — corrija a lista ASSETS do sw.js"; fi
fi

# O PAREAMENTO VALE PARA AS DUAS CASAS, E EM QUALQUER FORMATO DE VERSAO.
# As quatro linhas acima olham so o app principal, e com o padrao ?v=<numero>.
# A estatistica versiona como ?v=bioensaio-auditoria-<n>, entao ela nunca foi
# conferida: o SHELL ficou pedindo styles.css, exemplos.js e manifest na -11
# enquanto o HTML pedia a -12. Resultado: o pre-cache guardava tres arquivos
# que ninguem mais pede e deixava sem pre-carga os tres que o HTML busca --
# a casa parecia pronta para offline e nao estava, sem erro em lugar nenhum.
# E o mesmo furo que a checagem de existencia ja tinha tapado ali embaixo
# ("sao DUAS casas com esse mesmo risco"); faltava tapar aqui.
if command -v node >/dev/null 2>&1; then
  # Lista vazia quer dizer "nada fora": conferência que quebrou tem de escrever
  # alguma coisa, senão sai como ok sem ter olhado.
  CACHE_CHECK=$(mktemp) || exit 1
  node - >"$CACHE_CHECK" 2>/dev/null <<'NODE' || echo "a conferência das versões do pré-cache não rodou" >>"$CACHE_CHECK"
var fs=require("fs"), fora=[];
function ler(a){ return fs.existsSync(a)?fs.readFileSync(a,"utf8"):""; }
function semQuery(u){ return String(u).replace(/^\.\//,"").replace(/[?#].*$/,""); }
[ {nome:"app",         sw:"sw.js",             lista:/var ASSETS\s*=\s*\[([\s\S]*?)\]/,   html:"index.html"},
  {nome:"estatistica", sw:"estatistica/sw.js", lista:/const SHELL\s*=\s*\[([\s\S]*?)\]/, html:"estatistica/index.html"}
].forEach(function(c){
  var m=ler(c.sw).match(c.lista); if(!m) return;
  var lista=(m[1].match(/["'][^"']+["']/g)||[]).map(function(s){ return s.slice(1,-1).replace(/^\.\//,""); });
  /* So interessa o que o SW DECIDIU pre-carregar: se o caminho nem esta na
     lista, nao ha promessa de offline para cobrar. O que nao pode e a lista
     prometer um caminho e o HTML pedir esse mesmo caminho com outra versao. */
  var porCaminho={}; lista.forEach(function(u){ (porCaminho[semQuery(u)]=porCaminho[semQuery(u)]||[]).push(u); });
  var html=ler(c.html), r=/(?:src|href)="([^"]+\?v=[^"]+)"/g, x;
  while((x=r.exec(html))){
    var pedido=x[1].replace(/^\.\//,""), caminho=semQuery(pedido), tem=porCaminho[caminho];
    if(!tem) continue;
    if(tem.indexOf(pedido)<0)
      fora.push(c.nome+": o HTML pede '"+pedido+"' mas a lista do "+c.sw+" tem '"+tem.join("', '")+"'");
  }
});
console.log(fora.join("\n"));
NODE
  DESPAREADOS=$(cat "$CACHE_CHECK")
  rm -f "$CACHE_CHECK"
  if [ -z "$DESPAREADOS" ]; then
    ok "as duas casas pré-carregam as versões que o HTML pede (app e estatística)"
  else
    echo "$DESPAREADOS" | while IFS= read -r l; do
      [ -n "$l" ] && avisar "$l — pré-cache é por URL: a versão velha guarda um arquivo que ninguém pede e deixa o pedido sem pré-carga"
    done
    PROBLEMAS=$(( PROBLEMAS + $(echo "$DESPAREADOS" | grep -c .) ))
  fi
fi


# O QUE A TELA CARREGA PRECISA ESTAR NO PRE-CACHE (so o app principal).
# O pareamento acima pula, de proposito, o arquivo que nem esta na lista ASSETS.
# Mas no app principal isso e o furo: o ultimo ramo do sw.js e cache-first SEM
# guardar nada em tempo de execucao, entao arquivo fora da lista nunca vai para
# o aparelho. Online ninguem nota; no campo, sem sinal, aquela parte da tela
# simplesmente nao carrega. Foi assim com aplicacoes-recolhiveis.js e
# protocolo-vivo.css, do 1/out ate a 48a publicacao.
# Vale para o index.html e para as folhas avulsas servidas pelo mesmo sw.js.
# A estatistica fica de fora: o sw.js dela guarda em tempo de execucao.
if command -v node >/dev/null 2>&1; then
  CACHE_CHECK=$(mktemp) || exit 1
  node - >"$CACHE_CHECK" 2>/dev/null <<'NODE' || echo "a conferência do que as telas carregam não rodou" >>"$CACHE_CHECK"
var fs=require("fs"), fora=[];
function ler(a){ return fs.existsSync(a)?fs.readFileSync(a,"utf8"):""; }
var m=ler("sw.js").match(/var ASSETS\s*=\s*\[([\s\S]*?)\]/); if(!m){ console.log("sw.js: lista ASSETS nao encontrada"); process.exit(0); }
var corpo=m[1].replace(/\/\*[\s\S]*?\*\//g,"");
var lista={}; (corpo.match(/'[^']+'/g)||[]).forEach(function(s){ lista[s.slice(1,-1).replace(/^\.\//,"")]=1; });
["index.html","probit.html","prancha.html","croqui.html","galeria-local.html","relatorio-local.html"].forEach(function(pg){
  var html=ler(pg).replace(/<!--[\s\S]*?-->/g,""), r=/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g, x;
  while((x=r.exec(html))){
    var u=x[1].replace(/^\.\//,"");
    if(/^(https?:|\/\/|data:|#|mailto:)/.test(u)) continue;
    if(!fs.existsSync(u.replace(/[?#].*$/,""))) continue;   /* inexistente: a checagem de baixo cobra */
    if(!lista[u]) fora.push(pg+" carrega '"+u+"', que nao esta no pre-cache do sw.js");
  }
});
console.log(fora.join("\n"));
NODE
  FORA_DO_CACHE=$(cat "$CACHE_CHECK")
  rm -f "$CACHE_CHECK"
  if [ -z "$FORA_DO_CACHE" ]; then
    ok "tudo o que as telas do app carregam está no pré-cache (abre offline)"
  else
    echo "$FORA_DO_CACHE" | while IFS= read -r l; do
      [ -n "$l" ] && avisar "$l — sem sinal no campo essa parte não carrega. Ponha na lista ASSETS com o mesmo ?v="
    done
    PROBLEMAS=$(( PROBLEMAS + $(echo "$FORA_DO_CACHE" | grep -c .) ))
  fi
fi

# Todo arquivo pre-carregado precisa existir. O sw.js usa cache.addAll(), que e
# tudo-ou-nada: um unico 404 na lista faz a instalacao inteira falhar, o Service
# Worker novo nunca ativa e o aparelho fica servindo a versao velha para sempre.
# Nao aparece erro em lugar nenhum — o app so "nao atualiza".
#
# Sao DUAS casas com esse mesmo risco, e o portao so olhava uma. O motor
# estatistico tem service worker proprio (estatistica/sw.js), com a lista SHELL
# que carrega o Pyodide e os .py do bioengine — e ela cresce a cada motor novo.
# Um .py na lista sem arquivo no disco travaria a estatistica no aparelho
# instalado, calada, com o portao dizendo PODE SUBIR.
if command -v node >/dev/null 2>&1; then
  if ! SUMIDOS=$(node tests/check-assets.cjs 2>/dev/null); then
    avisar "a conferência dos arquivos pré-carregados não rodou (tests/check-assets.cjs)"
  elif [ -z "$SUMIDOS" ]; then
    ok "todo arquivo pré-carregado existe mesmo (app e estatística)"
  else
    echo "$SUMIDOS" | while IFS= read -r arq; do
      [ -n "$arq" ] && avisar "'$arq' é pedido por um sw.js/index.html mas NÃO existe — com um 404 na lista o Service Worker inteiro não instala e ninguém recebe a versão nova"
    done
    # o subshell do while nao propaga a contagem; reconta aqui
    PROBLEMAS=$(( PROBLEMAS + $(echo "$SUMIDOS" | grep -c .) ))
  fi
fi

# O CACHE precisa ser diferente do que já está no ar, senão o SW não troca nada.
if [ -z "$CACHE" ]; then
  avisar "não achei o nome do CACHE no sw.js"
else
  NOAR=""; SW_REG_NOAR=""
  if command -v curl >/dev/null 2>&1; then
    NOAR=$(curl -s -m 12 "https://www.agracta.com.br/sw.js" 2>/dev/null | grep -o "agracta-app-v[0-9]*" | head -1)
    SW_REG_NOAR=$(curl -s -m 12 "https://www.agracta.com.br/index.html" 2>/dev/null | grep -o "sw\.js?v=[0-9]*" | head -1)
  fi
  # O ?v= do REGISTRO do service worker faz parte da convencao de publicacao, e
  # derrapou tres versoes seguidas sem ninguem notar — porque nada conferia.
  # NAO reprova a publicacao: o navegador compara o script do SW byte a byte e
  # ignora o cache HTTP para ele, entao a atualizacao acontece do mesmo jeito. Mas
  # quando o numero para de andar, ele deixa de servir para o unico fim que tem:
  # dizer, olhando o index.html, qual publicacao esta la.
  if [ -n "$SW_REG" ] && [ -n "$SW_REG_NOAR" ] && [ -n "$NOAR" ] && [ "$NOAR" != "$CACHE" ]; then
    if [ "$SW_REG" = "$SW_REG_NOAR" ]; then
      printf "   %s??%s   o CACHE vai mudar (%s -> %s) mas o registro continua '%s'.\n" "$AMAR" "$ZERO" "$NOAR" "$CACHE" "$SW_REG"
      printf "        Nao quebra a atualizacao, mas o numero deixa de dizer qual\n"
      printf "        publicacao esta no ar. Suba-o no index.html.\n"
    else
      ok "registro do service worker: $SW_REG_NOAR (no ar) -> $SW_REG (vai subir)"
    fi
  fi
  if [ -z "$NOAR" ]; then
    printf "   %s??%s   não consegui ler o sw.js publicado (sem internet?). Confira à mão que o CACHE mudou: aqui está %s\n" "$AMAR" "$ZERO" "$CACHE"
  elif [ "$NOAR" = "$CACHE" ]; then
    # A pergunta é da publicação, não do código: ver o cabeçalho sobre os modos.
    if [ "$MODO_PR" -eq 1 ]; then
      printf "   %s??%s   o CACHE (%s) é igual ao que está no ar. Num pull request isso é esperado:\n" "$AMAR" "$ZERO" "$CACHE"
      printf "        nada está sendo publicado aqui. Subir o número é parte de publicar,\n"
      printf "        e o duplo clique em \"Conferir antes de publicar.command\" cobra isso.\n"
    else
      avisar "o CACHE ($CACHE) é IGUAL ao que já está no ar — o app instalado NÃO vai atualizar. Suba o número em sw.js."
    fi
  else
    ok "CACHE novo: $NOAR (no ar) -> $CACHE (vai subir)"
  fi
fi

# ------------------------------------------------------------- 4. o veredito
printf "\n%s\n" "======================================================"
if [ "$PROBLEMAS" -eq 0 ]; then
  printf "  %s%sPODE SUBIR.%s  Nada quebrado encontrado.\n" "$VERDE" "$NEG" "$ZERO"
  if [ "$PULADOS" -gt 0 ]; then
    printf "\n  %sMas %s teste(s) nao rodaram%s — nada foi conferido neles.\n" "$AMAR" "$PULADOS" "$ZERO"
    printf "  Para ligar: %s (uma vez, nesta pasta).\n" "$COMO_LIGAR"
  fi
  printf "\n  Lembre: arraste os ARQUIVOS, nunca a pasta.\n"
  printf "  Pasta vira subpasta no GitHub e a publicação não faz nada.\n"
else
  printf "  %s%sNAO SUBA.%s  %s problema(s) acima.\n" "$VERM" "$NEG" "$ZERO" "$PROBLEMAS"
  if [ "$PULADOS" -gt 0 ]; then
    printf "  %sE %s teste(s) nao rodaram%s — nada foi conferido neles.\n" "$AMAR" "$PULADOS" "$ZERO"
    printf "  Para ligar: %s (uma vez, nesta pasta).\n" "$COMO_LIGAR"
  fi
  printf "\n  Publicar assim pode derrubar o app para todo mundo.\n"
fi
printf "%s\n\n" "======================================================"
[ "$PROBLEMAS" -eq 0 ]
