# Importação do horário oficial em PDF — design

**Data:** 2026-11-20
**Status:** rascunho — aprovação do autor antes de qualquer código
**Referências:** POC `teste-grade-v2.1` (`grade.mjs`, `servidor.mjs`, `previa.mjs`); PDF de referência
`HORÁRIO_2026.1_2026.2_CURSOS.pdf`; prévia em Python `extrair_horarios.py` (v1, pdfplumber)

## Objetivo e por quê

A tela **Preparação → Horário oficial** já importa o horário publicado pelo D.E. por
planilha modelo: alguém lê o PDF e redigita uma linha por aula. Para o documento de
referência, isso são **1.908 células-aula em 185 páginas**. Esta entrega faz a tela ler o PDF
diretamente: o usuário escolhe o arquivo, confere o que foi lido, e registra a versão.

O que se quer não é "extrair PDF" — é que a pessoa que prepara o semestre pare de
transcrever, e que ela **veja o que o sistema entendeu antes de gravar**, porque o
documento de origem tem ruído real (nome de disciplina quebrado em três linhas,
professor coordenador no cabeçalho, grade sem nenhuma aula).

## O que o PDF real contém (medido no arquivo de referência)

Números abaixo foram obtidos rodando o extrator da POC sobre as 185 páginas, não estimados.

| Fato | Valor |
| --- | --- |
| Páginas | 185 (A4 paisagem, 842×595 pt) |
| Blocos-aula lidos | 1.908 com o código final (1.918 com o da POC; a diferença é texto de coordenação e reunião pedagógica que deixou de virar aula) |
| Aulas produzidas no cadastro de demonstração (7 cursos) | 1.536, em 54 turmas |
| Aulas marcadas para revisão | **66 (4%)** — não 471: ver *célula*, abaixo |
| Aulas com relógio da margem diferente do semestre configurado | 917 (as faixas do protótipo não batem com o documento) |
| Blocos que atravessam mais de uma faixa | 1.419 |
| Páginas sem nenhum bloco | 49 |
| Páginas de capa/seção ignoradas | 22 |
| Páginas com pendência de texto fora das células | 18 |
| Faixas de horário distintas no documento | 16 |
| Páginas com coluna de sábado | 0 |
| Páginas de turma com blocos em **mais de um turno** | **43 de 163 (26%)** |
| Títulos de página duplicados | 0 |
| Cursos distintos (parte do título antes do hífen) | 24 |

**As 49 páginas sem bloco são de duas espécies**, e isso foi verificado texto a texto:
15 são capa de curso ou seção (`CURSO DE ARTESANATO`, `CURSOS SUBSEQUENTES`,
`COORDENAÇÃO DE SEGURANÇA DO TRABALHO`) e as outras 34 são **grades publicadas vazias** —
título, cabeçalho de dias e as 16 faixas estão lá, sem nenhuma aula dentro
(ex.: `PROEJA EM ARTESANATO - 2º P`, `ALIMENTOS - 2º Período`). Grade vazia é dado
verdadeiro, não falha de leitura.

**As 16 faixas**, já agrupadas pelo que o próprio PDF rotula na margem esquerda:

| Turno | Faixas, na ordem que o PDF numera |
| --- | --- |
| Manhã | 1ª 07:00-07:50 · 2ª 07:50-08:40 · 3ª 08:40-09:30 · 4ª 09:50-10:40 · 5ª 10:40-11:30 · 6ª 11:30-12:20 |
| Tarde | 1ª 13:00-13:50 · 2ª 13:50-14:40 · 3ª 14:40-15:30 · 4ª 15:50-16:40 · 5ª 16:40-17:30 · 6ª 17:30-18:20 |
| Noite | 1ª 18:50-19:40 · 2ª 19:40-20:30 · 3ª 20:40-21:30 · 4ª 21:30-22:20 |

Todas as 185 páginas trazem os dois separadores `FIM E INÍCIO DE TURNO` com a faixa de
duração zero (`13:00 - 13:00`), e rotulam `1ª aula`…`Nª aula` reiniciando a cada turno.
Os rótulos 5ª e 6ª só aparecem em 2 dos 3 turnos — a noite tem 4 faixas.

**Os títulos de página** são a única identidade da turma, e têm cinco formas:

