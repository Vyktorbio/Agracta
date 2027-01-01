/* =========================================================================
 * estatistica.js — núcleo estatístico do Agracta
 *
 * Módulo puro: sem DOM, sem Firebase, sem rede. Roda no navegador (offline,
 * no talhão) e no Node (para os testes). Toda saída é função determinística
 * da entrada — requisito de rastreabilidade.
 *
 * Uso no navegador:  <script src="estatistica.js"></script>  → window.Est
 * Uso no Node:       const Est = require("./estatistica.js");
 * ========================================================================= */
(function (raiz, definir) {
  const api = definir();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.Est = api;
})(typeof self !== "undefined" ? self : this, function () {
"use strict";

/* ---------------------------------------------------------------- básicos */
const soma  = v => v.reduce((a, b) => a + b, 0);
const media = v => soma(v) / v.length;

/* --------------------------------------------------------------- AACPD ---
 * Área abaixo da curva de progresso da doença, regra dos trapézios.
 * serie e tempos precisam ter o mesmo comprimento e ao menos 2 pontos.
 */
function aacpd(serie, tempos) {
  if (serie.length !== tempos.length) throw new Error("aacpd: série e tempos com tamanhos diferentes");
  if (serie.length < 2) throw new Error("aacpd: precisa de ao menos 2 avaliações");
  let a = 0;
  for (let i = 0; i < serie.length - 1; i++) {
    const dt = tempos[i + 1] - tempos[i];
    if (dt <= 0) throw new Error("aacpd: tempos precisam ser crescentes");
    a += ((serie[i] + serie[i + 1]) / 2) * dt;
  }
  return a;
}

/* ------------------------------------------------------- transformações ---
 * Aplicadas antes da ANOVA quando a variância cresce com a média.
 * As médias continuam sendo apresentadas na escala original.
 */
const TRANSFORMACOES = {
  nenhuma: { f: x => x,                        rotulo: "—" },
  sqrt:    { f: x => Math.sqrt(x + 0.5),       rotulo: "√(x + 0,5)" },
  log:     { f: x => Math.log(x + 1),          rotulo: "ln(x + 1)" },
  /* percentuais 0–100: arco-seno da raiz da proporção, em graus */
  arcsen:  { f: x => Math.asin(Math.sqrt(Math.min(Math.max(x, 0), 100) / 100)) * 180 / Math.PI,
             rotulo: "arcsen √(x/100)" }
};

/* ------------------------------------------ ANOVA — blocos casualizados ---
 * Y[i][j] = observação do tratamento i no bloco j (matriz completa).
 * Devolve as somas de quadrados, quadrados médios, F e CV%.
 */
function anovaDBC(Y, opt) {
  /* opt.dic: inteiramente casualizado. A coluna j continua sendo a repetição,
     mas não há bloco a descontar: a variação entre repetições fica no resíduo. */
  const dic = !!(opt && opt.dic);
  const k = Y.length;
  if (k < 2) throw new Error("anovaDBC: precisa de ao menos 2 tratamentos");
  const r = Y[0].length;
  if (r < 2) throw new Error("anovaDBC: precisa de ao menos 2 blocos");
  if (Y.some(l => l.length !== r)) throw new Error("anovaDBC: matriz desbalanceada");
  /* opt.perdidas: [[i, j], ...] — parcelas perdidas. O valor delas é ignorado. */
  if (opt && Array.isArray(opt.perdidas) && opt.perdidas.length) return _anovaPerdidas(Y, opt.perdidas, dic);
  if (Y.some(l => l.some(v => !Number.isFinite(v)))) throw new Error("anovaDBC: valor não numérico");

  const todos = Y.flat();
  const N = k * r;
  const G = media(todos);
  const mT = Y.map(media);
  const mB = Array.from({ length: r }, (_, j) => media(Y.map(l => l[j])));

  const SQtotal = soma(todos.map(y => (y - G) ** 2));
  const SQtrat  = r * soma(mT.map(m => (m - G) ** 2));
  const SQbloco = dic ? 0 : k * soma(mB.map(m => (m - G) ** 2));
  const SQerro = Math.max(0, SQtotal - SQtrat - SQbloco);

  const glTrat = k - 1, glBloco = dic ? 0 : r - 1, glErro = dic ? k * (r - 1) : (k - 1) * (r - 1);
  const QMtrat = SQtrat / glTrat, QMbloco = dic ? null : SQbloco / glBloco, QMerro = SQerro / glErro;
  const semResiduo = SQtotal <= 0 || SQerro <= SQtotal*1e-9;

  return {
    k, r, N, G, mediasTrat: mT, mediasBloco: mB, dic,
    SQtrat, SQbloco, SQerro, SQtotal,
    glTrat, glBloco, glErro, glTotal: N - 1,
    QMtrat, QMbloco, QMerro,
    semResiduo,
    F: semResiduo ? null : QMtrat / QMerro,
    Fbloco: (semResiduo || dic) ? null : QMbloco / QMerro,
    p: semResiduo ? null : pF(QMtrat / QMerro, glTrat, glErro),
    pBloco: (semResiduo || dic) ? null : pF(QMbloco / QMerro, glBloco, glErro),
    CV: semResiduo || G===0 ? null : 100 * Math.sqrt(QMerro) / Math.abs(G)
  };
}

/* ------------------------------------- ANOVA com parcela perdida ---------
 * Mínimos quadrados sobre as parcelas observadas, modelo aditivo
 * (tratamento + bloco). É o que o R faz com lm(y ~ bloco + trat):
 *   - SQ de tratamentos ajustada para blocos (bloco entra primeiro), então
 *     SQbloco + SQtrat + SQerro = SQtotal das parcelas observadas;
 *   - GL do resíduo = N observado − k − (r − 1): uma parcela perdida a menos;
 *   - médias de tratamento = médias de mínimos quadrados (as "ajustadas");
 *   - vDif[i][j]: Var(média_i − média_j) / σ², para o Tukey-Kramer;
 *   - estimativas: o valor previsto pelo modelo em cada parcela perdida (Yates),
 *     só para completar a grade da figura, nunca como dado.
 */
function _inversa(A) {
  const n = A.length;
  const M = A.map((l, i) => l.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))));
  const escala = Math.max(1, ...A.map(l => Math.max(...l.map(Math.abs))));
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(M[l][c]) > Math.abs(M[piv][c])) piv = l;
    if (Math.abs(M[piv][c]) < 1e-10 * escala) throw new Error("anovaDBC: parcelas perdidas deixam o modelo sem solução");
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let l = 0; l < n; l++) {
      if (l === c || !M[l][c]) continue;
      const f = M[l][c];
      for (let j = 0; j < 2 * n; j++) M[l][j] -= f * M[c][j];
    }
  }
  return M.map(l => l.slice(n));
}

