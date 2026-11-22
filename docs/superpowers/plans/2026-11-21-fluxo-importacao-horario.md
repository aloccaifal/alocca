# Fluxo de importação do horário oficial, etapa por etapa — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** substituir o modal de importação do PDF por um fluxo em etapas dentro da aba, com progresso real, conferência de uma turma por tela e cadastro de curso faltante sem sair da tela.

**Architecture:** o conversor passa a devolver a lista de turmas (hoje ele não emite nada para turma sem curso cadastrado, que é justamente o caso que a tela precisa mostrar). `importar-pdf-fluxo.tsx` é dono do estado — arquivo, progresso, decisões — e a aba só escolhe entre "sem arquivo" e "com arquivo". Nada é gravado até a última etapa, onde `aplicarHorarioOficial` recebe só as aulas das turmas aprovadas.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Vitest (projetos `servidor` e `telas`), Testing Library, `pdfjs-dist` no navegador.

**Spec:** `docs/superpowers/specs/2026-11-21-fluxo-importacao-horario-design.md`

## Restrições globais

- Cópia de interface em pt-BR, como o resto do app.
- Nenhum modal no fluxo. O modal `importar-pdf-dialog.tsx` deixa de existir.
- Nada escreve na grade antes da etapa final. Uma importação = uma versão.
- Progresso vem de páginas efetivamente lidas; percentual simulado é proibido.
- `estado` de aula continua `"ok" | "revisar" | "problema"`; `descompasso` passa a marcar `"revisar"`.
- Sigla de curso: 2 a 8 caracteres `A-Z0-9`, validada por `criarCurso` (`components/registry/registry-store.ts:453`).
- A conferência é somente leitura no conteúdo da aula; o que muda é a decisão sobre a turma.
- Testes que dependem do PDF real usam `fixtureDisponivel()` + `describe.skipIf`, como `lib/horario-oficial/integracao.test.ts`.
- Verificação de cada tarefa: `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm exec eslint .` — o único erro de build aceito é o pré-existente de `/salas/mapa/placas`.

## Review Focus

Classes de falha que a spec implica e que um teste solto por tarefa não cobriria sozinhas:

1. **Turma com curso não cadastrado precisa aparecer na conferência.** Hoje `converterPaginas` faz `continue` sem emitir aula (`lib/horario-oficial/conversor.ts:124-132`) e a tela não teria o que mostrar. Dono: Task 3.
2. **"Aprovar em bloco" não pode gravar turma com descompasso de relógio.** Hoje a linha com descompasso fica `estado: "ok"`. Dono: Task 3 (regra) e Task 4 (botão).
3. **Cancelar no meio da leitura não pode deixar a tarefa de carregamento do pdfjs viva.** Dono: Task 2.
4. **Cadastrar curso no meio da revisão não pode embaralhar decisões já tomadas nem duplicar turma.** Dono: Task 5.
5. **Gravar com zero turmas aprovadas não pode criar versão** — hoje `registrarImportacaoHorario` gravaria uma linha vazia no histórico. Dono: Task 7.

---

### Task 1: sugerir sigla de curso a partir do nome do PDF

**Files:**
- Create: `lib/horario-oficial/curso.ts`
- Create: `lib/horario-oficial/curso.test.ts`

**Interfaces:**
- Consumes: nada (função pura).
- Produces: `sugerirSigla(nome: string): string` — sempre 2 a 8 caracteres `A-Z0-9`, maiúsculas, sem acento.

- [x] **Step 1: escrever o teste que falha**