| Forma | Exemplo | Páginas |
| --- | --- | --- |
| Curso e código | `EDIFICAÇÕES - 213A`, `DESENVOLVIMENTO DE SISTEMAS-923A` (às vezes sem espaço antes do hífen) | 67 |
| Curso e período | `ALIMENTOS - 1º Período`, `SISTEMAS DE INFORMAÇÃO - 5º P` | 87 |
| Reoferta | `LICENCIATURA EM QUÍMICA - REOFERTA` | 8 |
| Capa de curso ou seção | `CURSO DE QUÍMICA`, `CURSOS SUBSEQUENTES` | 15 |
| Curso sem identificador | `LICENCIATURA EM CIÊNCIAS BIOLÓGICAS`, `SISTEMAS DE INFORMAÇÃO - ELETIVAS` | 8 |

**Ruído que já existe no documento de origem:** `SUBSEQUENTE EM ELETROTÉNICA` vem com o **"c"
faltando** (deveria ser ELETROTÉCNICA) — não é acento trocado, é letra a menos, e por isso
**nenhum folding de acento casa com o cadastro**; `Professor Coordenador: : NOME/COORD` aparece
no cabeçalho de dezenas de páginas; `REUNIÃO PEDAGÓGIA - RP` ocupa célula de grade em
algumas; docentes múltiplos vêm na mesma célula separados por ` / `
(`PAULO DOS SANTOS / HÉLIO CARDOSO`); nomes de disciplina longos quebram em duas ou três
linhas dentro da célula.

## Metas

- Ler o PDF de referência e produzir, para cada página com grade, os blocos-aula com dia,
  faixas, disciplina, docente(s) e a marcação do que precisa de revisão.
- Converter para o modelo da aplicação (curso, turma, turno, dia da semana, ordem de faixa)
  e mostrar tudo em uma tela de conferência **antes** de gravar.
- Registrar a versão do horário com as mudanças (Incluída / Alterada / Em conflito), como a
  planilha modelo já faz.
- Superficiar todo ruído como pendência visível: nada de adivinhar em silêncio.

## Não-metas

- **Gravar no banco.** Esta entrega grava no store em memória, como a planilha faz hoje. A
  escrita em `versao_horario` / `aula` / `aula_faixa` é a entrega seguinte.
- **OCR.** Página escaneada não é lida; vira pendência, não chute.
- **Arquivar os bytes do PDF.** O slot existe (hash e tamanho já saem desta entrega); o
  depósito dos bytes vai junto com o banco.
- **Sábado.** O documento não tem; o conversor trata o que aparecer se aparecer.
- **Subgrupo/turma dividida na mesma célula** (ex.: `PRODUÇÃO MECÂNICA I – TORNEARIA,
  SOLDAGEM E FUNDIÇÃO`). Entra como disciplina com o texto integral, marcado para revisão.

## Anti-metas

- Importar silenciosamente e a pessoa só descobrir o erro na tela de alocação.
- Criar curso novo automaticamente a partir do texto do PDF — `SUBSEQUENTE EM
  ELETROTÉNICA` provaria que isso polui o cadastro.
- Reescrever o que o PDF diz: o texto original de cada célula fica preservado na conferência.

## Restrições

- Next 16 com `cacheComponents: true`; route handler `POST` não é cacheado por padrão.
- `pdfjs-dist` entra como dependência nova, **fixado em 4.10.38**, a mesma versão da POC — o
  extrator depende da forma como aquela build serializa `getOperatorList()`.
- O store em memória é o que as telas usam hoje; não existe ainda operação de escrita de
  horário em `@aloca/banco`.
- `turma.turno_id` é único por turma. **Medido: 43 de 163 páginas de turma empilham dois
  turnos** depois de `FIM E INÍCIO DE TURNO`, cada um reinando na `1ª aula`. Uma página vira
  **uma turma por turno**, que é o que `codigo + turno` já expressa em `aplicarHorarioOficial`.

## Abordagens consideradas

**A. Servidor parseia, navegador mostra** *(escolhida)* — `POST /api/horario-oficial/extrair`
recebe os bytes, roda `pdfjs-dist/legacy` no Node, devolve blocos em JSON; o cliente
converte, mostra a conferência e grava. Custo: upload do arquivo (limite + timeout).

**B. Navegador parseia, servidor recebe o arquivo só na confirmação** — `pdfjs` com worker
no cliente; o dry run não toca o servidor. Custo: ~1 MB no bundle do cliente e dois
caminhos de transporte do arquivo.

**C. Navegador parseia, servidor nunca vê o arquivo** — o menor caminho até a conferência,
mas a entrega do arquivamento teria de introduzir o upload do zero.