function _anovaPerdidas(Y, perdidas, dic) {
  const k = Y.length, r = Y[0].length;
  const fora = new Set();
  perdidas.forEach(c => {
    const i = c && c[0], j = c && c[1];
    if (!(Number.isInteger(i) && Number.isInteger(j) && i >= 0 && i < k && j >= 0 && j < r))
      throw new Error("anovaDBC: parcela perdida fora da grade");
    fora.add(i + ":" + j);
  });
  const obs = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < r; j++) {
    if (fora.has(i + ":" + j)) continue;
    if (!Number.isFinite(Y[i][j])) throw new Error("anovaDBC: valor não numérico");
    obs.push({ i, j, y: Y[i][j] });
  }
  const nTrat = Array.from({ length: k }, (_, i) => obs.filter(o => o.i === i).length);
  if (nTrat.some(n => n < 1)) throw new Error("anovaDBC: tratamento sem nenhuma parcela observada");
  if (!dic && Array.from({ length: r }, (_, j) => obs.some(o => o.j === j)).some(x => !x))
    throw new Error("anovaDBC: bloco sem nenhuma parcela observada");

  const N = obs.length;
  const glTrat = k - 1, glBloco = dic ? 0 : r - 1, glErro = N - k - glBloco;
  if (glErro < 1) throw new Error("anovaDBC: parcelas perdidas demais — sem grau de liberdade no resíduo");

  /* μ, τ2..τk, β2..βr (o 1º nível de cada fator é a referência) */
  const p = 1 + (k - 1) + glBloco;
  const linha = (i, j) => {
    const x = Array(p).fill(0); x[0] = 1;
    if (i > 0) x[i] = 1;
    if (!dic && j > 0) x[k - 1 + j] = 1;
    return x;
  };
  const XtX = Array.from({ length: p }, () => Array(p).fill(0)), Xty = Array(p).fill(0);
  obs.forEach(o => {
    const x = linha(o.i, o.j);
    for (let a = 0; a < p; a++) { if (!x[a]) continue; Xty[a] += o.y; for (let b = 0; b < p; b++) XtX[a][b] += x[b]; }
  });
  const inv = _inversa(XtX);
  const b = inv.map(l => soma(l.map((v, c) => v * Xty[c])));
  const prev = (i, j) => soma(linha(i, j).map((v, c) => v * b[c]));

  const todos = obs.map(o => o.y);
  const G = media(todos);
  const SQtotal = soma(todos.map(y => (y - G) ** 2));
  const SQerro = Math.max(0, soma(obs.map(o => (o.y - prev(o.i, o.j)) ** 2)));
  let SQsoBloco = SQtotal;
  const mB = Array.from({ length: r }, (_, j) => { const v = obs.filter(o => o.j === j).map(o => o.y); return v.length ? media(v) : null; });
  if (!dic) SQsoBloco = soma(obs.map(o => (o.y - mB[o.j]) ** 2));
  const SQbloco = dic ? 0 : Math.max(0, SQtotal - SQsoBloco);
  const SQtrat = Math.max(0, SQsoBloco - SQerro);

  const mediaBeta = dic ? 0 : soma(b.slice(k)) / r;
  const mT = Array.from({ length: k }, (_, i) => b[0] + (i > 0 ? b[i] : 0) + mediaBeta);
  const vDif = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => {
    if (i === j) return 0;
    const vi = i > 0 ? inv[i][i] : 0, vj = j > 0 ? inv[j][j] : 0, cij = (i > 0 && j > 0) ? inv[i][j] : 0;
    return vi + vj - 2 * cij;
  }));
  const estimativas = [...fora].map(ch => { const [i, j] = ch.split(":").map(Number); return { i, j, valor: prev(i, j) }; });

  const QMtrat = SQtrat / glTrat, QMbloco = dic ? null : SQbloco / glBloco, QMerro = SQerro / glErro;
  const semResiduo = SQtotal <= 0 || SQerro <= SQtotal * 1e-9;
  return {
    k, r, N, G, mediasTrat: mT, mediasBloco: mB, dic,
    SQtrat, SQbloco, SQerro, SQtotal,
    glTrat, glBloco, glErro, glTotal: N - 1,
    QMtrat, QMbloco, QMerro,
    semResiduo,
    F: semResiduo ? null : QMtrat / QMerro,
    Fbloco: (semResiduo || dic) ? null : QMbloco / QMerro,
    p: semResiduo ? null : pF(QMtrat / QMerro, glTrat, glErro),
    pBloco: (semResiduo || dic) ? null : pF(QMbloco / QMerro, glBloco, glErro),
    CV: semResiduo || G === 0 ? null : 100 * Math.sqrt(QMerro) / Math.abs(G),
    perdidas: fora.size, nTrat, vDif, estimativas
  };
}

