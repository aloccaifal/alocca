# Fluxo de importação do horário oficial, etapa por etapa

**Data:** 2026-11-21 · **Branch:** `feat/importacao-pdf-horario`
**Substitui a UI de:** `docs/superpowers/specs/2026-11-20-importacao-pdf-horario-design.md` (a extração e a conversão continuam valendo; muda o caminho que a pessoa percorre)
**Referências de código:** `components/schedule/schedule-panel.tsx`, `components/schedule/importar-pdf-dialog.tsx`, `lib/horario-oficial/{leitura,extrator,conversor}.ts`, `components/registry/registry-store.ts`

## Intenção e o porquê

Quem roda isso é a equipe do D.A.A., uma vez por semestre, conferindo um documento que o aSc
exporta com uma turma por página — no documento de referência, **57 turmas e 1382 aulas**.

O que existe hoje: a pessoa escolhe o PDF e um **modal** abre; dentro do modal, outra tela pede o
arquivo de novo; depois aparece uma tabela com **as 1382 linhas de uma vez**, numa rolagem só. E
quando um curso não está cadastrado — 24 dos 24 prefixos no documento real, contra 7 cadastrados —
a aula fica marcada como problema, sem saída dentro da tela: é preciso sair, ir em Cadastros,
cadastrar, voltar e importar de novo.

O pedido: verificar tem de ser fluido, corrigir tem de ser fácil, e o curso que falta tem de poder
ser cadastrado ali, a partir do que o PDF já diz.

## Objetivos

1. **Nenhum segundo modal.** Escolheu o arquivo → botão "Processar PDF" → progresso → conferência, tudo na própria aba.
2. **Progresso verdadeiro**: páginas lidas sobre total, do laço que já percorre página por página.
3. **Uma turma por tela**, com `‹ ›` e contador `4 de 57`.
4. **Ações em grupo** na conferência: cadastrar curso, pular turma, aprovar turma, aprovar em bloco o que está limpo.
5. **Cadastrar curso sem sair do fluxo**, com sigla sugerida e editável, e reaproveitar a conversão para o resto parar de ser problema.
6. **Acumular decisões e gravar uma vez**, no fim, como uma versão só.

## Não-objetivos

- Editar campo de aula (docente, sala, dia, faixa) dentro da conferência. **Decisão do usuário:** edição fina continua na tela de turmas.
- Persistir o PDF, ou qualquer coisa em banco.
- Gravação incremental por turma.
- Mudar as **regras** de extração, célula, título ou conversão — o que foi lido do PDF continua igual.

**Correção encontrada na revisão de construtor, e que muda o contrato do conversor.** Hoje, quando o
curso não está cadastrado, `converterPaginas` registra um problema e **não emite nenhuma aula**
(`conversor.ts:124-132`): `gruposDaConferencia(aulas)` não tem grupo nenhum para essa turma. A tela
"uma turma por tela" não teria **o que mostrar** nos casos de curso não cadastrado — justamente a
razão do redesign. `turmasSemAula` é `string[]` de código, sem turno nem curso, e páginas descartadas
por faixa não configurada ou página repetida não chegam a nenhuma lista. O conversor passa a devolver
a lista de turmas; ver `TurmaConvertida` abaixo. As regras de leitura não mudam; o que muda é o que
ele devolve.

## Anti-objetivos (o que seria fracasso mesmo funcionando)

- Uma tela que monta as 1382 linhas de uma vez. É o que existe hoje e custa 1,3 s de UI travada, medido.
- Uma conferência que obriga a sair do fluxo para consertar um curso.
- Barra de progresso que mente — percentual inventado em vez de páginas lidas.

## Restrições (medidas, não supostas)