Escolhida **A**, por três razões: o extrator continua um módulo Node puro, testável contra
o PDF real (é o que a POC já é); portar `grade.mjs` é tradução, não redesenho; e o arquivo
já está no servidor no momento em que a versão é registrada, então o arquivamento da
próxima entrega é acrescentar uma escrita, não redesenhar transporte.

> **Revisada na implementação — a escolha é C, e A foi o erro.** Medido no documento real de
> 185 páginas: a rota congelava o event loop do Node por ~4,3 s (`GET /login` levou 4271 ms
> durante um upload), porque o Node 24 não expõe `Worker` global e o pdfjs caía no fake worker.
> No navegador, o mesmo documento leva **2,4 s** num Web Worker de verdade e nada fora da própria
> aba é afetado. A premissa que ruiu é a terceira: o arquivo **não** precisa estar no servidor
> para a entrega de arquivamento — o que ele precisa é de uma fila, e fila é trabalho assíncrono,
> não request síncrono. O que se apaga com a rota: limite de corpo, timeout de leitura, semáforo,
> checagem de sessão de extração e o hack de `workerSrc`. O custo real é ~784 KB de `pdfjs`
> carregados quando o diálogo abre, e o ganho que não estava no cálculo: o PDF com nomes de
> professores nunca sai da máquina. Ver `plans/2026-11-20-importacao-pdf-horario.md`, seção
> "Reversão de arquitetura", para as medições, incluindo uma correção que foi escrita com base
> em atribuição errada e revertida porque re-medi zero de efeito.

## Arquitetura

```
tela Horário oficial
  └─ botão "Importar PDF do horário"
       └─ diálogo em 3 etapas
            1. escolher arquivo (+ páginas, opcional)
            2. POST /api/horario-oficial/extrair  → blocos crus + pendências
               converter blocos → aulas do modelo  → tabela de conferência
            3. confirmar → aplicarHorarioOficial() + registrarImportacaoHorario()
```

### Onde cada coisa mora

| Arquivo | Papel |
| --- | --- |
| `lib/horario-oficial/extrator.ts` | Portar `grade.mjs`: página do PDF.js → blocos geométricos. Sem HTTP, sem React. |
| `lib/horario-oficial/modelo.ts` | Tipos serializáveis da saída (`PaginaLida`, `BlocoLido`, `Pendencia`). |
| `lib/horario-oficial/conversor.ts` | Blocos + cadastro atual → `AulaDoHorario[]` e pendências de mapeamento. |
| `app/api/horario-oficial/extrair/route.ts` | `POST` que recebe bytes, chama o extrator, devolve JSON. |
| `components/schedule/importar-pdf-button.tsx` | Botão + diálogo, no padrão de `importar-planilha-button.tsx`. |
| `components/schedule/pdf-*` | Etapas do diálogo e tabela de conferência. |

`lib/` já é onde mora código de aplicação que não é tela (`auth.ts`, `sessao.ts`). O
conversor é testado sozinho, sem PDF, com blocos escritos à mão.

### O extrator — o que muda da POC

A POC já faz bem o difícil: reconstruir a matriz de transformação (`save`/`restore`/
`transform`) sobre `getOperatorList()` para capturar os caminhos de quatro lados fechados
seguidos de `fill` — as células que o relatório aSc pinta — e colocar texto e geometria no
mesmo sistema de coordenadas. Isso vai igual. Quatro mudanças:

1. **Ler o ordinal e o turno da margem esquerda.** O PDF já diz `1ª aula`…`Nª aula` e marca
   `FIM E INÍCIO DE TURNO`. A POC jogava isso fora e derivava tudo do relógio. Aqui cada
   faixa sai com `{ordem, turno, inicio, fim}` lidos do documento, e o horário serve de
   verificação cruzada: se a `3ª aula` da manhã não for `08:40-09:30`, pendência.
2. **Dividir docentes por ` / `** dentro da célula, devolvendo lista, não string única — o
   modelo já tem `disciplina_turma_docente` como muitos-para-muitos.
3. **Reconhecer o que não é aula.** `Professor Coordenador:`, `REUNIÃO PEDAGÓGIA`,
   `COORDENAÇÃO` e afins saem como `nao_aula`, nunca como bloco-aula.
4. **Devolver hash SHA-256, tamanho e nº de páginas do arquivo** na resposta, para a versão
   gravada depois carregar a referência ao PDF sem retrabalho.

Mantém-se da POC: corte da célula pelo maior vão vertical, `linhas_originais` sempre preservado,
`bbox` de cada bloco, `pendencias` por
página, `texto_original` quando o cabeçalho não é reconhecido.

