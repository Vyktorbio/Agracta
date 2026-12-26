# Espaço do banco: índices desligados

O Firestore cria dois índices para cada campo de cada documento, inclusive dentro de mapas.
O Agracta guarda estudos, avaliações e histórico em mapas grandes e nunca busca por esses campos.
No banco simulado do tamanho do atual, 0,7 MB de dados ocupam cerca de 21 MB de índice, e o
histórico, que nunca é apagado, soma a cada gravação. O plano gratuito tem 1 GiB no total, com índices.

`firestore.indexes.json` traz a lista de campos sem índice. Nenhum dado muda, nada é apagado, e as
buscas do app e do agente (`rev`, `docId`, `recebidoEm`, `estudoId`, `avaliacaoKey`, `id`) seguem com índice.
O limite de 40.000 índices por documento, que barrava estudo com trilha grande, deixa de valer.

Nenhuma rotina publica este arquivo. O administrador aplica uma vez, no Cloud Shell do Google
(console.cloud.google.com, ícone `>_`), com a conta dona do projeto:

```bash
P=agracta-vyktorbio
desliga(){ gcloud firestore indexes fields update "$2" --collection-group="$1" --disable-indexes --async --quiet --project=$P; }
desliga historico anterior
desliga estudos data
desliga avaliacoes data
desliga avaliacoes notas
desliga avaliacoes notasMeta
desliga aplicacoes data
desliga quadras data
desliga quadras geo
desliga estudos_arquivo data
desliga itens value
desliga equipamentos value
desliga tarefas value
desliga locais value
desliga randomizacoes data
desliga notas_campo data
desliga config data
desliga config deletedQuadras
desliga config deletedLocais
desliga config deletedNotas
desliga config deletedItens
desliga config deletedRandomizacoes
desliga eventos json
desliga media data
```

O espaço volta aos poucos, enquanto o Google apaga os índices antigos. Conferir em Firebase >
Firestore > Uso.

**Voltar atrás:** o mesmo comando com `--clear-exemption` no lugar de `--disable-indexes`. O Google
recria os índices a partir dos dados.