- A extração roda **no navegador**, com Web Worker: 2,4 s para 185 páginas. O laço já itera página por página, então progresso é um callback, não arquitetura nova.
- `converterPaginas(paginas, contexto)` recebe contexto por parâmetro: reprocessar o documento inteiro custa **48 ms**. Cadastrar um curso e re-derivar é barato.
- `criarCurso({sigla, nome, nivel, bloco})` exige sigla de 2 a 8 caracteres `A-Z0-9`. **O PDF não traz sigla** — traz nome ("ELETROTÉNICA") e, quando o título diz, o nível.
- Stores são em memória. Uma importação = uma versão (`aplicarHorarioOficial` + `registrarImportacaoHorario`).
- `gruposDaConferencia(aulas)` agrupa por `codigo|turno`, **mas só vê quem tem aula**: turma sem curso
cadastrado e turma de grade vazia não aparecem. A fonte da conferência passa a ser o conversor.
- `estado: "problema"` está declarado em `EstadoAula` e **nunca é atribuído** hoje — o único
  assignment é `bloco.revisar || !bloco.disciplina ? "revisar" : "ok"`. Passa a ser usado.
- Linha com descompasso de relógio hoje fica `estado: "ok"` (o descompasso alimenta `nota`, não
  `estado`): sem regra explícita, "aprovar em bloco" gravaria essas turmas como se estivessem limpas.

## Abordagens consideradas

**A. O wizard cresce dentro de `ImportacaoTab`.** Menos arquivos. Custo: `schedule-panel.tsx` já
carrega abas, tabela de importações e o fluxo de planilha; o fluxo de PDF viraria a maior parte de
um arquivo que não é sobre PDF.

**B. `importar-pdf-fluxo.tsx` dentro da aba** *(escolhida)*. A aba decide só entre "ainda não tem
arquivo" (drop-zone) e "tem arquivo" (o fluxo). O fluxo é dono de arquivo, progresso, decisões e
gravação. Reusa `gruposDaConferencia` e `WizardSteps`. Custo: mais um arquivo; ganho: o painel
continua fino e o fluxo pode ser testado sozinho.

**C. Rota própria `/preparacao/horario-oficial/importar`.** Tela cheia de verdade. Custo: o seletor
de semestre, as abas e a lista "importações deste semestre" já vivem no painel; uma rota nova
precisaria replugar esse contexto, e o usuário passaria de uma tela para outra para fazer uma coisa
só.

**Ecolhida B.** O painel tem o contexto (semestre, abas, histórico) e o fluxo tem o trabalho.

## Como fica

### O que o conversor passa a devolver

A conferência precisa de uma lista de turmas que exista **mesmo quando a turma não tem nenhuma aula**.

```ts
export type TurmaConvertida = {
  codigo: string
  /** Nome do curso como o PDF o escreve — é o que a pessoa confere contra o cadastro. */
  cursoNoPdf: string
  /** Sigla do curso cadastrado, ou null quando não existe — é o que habilita "Cadastrar curso". */
  cursoSigla: string | null
  turno: Turno
  pagina: number
  tituloVerbatim: string
  aulas: AulaConvertida[]
  situacao: "ok" | "revisar" | "problema"
  /** Por que é problema: curso não cadastrado, grade vazia, página repetida, faixa não configurada. */
  motivo: string | null
}
```

`ResultadoConversao` ganha `turmas: TurmaConvertida[]`. `aulas` deixa de ser fonte própria e passa a
ser derivada (`turmas.flatMap((t) => t.aulas)`) — duas fontes da mesma verdade é como se começa a
divergir. `problemas` por página continua, porque capa com blocos e texto fora de célula não são
turma.

**"Aprovável em bloco" é regra, não aparência:** turma com `situacao: "ok"`, curso cadastrado,
**nenhuma** aula com `descompasso` e nenhuma aula `revisar`. Descompasso deixa de ser só texto de
`nota` e entra no `estado` da aula como `"revisar"`, o estado que a UI já trata como pendência.

### Etapa 1 — Arquivo
Drop-zone como está. Ao escolher, mostra **nome, tamanho e os 8 primeiros hex do sha256** (a
referência que já é calculada) e um botão **"Processar PDF"**. Nada é lido antes desse clique — é o
"confirmar" pedido.

### Etapa 2 — Processando
`lerPdfLocal(arquivo, paginas, onProgresso)`; a tela mostra `112 de 185 páginas` e o título da
página corrente. Botão **Cancelar** encerra (`doc.destroy()`), e voltar para a etapa 1 não deixa
leitura pendurada.