```ts
// lib/horario-oficial/curso.test.ts
import { describe, expect, it } from "vitest"
import { sugerirSigla } from "./curso"

describe("sugerirSigla", () => {
  it("deriva sigla do nome, sem acento e em maiúsculas", () => {
    expect(sugerirSigla("ELETROTÉNICA")).toBe("ELETROTEC")
  })
  it("descarta palavras genéricas antes de cortar", () => {
    expect(sugerirSigla("CURSO SUPERIOR DE TECNOLOGIA EM REDES DE COMPUTADORES")).toBe("SUPREDE")
  })
  it("nunca devolve mais de 8 caracteres nem caractere inválido", () => {
    for (const nome of ["CIÊNCIAS BIOLÓGICAS", "BACHARELADO ENGENHARIA ELÉTRICA", "A", ""]) {
      const sigla = sugerirSigla(nome)
      expect(sigla).toMatch(/^[A-Z0-9]{2,8}$/)
    }
  })
  it("garante mínimo de 2 quando o nome só tem palavras genéricas", () => {
    expect(sugerirSigla("CURSO DE")).toBe("CURSO")
  })
})
```

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- lib/horario-oficial/curso`
Expected: FAIL — `sugerirSigla` não existe.

- [x] **Step 3: implementar `sugerirSigla`**

Em `lib/horario-oficial/curso.ts`. Regra fixada pela spec: normalizar com `normalize("NFD")` e remover `\p{M}`, maiúsculas, manter só `[A-Z0-9]`, descartar os tokens `CURSO`, `DE`, `DA`, `DO`, `E` **quando sobrarem 2+ tokens**, cortar em 8; se o resultado tiver menos de 2 caracteres, usar os 5 primeiros do nome normalizado (mínimo aceito por `criarCurso` é 2, e a UI mostra a sugestão editável).

- [x] **Step 4: rodar e confirmar passagem**

Run: `pnpm test -- lib/horario-oficial/curso`
Expected: PASS (4 testes).

- [x] **Step 5: commit**

```bash
git add lib/horario-oficial/curso.ts lib/horario-oficial/curso.test.ts
git commit -m "feat(horario): suggest a course code from the pdf's own course name"
```

---

### Task 2: progresso real e cancelamento na extração

**Files:**
- Modify: `lib/horario-oficial/extrator.ts:171-196` (`extrairDocumento`)
- Modify: `lib/horario-oficial/leitura.ts:31-52` (`lerPdfLocal`)
- Modify: `lib/horario-oficial/extrator.test.ts`, `lib/horario-oficial/leitura.test.ts`

**Interfaces:**
- Consumes: `extrairDocumento` atual.
- Produces:
  - `type OpcoesExtracao = { onProgresso?: (p: { lidas: number; total: number; titulo: string | null }) => void; sinal?: AbortSignal }`
  - `extrairDocumento(bytes: Uint8Array, paginas?: string, opcoes?: OpcoesExtracao): Promise<ExtracaoDocumento>`
  - `lerPdfLocal(arquivo: File, paginas?: string, opcoes?: OpcoesExtracao): Promise<ResultadoLeitura>`
  - `class ExtracaoCancelada extends Error` exportada por `extrator.ts`.

- [x] **Step 1: escrever os testes que falham**

Em `extrator.test.ts`, com o fixture real (`describe.skipIf(!fixtureDisponivel())`):

```ts
it("reporta progresso a cada página lida, com o total", async () => {
  const pdf = await readFile(caminhoFixture())
  const vistos: number[] = []
  await extrairDocumento(new Uint8Array(pdf), "todas", {
    onProgresso: ({ lidas }) => vistos.push(lidas),
  })
  expect(vistos).toEqual([1, 2, 3, 4, 5, 6]) // fixture tem 6 páginas
})

it("cancela no meio e devolve ExtracaoCancelada, sem deixar a leitura aberta", async () => {
  const pdf = await readFile(caminhoFixture())
  const controller = new AbortController()
  let chamada = 0
  await expect(
    extrairDocumento(new Uint8Array(pdf), "todas", {
      sinal: controller.signal,
      onProgresso: () => { if (++chamada === 2) controller.abort() },
    }),
  ).rejects.toBeInstanceOf(ExtracaoCancelada)
})
```

Em `leitura.test.ts`: `lerPdfLocal` repassa `opcoes` — um teste com `onProgresso` acumulando `lidas` e afirmando `>= 1`.

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- lib/horario-oficial/extrator lib/horario-oficial/leitura`
Expected: FAIL — terceiro argumento ignorado / `ExtracaoCancelada` inexistente.

- [x] **Step 3: implementar**

Em `extrator.ts`: exportar `ExtracaoCancelada` e `OpcoesExtracao`; dentro do laço de páginas, **antes** de `getPage`, checar `opcoes?.sinal?.aborted` e lançar `ExtracaoCancelada`; **depois** de `analisarPagina`, chamar `onProgresso({ lidas: paginasLidas.length, total: alvos.length, titulo: paginaLida.titulo })`. O `finally` existente já chama `leitura.destroy()` — não duplicar.