/* ------------------------------------------------ distribuição F: p-valor --
 * Via beta incompleta regularizada (fração continuada de Lentz).
 */
function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
             -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}

function betacf(a, b, x) {
  const MAX = 300, EPS = 3e-15, MIN = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < MIN) d = MIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < MIN) d = MIN;
    c = 1 + aa / c; if (Math.abs(c) < MIN) c = MIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < MIN) d = MIN;
    c = 1 + aa / c; if (Math.abs(c) < MIN) c = MIN;
    d = 1 / d;
    const del = d * c; h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/* beta incompleta regularizada I_x(a,b) */
function betai(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2)
    ? bt * betacf(a, b, x) / a
    : 1 - bt * betacf(b, a, 1 - x) / b;
}

/* P(F > f) para f com gl1 e gl2 graus de liberdade */
function pF(f, gl1, gl2) {
  if (!Number.isFinite(f) || f <= 0) return 1;
  return betai(gl2 / 2, gl1 / 2, gl2 / (gl2 + gl1 * f));
}

/* ------------------------------------------------ amplitude studentizada ---
 * q(α; k; ν) calculado numericamente, sem tabela. A versão anterior usava uma
 * tabela até k = 10 e truncava acima disso — com 30 tratamentos o DMS saía
 * pequeno demais e o teste acusava diferenças inexistentes.
 *
 *   P(Q ≤ q) = ∫ f_S(s) · P(W ≤ qs) ds
 *   P(W ≤ w) = k ∫ φ(z) [Φ(z) − Φ(z−w)]^(k−1) dz
 *
 * com W = amplitude de k normais padrão e S = χ_ν/√ν independente.
 * Os valores tabelados clássicos são usados como oráculo nos testes.
 */