### Etapa 3 — Conferir, uma turma por vez

```
‹ 211C · Edificações · tarde ›                        4 de 57   pendente
Pg  Dia   Faixa    Disciplina          Docente       Local     Situação
47  seg   1ª-2ª    DESENHO TÉCNICO     MARIA S.      Sala 12   ok
47  ter   3ª-4ª    DESENHO ASSISTIDO   CHRISTIANO    LaBIM I   revisar

⚠ curso "EDIFICAÇÕES" não cadastrado   [ Cadastrar curso ]

[ Pular esta turma ]   [ Aprovar esta turma ]        ← → para navegar
```

- **Situação por turma:** `pendente` (padrão), `aprovada`, `pulada`. Só as aprovadas entram na gravação.
- **Aprovar em bloco:** "Aprovar as N turmas sem problema" — age sobre as que não têm problema nem pendência.
- Turma com grade vazia aparece com aviso próprio, e aprovar nela grava zero aulas (não é erro).
- O conteúdo da aula é **somente leitura**: o que se muda aqui é decisão, não texto.

### Etapa 4 — Gravar
Resumo antes de escrever: turmas aprovadas, aulas, turmas puladas, e o que **ainda bloqueia**
(curso não cadastrado, turma sem decisão). Um botão grava a versão. Cancelar fecha sem escrever.

### Progresso e cancelamento
Assinatura nova: `extrairDocumento(bytes, paginas, opcoes?)` com `opcoes = { onProgresso?, sinal? }`.
A cada página chamada `onProgresso({ lidas, total, titulo })`; a UI deriva o percentual disso, sem
passos simulados. `sinal` é um `AbortSignal`: verificado **entre páginas**, e quando dispara o laço
para e o `finally` que já existe chama `leitura.destroy()`. **Isso é código novo, não existente:** hoje
`extrairDocumento` não tem meio de ser interrompido no meio — o `destroy()` só roda quando o laço
términa ou falha. O botão Cancelar da tela chama `controller.abort()`.

### Curso que não existe
- O fluxo junta os nomes distintos de curso que o conversor marcou como não cadastrados.
- **Sigla sugerida** (`sugerirSigla(nome)`): maiúsculas, sem acentos, só `A-Z0-9`, descarta tokens
  genéricos (`CURSO`, `DE`, `DA`, `DO`, `E`), junta e corta em 8. Colisão com sigla existente ganha
  sufixo numérico. Sempre mostrada **editável** antes de criar.
- Formulário: sigla (editável, pré-preenchida), nome (do PDF, editável), nível (select; pré-selecionado
  quando o título do PDF diz o nível, obrigatório quando não diz), bloco (opcional).
- Criar chama `criarCurso` e **reprocessa a conversão** com `contextoAtual()` renovado — as turmas
  daquele curso param de ser problema sem recarregar nada.
- Falha do `criarCurso` (sigla repetida, nome repetido) aparece no formulário, não como toast sumido.

## O que fica com quem constrói

- Recorte de componentes dentro do fluxo (barra, cartão da turma, formulário de curso) e nomes.
- Navegação por teclado (`←`/`→`), atalhos de aprovar/pular, e o que acontece ao recarregar a página no meio (perde as decisões — stores são memória; dizer isso na UI).
- Se a conferência mostra uma lista compacta de turmas ao lado para pular direto — permitido, desde que não volte a renderizar 1382 linhas.
- Texto exato dos avisos de bloqueio e do resumo final.

---

# Adendo (2026-11-22): o padrão passou a ser importar tudo

Revisto depois de medir o documento real e de usar a tela de conferência turma por turma. A
revisão grupo a grupo virou o trabalho: o PDF traz **206 grupos**, ninguém revisa 206 cartões por
semestre. O que estava certo no desenho (decidir por grupo, cadastrar curso na tela, gravar uma vez
no fim) continua; o que mudou é o caminho padrão.

## O que a medição do PDF real mostrou

Medido com `extrairDocumento(bytes, "todas")` + `converterPaginas` sobre `HORÁRIO_2026.1_2026.2_CURSOS.pdf`
(185 páginas, 1.390.349 bytes):