Em `leitura.ts`: aceitar `opcoes` e repassar a `extrairDocumento`, sem mudar a ordem atual de calcular hash/tamanho antes de entregar os bytes.

- [x] **Step 4: rodar e confirmar passagem**

Run: `pnpm test -- lib/horario-oficial`
Expected: PASS, inclusive os testes preexistentes de `extrator`.

- [x] **Step 5: commit**

```bash
git add lib/horario-oficial/extrator.ts lib/horario-oficial/extrator.test.ts lib/horario-oficial/leitura.ts lib/horario-oficial/leitura.test.ts
git commit -m "feat(horario): report real extraction progress and allow cancelling it"
```

---

### Task 3: o conversor passa a devolver turmas, com situação

**Files:**
- Modify: `lib/horario-oficial/conversor.ts`
- Modify: `components/schedule/pdf-logica.ts` (`resumoConferencia`; remover `gruposDaConferencia`)
- Modify: `lib/horario-oficial/conversor.test.ts`, `components/schedule/pdf-logica.test.ts`, `lib/horario-oficial/integracao.test.ts`

**Interfaces:**
- Consumes: `PaginaLida`, `AulaConvertida`, `ContextoConversao` como existem.
- Produces:

```ts
export type TurmaConvertida = {
  codigo: string
  cursoNoPdf: string
  cursoSigla: string | null
  turno: Turno
  /** `interpretarTitulo` já calcula isso (titulo.ts:49) e o conversor hoje descarta (conversor.ts:110). */
  nivel: NivelCurso | null
  pagina: number
  tituloVerbatim: string
  aulas: AulaConvertida[]
  situacao: "ok" | "revisar" | "problema"
  motivo: string | null
}
// ResultadoConversao ganha turmas: TurmaConvertida[]; aulas passa a ser derivada.
```

- [x] **Step 1: escrever os testes que falham**

Em `conversor.test.ts`, com páginas falsas (o padrão já usado no arquivo):

```ts
it("turma com curso não cadastrado aparece na lista, com situacao problema e cursoSigla null", () => {
  const r = converterPaginas([paginaDeCursoNaoCadastrado()], contextoVazio())
  expect(r.turmas).toHaveLength(1)
  expect(r.turmas[0]).toMatchObject({ cursoSigla: null, situacao: "problema", aulas: [] })
  expect(r.turmas[0].cursoNoPdf).toBe("EDIFICAÇÕES")
})

it("grade vazia é turma na lista, situacao problema, motivo grade vazia", () => { /* ... */ })

it("descompasso de relógio marca a aula como revisar, não ok", () => {
  const r = converterPaginas([paginaComDescompasso()], contextoComFaixaDiferente())
  expect(r.aulas[0].estado).toBe("revisar")
  expect(r.aulas[0].descompasso).not.toBeNull()
})

it("aulas é exatamente a junção das aulas das turmas", () => {
  const r = converterPaginas(paginasReais(), contextoPadrao())
  expect(r.aulas).toEqual(r.turmas.flatMap((t) => t.aulas))
})

it("turma limpa tem situacao ok e nenhuma aula em revisar", () => { /* ... */ })

it("nivel do titulo do pdf chega na turma, para pre-selecionar o cadastro", () => {
  const r = converterPaginas([paginaComTitulo("CURSO SUPERIOR DE TECNOLOGIA EM REDES - 211C")], contextoPadrao())
  expect(r.turmas[0].nivel).toBe("Superior")
})
```