function erfc(x){                                   /* |erro| < 1,2e-7 */
  const z = Math.abs(x), u = 2/(2+z);
  const r = u*Math.exp(-z*z - 1.26551223 + u*(1.00002368 + u*(0.37409196 + u*(0.09678418 +
    u*(-0.18628806 + u*(0.27886807 + u*(-1.13520398 + u*(1.48851587 +
    u*(-0.82215223 + u*0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
const Phi = z => 0.5*erfc(-z/Math.SQRT2);
const phi = z => Math.exp(-0.5*z*z)/Math.sqrt(2*Math.PI);

/* P(W ≤ w) — amplitude de k normais padrão, por Simpson */
function pAmplitude(w, k){
  if(w <= 0) return 0;
  const a = -8.5, b = 8.5, n = 400, h = (b - a)/n;
  let acc = 0;
  for(let i = 0; i <= n; i++){
    const z = a + i*h;
    const f = phi(z) * Math.pow(Math.max(0, Phi(z) - Phi(z - w)), k - 1);
    acc += (i === 0 || i === n ? 1 : (i % 2 ? 4 : 2)) * f;
  }
  return Math.min(1, k * acc * h / 3);
}

/* P(Q ≤ q) — amplitude studentizada */
function pAmplitudeStudentizada(q, k, nu){
  if(q <= 0) return 0;
  if(!(nu > 0) || nu > 5000) return pAmplitude(q, k);
  const lc = (nu/2)*Math.log(nu) - lgamma(nu/2) - (nu/2 - 1)*Math.LN2;
  const dens = s => Math.exp(lc + (nu - 1)*Math.log(s) - nu*s*s/2);
  const simp = (x0, x1, n) => {
    const h = (x1 - x0)/n;
    let acc = 0;
    for(let i = 0; i <= n; i++){
      const s0 = x0 + i*h;
      acc += (i === 0 || i === n ? 1 : (i % 2 ? 4 : 2)) * dens(s0) * pAmplitude(q*s0, k);
    }
    return acc * h / 3;
  };
  if(nu <= 2 || q > 25){
    const b = Math.max(3, 1 + 10/Math.sqrt(Math.max(1, nu)));
    const a0 = 1e-12, mid = Math.min(b, 14/Math.max(q, 1));
    const total = simp(a0, mid, 160) + (mid < b ? simp(mid, b, 160) : 0);
    return Math.min(1, Math.max(0, total));
  }
  const dp = 1/Math.sqrt(2*nu);
  const a = Math.max(1e-9, 1 - 9*dp), b = 1 + 9*dp;
  return Math.min(1, simp(a, b, 160));
}

/* a–z, depois A–Z: antes a 27ª letra saía "{" */
function letraGrupo(i){ return i < 26 ? String.fromCharCode(97 + i) : i < 52 ? String.fromCharCode(39 + i) : "(" + (i + 1) + ")"; }
/* q a 5% com 1 GL no erro, k de 2 a 20 (R/SciPy). A busca abaixo parava em 30,
   e o certo passa disso a partir de 4 tratamentos. */
const Q5_1GL = [17.9693,26.9755,32.8187,37.0815,40.4076,43.1186,45.3973,47.3566,49.0710,50.5922,51.9574,53.1939,54.3230,55.3607,56.3202,57.2119,58.0441,58.8241,59.5576];
const _cacheQ = new Map();
function qTukey(k, gl, alfa){
  if(k < 2) throw new Error("qTukey: k precisa ser ≥ 2");
  if(!(gl >= 1)) throw new Error("qTukey: graus de liberdade precisam ser ≥ 1");
  alfa = alfa === undefined ? 0.05 : alfa;
  if(typeof alfa !== "number" || !Number.isFinite(alfa) || alfa <= 0 || alfa >= 1)
    throw new Error("qTukey: alfa precisa estar entre 0 e 1");
  const chave = k + ":" + gl + ":" + alfa;
  if(_cacheQ.has(chave)) return _cacheQ.get(chave);
  if(gl === 1 && alfa === 0.05 && k <= 20) return Q5_1GL[k - 2];
  const alvo = 1 - alfa;
  let lo = 0.5, hi = 30;
  if(pAmplitudeStudentizada(hi, k, gl) < alvo){
    while(pAmplitudeStudentizada(hi, k, gl) < alvo && hi < 1e6){ lo = hi; hi *= 2; }
  }
  for(let i = 0; i < 60 && hi - lo > 1e-5; i++){
    const m = (lo + hi)/2;
    if(pAmplitudeStudentizada(m, k, gl) < alvo) lo = m; else hi = m;
  }
  const q = (lo + hi)/2;
  _cacheQ.set(chave, q);
  return q;
}

/* diferença mínima significativa de Tukey */
function dmsTukey(QMerro, r, k, gl) {
  return qTukey(k, gl) * Math.sqrt(QMerro / r);
}

/* Tukey-Kramer: DMS de cada par, com vDif = Var(média_i − média_j) / σ².
   Grade completa: vDif = 2/r e volta o dmsTukey. */
function dmsTukeyKramer(QMerro, vDif, k, gl) {
  return qTukey(k, gl) * Math.sqrt(QMerro * vDif / 2);
}

/* Faixa da DMS do Tukey-Kramer: com parcela perdida cada par tem a sua, e uma
   DMS só (a de grade completa) não é a que deu as letras. null sem perdida. */
function dmsFaixaKramer(A) {
  if (!A || A.semResiduo || !A.vDif) return null;
  const q = qTukey(A.k, A.glErro);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < A.k; i++) for (let j = i + 1; j < A.k; j++) {
    const d = q * Math.sqrt(A.QMerro * A.vDif[i][j] / 2);
    if (Number.isFinite(d)) { lo = Math.min(lo, d); hi = Math.max(hi, d); }
  }
  return Number.isFinite(lo) ? [lo, hi] : null;
}

/* As letras de uma ANOVA: Tukey-Kramer par a par quando há parcela perdida. */
function letrasDaAnova(A, crescente) {
  if (A.semResiduo) return A.mediasTrat.map(() => "");
  if (A.vDif) {
    const q = qTukey(A.k, A.glErro);
    return letrasTukey(A.mediasTrat, (i, j) => q * Math.sqrt(A.QMerro * A.vDif[i][j] / 2), crescente);
  }
  return letrasTukey(A.mediasTrat, dmsTukey(A.QMerro, A.r, A.k, A.glErro), crescente);
}

/* --------------------------------------------------- letras de Tukey ------
 * Método dos grupos maximais. Com as médias ordenadas e DMS constante,
 * o par limitante de um intervalo são sempre os extremos — por isso basta
 * estender enquanto (maior − menor) ≤ dms.
 *
 * Garantia: i e j compartilham letra  ⟺  |média_i − média_j| ≤ dms.
 *
 * crescente = true  → a menor média recebe "a" (use quando menos é melhor,
 * caso da severidade). false → a maior média recebe "a".
 */
function letrasTukey(medias, dms, crescente) {
  if (crescente === undefined) crescente = true;
  const n = medias.length;
  if (n === 0) return [];
  const ordem = medias.map((m, i) => ({ m, i }))
                      .sort((a, b) => crescente ? a.m - b.m : b.m - a.m);

  /* dms pode ser uma função (i, j) → DMS do par (Tukey-Kramer). Aí o intervalo
     só cresce enquanto TODO par dentro dele fica abaixo da DMS do par. */
  const porPar = typeof dms === "function";
  const cabe = (a, b) => {
    if (!porPar) return Math.abs(ordem[b].m - ordem[a].m) <= dms + 1e-12;
    for (let x = a; x < b; x++)
      if (Math.abs(ordem[b].m - ordem[x].m) > dms(ordem[x].i, ordem[b].i) + 1e-12) return false;
    return true;
  };
  /* TUKEY-KRAMER: DMS diferente em cada par. "Não difere" deixa de ser uma
     relação de intervalo na ordem das médias: T1 pode não diferir de T4 (par
     com parcela perdida, DMS maior) e diferir de T2, que fica entre os dois. Os
     grupos por intervalo davam letras diferentes a T1 e T4 sem que diferissem
     (achados do Antigravity, 23/12). Aqui é o insere-e-absorve de Piepho
     (2004), o mesmo do motor Python (bioengine/posthoc.py): partindo de um
     grupo com todos, cada par que difere parte os grupos que o contêm, e grupo
     contido em outro some. Garantia: compartilham letra ⟺ não diferem. Com
     DMS única os grupos são os mesmos intervalos de antes. */
  if (porPar) {
    let cols = [ordem.map((_, p) => p)];
    const mesmo = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
    const contido = (a, b) => a.length < b.length && a.every(x => b.indexOf(x) >= 0);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      if (Math.abs(ordem[b].m - ordem[a].m) <= dms(ordem[a].i, ordem[b].i) + 1e-12) continue;
      const novas = [];
      cols.forEach(c => {
        if (c.indexOf(a) >= 0 && c.indexOf(b) >= 0) { novas.push(c.filter(x => x !== a)); novas.push(c.filter(x => x !== b)); }
        else novas.push(c);
      });
      const unicas = [];
      novas.forEach(c => { if (c.length && !unicas.some(u => mesmo(u, c))) unicas.push(c); });
      cols = unicas.filter(c => !unicas.some(o => o !== c && contido(c, o)));
    }
    cols.sort((x, y) => (x[0] - y[0]) || (x[x.length - 1] - y[y.length - 1]));
    const L2 = Array(n).fill("");
    cols.forEach((c, gi) => { const L = letraGrupo(gi); c.forEach(p => { L2[ordem[p].i] += L; }); });
    return L2;
  }
  /* grupos maximais sobre a sequência ordenada */
  const grupos = [];
  for (let i = 0; i < n; i++) {
    let j = i;
    while (j + 1 < n && cabe(i, j + 1)) j++;
    grupos.push([i, j]);
  }
  /* descarta os que estão contidos em outro */
  const mant = grupos.filter(([a, b], idx) =>
    !grupos.some(([c, d], k2) => k2 !== idx && c <= a && b <= d && (d - c) > (b - a))
  );
  /* dedup */
  const vistos = new Set(), finais = [];
  mant.forEach(g => { const ch = g.join(":"); if (!vistos.has(ch)) { vistos.add(ch); finais.push(g); } });

  const letras = Array(n).fill("");
  finais.forEach(([a, b], gi) => {
    const L = letraGrupo(gi);
    for (let p = a; p <= b; p++) letras[ordem[p].i] += L;
  });
  return letras;
}

/* ---------------------------------------------------------- Abbott --------
 * Eficácia de controle em relação à testemunha. Positiva = controle.
 */
function abbott(valorTratado, valorTestemunha) {
  if (!(valorTestemunha > 0)) throw new Error("abbott: testemunha precisa ser > 0");
  return 100 * (valorTestemunha - valorTratado) / valorTestemunha;
}

/* pivota longo → cubo [trat][bloco][tempo], validando cobertura. `quem` só
   nomeia, na mensagem de erro, a função que pediu. */
function _cubo(cfg, quem) {
  const { tratamentos, blocos, tempos, lancamentos } = cfg;
  const cubo = tratamentos.map(() => blocos.map(() => Array(tempos.length).fill(null)));
  lancamentos.forEach(l => {
    const it = tratamentos.indexOf(l.trat), ib = blocos.indexOf(l.bloco), ie = tempos.indexOf(l.tempo);
    if (it < 0 || ib < 0 || ie < 0) throw new Error(`${quem}: lançamento fora do delineamento (${l.trat}/${l.bloco}/${l.tempo})`);
    if (cubo[it][ib][ie] !== null) throw new Error(`${quem}: lançamento duplicado (${l.trat}/${l.bloco}/${l.tempo})`);
    if (!Number.isFinite(l.valor)) throw new Error(`${quem}: valor não numérico (${l.trat}/${l.bloco}/${l.tempo})`);
    cubo[it][ib][ie] = l.valor;
  });
  const faltando = [];
  cubo.forEach((bl, it) => bl.forEach((s, ib) => s.forEach((v, ie) => {
    if (v === null) faltando.push(`${tratamentos[it]}/${blocos[ib]}/${tempos[ie]} DAA`);
  })));
  if (faltando.length) throw new Error(`${quem}: faltam lançamentos — ` + faltando.join(", "));
  return cubo;
}

/* ================================================== análise completa ======
 * Entrada no formato longo — uma linha por lançamento, que é como o
 * Firestore já guarda e como o R espera:
 *
 *   analisar({
 *     tratamentos: ["T1","T2","T3"],
 *     blocos: [1,2,3,4],
 *     tempos: [7,14,21],                       // DAA das avaliações
 *     lancamentos: [{trat:"T1", bloco:1, tempo:7, valor:8.4}, ...],
 *     testemunha: "T1",
 *     transformacao: "sqrt",                   // nenhuma | sqrt | log | arcsen
 *     menosEhMelhor: true
 *   })
 */
function analisar(cfg) {
  const { tratamentos, blocos, tempos, testemunha } = cfg;
  const transf = cfg.transformacao || "sqrt";
  const menosEhMelhor = cfg.menosEhMelhor !== false;
  if (!TRANSFORMACOES[transf]) throw new Error("analisar: transformação desconhecida: " + transf);
  if (!tratamentos || !tratamentos.length) throw new Error("analisar: sem tratamentos");
  const iTest = tratamentos.indexOf(testemunha);
  if (iTest < 0) throw new Error("analisar: testemunha não está na lista de tratamentos");

  const cubo = _cubo(cfg, "analisar");

  /* Parcela perdida em alguma data: a AACPD dela não existe. Sai da ANOVA
     (mínimos quadrados, Tukey-Kramer) e, na escala original, entra o valor
     previsto pelo modelo, para a média ser a de mínimos quadrados. O cubo
     chega com a grade completa (quem chama estimou a data); o valor daquela
     parcela não é usado em teste nenhum. */
  const perd = [];
  (cfg.perdidas || []).forEach(p => {
    const it = tratamentos.indexOf(p.trat), ib = blocos.indexOf(p.bloco);
    if (it < 0 || ib < 0) throw new Error(`analisar: parcela perdida fora do delineamento (${p.trat}/${p.bloco})`);
    if (!perd.some(c => c[0] === it && c[1] === ib)) perd.push([it, ib]);
  });

  /* AACPD por parcela e médias por tratamento na escala original */
  const AACPD = cubo.map(bl => bl.map(s => aacpd(s, tempos)));
  const _perdSet = new Set(perd.map(c => c[0] + ":" + c[1]));
  const _todosObsNaoNeg = AACPD.every((bl, i) => bl.every((v, j) => _perdSet.has(i + ":" + j) || v >= 0));
  let estimativaTruncada = false;
  if (perd.length)
    anovaDBC(AACPD, { dic: !!cfg.dic, perdidas: perd }).estimativas.forEach(e => {
      if (_todosObsNaoNeg && e.valor < 0) { AACPD[e.i][e.j] = 0; estimativaTruncada = true; }
      else AACPD[e.i][e.j] = e.valor;
    });
  const mAACPD = AACPD.map(media);
  const mSeveridade = cubo.map(bl => tempos.map((_, ie) => media(bl.map(s => s[ie]))));

  /* ANOVA na escala transformada */
  const f = TRANSFORMACOES[transf].f;
  const anova = anovaDBC(AACPD.map(bl => bl.map(f)), { dic: !!cfg.dic, perdidas: perd });
  const dms = anova.semResiduo ? null : dmsTukey(anova.QMerro, anova.r, anova.k, anova.glErro);
  const dmsFaixa = dmsFaixaKramer(anova);
  const letras = letrasDaAnova(anova, menosEhMelhor);

  /* Testemunha com AACPD zero (doença que não apareceu, fitotoxicidade):
     não há eficácia a calcular. Antes o abbott lançava e derrubava a prancha
     inteira; agora a eficácia fica nula e o motivo vai junto, como no descrever. */
  const semEficacia = !(mAACPD[iTest] > 0);
  const eficacia = mAACPD.map((m, i) => (i === iTest || semEficacia) ? null : abbott(m, mAACPD[iTest]));
  const avisos = estimativaTruncada
    ? ["Estimativa de Yates negativa para parcela perdida em variável não-negativa foi limitada a 0 na média e eficácia de Abbott."]
    : [];

  return {
    tratamentos, blocos, tempos, testemunha,
    semEficacia: semEficacia ? "AACPD da testemunha igual a zero. Não é possível calcular a eficácia de Abbott." : null,
    estimativaTruncada, avisos,
    aacpdParcela: AACPD, mediaAACPD: mAACPD, mediaSeveridade: mSeveridade,
    eficacia, anova, dms, dmsFaixa, letras,
    q: qTukey(anova.k, anova.glErro),
    transformacao: { chave: transf, rotulo: TRANSFORMACOES[transf].rotulo },
    alfa: 0.05
  };
}

/* ===================================== sem repetição: descrição, não teste ===
 * Com UM bloco não existe resíduo. O erro experimental se estima pela variação
 * entre parcelas do mesmo tratamento, e com uma parcela por tratamento essa
 * variação não existe: não há F, CV, DMS nem letras, e inventá-los seria pior
 * que não ter figura. Por isso o `analisar` continua recusando (o anovaDBC
 * exige dois blocos) — inferência sem replicação não se faz calada.
 *
 * O que existe, e é verdade, é a leitura de cada parcela. `descrever` devolve
 * isso na MESMA forma do `analisar`: médias por tratamento (com um bloco, o
 * próprio valor da parcela), AACPD de cada parcela e eficácia de Abbott sobre
 * ela — com a parte inferencial nula. Quem desenha lê `anova` nulo como "sem
 * teste" e diz por quê; `semTeste` dá o motivo em código, para a figura
 * escrevê-lo no idioma dela.
 *
 * Mesma entrada do `analisar`, sem transformação: sem teste não há escala de
 * teste. A AACPD pede duas avaliações; com uma só ela é nula, e o resultado é
 * a leitura daquela data. Testemunha sem doença (AACPD zero) não é base de
 * redução nenhuma: a eficácia fica nula, não infinita nem zero.
 */
function descrever(cfg) {
  const { tratamentos, blocos, tempos, testemunha } = cfg;
  if (!tratamentos || !tratamentos.length) throw new Error("descrever: sem tratamentos");
  if (!blocos || !blocos.length) throw new Error("descrever: sem blocos");
  if (!tempos || !tempos.length) throw new Error("descrever: sem avaliações");
  const iTest = tratamentos.indexOf(testemunha);
  if (iTest < 0) throw new Error("descrever: testemunha não está na lista de tratamentos");

  const cubo = _cubo(cfg, "descrever");
  const mSeveridade = cubo.map(bl => tempos.map((_, ie) => media(bl.map(s => s[ie]))));
  const AACPD = tempos.length >= 2 ? cubo.map(bl => bl.map(s => aacpd(s, tempos))) : null;
  const mAACPD = AACPD ? AACPD.map(media) : null;
  const eficacia = mAACPD
    ? mAACPD.map((m, i) => (i === iTest || !(mAACPD[iTest] > 0)) ? null : abbott(m, mAACPD[iTest]))
    : null;

  return {
    tratamentos, blocos, tempos, testemunha,
    aacpdParcela: AACPD, mediaAACPD: mAACPD, mediaSeveridade: mSeveridade,
    eficacia,
    anova: null, dms: null, letras: tratamentos.map(() => ""), q: null,
    transformacao: null, alfa: null,
    semTeste: blocos.length < 2 ? "sem-repeticao" : "descritivo"
  };
}

return { soma, media, aacpd, TRANSFORMACOES, anovaDBC,
         lgamma, betai, pF, erfc, Phi, pAmplitude, pAmplitudeStudentizada,
         qTukey, dmsTukey, dmsTukeyKramer, dmsFaixaKramer, letrasTukey, letrasDaAnova, abbott, analisar, descrever };
});