| | com o conversor antigo | lendo a grade sempre |
|---|---|---|
| grupos | 180 | **206** |
| turmas distintas | 163 | 163 |
| aulas de curso cadastrado | 1382 | 1382 |
| aulas presas em curso não cadastrado | **0 (invisíveis)** | **1795** |
| cursos faltando com grade | 0 | **14 (todos)** |
| grupos sem nenhuma aula | — | 27 |
| grupos com célula ambígua | — | 62 |

O número que mudou o desenho é o das aulas presas: **57% das aulas do documento estavam
inacessíveis** porque 14 cursos não existiam no cadastro. O conversor abandonava a página quando não
achava o curso, então "curso faltando" e "turma sem grade" eram indistinguíveis — e a tela oferecia
cadastro para turma que não tinha nada para importar.

## Decisões que substituem o texto acima

1. **Ler a grade mesmo sem curso cadastrado.** A página é convertida com `cursoSigla: null` e o nome
   que o PDF escreveu. Sem isso não dá para saber o que a importação destrava.
2. **Uma tela de plano, não uma revisão por turma.** O plano diz: quantas turmas/aulas entram,
   quais cursos faltam (com sigla sugerida editável, nível, turmas e aulas de cada), o que fica de
   fora e quantas turmas têm célula ambígua. Um botão grava tudo.
3. **Curso faltante se confirma em lista**, não um por turma: tabela com checkbox marcado por
   padrão, sigla editável, nível. Desmarcar deixa as turmas daquele curso fora e não cria o curso.
4. **Duplicata se oferece antes de criar.** `sugerirCursoExistente` casa por semelhança no nome
   normalizado (≥ 0,8) ou por tokens contidos, e **não** casa por palavra solta compartilhada —
   "Sistemas de Informação" não vira "Desenvolvimento de Sistemas". O PDF escreve `ELETROTÉNICA`
   (sem o T) e `LETRAS/ PORTUGUÊS`; sem isso a importação criou curso duplicado, e sigla é
   permanente. Vincular nunca é automático: a pessoa aperta "usar ELE".
5. **Pendência é só célula ambígua.** Desacordo de relógio (`descompasso`) entra na grade com nota e
   não vira pendência. A lista aparece na própria aba, depois de gravar, e abre o cartão da turma em
   modo inspeção — o ajuste fino é na tela de turmas.
6. **Revisar turma por turma continua**, como caminho opcional, com `turmasAprovadas` separada de
   `turmasGravaveis`: "sem decisão" não é aprovação.

## Correlação medida no navegador (não assumida)

Fluxo completo com o PDF real, logado, `http://localhost:3199`: plano mostrou `74 turmas com curso
cadastrado · 1382 aulas`, `14 cursos`, `1795 aulas ficam para fora`, `62 turmas com célula ambígua`,
botão `Importar tudo (3177 aulas)`. Gravou `Versão 3 · 3177 aulas de 206 turmas`. `/alocacao/turmas`
foi de **21** (seed) para **184** turmas no mesmo contexto de memória. Com `usar LET` e `usar ELE`,
o relatório passou a listar **12** cursos criados (antes 14) e o filtro de Eletrotécnica mostrou
**15 turmas** sob o curso único, sem `ELETROTÉNICA` em lugar nenhum.

## Limitações que continuam

- Stores são memória do navegador: recarregar a página volta ao seed. As decisões do plano vivem na
  memória do componente e se perdem ao sair da aba.
- A sigla sugerida é mecânica (`ELETRONI`, `SEGURANC`, `HOTELARI`): cortada em 8 caracteres. Ela é
  editável na tabela exatamente por isso, mas continua feia por padrão.
- O nome do curso novo é o que o PDF escreveu, em maiúsculas (`MECÂNICA` ao lado de `Edificações`).
- `semGrade` só esvazia a oferta quando o curso inteiro não tem aula; grupo sem aula cujo curso tem
  aulas em outro turno não aparece no relatório como ignorado.

---