Em `pdf-logica.test.ts`: `resumoConferencia` conta `turmas.length` e `turmas.filter(t => t.situacao === "problema").length`.

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- lib/horario-oficial/conversor components/schedule/pdf-logica`
Expected: FAIL — `turmas` indefinido.

- [x] **Step 3: implementar no conversor**

Montar `turmas: TurmaConvertida[]` durante o laço que já existe. Onde hoje há `continue` sem emitir aula (curso não cadastrado, grade vazia, página repetida, faixa não configurada), **empurrar uma `TurmaConvertida` com `aulas: []`, `situacao: "problema"` e `motivo` curto e específico** — o texto que hoje vai para `problemas` continua indo, para não perder o histórico por página. `aulas` do resultado final = `turmas.flatMap((t) => t.aulas)`. `situacao` do grupo: `"problema"` se `motivo`; senão `"revisar"` se alguma aula `estado !== "ok"`; senão `"ok"`. A aula com `descompasso` não nulo recebe `estado: "revisar"`.

- [x] **Step 4: remover `gruposDaConferencia` e ajustar consumidores**

Deletar `gruposDaConferencia` e `GrupoConferencia` de `components/schedule/pdf-logica.ts`; `resumoConferencia` passa a ler `resultado.turmas`. O único consumidor é `importar-pdf-dialog.tsx`, que será removido na Task 7 — até lá, atualizá-lo para iterar `resultado.turmas` mantendo a tela funcionando.

- [x] **Step 5: rodar tudo e confirmar passagem**

Run: `pnpm test`
Expected: PASS (ajustar `integracao.test.ts`, que hoje afirma sobre `aulas`/`turmasSemAula` — manter as afirmações existentes e acrescentar `expect(resultado.turmas.length).toBeGreaterThan(0)`).

- [x] **Step 6: commit**

```bash
git add lib/horario-oficial/conversor.ts lib/horario-oficial/conversor.test.ts components/schedule/pdf-logica.ts components/schedule/pdf-logica.test.ts lib/horario-oficial/integracao.test.ts components/schedule/importar-pdf-dialog.tsx
git commit -m "feat(horario): the converter returns one entry per turma, including those with no class"
```

---

### Task 4: cartão de uma turma, com decisão

**Files:**
- Create: `components/schedule/conferencia-turma.tsx`
- Create: `components/schedule/conferencia-turma.test.tsx`

**Interfaces:**
- Consumes: `TurmaConvertida` (Task 3).
- Produces:

```ts
export type DecisaoTurma = "aprovada" | "pulada"
/** Única fonte da chave de turma; os Tasks 6 e 7 importam isto em vez de remontar o string. */
export function chaveTurma(t: TurmaConvertida): string // `${t.codigo.toLowerCase()}|${t.turno}`
export function ConferenciaTurma(props: {
  turma: TurmaConvertida
  indice: number
  total: number
  decisao: DecisaoTurma | null
  onAprovar: (chave: string) => void
  onPular: (chave: string) => void
  onCadastrarCurso: (cursoNoPdf: string) => void
}): JSX.Element
```

- [x] **Step 1: escrever os testes que falham**

```tsx
it("mostra codigo, turno, pagina do PDF e contador de turmas", () => { /* "211C", "Tarde", "página 47", "4 de 57" */ })
it("turma sem curso cadastrado oferece cadastrar curso, com o nome do pdf", () => {
  // turma com cursoSigla null → botão "Cadastrar curso EDIFICAÇÕES" chama onCadastrarCurso com o nome
})
it("aprovar e pular reportam a chave codigo|turno em minúsculas", () => { /* onAprovar("211c|Tarde") */ })
it("turma aprovada mostra a decisão, para a pessoa saber o que marcou", () => { /* "Aprovada" visível */ })
it("grade vazia avisa que aprovar não grava aula nenhuma", () => { /* texto /nenhuma aula/ */ })
```

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- components/schedule/conferencia-turma`
Expected: FAIL — módulo não existe.

- [x] **Step 3: implementar**

Tabela com as colunas que já existem na conferência de hoje (`Pg Dia Faixa Disciplina Docente Local Situação`), renderizando **só as aulas daquela turma** — nunca o documento inteiro. Cabeçalho com `‹ ›` ausente aqui (a navegação é do fluxo, Task 6); aqui vão os botões de decisão e o de cadastro. Reaproveitar `StatusChip` e `Notice`.

- [x] **Step 4: rodar e confirmar passagem**

Run: `pnpm test -- components/schedule/conferencia-turma`
Expected: PASS.

- [x] **Step 5: commit**

```bash
git add components/schedule/conferencia-turma.tsx components/schedule/conferencia-turma.test.tsx
git commit -m "feat(horario): review one turma at a time with approve and skip"
```

---

### Task 5: cadastrar o curso faltante sem sair da conferência

**Files:**
- Create: `components/schedule/form-curso-faltante.tsx`
- Create: `components/schedule/form-curso-faltante.test.tsx`

**Interfaces:**
- Consumes: `sugerirSigla` (Task 1), `criarCurso` (`components/registry/registry-store.ts:453`), `cursosAtuais()`.
- Produces:

```ts
export function FormCursoFaltante(props: {
  cursoNoPdf: string
  nivelDoPdf: NivelCurso | null
  onCriado: (sigla: string) => void
  onCancelar: () => void
}): JSX.Element
```