**Acrescentado depois de medir — laboratório (era não-meta).** O design dizia que o extrator não
distinguiria célula de laboratório "até medir no documento real". Medido: **273 dos 1.918
blocos (14%) terminam com uma linha de laboratório** — `INFORMÁTICA BÁSICA E APLICADA /
WALDINIS / LAB. CAD 2`, `DESENHO ARQUITETÔNICO I / MARIA REGINA GONÇALVES / LAB. DESENHO 2`.
Deixar isso de fora não era ficar incompleto: com vãos iguais entre linhas, o corte pelo maior
vão **enterrava o laboratório dentro do docente**. A última linha, quando casa com
`LAB`/`LABORATÓRIO`/`SALA`, sai da célula como `laboratorio` e o corte acontece no que sobra.
O campo já existe no banco (`aula.laboratorioNoHorario`).

### O conversor — PDF → modelo da aplicação

| O que o PDF dá | Vira | Como |
| --- | --- | --- |
| Título da página | `turma.nome` | Texto normalizado (espaços colapsados, sem mudar caixa do que importa) é o nome da turma. Único no semestre — ver *colisão*. |
| Prefixo do título (`PROEJA EM X`, `SUBSEQUENTE EM X`, `LICENCIATURA/BACHARELADO EM X`, resto) | `curso.nivel` | `proeja`, `subsequente`, `superior`, `tecnico_integrado`. |
| Prefixo do título | `curso` | Busca no cadastro por nome normalizado **e** por apelido curado (tabela em `components/registry`). Sem correspondência → pendência; **nunca** cria curso. |
| Sufixo `NNN[A-Z]` (213A, 923A) | código da turma | Usado como nome e para casar com turma já cadastrada. |
| Sufixo `Nº Período` / `Nº P` | parte do nome | Nome fica `CURSO - 3º Período`; não se inventa código. |
| Sufixo `REOFERTA` | `turma.reoferta = true` | — |
| Páginas de capa/seção | nada | Reconhecidas por `CURSO DE`, `CURSOS`, `COORDENAÇÃO`, `DIREÇÃO` e zero blocos; listadas como ignoradas, com motivo. |
| `Segunda-feira`…`Sexta-feira` | `aula.dia_semana` | 1 a 5. Dia não reconhecido é erro de página, não suposição. |
| `Nª aula` + separadores de turno | `turno` e `faixa_horario.ordem` | Ordem lida do documento; o horário confere contra `faixa_horario.inicio` do semestre. |
| Faixa sem correspondência no semestre configurado | pendência | Não se cria faixa em silêncio. |
| Duas linhas da célula | disciplina, docente | Como na POC. |
| Última linha `LAB`/`LABORATÓRIO`/`SALA` | `aula.laboratorioNoHorario` | Sai da célula antes do corte; 273 blocos no documento real. |
| ` / ` em docente | vários docentes | — |
| Célula com 1 linha | disciplina só | `revisar` — falta o docente. |
| Célula com 3+ linhas e vão claramente maior que os demais | corte no maior vão | **sem** `revisar`: o corte foi medido na página. |
| Célula com 3+ linhas e espaçamento uniforme | corte chutado no primeiro vão | `revisar` — não há fronteira nos dados. |
| Grade vazia | turma sem aulas | Registrada como "turma sem aula publicada", não descartada. |

**Colisão de nome:** duas páginas com o mesmo título no mesmo semestre é pendência — a
segunda não sobrescreve a primeira. No documento de referência isso não ocorre (0
duplicidades em 185).

**Turma em dois turnos:** comum — 43 de 163 páginas do documento de referência (26%). A página
vira uma turma por turno. Rejeitar essas páginas, como uma versão anterior deste plano fazia,
descartaria um quarto do arquivo.

### A conferência

O que a pessoa vê antes de confirmar, reusando o que a tela já tem (`ImportDialog` de duas
etapas como casca):

- **Resumo do arquivo**: páginas processadas, blocos lidos, blocos marcados para revisão,
  páginas ignoradas com motivo, turmas novas vs. reaproveitadas.
- **Tabela de aulas** com Turma · Dia e aula · Disciplina · Docente, mais o estado: ok /
  revisar / problema. Filtro por estado e busca por texto, como `mudancasFiltradas` faz hoje.
  **Sem coluna Local**: a conferência mostra a sala de referência; o laboratório vem como texto
  na própria aula, não como sala cadastrada.
