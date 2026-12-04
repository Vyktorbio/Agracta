/* Faxina do CSS — parte 1: declarações que SEMPRE perdem na cascata do index.html.
   Uso (da raiz): npm i --no-save postcss && node tools/css-sobrepostas.cjs . [--aplicar]
   Sem --aplicar só conta. Depois de aplicar, conferir a tela (estilo computado antes x depois).
   Entende `html body .x` e `:is(.x,.y)` da camada de acabamento (agracta-visual.css) como
   cobrindo `.x` — foi assim que a faxina de 12/2026 tirou 178 declarações sem mudar um pixel. */
// Declarações que SEMPRE perdem: mesmo seletor, mesmo contexto (ou o vencedor sem @media),
// mesma propriedade, e uma declaração DEPOIS (na ordem do index.html) com importância >= .
// Só remove de folhas carregadas apenas pelo index.html.
const fs=require('fs'),path=require('path'),postcss=require('postcss');
const raiz=process.argv[2],aplicar=process.argv[3]==='--aplicar';
const ORDEM=['styles.css','integracoes.css','estudo-pagina.css','croqui-parcelas.css','fotos-estudo.css','theme-2026.css','ui-campo.css','satelites.css','agroapi.css','profundidade.css','interface-neutra.css','clima-pagina.css','tipografia.css','protocolo-vivo.css','protocolo-avaliacoes.css','cores-padrao.css','agracta-visual.css'];
const SO_INDEX=new Set(['styles.css','theme-2026.css','ui-campo.css','estudo-pagina.css','croqui-parcelas.css','fotos-estudo.css','satelites.css','agroapi.css','clima-pagina.css','protocolo-vivo.css','protocolo-avaliacoes.css']);
const norm=s=>s.replace(/\s+/g,' ').replace(/\s*([>+~,])\s*/g,'$1').replace(/"/g,"'").trim();
/* `html body .x` e `html .x` pegam os mesmos elementos que `.x` (tudo o que se vê está no body),
   com especificidade maior: para saber quem vence, o prefixo some da chave e fica no peso. */
const RAIZ=/^((?::root|html)(?:\s+body)?|body)\s+(?=[^\s>+~])/;
const semRaiz=s=>s.replace(RAIZ,'');
// peso do prefixo tirado (:root conta como classe, html/body como tipo): o vencedor precisa de peso >=
/* `:is(.a,.b .c)::x` vale o mesmo que `.a::x` e `.b .c::x` juntos, com especificidade >= a de cada
   um: abre a lista para que a regra nova cubra cada seletor velho que repete. */
const abreIs=s=>{if(!s.startsWith(':is('))return [s];let n=0,i=3;for(;i<s.length;i++){if(s[i]==='(')n++;else if(s[i]===')'&&!--n)break;}
 const dentro=s.slice(4,i),resto=s.slice(i+1),partes=[];let d=0,ini=0;
 for(let k=0;k<dentro.length;k++){const c=dentro[k];if(c==='('||c==='[')d++;else if(c===')'||c===']')d--;else if(c===','&&!d){partes.push(dentro.slice(ini,k));ini=k+1;}}
 partes.push(dentro.slice(ini));
 // `:is(.a .b):hover` = `.a .b:hover`; `:is(.a) .c` = `.a .c`. Resto vazio ou começando por : ou espaço/combinador.
 if(resto&&!/^[:\s>+~]/.test(resto))return [s];
 return partes.map(x=>norm(x+resto));};
const pesoRaiz=s=>{const m=s.match(RAIZ);if(!m)return 0;return (/:root/.test(m[1])?100:0)+(m[1].match(/\b(html|body)\b/g)||[]).length;};
const ctx=n=>{let c=[],a=n.parent;while(a&&a.type!=='root'){if(a.type==='atrule')c.unshift('@'+a.name+' '+a.params.replace(/\s+/g,' '));a=a.parent;}return c.join(' | ');};
const decls=[];let ord=0;const roots={};
for(const f of ORDEM){const p=path.join(raiz,f);if(!fs.existsSync(p))continue;const root=postcss.parse(fs.readFileSync(p,'utf8'));roots[f]=root;
 root.walkRules(r=>{if(r.parent.type==='atrule'&&/keyframes/i.test(r.parent.name))return;
  const brutos=r.selector.split(/,(?![^(]*\))/).map(norm);const sels=[],pesos=[];
  for(const b of brutos)for(const e of abreIs(semRaiz(b))){sels.push(e);pesos.push(pesoRaiz(b));}const c=ctx(r);
  r.each(d=>{if(d.type!=='decl')return;decls.push({f,r,d,sels,pesos,c,prop:d.prop.toLowerCase(),imp:!!d.important,o:ord++});});});}
const idx=new Map();// chave sel|prop -> lista
for(const x of decls)x.sels.forEach((s,i)=>{const k=s+'|'+x.prop;(idx.get(k)||idx.set(k,[]).get(k)).push({x,p:x.pesos[i]});});
const RISCO=/-webkit-|-moz-|-ms-|[dsl]v[hw]\b|color-mix|clamp\(|min\(|max\(|env\(|fit-content|oklch|lch\(|lab\(|:has|@supports/i;
const mortas=[];
for(const x of decls){ if(!SO_INDEX.has(x.f))continue;
 const todosCobertos=x.sels.every((s,i)=>(idx.get(s+'|'+x.prop)||[]).some(({x:y,p})=>p>=x.pesos[i]&&y.o>x.o&&(y.imp||!x.imp)&&(y.c===x.c||y.c==='')&&!(y.r===x.r&&y.d.value!==x.d.value)&&!RISCO.test(y.d.value)));
 if(todosCobertos)mortas.push(x);}
const porArq={};let imp=0;for(const x of mortas){porArq[x.f]=(porArq[x.f]||0)+1;if(x.imp)imp++;}
console.log('declaracoes que sempre perdem:',mortas.length,'(com !important:',imp+')',porArq);
if(aplicar){for(const x of mortas)x.d.remove();
 for(const f in roots){if(!SO_INDEX.has(f))continue;const root=roots[f];
  root.walkRules(r=>{if(!r.nodes.some(n=>n.type==='decl'))r.remove();});
  root.walkAtRules(a=>{if(['media','supports'].includes(a.name)&&a.nodes&&!a.nodes.length)a.remove();});
  fs.writeFileSync(path.join(raiz,f),root.toString());}}