- [x] **Step 1: escrever os testes que falham**

```tsx
it("preenche sigla sugerida e nome do pdf", () => { /* input sigla = "ELETROTEC", nome = "ELETROTÉNICA" */ })
it("nivel vem do pdf quando o titulo dizia, e é obrigatorio quando nao dizia", async () => { /* ... */ })
it("criar chama criarCurso e reporta a sigla criada", async () => { /* criarCurso spy, onCriado("ELETROTEC") */ })
it("erro do criarCurso aparece no formulario, nao sumido", async () => {
  // criarCurso devolve { ok:false, mensagem:"Já existe o curso com a sigla ELETROTEC." } → texto visível
})
```

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- components/schedule/form-curso-faltante`
Expected: FAIL — módulo não existe.

- [x] **Step 3: implementar**

Formulário inline (não modal): sigla editável pré-preenchida por `sugerirSigla(cursoNoPdf)`, nome editável, `select` de `NivelCurso` (`"Técnico integrado" | "Subsequente" | "PROEJA" | "Superior"`), bloco opcional. Submeter chama `criarCurso`; `ok` → `onCriado(sigla)`; recusa → mostra `mensagem` no próprio formulário.

- [x] **Step 4: rodar e confirmar passagem**

Run: `pnpm test -- components/schedule/form-curso-faltante`
Expected: PASS.

- [x] **Step 5: commit**

```bash
git add components/schedule/form-curso-faltante.tsx components/schedule/form-curso-faltante.test.tsx
git commit -m "feat(horario): register a missing course from inside the review"
```

---

### Task 6: o fluxo em etapas, dentro da aba

**Files:**
- Create: `components/schedule/importar-pdf-fluxo.tsx`
- Create: `components/schedule/importar-pdf-fluxo.test.tsx`
- Modify: `components/schedule/schedule-panel.tsx` (`ImportacaoTab`)

**Interfaces:**
- Consumes: `lerPdfLocal(arquivo, paginas, opcoes)` (Task 2), `converterPaginas(paginas, contexto)` (Task 3), `ConferenciaTurma` (Task 4), `FormCursoFaltante` (Task 5), `WizardSteps`, `aplicarHorarioOficial`, `registrarImportacaoHorario`.
- Produces: `export function ImportarPdfFluxo(props: { arquivo: File; onDescartar: () => void }): JSX.Element`

- [x] **Step 1: escrever os testes que falham**

```tsx
it("nao le nada ate apertar Processar PDF", async () => {
  render(<ImportarPdfFluxo arquivo={pdf} onDescartar={fn} />)
  expect(leitura.chamadas).toBe(0)
  fireEvent.click(screen.getByRole("button", { name: /Processar PDF/ }))
  await waitFor(() => expect(leitura.chamadas).toBe(1))
})
it("mostra lidas sobre total durante a leitura", async () => { /* "2 de 6 páginas" */ })
it("cancelar volta para o arquivo e nao deixa leitura pendurada", async () => { /* abort chamado; etapa volta a 1 */ })
it("decisoes sobrevivem a cadastrar um curso no meio da revisao", async () => {
  // aprova turma X, cadastra curso, afirma que X continua aprovada e que a turma do curso novo saiu de problema
})
it("navegacao por seta troca de turma e o contador bate", async () => { /* "1 de 2" → ArrowRight → "2 de 2" */ })
it("aprovar em bloco pega so turma ok sem descompasso, e nao toca em pulada", async () => {
  // 3 turmas: uma situacao ok limpa, uma com aula descompassada, uma ja pulada.
  // botao "Aprovar as N turmas sem problema" → so a primeira vira aprovada.
})
it("turma com descompasso de relogio nunca entra no lote de aprovadas", async () => { /* Review Focus 2 */ })
```

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- components/schedule/importar-pdf-fluxo`
Expected: FAIL — módulo não existe.

- [x] **Step 3: implementar as quatro etapas**