- **Pendências por página**, em lista separada, com o texto original preservado.
- **Sobreposição no PDF** (etapa opcional, desligável): renderizar a página em canvas a
  partir do `File` que está no navegador e desenhar os `bbox` por cima — verde para bloco
  lido, laranja tracejado para marcado para revisão. É o que `previa.mjs` prova funcionar, e
  o `File` local já está em memória, então não há novo tráfego.

Nada é gravado antes de a pessoa confirmar. **Decisão do autor:** bloco marcado para revisão
(célula com número de linhas ≠ 2) **entra na gravação**, marcado, com o texto original visível
ao lado — são 471 dos 1.918 blocos, e deixá-los de fora jogaria um quarto do horário para fora
de toda importação. O que fica de fora é o que virou `problema` de mapeamento (curso
inexistente, faixa fora do semestre, título que colide). **A conferência é só leitura**: o
acerto acontece na tela da turma, que já tem editor de aula (`lesson-editor.ts`,
`lesson-dialog.tsx`); uma segunda UI de edição dentro do diálogo foi a alternativa recusada.

**Identidade da turma (decisão do autor):** sem código no título, o nome da turma é o próprio
título do PDF normalizado (`ALIMENTOS - 1º Período`, `LICENCIATURA EM QUÍMICA - REOFERTA`).
Não se sintetiza código — um código inventado não existiria em nenhum outro sistema.

### Registrar a versão

Na confirmação, o mesmo caminho da planilha: `aplicarHorarioOficial(aulas)` produz as
`mudancas`, `registrarImportacaoHorario({arquivo, paginas, por, mudancas})` numera a versão.
`arquivo` recebe `nome.pdf · sha256:…` — a referência que o banco vai apontar depois.

## Arquivar o PDF (entrega do banco)

Fica decidido agora para não virar retrabalho, mas não é construído agora:

- `versao_horario.arquivo` já existe (`text notNull`) e é onde a referência vive.
- Os bytes vão para uma tabela `arquivo_horario` (conteúdo, sha256, tamanho, quem subiu,
  quando) **ou** para depósito de objetos (S3-compatível, Supabase Storage, volume) com o
  banco guardando chave + sha256. Com os arquivos reais medindo ~1,4 MB por 185 páginas,
  `bytea` no Postgres é o caminho que não traz serviço novo; muda se os PDFs crescerem.
- **sha256** é o que responde "qual PDF gerou esta versão" mesmo se o nome se perder. Esta
  entrega já calcula e devolve o hash, para a versão gravada depois carregar essa referência.

## Persistência: memória agora, banco depois

Escolha do autor. Esta entrega termina no store em memória, exatamente onde a planilha
termina hoje. A entrega seguinte escreve `versao_horario`, `turma`, `disciplina`, `docente`,
`disciplina_turma`, `aula` e `aula_faixa` numa transação. O conversor já produz estruturas
que espelham essas tabelas para que a troca seja ligar o `gravar`, não reescrever.

## Erros e pendências

| Situação | Resposta |
| --- | --- |
| Arquivo não é PDF, passa do limite, ou não abre | erro na etapa 1, nada processado |
| Cabeçalho de dias não reconhecido em uma página | página marcada, `texto_original` preservado, resto do documento segue |
| Faixas não reconhecidas em uma página | idem |
| Texto que não caiu em célula | pendência com o texto |
| Curso sem correspondência no cadastro | pendência; turma daquela página não é gravada |
| Faixa sem correspondência no semestre | pendência |
| Turma em dois turnos | uma turma por turno, sem pendência |
| Relógio da margem diferente do semestre configurado | grava a aula no N-ésimo slot, marcada para revisar, com os dois horários na nota |
| Documento inteiro sem nenhuma grade reconhecida | erro claro: "nenhuma grade reconhecida neste PDF" |

Uma página ruim não derruba a importação das outras 184.

## Testes

**O fixture não vai ao repositório** (decisão do autor): o recorte carrega nomes reais de
docentes e o repo é público. Ele é gerado localmente (`pdfseparate` + `pdfunite`; receita em
`lib/horario-oficial/fixtures/gerar.md`), mora em caminho ignorado, e os testes que precisam
deles **pulam com aviso** quando o arquivo falta. Cobertura no CI sem o PDF: `titulo`,
`conversor`, `pdf-logica` e o diálogo — onde moram as regras de negócio. Cobertura local:
`extrator` e `route`.

