# Agracta - refaz fora do app a tabela do relatorio estatistico e compara.
#
# So R base, sem pacote nenhum. Uso, com a pasta do ZIP extraida:
#   no R ou RStudio:  source("CAMINHO/DA/PASTA/reproduzir/reproduzir.R")
#   no terminal:      Rscript reproduzir/reproduzir.R
#
# O que ele faz, na mesma ordem do motor do Agracta:
#   1. le dados/dados_brutos.csv e reproduzir/parametros.csv;
#   2. aplica a transformacao que o app adotou (se houve);
#   3. ajusta o mesmo modelo linear e faz a ANOVA com soma de quadrados tipo II;
#   4. calcula as medias de cada tratamento sobre todos os blocos (medias
#      ajustadas), o Tukey com o erro do modelo (Tukey-Kramer, com o erro de
#      cada par, quando desbalanceado) e as letras pelo algoritmo insere-e-absorve;
#   5. compara com resultado/anova.csv e resultado/medias.csv.
# Escreve as tabelas refeitas em resultado_reproduzido_R/ e termina dizendo
# "MESMA TABELA" ou mostrando o que diferiu.

local({
  TOL_REL <- 1e-6
  TOL_ABS <- 1e-12
  VEZES <- "\u00d7"

  achar_raiz <- function() {
    cand <- character(0)
    arq <- tryCatch(sys.frame(1)$ofile, error = function(e) NULL)
    if (!is.null(arq)) cand <- c(cand, dirname(dirname(normalizePath(arq))))
    a <- grep("^--file=", commandArgs(FALSE), value = TRUE)
    if (length(a)) cand <- c(cand, dirname(dirname(normalizePath(sub("^--file=", "", a[1])))))
    cand <- c(cand, ".", "..")
    for (d in cand) if (file.exists(file.path(d, "ro-crate-metadata.json"))) return(normalizePath(d))
    stop("Nao achei a pasta do pacote (a que tem ro-crate-metadata.json). Rode o script de dentro dela.")
  }
  RAIZ <- achar_raiz()
  arq <- function(...) file.path(RAIZ, ...)
  ler <- function(...) {
    f <- arq(...)
    if (!file.exists(f)) return(NULL)
    read.csv(f, colClasses = "character", fileEncoding = "UTF-8-BOM", check.names = FALSE,
             na.strings = character(0), stringsAsFactors = FALSE)
  }
  num <- function(x) {
    x <- trimws(as.character(x))
    x[tolower(x) %in% c("", "na", "nan", "null", "none")] <- NA
    suppressWarnings(as.numeric(gsub(",", ".", x, fixed = TRUE)))
  }

  cat("Agracta - reproducao da analise fora do app (R)\n")
  cat("Pasta:", RAIZ, "\n")
  cat("R", paste(R.version$major, R.version$minor, sep = "."), "\n\n")

  par_tab <- ler("reproduzir", "parametros.csv")
  P <- setNames(par_tab$valor, par_tab$chave)
  pget <- function(k, d = "") if (k %in% names(P) && !is.na(P[[k]]) && nzchar(P[[k]])) P[[k]] else d

  dados <- ler("dados", "dados_brutos.csv")
  anova_rel <- ler("resultado", "anova.csv")
  medias_rel <- ler("resultado", "medias.csv")

  modo <- pget("modo", "analise")
  comparacao <- pget("comparacao")
  fatores <- strsplit(pget("fatores"), "|", fixed = TRUE)[[1]]
  fora <- character(0)
  if (modo != "analise") fora <- c(fora, paste("modo", modo))
  if (is.null(anova_rel)) fora <- c(fora, "rota sem tabela de ANOVA (GLM, dose-resposta, modelo misto...)")
  if (nzchar(pget("fator_parcela"))) fora <- c(fora, "parcela subdividida")
  if (!length(fatores)) fora <- c(fora, "sem fator de tratamento")
  if (length(fora)) {
    cat("Esta analise esta fora do alcance do script R:", paste(fora, collapse = "; "), "\n")
    cat("Use reproduzir/reproduzir.py, que roda o mesmo motor do app.\n")
    return(invisible(NULL))
  }

  # ---------------------------------------------------------------- dados
  df <- data.frame(y = num(dados[[pget("resposta")]]))
  nomes_f <- paste0("F", seq_along(fatores))
  for (i in seq_along(fatores)) df[[nomes_f[i]]] <- as.character(dados[[fatores[i]]])
  controles <- character(0)
  for (k in c("bloco", "linha", "coluna")) if (nzchar(pget(k))) {
    df[[k]] <- as.character(dados[[pget(k)]]); controles <- c(controles, k)
  }
  tem_cov <- nzchar(pget("covariavel"))
  if (tem_cov) df$covariavel <- num(dados[[pget("covariavel")]])
  # x de n: a resposta analisada e a porcentagem da parcela
  if (nzchar(pget("n_total"))) df$y <- 100 * df$y / num(dados[[pget("n_total")]])
  y_original <- df$y
  rotulo <- do.call(paste, c(lapply(nomes_f, function(f) df[[f]]), sep = paste0(" ", VEZES, " ")))

  # ------------------------------------------------------- transformacao
  cod <- pget("transformacao_codigo", "nenhuma")
  fin <- df$y[is.finite(df$y)]
  escala_decl <- if (nzchar(pget("n_total"))) 100 else num(pget("escala_proporcao", NA))
  escala <- if (!is.na(escala_decl) && escala_decl %in% c(1, 100)) escala_decl else if (max(fin) > 1) 100 else 1
  df$y <- switch(cod,
    nenhuma = df$y,
    asin = asin(sqrt(pmin(pmax(df$y / escala, 0), 1))),
    logit = { p <- pmin(pmax(df$y / escala, 1e-4), 1 - 1e-4); log(p / (1 - p)) },
    sqrt = sqrt(df$y),
    sqrt38 = sqrt(df$y + 0.375),
    sqrt05 = sqrt(df$y + 0.5),
    log1p = log1p(df$y),
    log = log(df$y),
    stop("Transformacao nao reconhecida: ", pget("transformacao")))
  if (cod != "nenhuma") cat("Transformacao adotada no app:", pget("transformacao"), "\n")

  # niveis em ordem de codigo (a mesma do motor: texto ordenado byte a byte)
  for (f in c(nomes_f, controles)) df[[f]] <- factor(df[[f]], levels = sort(unique(df[[f]]), method = "radix"))
  dfc <- df[!is.na(df$y), , drop = FALSE]
  rotulo_c <- rotulo[!is.na(df$y)]

  # ---------------------------------------------------------------- modelo
  termos <- if (length(nomes_f) == 2) c(nomes_f, paste(nomes_f, collapse = ":")) else nomes_f
  termos <- c(termos, controles, if (tem_cov) "covariavel")
  ajusta <- function(t) lm(reformulate(if (length(t)) t else "1", response = "y"), data = dfc)
  fit <- ajusta(termos)
  if (any(is.na(coef(fit)))) stop("Delineamento com efeitos confundidos; o app tambem recusaria.")
  gl_res <- fit$df.residual
  qm_res <- deviance(fit) / gl_res
  # tratamento sem variacao (0 em todas as parcelas) nao informa o erro: o QM do
  # residuo vem dos que variam; ele continua nas medias e nas letras
  escala_V <- 1
  fixos <- strsplit(pget("fora_do_erro"), "|", fixed = TRUE)[[1]]
  if (length(fixos)) {
    dv <- droplevels(dfc[!(as.character(dfc$F1) %in% fixos), , drop = FALSE])
    if (pget("modo_erro") == "dentro") {
      sq_v <- sum((dv$y - ave(dv$y, dv$F1))^2); gl_v <- nrow(dv) - nlevels(dv$F1)
    } else {
      fv <- lm(reformulate(termos, response = "y"), data = dv); sq_v <- deviance(fv); gl_v <- fv$df.residual
    }
    escala_V <- (sq_v / gl_v) / qm_res
    gl_res <- gl_v; qm_res <- sq_v / gl_v
    cat("Fora do calculo do erro (sem variacao):", paste(fixos, collapse = ", "), "\n")
  }

  # ANOVA tipo II: cada termo depois de todos os outros que NAO o contem
  contem <- function(a, b) all(strsplit(a, ":")[[1]] %in% strsplit(b, ":")[[1]])
  anova_novo <- list()
  for (t in termos) {
    maiores <- termos[vapply(termos, function(u) u != t && contem(t, u), logical(1))]
    base <- setdiff(termos, maiores)
    f1 <- ajusta(base); f0 <- ajusta(setdiff(base, t))
    sq <- deviance(f0) - deviance(f1)
    gl <- f0$df.residual - f1$df.residual
    Fv <- (sq / gl) / qm_res
    anova_novo[[t]] <- c(gl = gl, sq = sq, qm = sq / gl, F = Fv, p = pf(Fv, gl, gl_res, lower.tail = FALSE))
  }
  anova_novo[["Residual"]] <- c(gl = gl_res, sq = qm_res * gl_res, qm = qm_res, F = NA, p = NA)

  # ------------------------------------------- medias ajustadas do modelo
  celulas <- unique(dfc[, nomes_f, drop = FALSE])
  celulas <- celulas[do.call(order, c(lapply(nomes_f, function(f) as.character(celulas[[f]])), method = "radix")), , drop = FALSE]
  grade <- list(list())
  for (k in controles) {
    nv <- sort(unique(as.character(dfc[[k]])), method = "radix")
    grade <- unlist(lapply(grade, function(g) lapply(nv, function(v) { g[[k]] <- v; g })), recursive = FALSE)
  }
  if (tem_cov) grade <- lapply(grade, function(g) { g$covariavel <- mean(dfc$covariavel, na.rm = TRUE); g })
  tt <- delete.response(terms(fit))
  beta <- coef(fit); V <- vcov(fit) * escala_V
  vetores <- list(); medias <- c(); eps <- c()
  for (i in seq_len(nrow(celulas))) {
    nome <- paste(vapply(nomes_f, function(f) as.character(celulas[[f]][i]), ""), collapse = paste0(" ", VEZES, " "))
    nd <- do.call(rbind, lapply(grade, function(g) {
      r <- celulas[i, , drop = FALSE]
      for (k in names(g)) r[[k]] <- g[[k]]
      r
    }))
    for (f in c(nomes_f, controles)) nd[[f]] <- factor(as.character(nd[[f]]), levels = levels(dfc[[f]]))
    X <- model.matrix(tt, nd, xlev = fit$xlevels, contrasts.arg = fit$contrasts)
    v <- colMeans(X)[names(beta)]
    vetores[[nome]] <- v
    medias[nome] <- sum(v * beta)
    eps[nome] <- sqrt(max(0, drop(t(v) %*% V %*% v)))
  }
  nomes <- sort(names(medias), method = "radix")
  k <- length(nomes)
  chave_cel <- do.call(paste, c(lapply(nomes_f, function(f) as.character(dfc[[f]])), sep = "\r"))
  if (length(controles)) {
    balanceado <- TRUE
    for (cc in controles) {
      cont <- table(paste(chave_cel, as.character(dfc[[cc]]), sep = "\r"))
      balanceado <- balanceado && length(cont) == k * length(unique(dfc[[cc]])) && length(unique(as.vector(cont))) == 1
    }
  } else {
    cont <- table(chave_cel)
    balanceado <- length(cont) == k && length(unique(as.vector(cont))) == 1
  }
  pares <- list(); pv <- c()
  for (i in seq_len(k - 1)) for (j in (i + 1):k) {
    g1 <- nomes[i]; g2 <- nomes[j]
    cvec <- vetores[[g2]] - vetores[[g1]]
    dif <- sum(cvec * beta); se <- sqrt(max(0, drop(t(cvec) %*% V %*% cvec)))
    p <- ptukey(abs(dif) / (se / sqrt(2)), k, gl_res, lower.tail = FALSE)
    pares[[length(pares) + 1]] <- c(g1, g2); pv <- c(pv, p)
  }
  alfa <- num(pget("alfa", "0.05"))
  maior_melhor <- toupper(pget("maior_melhor", "TRUE")) != "FALSE"
  # empate no 16o digito (dois produtos zerados) sai na ordem do nome, como no motor
  m_ord <- round(medias[nomes] / max(abs(medias), .Machine$double.xmin), 10)
  ordem <- nomes[order(if (maior_melhor) -m_ord else m_ord, method = "radix")]

  # letras: insere-e-absorve (Piepho 2004), como no motor
  colunas <- list(ordem)
  for (q in which(pv < alfa)) {
    a <- pares[[q]][1]; b <- pares[[q]][2]
    novas <- list()
    for (col in colunas) {
      if (a %in% col && b %in% col) { novas <- c(novas, list(setdiff(col, a)), list(setdiff(col, b))) }
      else novas <- c(novas, list(col))
    }
    novas <- Filter(length, novas)
    sub_proprio <- function(c1, c2) all(c1 %in% c2) && length(c2) > length(c1)
    fica <- vapply(seq_along(novas), function(i) !any(vapply(seq_along(novas), function(j) i != j && sub_proprio(novas[[i]], novas[[j]]), logical(1))), logical(1))
    novas <- novas[fica]
    chaves <- vapply(novas, function(c) paste(sort(c, method = "radix"), collapse = "\r"), "")
    colunas <- novas[!duplicated(chaves)]
  }
  pos <- setNames(seq_along(ordem), ordem)
  colunas <- colunas[order(vapply(colunas, function(c) paste(sprintf("%04d", sort(pos[c])), collapse = " "), ""), method = "radix")]
  letras <- setNames(rep("", length(ordem)), ordem)
  for (j in seq_along(colunas)) {
    L <- if (j <= 26) letters[j] else paste0("(", j, ")")
    for (t in ordem) if (t %in% colunas[[j]]) letras[t] <- paste0(letras[t], L)
  }
  # medias mostradas: com transformacao, a descritiva na escala original
  exib <- medias
  if (cod != "nenhuma") {
    yo <- y_original[!is.na(df$y)]
    exib <- tapply(yo, rotulo_c, mean)[names(medias)]
  }

  # ----------------------------------------------------------- comparacao
  igual <- function(a, b) {
    a <- num(a); b <- num(b)
    if (is.na(a) || is.na(b)) return(is.na(a) && is.na(b))
    abs(a - b) <= max(TOL_ABS, TOL_REL * max(abs(a), abs(b)))
  }
  difs <- character(0)
  for (i in seq_len(nrow(anova_rel))) {
    t <- anova_rel$termo[i]
    n <- anova_novo[[t]]
    if (is.null(n)) { difs <- c(difs, paste("ANOVA: fonte", t, "nao aparece na analise refeita")); next }
    for (cc in c("gl", "sq", "qm", "F", "p")) if (!igual(anova_rel[[cc]][i], n[[cc]]))
      difs <- c(difs, sprintf("ANOVA %s %s: relatorio %s, refeito %.10g", t, cc, anova_rel[[cc]][i], n[[cc]]))
  }
  letras_valem <- comparacao %in% c("tukey", "ajustadas")
  if (!is.null(medias_rel)) {
    if (letras_valem && !identical(medias_rel$tratamento, ordem))
      difs <- c(difs, paste0("ordem dos tratamentos: relatorio ", paste(medias_rel$tratamento, collapse = ", "), "; refeito ", paste(ordem, collapse = ", ")))
    for (i in seq_len(nrow(medias_rel))) {
      t <- medias_rel$tratamento[i]
      if (!(t %in% names(exib))) { difs <- c(difs, paste("medias: tratamento", t, "nao aparece")); next }
      if (!igual(medias_rel$media[i], exib[[t]]))
        difs <- c(difs, sprintf("media de %s: relatorio %s, refeito %.10g", t, medias_rel$media[i], exib[[t]]))
      if (letras_valem && medias_rel$letra[i] != letras[[t]])
        difs <- c(difs, sprintf("letra de %s: relatorio \"%s\", refeito \"%s\"", t, medias_rel$letra[i], letras[[t]]))
      if (letras_valem && nzchar(medias_rel$erro_padrao[i]) && !igual(medias_rel$erro_padrao[i], eps[[t]]))
        difs <- c(difs, sprintf("erro padrao de %s: relatorio %s, refeito %.10g", t, medias_rel$erro_padrao[i], eps[[t]]))
    }
  }

  # ---------------------------------------------------------------- saida
  saida <- arq("resultado_reproduzido_R")
  dir.create(saida, showWarnings = FALSE)
  tab_a <- data.frame(termo = names(anova_novo), do.call(rbind, anova_novo), check.names = FALSE, row.names = NULL)
  write.csv(tab_a, file.path(saida, "anova.csv"), row.names = FALSE, fileEncoding = "UTF-8")
  tab_m <- data.frame(tratamento = ordem, media = unname(exib[ordem]), letra = unname(letras[ordem]),
                      erro_padrao = unname(eps[ordem]), check.names = FALSE)
  write.csv(tab_m, file.path(saida, "medias.csv"), row.names = FALSE, fileEncoding = "UTF-8")

  cat("ANOVA refeita (tipo II):\n")
  print(format(tab_a, digits = 6), row.names = FALSE)
  cat("\nMedias refeitas", if (balanceado) "(Tukey, erro do modelo)" else "(Tukey-Kramer)", ":\n")
  print(format(tab_m, digits = 6), row.names = FALSE)
  if (!letras_valem && nzchar(comparacao))
    cat("\nO relatorio usou", comparacao, "; aqui conferidas a ANOVA e as medias. As letras ficam com o reproduzir.py.\n")
  cat("\n")
  if (length(difs)) {
    cat("DIFERENTE do relatorio:\n")
    for (d in difs) cat("  -", d, "\n")
  } else {
    cat("MESMA TABELA: a ANOVA e as medias refeitas no R batem com o relatorio.\n")
  }
  invisible(list(anova = tab_a, medias = tab_m, diferencas = difs))
})