`WizardSteps` com `["Arquivo", "Processando", "Conferir", "Gravar"]`. Estado: `etapa`, `progresso {lidas,total}`, `extracao`, `decisoes: Map<string, DecisaoTurma>` (chave de `chaveTurma`, Task 4), `indice` da turma atual, `cursoEmCadastro`. Conversão derivada por `useMemo(() => converterPaginas(extracao.paginas, contextoAtual()), [extracao, versaoDoContexto])` — `versaoDoContexto` é um contador incrementado quando um curso é criado, para o `Review Focus` 4 ser determinístico. Cancelar usa `AbortController` guardado em `useRef`. **Aprovar em bloco** usa o predicado `t.situacao === "ok" && t.cursoSigla !== null && !t.aulas.some(a => a.descompasso || a.estado !== "ok")` e nunca sobrescreve uma decisão `pulada` existente.

- [x] **Step 4: plugar na aba e rodar**

`ImportacaoTab` renderiza `<ImportarPdfFluxo arquivo={pdf} onDescartar={() => setPdf(null)} />` quando `pdf` existe (o drop-zone de hoje já faz essa escolha). Rodar `pnpm test -- components/schedule` e ajustar `schedule-panel.test.tsx`, que hoje afirma sobre o modal.

- [x] **Step 5: commit**

```bash
git add components/schedule/importar-pdf-fluxo.tsx components/schedule/importar-pdf-fluxo.test.tsx components/schedule/schedule-panel.tsx components/schedule/schedule-panel.test.tsx
git commit -m "feat(horario): run the pdf import as steps inside the tab"
```

---

### Task 7: gravar no fim, só o que foi aprovado — e aposentar o modal

**Files:**
- Modify: `components/schedule/importar-pdf-fluxo.tsx` (etapa Gravar)
- Delete: `components/schedule/importar-pdf-dialog.tsx`
- Delete: `components/schedule/importar-pdf-dialog.test.tsx` (conteúdo migra para `importar-pdf-fluxo.test.tsx`)

**Interfaces:**
- Consumes: `aplicarHorarioOficial(aulas: AulaDoHorario[])`, `registrarImportacaoHorario({arquivo, paginas, por, mudancas})`, `usuario` (`components/layout/header-data`).
- Produces: etapa final que escreve, ou se recusa a escrever.

- [x] **Step 1: escrever os testes que falham**

```tsx
it("resumo mostra turmas aprovadas, aulas e puladas antes de gravar", async () => { /* ... */ })
it("gravar com zero turmas aprovadas nao cria versao", async () => {
  // ultimaVersao() e a fonte real: schedule-store nao expoe importesHorarioAtuais()
  const antes = ultimaVersao()
  // botao Gravar desabilitado; mesmo chamado por baixo, nada é escrito
  expect(ultimaVersao()).toBe(antes)
})
it("gravar escreve so as aulas das turmas aprovadas", async () => {
  // 2 turmas, aprova 1; turmasAtuais() tem codigo de uma só
})
it("turma pulada nao entra na versao gravada", async () => { /* ... */ })
```

- [x] **Step 2: rodar e confirmar falha**

Run: `pnpm test -- components/schedule/importar-pdf-fluxo`
Expected: FAIL.

- [x] **Step 3: implementar a etapa Gravar**

Montar `aulasAprovadas = turmas.filter(t => decisoes.get(chaveTurma(t)) === "aprovada").flatMap(t => t.aulas.map(a => a.aula))`. Botão desabilitado com o motivo quando `aulasAprovadas.length === 0` **ou** quando existe turma `pendente` (o resumo diz quantas). Escrever: `aplicarHorarioOficial(aulasAprovadas)` e depois `registrarImportacaoHorario({ arquivo: extracao.arquivo.nome, paginas: extracao.totalPaginas, por: usuario.nome, mudancas })`, exatamente como o modal faz hoje.

- [x] **Step 4: apagar o modal e verificar o conjunto**

```bash
git rm components/schedule/importar-pdf-dialog.tsx components/schedule/importar-pdf-dialog.test.tsx
```

Run: `pnpm test && pnpm exec tsc --noEmit && pnpm exec eslint .`
Expected: tudo verde, sem referência restante a `ImportarPdfDialog` (`grep -rn "ImportarPdfDialog" --include=*.tsx .` vazio).

- [x] **Step 5: prova no navegador com o documento real**

Com o dev server: entrar, `Preparação → Horário oficial`, soltar `/tmp/real.pdf`, **Processar PDF**, acompanhar o progresso até 185, conferir uma turma com curso não cadastrado, cadastrar o curso pelo formulário, aprovar duas turmas, gravar. Esperado: progresso chegando a 185 sem travar a aba, `0 requisições de rede` durante a leitura, e a versão registrada aparecendo em "Importações deste semestre".