- **Extrator contra PDF real** (onde o fixture existir). Asserções: nº de blocos, faixas com
  `ordem` e `turno`, marcação de revisão, pendências, e a grade vazia lida como vazia — não
  como falha.
- **Conversor sem PDF.** Blocos escritos à mão cobrindo: código de turma, período,
  reoferta, capa ignorada, curso desconhecido, docente múltiplo, disciplina quebrada,
  colisão de nome, faixa fora do semestre, página em dois turnos, relógio em desacordo.
- **Ponta a ponta contra o recorte real.** A rota recebe os bytes, o extrator lê, o conversor
  decide — e as páginas do recorte saem exatamente como a medição manda: capas ignoradas, curso
  com letra faltando em pendência, grade vazia como turma sem aula, dois turnos preservados.
- **Título.** A tabela de formas, caso a caso.
- **Rota.** Rejeita não-PDF, respeita o limite de bytes, seleciona páginas, devolve o hash.
- **Diálogo.** Fluxo arquivo → conferência → confirmar grava e numera a versão; aula em
  `problema` fica de fora; `revisar` entra marcada.

## Restrições de ambiente medidas

- `pdfjs-dist/legacy` compila no route handler Node do Next 16 sem `serverExternalPackages` e
  sem alteração em `next.config.ts` (spike removido depois de medir). `getTextContent().items`
  exige estreitamento `"str" in item`.
- O recorte de fixture sai **maior que o PDF inteiro** (1,75 MB vs 1,39 MB): cada página
  separada carrega as fontes compartilhadas — motivo a mais para não commitar nem um nem outro.

## Fechado na revisão do documento

- **Um arquivo = uma versão**, ligada ao período que a tela mostra (`periodoDoHorario`). O
  PDF cobre os dois semestres do ano letivo do técnico; na entrega do banco isso vira
  `versao_horario.semestre_id`, uma linha por semestre — não uma importação por período.
- **Fonte das faixas do semestre**: `faixasPreparacaoAtuais()`
  (`components/registry/registry-store.ts`), que devolve `Record<Turno, AulaNoTurno[]>` e já
  cai no `horariosPorTurno` padrão quando o semestre em preparação não definiu as suas. Não
  é preciso criar configuração nova.
- **Turma nova não precisa de passo separado**: `aplicarHorarioOficial`
  (`components/classes/store.ts:408`) já cria a turma quando não a encontra, com curso,
  turno e código. O conversor devolve só a lista de aulas.
- **Curso com letra faltando NÃO casa com o cadastro** (corrigido ao medir): `normalizarTitulo`
  dobra acento e caixa, mas `ELETROTÉNICA` virou `eletrotenica` contra `eletrotecnica` — falta
  uma letra, e nenhuma normalização devolve letra que não foi digitada. A página vira pendência
  `curso não cadastrado`. Uma versão anterior deste documento afirmava que casava; estava errada,
  e a asserção que provou isso está em `integracao.test.ts`. O que continua proibido é criar
  curso que não existe no cadastro.
- **`pdfjs-dist` no route handler: verificado.** Compila no runtime Node do App Router sem
  `serverExternalPackages` e sem `next.config` novo. Detalhe que pega: `getTextContent().items`
  é `(TextItem | TextMarkedContent)[]`, e é preciso estreitar com `"str" in item` antes de ler
  `item.str`, ou o `tsc` do build reclama.
- **`pnpm build` já quebra na `main`**, antes deste trabalho, em `/salas/mapa/placas`
  (`new Date()` em Client Component com `cacheComponents: true`). A verificação desta entrega
  compara com esse estado: nenhum erro **novo** de build, não build verde.

## A critério de quem implementa

- Nome exato dos arquivos de UI das etapas, desde que o módulo `schedule/` continue a forma
  `*-logic.ts` / `*-data.ts` / `*-store.ts` / teste ao lado.
- Como projetar o projeto extra do vitest para os testes de extrator em Node (um project
  próprio, ou `environmentOverride`) — o que já existe roda `**/*.test.ts` em jsdom.
- Limite de bytes por upload (a POC usa 20 MiB; o documento real tem 1,4 MB).
- Se a sobreposição no PDF é a etapa 3 do diálogo ou um botão que abre um painel — o autor
  disse que a UI do aloca é diferente da POC, então a forma é de quem implementa; o que é
  obrigatório é existir conferência com o texto original visível.
- A tabela de apelidos de curso: onde mora e como se edita, desde que curso desconhecido
  continue sendo pendência.
</content>
</invoke>