# Adendo (2026-11-22): a importação vai para o Postgres e volta ao abrir

Até aqui os stores eram memória do navegador: recarregar a página jogava fora a importação inteira.

## O que o banco já tinha

O schema acadêmico existia, migrado e **vazio** (`curso`, `turma`, `aula`, `aula_faixa`,
`versao_horario`, `disciplina`, `docente` com zero linhas). Só auth gravava nele. O modelo é
normalizado: `aula` não guarda disciplina nem docente — aponta para `disciplina_turma`, e os docentes
vêm por `disciplina_turma_docente`; faixa entra por `aula_faixa → faixa_horario`.

## Decisões que o modelo impôs

- **`turma.nome` é único no semestre** (`turma_nome_no_semestre`), mas o PDF usa `211C` no Manhã e no
  Tarde. O nome grava os dois (`"211C Manhã"`) e a leitura desfaz. Mora em `nomeDaTurma` e na função
  que desfaz, e só ali.
- **`semestre.codigo` é `^[0-9]{4}\.[12]$`** e só um semestre pode estar `de_trabalho` (índice único
  parcial). O "2026.1/2026.2" da tela é o ano letivo; a importação escreve no primeiro semestre do par.
- **Nome de curso e docente casam por `chave_texto(nome)`**, função SQL imutável. Comparar a coluna
  normalizada com o valor bruto do PDF furava a constraint.
- **O banco manda na numeração da versão.** A memória usa o número que o banco deu; duas contagens
  convivendo é a tela mentindo.
- **Histórico de importações vem do banco.** O fixture anunciava "versão 1 = horario_oficial_v2.pdf"
  para um PDF que ninguém importou, ao lado de turmas que vieram de outro lugar.

## Escrita e leitura

`packages/banco/src/horario.ts`: `registrarImportacaoOficial` numa transação só, com `comAutor` (o
gatilho de histórico precisa de `app.usuario_id`); `lerHorarioOficial` e `listarVersoesDoHorario` para
a hidratação. Rota `POST/GET /api/horario-oficial/versao`, autenticada; o payload passa por zod antes
de virar escrita. `HidratarHorario` no layout privado põe o que está no banco de volta nos stores.

## Medido no Postgres, não assumido

Importação do PDF real (185 páginas) pelo navegador, banco antes com zero linhas:

```
curso=19  turma=179  disciplina=714  docente=362  disciplina_turma=1316
disciplina_turma_docente=1322  faixa_horario=16  aula=3177  aula_faixa=3177
versao_horario=1  semestre=1
```

Depois de **recarregar a página**: `/alocacao/turmas` com **184 turmas** (o seed sozinho dá 21) e
`311C · ELETRÔNICA — Aulas na semana: 29 · Origem: horário oficial`. Histórico passou a mostrar
`real.pdf · 22/11/2026 por Verificacao Importacao · versão 1`.

## Três defeitos que só apareceram contra o banco real

1. `tx.execute()` do node-postgres devolve `{ rows }`, não um array.
2. Comparar `chave_texto(nome)` com o valor bruto do PDF nunca casava e estourava a constraint de
   disciplina e docente — duplicaria os dois.
3. Minha validação tinha teto de 120 caracteres para disciplina (o PDF real chega a 148, porque célula
   empilhada junta nomes) e rejeitava string vazia em `laboratorio` (45 aulas trazem `""`, 1131 trazem
   `null`). Os tetos eram invenção minha; as colunas são `text` e a validação do projeto é "preenchido".

## O que continua fora

- **Total de páginas não é gravado** — não há coluna em `versao_horario`; a tela mostra "—".
- **`aula.local` não tem onde ir** além de `laboratorio_no_horario`: "usar a sala de referência" fica
  implícito, não gravado.
- **Sala de referência, uso fixo, vistoria e o resto do fixture continuam só em memória.** A
  persistência cobre o caminho do horário oficial; as outras telas ainda acordam do fixture.
- **`mudancas` (o diff por versão) não é gravado** — a tela de "Nova versão" mostra as versões do banco
  sem indicadores, porque o diff não foi calculado contra a versão anterior que está no banco.