- [x] **Step 6: commit**

```bash
git add -A components/schedule
git commit -m "feat(horario): save only approved turmas at the end, and retire the import modal"
```

---

## Status da entrega (2026-11-21)

As 7 tarefas foram implementadas. Commits: `6daa4d6` (sigla), `54f2dcc` (progresso/cancelamento),
`13d8e33` (turmas no conversor), `2b722ac` (remediação da revisão), `b6de31a` (cartão por turma),
`6d9b22c` (formulário de curso), `ed52d3c` (fluxo em etapas), `7311c34` (referência estável),
`611d16e` (gravar + aposentar modal), `6593b1d` (P0: turma pulada não volta aprovada).

**Onde o plano estava errado e foi corrigido no código (com teste):**
- `sugerirSigla`: o plano pedia `"ELETROTEC"` (9 caracteres) contra o próprio teto de 8 de
  `criarCurso`, e esperava `"SUPREDE"` que não sai da regra descrita. Regra fixada: primeiro token
  que não é palavra genérica, cortado em 8.
- `Resultado` do cadastro é `{ ok: false, motivo }`, não `mensagem`.
- `nivelDe` (`titulo.ts:15`) só devolve nível para PROEJA/Subsequente/Licenciatura/Bacharelado;
  "CURSO SUPERIOR DE TECNOLOGIA..." dá `null`. O teste usa um título que diz o nível de verdade.
- `turmasSemAula` saiu do contrato; virou `codigosSemNenhumaAula`, que conta **código sem aula em
  nenhum turno** — contar grupo com zero aulas fazia "grade vazia" mentir.
- Página repetida marca **todos** os grupos da turma, não só o primeiro criado.

**Medido nesta entrega (não presumido):**
- PDF real, 185 páginas: leitura no navegador terminou e a conferência abriu com **180 turmas**.
- Cadastrar o curso faltante na própria tela: a turma saiu de "curso não cadastrado · 0 aulas" para
  **Manhã · 20 aulas** e o lote aprovável foi de 10 para 12.
- Gravar: **250 aulas de 12 turmas**, versão 3 registrada; a tela de turmas foi de 21 para **30**.
- 935 testes passando, `tsc --noEmit` e `eslint .` limpos.

**Não feito nesta entrega (deliberadamente):**
- Persistência em banco: o store ainda é memória — recarregar a página volta ao seed. A gravação
  em Postgres é a próxima entrega.
- Arquivar o PDF importado (hash/tamanho já saem da leitura, nada é enviado para armazenamento).
- `pnpm build` continua falhando em `/salas/mapa/placas` por `new Date()` no prerender — falha
  pré-existente, arquivo fora do diff desta branch.

---

## Adendo de entrega (2026-11-22): o plano acima foi substituído no caminho padrão

As 7 tarefas deste plano foram executadas e provadas no navegador. Depois de usar a tela de verdade
no PDF de 185 páginas, a revisão grupo a grupo (tarefas 4, 6 e 7) virou o trabalho em vez de resolver
o trabalho: **206 grupos**. O padrão hoje é um **plano de importação** com um botão; a revisão por
turma continua como caminho opcional.

Delta sobre o plano:

- `conversorPaginas` lê a grade mesmo sem curso cadastrado (o plano abandonava a página, o que
  escondia 1795 das 3177 aulas do documento).
- `components/schedule/importar-pdf-plano.ts` novo: `planoDaImportacao`, `turmasGravaveis`,
  `turmasAprovadas`. `pdf-logica.ts` foi removido (ficou sem uso).
- `lib/horario-oficial/curso.ts` ganhou `sugerirCursoExistente` e `chaveDoNome`;
  `ContextoConversao` ganhou `apelidos` (nome do PDF → sigla).
- `conferencia-turma.tsx` ganhou `modo="inspecionar"` para abrir pendência já gravada.
- `components/classes/panel.tsx`: filtros de curso e turno leram o seed estático até aqui; agora
  saem da lista viva, senão os cursos importados não apareciam no filtro.
- Testes: 940 verdes. Escrevi menos testes que o plano pedia e só nos pontos que carregam regra de
  escrita (o que entra, o que fica fora, o que não volta de pulada, o que não cria duplicata).
