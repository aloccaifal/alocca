# Importação do horário oficial em PDF — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ler o PDF do horário oficial publicado pelo D.E. e importar turmas, disciplinas, docentes e aulas na tela Preparação → Horário oficial, com conferência antes de gravar.

**Architecture:** Um route handler recebe os bytes do PDF e roda `pdfjs-dist/legacy` no Node, devolvendo blocos-aula em JSON. O cliente converte blocos para o modelo da aplicação (curso, turma, turno, dia, ordem de faixa), mostra a conferência e grava pelo mesmo caminho que a planilha modelo já usa (`aplicarHorarioOficial` + `registrarImportacaoHorario`). Nada toca o banco nesta entrega.

**Tech Stack:** Next 16 (App Router), React 19, TypeScript, `pdfjs-dist@4.10.38`, vitest, Node `crypto`.

**Spec:** `docs/superpowers/specs/2026-11-20-importacao-pdf-horario-design.md` — os números de referência (185 páginas, 1.918 blocos, 16 faixas, 49 páginas sem bloco) vêm dela.

## Global Constraints

- `pdfjs-dist` fixado em **4.10.38**, importado de `pdfjs-dist/legacy/build/pdf.mjs`. O extrator depende da forma como essa build serializa `getOperatorList()`; outra versão pode não achar as células.
- Célula do relatório aSc = caminho de **4 lados fechados (`moveTo` + 3 `lineTo` + `closePath`) seguido de `fill`**, com a matriz de transformação reconstruída sobre `save`/`restore`/`transform`. Coordenadas no viewport, origem no canto superior esquerdo.
- Texto e geometria no **mesmo sistema de coordenadas**: `viewport.convertToViewportPoint(transform[4], transform[5])`.
- `getTextContent().items` é `(TextItem | TextMarkedContent)[]`: estreitar com `(i): i is TextItem => "str" in i && !!i.str.trim()` ou o `tsc` do build falha. Verificado com spike em `app/api/_spike` (removido depois): `pdfjs-dist/legacy` compila no route handler Node do Next 16 sem `serverExternalPackages` e sem mexer em `next.config.ts`.
- **`pnpm build` já quebra na `main`** em `/salas/mapa/placas` (`new Date()` em Client Component com `cacheComponents: true`). O critério desta entrega é **nenhum erro de build novo**, não build verde.
- Dias aceitos: `Segunda-feira`…`Sexta-feira` → `dia` 1 a 5. Sábado não existe no documento de referência.
- Turno e ordem de faixa vêm **do próprio PDF**: rótulos `1ª aula`…`Nª aula` na margem esquerda, reiniciando a cada `FIM E INÍCIO DE TURNO`. O relógio (`07:50-08:40`) serve de verificação cruzada, não de fonte.
- Faixa de duração zero (`13:00 - 13:00`, `FIM E INÍCIO DE TURNO`) é separador, nunca aula.
- Curso que não bate com o cadastro é **pendência**. Nunca criar curso automaticamente — o documento traz `SUBSEQUENTE EM ELETROTÉNICA` com acento errado.
- `turma.turno_id` é único: página com blocos em mais de um turno é rejeitada como pendência (0 ocorrências no documento de referência).
- Nada é gravado antes da confirmação do usuário.
- O fixture PDF **não vai ao git**; teste que precisa dele pula com aviso quando o arquivo falta.
- Célula com `revisar === true` **entra na gravação** marcada, com o texto original visível na
  conferência. Só `estado === "problema"` fica de fora.
- A conferência é **só leitura** — quem corrige é a tela da turma, que já tem editor de aula.
- Turma sem código no título usa **o título do PDF como nome** (`ALIMENTOS - 1º Período`); não
  se sintetiza código.
- Store em memória (`components/classes/store.ts`, `components/schedule/schedule-store.ts`) é o destino da gravação. **Nenhuma escrita em `@aloca/banco` nesta entrega.**
- Comentários no código: o repo removeu a prosa explicativa de `app/` e `components/` (spec `2026-11-15-componentes-por-modulo-design.md`); só comentário que decide algo, e testes conservam os que dizem o que a asserção espera.

## Review Focus

O que as telas vão receber que nenhum teste unitário de uma tarefa só cobre sozinho:

1. **Uma página ilegível não pode derrubar as outras 184.** Cabeçalho de dias ausente, faixas não reconhecidas, célula sem texto: a página vira pendência com `textoOriginal` preservado e o resto do documento segue. Espera-se importar 184 páginas boas e ver uma lista do que falhou.
2. **Grade publicada vazia (34 páginas) não é falha de leitura.** Título, dias e faixas presentes, nada dentro: a turma entra como "sem aula publicada". Confundir isso com erro faria o usuário rejeitar uma importação correta.
3. **Faixa do PDF que não bate com a faixa configurada no semestre.** O protótipo tem tarde começando às `13h30`; o PDF real tem `13:00`. A ordem (`1ª aula`) manda; a diferença de horário gera pendência visível, nunca um turno deslocado em silêncio.
4. **Curso sem correspondência no cadastro** (ex.: `SUBSEQUENTE EM ELETROTÉNICA`): as aulas daquela página ficam de fora e o motivo aparece. Criar curso apagaria o erro e poluiria o cadastro.
5. **Texto que não é aula** — `Professor Coordenador: : NOME/COORD` no cabeçalho, `REUNIÃO PEDAGÓGIA - RP` em célula de grade. Não podem virar disciplina nem docente de nenhuma turma.

Cada linha acima recebe seu teste na tarefa dona do código, nos passos indicados.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `lib/horario-oficial/modelo.ts` *(novo)* | Tipos serializáveis da saída do extrator. Sem import de PDF.js. |
| `lib/horario-oficial/extrator.ts` *(novo)* | Página do PDF.js → `PaginaLida`. Geometria + texto. Node puro, sem HTTP nem React. |
| `lib/horario-oficial/arquivo.ts` *(novo)* | Limite de bytes, SHA-256, checagem de PDF. |
| `lib/horario-oficial/titulo.ts` *(novo)* | Título da página → curso, nível, identificador, reoferta. Puro, sem stores. |
| `lib/horario-oficial/conversor.ts` *(novo)* | `PaginaLida[]` → aulas do modelo, com pendências de mapeamento. |
| `app/api/horario-oficial/extrair/route.ts` *(novo)* | `POST` que recebe bytes, chama o extrator, devolve JSON. |
| `components/schedule/pdf-logica.ts` *(novo)* | Linhas da tabela de conferência, filtros, frases de resumo. |
| `components/schedule/pdf-conferencia.tsx` *(novo)* | Tabela de conferência + lista de pendências. |
| `components/schedule/importar-pdf-dialog.tsx` *(novo)* | Diálogo em 3 etapas: arquivo → conferência → gravar. |
| `components/schedule/importar-pdf-button.tsx` *(novo)* | Botão, no padrão de `importar-planilha-button.tsx`. |
| `app/(private)/preparacao/horario-oficial/page.tsx` *(modificar)* | Colocar o botão do PDF ao lado do da planilha. |
| `vitest.config.mts` *(modificar)* | Projeto de teste em Node para `lib/` e `app/`. |
| `lib/horario-oficial/fixtures/horario-recorte.pdf` *(novo, gitignored)* | 5 páginas do documento real: grade com blocos, grade vazia, página com pendência, capa, turma só noturna. |

---

### Task 1: Fixture local, tipos e ambiente de teste em Node

O fixture **não entra no git** (decisão do autor: o recorte carrega nomes reais de docentes e
o repo é público). Ele vive num caminho ignorado e os testes que precisam dele **pulam com
aviso**. Continua coberto no CI sem o PDF: `titulo`, `conversor`, `pdf-logica` e o diálogo —
que é onde moram as regras de negócio. Fica coberto só na máquina de quem tem o PDF: `extrator`
e `route`.

**Files:**
- Create: `lib/horario-oficial/fixtures/horario-recorte.pdf` *(gitignored)*
- Create: `lib/horario-oficial/modelo.ts`
- Create: `lib/horario-oficial/fixtures/gerar.md`
- Create: `lib/horario-oficial/fixtures/caminho.ts`
- Modify: `.gitignore`
- Modify: `vitest.config.mts`
- Test: `lib/horario-oficial/fixtures.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: os tipos que todo o resto importa —
  ```ts
  export type TurnoNome = "Manhã" | "Tarde" | "Noite"
  export type FaixaLida = { ordem: number; turno: TurnoNome; inicio: string; fim: string }
  export type BlocoLido = {
    dia: string
    faixas: FaixaLida[]
    disciplina: string | null
    docentes: string[]
    linhasOriginais: string[]
    revisar: boolean
    bbox: [number, number, number, number]
  }
  export type PaginaLida = {
    pagina: number
    titulo: string | null
    blocos: BlocoLido[]
    pendencias: string[]
    textoOriginal?: string[]
  }
  export type ExtracaoDocumento = { totalPaginas: number; paginas: PaginaLida[] }
  ```
  E o resolvedor do fixture, que todo teste de extrator/rota usa:
  ```ts
  // fixtures/caminho.ts
  export function caminhoFixture(): string    // process.env.HORARIO_PDF, senão fixtures/horario-recorte.pdf
  export function fixtureDisponivel(): boolean // existsSync(caminhoFixture())
  ```

- [ ] **Step 1: Gerar o fixture com poppler, não com Ghostscript**

```bash
PDF=$(ls ~/Downloads/*CURSOS*.pdf)
mkdir -p lib/horario-oficial/fixtures && cd /tmp && rm -rf recorte && mkdir recorte && cd recorte
pdfseparate "$PDF" p-%d.pdf
pdfunite p-2.pdf p-3.pdf p-43.pdf p-55.pdf p-63.pdf "$OLDPWD/lib/horario-oficial/fixtures/horario-recorte.pdf"
```

As 5 páginas são: orig. 2 (grade com 11 blocos), orig. 3 (grade vazia), orig. 43 (20 blocos +
texto fora de célula), orig. 55 (capa de curso), orig. 63 (turma **só noturna**, que é o que
prova o avanço pelos dois separadores de turno, e título com acento errado). **Ghostscript está
fora**: `gs -sPageList` reescreve os content streams e o extrator passa a achar zero células —
verificado. `pdfseparate`/`pdfunite` preservam os streams.

- [ ] **Step 2: Ignorar o fixture e escrever `fixtures/gerar.md` + `fixtures/caminho.ts`**

No `.gitignore`:

```
# Fixture do extrator: PDF real com nomes de pessoas. Como gerar: lib/horario-oficial/fixtures/gerar.md
lib/horario-oficial/fixtures/*.pdf
```

O `gerar.md` registra o comando acima, o motivo de não usar `gs`, e que o recorte tem ~1,75 MB
porque cada página carrega as fontes compartilhadas. O `caminho.ts` resolve
`process.env.HORARIO_PDF` e cai em `fixtures/horario-recorte.pdf`.

- [ ] **Step 3: Escrever o teste que abre o fixture** — `lib/horario-oficial/fixtures.test.ts`, com `const tem = fixtureDisponivel()`, `describe.skipIf(!tem)` no corpo, e o aviso quando pular:

```ts
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")
```

Dentro do `describe`: `getDocument({ data: new Uint8Array(await readFile(caminhoFixture())), isEvalSupported: false })` e asserir `doc.numPages === 5`.

- [ ] **Step 4: Rodar o teste e ver falhar** — `pnpm vitest run lib/horario-oficial/fixtures.test.ts`. Com o fixture no disco, esperado: falha — o projeto `telas` roda jsdom e `pdfjs-dist/legacy` não resolve lá.

- [ ] **Step 5: Abrir um projeto de teste em Node** em `vitest.config.mts`

Adicionar `'lib/**'` e `'app/**'` ao `exclude` do projeto `telas`, e acrescentar um terceiro item no array `projects`:

```ts
{
  // Extrator e rota: Node puro — pdfjs-dist e node:crypto não existem no jsdom.
  extends: true,
  test: {
    name: 'servidor',
    environment: 'node',
    include: ['lib/**/*.test.ts', 'app/**/*.test.ts'],
  },
},
```

- [ ] **Step 7: Rodar e ver passar** — `pnpm vitest run lib/horario-oficial/fixtures.test.ts`. Esperado: 1 passed com o fixture no disco; 1 skipped com o aviso sem ele.

- [ ] **Step 8: Escrever `modelo.ts`** com os tipos do bloco **Interfaces**, verbatim.

- [ ] **Step 9: Conferir tipos e commitar** — `pnpm tsc --noEmit` (esperado: sem erros). Antes de commitar, confirmar que o PDF **não** aparece no `git status`:

```bash
git add .gitignore vitest.config.mts lib/horario-oficial
git status --short   # horario-recorte.pdf não pode aparecer aqui
git commit -m "feat(horario): add pdf fixture recipe, output types and a node test project"
```

---

### Task 2: Extrator — células, colunas de dia e faixas com ordem e turno

**Files:**
- Create: `lib/horario-oficial/extrator.ts`
- Test: `lib/horario-oficial/extrator.test.ts`

**Interfaces:**
- Consumes: `PaginaLida`, `FaixaLida`, `TurnoNome` de `./modelo`.
- Produces: `export async function analisarPagina(page: PDFPageProxy): Promise<PaginaLida>` — preenchendo `pagina`, `titulo`, `pendencias`, e `blocos` com `dia` e `faixas` (disciplina/docentes/linhasOriginais/revisar entram na Task 3).

- [ ] **Step 1: Escrever os testes que falham** — `lib/horario-oficial/extrator.test.ts`. Um helper `abrir()` devolve o documento do fixture; cada teste abre e limpa a página.

```ts
async function pagina(n: number) {
  const doc = await getDocument({
    data: new Uint8Array(await readFile(new URL("./fixtures/horario-recorte.pdf", import.meta.url))),
    isEvalSupported: false,
  }).promise
  const page = await doc.getPage(n)
  const resultado = await analisarPagina(page)
  page.cleanup()
  await doc.destroy()
  return resultado
}
```

Asserções:
- `pagina(1)`: `titulo === "PROEJA EM ARTESANATO - 1º P"`; `blocos.length === 11`; `pendencias` vazia.
- `pagina(1)`: existe bloco com `dia === "Segunda"` e `faixas` iguais a `[{ordem:1,turno:"Manhã",inicio:"07:50",fim:"08:40"},{ordem:2,turno:"Manhã",inicio:"08:40",fim:"09:30"}]` — o bloco de duas faixas que a POC também acha.
- `pagina(1)`: todos os `blocos[].dia` estão em `["Segunda","Terça","Quarta","Quinta","Sexta"]`; todo `faixas[].ordem` está entre 1 e 6; `faixas[].turno` em `["Manhã","Tarde","Noite"]`.
- `pagina(1)`: nenhum bloco tem faixa `inicio === fim` (separador de turno nunca vira faixa).
- `pagina(2)` (grade vazia): `blocos.length === 0` **e `pendencias` vazia** — grade vazia é dado verdadeiro. *(Review Focus 1 e 2.)*
- `pagina(4)` (capa): `titulo === "CURSO DE DESENVOLVIMENTO DE SISTEMAS"`, `blocos.length === 0`.
- `pagina(3)`: `blocos.length === 20` e `pendencias.length > 0`.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run lib/horario-oficial/extrator`. Esperado: falha de import (`analisarPagina` não existe).

- [ ] **Step 3: Implementar `analisarPagina`** em `lib/horario-oficial/extrator.ts`.

Três funções internas, nenhuma exportada:

`caixas(ops, viewport): Rect[]` — portar `caixas()` da POC: pilha de matrizes em `OPS.save`/`OPS.restore`, acumular em `OPS.transform` com `Util.transform`, capturar só `constructPath` seguido de `fill` com `passos.length === 5`, `moveTo` + 3 `lineTo` + `closePath`; aplicar a matriz aos 4 pontos, arredondar a 2 casas, aceitar quando `new Set(xs).size === 2 && new Set(ys).size === 2`.

`textos(page, viewport)` — `getTextContent()`, filtrar com `(i): i is TextItem => "str" in i && !!i.str.trim()`, converter por `convertToViewportPoint`, devolver `{ texto, x: x + width/2, y: y - height/3, altura }`.

`faixasDaMargem(items, esquerda): FaixaLida[]` — pegar itens com `x < esquerda`; reconhecer `^(\d{1,2}[:h](\d\d))\s*[-–]\s*(\d{1,2}[:h](\d\d))$` **e** `^(\d+)ª\s+aula$`; andar em ordem de `y`; cada `FIM E INÍCIO DE TURNO` encontrado no texto avança o turno (`Manhã` → `Tarde` → `Noite`) e reinicia a ordem em 1; descartar `inicio === fim`; devolver as faixas com `ordem`, `turno`, `inicio`, `fim` em `HH:MM` (`padStart(5,"0")`).

`analisarPagina(page)`:
- `view = page.getViewport({ scale: 1 })`; `items` e `rects`.
- Colunas: para cada `Segunda-feira`…`Sexta-feira`, o rect que contém o texto. Faltando qualquer um → `{ pagina, titulo: null, blocos: [], pendencias: ["Cabeçalho da grade não reconhecido."], textoOriginal: todos os textos }` e retorna *(Review Focus 1)*.
- `esquerda = cols[0][0]`; `titulo` = texto de maior `altura` acima de `cols[0][1]`.
- `faixas = faixasDaMargem(items, esquerda)`; vazio → pendência `"Faixas de horário não reconhecidas."`.
- Para cada rect com `topo >= cols[0][3] - 0.5`: `dia` = índice da coluna contida (`r[0] >= c[0]-1 && r[2] <= c[2]+1`); `faixasDoBloco` = faixas com `y >= r[1] && y < r[3]`; pular sem texto ou sem faixa. Devolver `BlocoLido` com `dia` (`"Segunda"`…`"Sexta"`, sem `-feira`), `faixas`, `bbox: r`, e `disciplina: null, docentes: [], linhasOriginais: [], revisar: false` — a Task 3 preenche.
- `pendencias`: texto dentro da área da grade que não caiu em célula → `Texto fora de célula: <juntar por " · ">`.

- [ ] **Step 4: Rodar e ver passar** — `pnpm vitest run lib/horario-oficial/extrator`. Esperado: todos os testes da Task 2 passam.

- [ ] **Step 5: Commit**

```bash
git add lib/horario-oficial/extrator.ts lib/horario-oficial/extrator.test.ts
git commit -m "feat(horario): read aSc grid cells, day columns and numbered time slots from pdf"
```

---

### Task 3: Extrator — disciplina, docentes, laboratório, revisão e o que não é aula

**Files:**
- Create: `lib/horario-oficial/celula.ts`
- Create: `lib/horario-oficial/celula.test.ts`
- Modify: `lib/horario-oficial/extrator.ts`
- Modify: `lib/horario-oficial/modelo.ts` (`BlocoLido` ganha `laboratorio: string | null`)
- Modify: `lib/horario-oficial/extrator.test.ts`

**Interfaces:**
- Consumes/produz:
  ```ts
  export type CelulaInterpretada = {
    disciplina: string | null
    docentes: string[]
    laboratorio: string | null
    revisar: boolean
  }
  export function interpretarCelula(linhas: string[], ys?: number[]): CelulaInterpretada
  ```

- [ ] **Step 1: Testar `interpretarCelula` com texto real medido no documento** — duas linhas;
nome de disciplina quebrado em três com vãos 8/12; célula terminando em `LAB. CAD 2` com vãos
iguais; `LABORATÓRIO DE ELETRICIDADE`; `PAULO DOS SANTOS / HÉLIO CARDOSO`; uma linha só;
cinco linhas com professor quebrado; só laboratório; `REUNIÃO PEDAGÓGIA - RP` e
`Professor Coordenador: : …/COORD`; célula vazia.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run lib/horario-oficial/celula`.

- [ ] **Step 3: Implementar `interpretarCelula`** — descartar célula com texto administrativo
(`REUNIÃO PEDAG`, `PROFESSOR COORDENAD`, `COORDENAÇÃO`, `^NDE`, `CHEFIA` → tudo nulo); arrancar a
última linha quando casa com `LAB`/`LABORATÓRIO`/`SALA` (só se sobrar ao menos uma linha);
corte pelo maior vão entre `ys` consecutivos, **usando `ys.slice(0, corpo.length)`** — o
laboratório sai do fim, as alturas que ficam são as da cabeça; `revisar = linhas_originais ≠ 2`;
docentes divididos por `/`.

- [ ] **Step 4: Ligar no extrator** — chamar `interpretarCelula(textos, ys)` por célula; célula
sem `disciplina` não entra em `blocos` (mas sai das sobras). Acrescentar asserções de
extremo-a-extremo no fixture: disciplina/docente de `ARTESANATO E DESIGN`, revisão no bloco de
três linhas, `laboratorio === "LAB. CAD 2"` sem barra em nenhum docente de nenhuma página.

- [ ] **Step 5: Rodar tudo e commitar** — `pnpm vitest run lib/horario-oficial`, `pnpm tsc --noEmit`.

```bash
git add lib/horario-oficial && git add -f docs/superpowers
git commit -m "feat(horario): split disciplina, teachers and lab out of each grid cell"
```

---

### Task 4: Documento inteiro, hash e rota

**Files:**
- Create: `lib/horario-oficial/arquivo.ts`
- Modify: `lib/horario-oficial/extrator.ts`
- Create: `app/api/horario-oficial/extrair/route.ts`
- Test: `lib/horario-oficial/arquivo.test.ts`
- Test: `app/api/horario-oficial/extrair/route.test.ts`

**Interfaces:**
- Consumes: `analisarPagina`, `ExtracaoDocumento`.
- Produces:
  ```ts
  // arquivo.ts
  export const LIMITE_BYTES = 8 * 1024 * 1024
  export function hePdf(bytes: Uint8Array): boolean
  export async function sha256Hex(bytes: Uint8Array): Promise<string>
  // extrator.ts
  export async function extrairDocumento(bytes: Uint8Array): Promise<ExtracaoDocumento>
  // route.ts
  export async function POST(requisicao: Request): Promise<Response>
  ```
  Resposta de sucesso: `{ ...ExtracaoDocumento, arquivo: { nome: string; bytes: number; sha256: string } }`. Erro: `{ erro: string }` com status 400.

- [ ] **Step 1: Escrever os testes que falham.**

`lib/horario-oficial/arquivo.test.ts`:
- `hePdf(new TextEncoder().encode("%PDF-1.7")) === true`; `hePdf(new TextEncoder().encode("abc")) === false`.
- `sha256Hex` do fixture tem 64 hex e é estável entre duas chamadas.
- `LIMITE_BYTES === 8 * 1024 * 1024`.

`app/api/horario-oficial/extrair/route.test.ts`:
- `POST` com `Content-Type: text/plain` → `status === 400` e `erro` presente.
- `POST` com bytes que não começam em `%PDF` → `400`.
- `POST` com o fixture e `?paginas=todas` → `200`, `totalPaginas === 4`, `arquivo.sha256` com 64 hex, `arquivo.bytes === <tamanho do fixture>`, `paginas.length === 4`.
- `POST` com `?paginas=1,3` → `paginas.map(p => p.pagina)` equals `[1,3]`.
- `POST` com `?paginas=99` → `400` com mensagem citando o total de páginas.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run lib/horario-oficial/arquivo app/api/horario-oficial`.

- [ ] **Step 3: Implementar `arquivo.ts`** — `hePdf` olha os 5 primeiros bytes contra `%PDF-`; `sha256Hex` usa `createHash("sha256")` de `node:crypto`.

- [ ] **Step 4: Implementar `extrairDocumento(bytes)`** — `getDocument({ data, isEvalSupported: false })`, percorrer `1..numPages` chamando `analisarPagina` com `try/finally { page.cleanup() }`, devolver `{ totalPaginas, paginas }`. Erro ao abrir o documento é exceção do chamador, não pendência.

- [ ] **Step 5: Implementar `POST`** — ler o corpo em chunks somando bytes e cortando em `LIMITE_BYTES` com erro `"PDF acima de 8 MB."`; aceitar `?paginas=` no formato `2`, `2,4-6`, `todas` (mesma função `selecionar` da POC: `^(\d+)(?:\s*-\s*(\d+))?$`, deduplicar, ordenar, rejeitar intervalo fora do total citando `doc.numPages`); nome do arquivo vindo de `request.headers.get("x-nome-arquivo") ?? "horario.pdf"`; resposta com `Content-Type: application/json; charset=utf-8`; `finally { await leitura.destroy() }`.

- [ ] **Step 6: Rodar e ver passar** — `pnpm vitest run lib/horario-oficial app/api/horario-oficial`.

- [ ] **Step 7: Commit**

```bash
git add lib/horario-oficial app/api/horario-oficial
git commit -m "feat(horario): add extraction route with size cap, page selection and file hash"
```

---

### Task 5: Interpretar o título da página

**Files:**
- Create: `lib/horario-oficial/titulo.ts`
- Test: `lib/horario-oficial/titulo.test.ts`

**Interfaces:**
- Consumes: `NivelCurso` de `@/components/registry/registry-data` (`"Técnico integrado" | "Subsequente" | "PROEJA" | "Superior"`).
- Produces:
  ```ts
  export type TituloInterpretado = {
    tipo: "capa" | "turma"
    curso: string          // nome do curso sem o prefixo de nível, como se lê no PDF
    nivel: NivelCurso | null // só quando o título diz; senão o conversor usa o do cadastro
    identificador: string  // "213A", "1º Período", "Reoferta", "ELETIVAS", "" em capa
    reoferta: boolean
    nomeTurma: string      // o título inteiro, espaços colapsados — é o nome da turma
  }
  export function interpretarTitulo(titulo: string): TituloInterpretado
  ```

- [ ] **Step 1: Escrever a tabela de testes que falha.** `nivel` é `null` quando o título não
traz palavra de nível: o título não sabe o nível de `EDIFICAÇÕES`, e o cadastro sabe.

| Entrada | `tipo` | `curso` | `nivel` | `identificador` | `reoferta` |
| --- | --- | --- | --- | --- | --- |
| `EDIFICAÇÕES - 213A` | turma | `EDIFICAÇÕES` | `null` | `213A` | false |
| `DESENVOLVIMENTO DE SISTEMAS-923A` | turma | `DESENVOLVIMENTO DE SISTEMAS` | `null` | `923A` | false |
| `PROEJA EM ARTESANATO - 1º P` | turma | `ARTESANATO` | PROEJA | `1º Período` | false |
| `SUBSEQUENTE EM MECÂNICA-631C` | turma | `MECÂNICA` | Subsequente | `631C` | false |
| `LICENCIATURA EM QUÍMICA - REOFERTA` | turma | `QUÍMICA` | Superior | `Reoferta` | true |
| `LIC. EM CIÊNCIAS BIOLÓGICAS - 2º Período` | turma | `CIÊNCIAS BIOLÓGICAS` | Superior | `2º Período` | false |
| `BACHARELADO EM ENGENHARIA CIVIL - 5º P` | turma | `ENGENHARIA CIVIL` | Superior | `5º Período` | false |
| `CURSO DE ARTESANATO` | capa | `ARTESANATO` | `null` | `""` | false |
| `CURSOS SUBSEQUENTES` | capa | `""` | `null` | `""` | false |
| `COORDENAÇÃO DE SEGURANÇA DO TRABALHO` | capa | `SEGURANÇA DO TRABALHO` | `null` | `""` | false |
| `LICENCIATURA EM CIÊNCIAS BIOLÓGICAS` | capa | `CIÊNCIAS BIOLÓGICAS` | Superior | `""` | false |
| `SISTEMAS DE INFORMAÇÃO - ELETIVAS` | turma | `SISTEMAS DE INFORMAÇÃO` | Superior | `ELETIVAS` | false |

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run lib/horario-oficial/titulo`.

- [ ] **Step 3: Implementar `interpretarTitulo`** — `tipo: "capa"` quando o título começa (case-insensitive) por `CURSO DE`, `CURSOS`, `COORDENAÇÃO`, `DIREÇÃO`, `DEPARTAMENTO`, **ou** quando não há identificador reconhecível. Nível pelo prefixo: `PROEJA`/`SUBSEQUENTE EM` → PROEJA/Subsequente; `LICENCIATURA`/`LIC.`/`BACHARELADO` → Superior; **senão `null`**. Cuidado: `\b` depois de `LIC.` não casa (ponto e espaço são ambos não-palavra). Sem hífen no título, o inteiro é a cabeça e o identificador é `""`.

- [ ] **Step 4: Rodar e ver passar** — `pnpm vitest run lib/horario-oficial/titulo`.

- [ ] **Step 5: Commit** — `git add lib/horario-oficial/titulo*.{ts} && git commit -m "feat(horario): parse the page title into course, level, class code and reoferta"`

---

### Task 6: Converter blocos em aulas do modelo

**Files:**
- Create: `lib/horario-oficial/conversor.ts`
- Test: `lib/horario-oficial/conversor.test.ts`

**Interfaces:**
- Consumes: `PaginaLida`, `interpretarTitulo`; `cursosAtuais()`, `faixasPreparacaoAtuais()`, `disciplinasForaAtuais()` de `@/components/registry/registry-store`; `turmasAtuais()` e `AulaDoHorario` de `@/components/classes/store`; `Curso` de `@/components/registry/registry-data`; `Dia` e `AulaNoTurno` de `@/components/classes/detail-data`. (O plano dizia `Curso` de `registry-store` e `Dia` de `schedule-logic` — nenhum dos dois é exportado de lá.)
- Produces — o contexto vem por parâmetro, com padrão lendo os stores, para as regras serem
testáveis sem estado global:
  ```ts
  export type EstadoAula = "ok" | "revisar" | "problema"
  export type AulaConvertida = {
    aula: AulaDoHorario; estado: EstadoAula; acao: "inclui" | "atualiza"
    nota: string; laboratorio: string | null
  }
  export type PaginaIgnorada = { pagina: number; titulo: string; motivo: string }
  export type ProblemaPagina = { pagina: number; turma: string; motivo: string }
  export type ResultadoConversao = {
    aulas: AulaConvertida[]; turmasSemAula: string[]
    ignoradas: PaginaIgnorada[]; problemas: ProblemaPagina[]
  }
  export type ContextoConversao = {
    cursos: Curso[]
    turmas: { codigo: string; curso: string; turno: Turno }[]
    faixas: Record<Turno, AulaNoTurno[]>
    disciplinasFora: string[]
  }
  export function contextoAtual(): ContextoConversao
  export function converterPaginas(paginas: PaginaLida[], contexto?: ContextoConversao): ResultadoConversao
  ```
- Regras firmadas no caminho: problema de faixa/horário/curso **tira a aula do payload** e vai
para `problemas` (não para `aulas` com `estado: "problema"`); `codigo` da turma é o identificador
`NNN[A-Z]` quando existe, senão o título inteiro; capa **com** blocos é problema, capa sem blocos é
ignorada — uma página de abertura que traz células de aula é anomalia, não material de descarte.

- [ ] **Step 1: Escrever os testes que falham.** Sem PDF: blocos escritos à mão. Semear `cursosAtuais()` pelo que o store já traz (`Desenvolvimento de Sistemas` = DS) e `turmasAtuais()` com a turma `914C` do curso DS.

- `DS-914C`, `Segunda`, faixa ordem 1 turno Manhã, disciplina `Matemática`, docentes `["Ana"]` → uma `AulaConvertida` com `aula.codigo === "914C"`, `aula.dia === "Segunda"`, `aula.faixa === 1`, `aula.curso === "Desenvolvimento de Sistemas"`, `aula.local === ""`, `acao === "atualiza"` (turma já existe).
- Turma nova `DS-999X` → `acao === "inclui"`.
- Bloco com duas faixas → **duas** `AulaConvertida`, `faixa` 1 e 2, mesma disciplina.
- `estado === "revisar"` quando `BlocoLido.revisar === true`, e a aula **continua** em `aulas` com `nota` citando `linhasOriginais`.
- Faixa `ordem: 6` no turno `Noite`, quando `faixasPreparacaoAtuais().Noite` tem 4 → `estado === "problema"`, `motivo` citando `Noite` e `6`. *(Review Focus 3.)*
- Faixa `inicio: "13:00"` contra `faixasPreparacaoAtuais().Tarde[0].horario === "13h30"` → `estado === "problema"` com motivo citando os dois horários. *(Review Focus 3.)*
- Curso `ELETROTÉCNICA` fora do cadastro → `problemas` com o motivo, `aulas` sem nenhuma aula daquela página. *(Review Focus 4.)*
- Página `tipo: "capa"` → em `ignoradas` com motivo `capa`, `aulas` não cresce.
- Página com título de turma e `blocos: []` → `turmasSemAula` contém o código. *(Review Focus 2.)*
- Duas páginas com o mesmo título e mesma faixa → a segunda sai em `problemas` com `já definida na página N`.
- Página com blocos em `Manhã` e `Noite` → `problemas`, nada daquela página entra em `aulas`.
- Disciplina em `disciplinasForaAtuais()` → `nota` `fora da sala`.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run lib/horario-oficial/conversor`.

- [ ] **Step 3: Implementar `converterPaginas`** — por página: `interpretarTitulo`; capa → `ignoradas`. Curso resolvido por `normalizarTitulo` contra `cursosAtuais()` (`nome` e `sigla`); sem match → `problemas` e segue a próxima página. Turma existente por `codigo` em `turmasAtuais()`. Cada bloco × cada faixa → um `AulaDoHorario` (`{curso: curso.nome, codigo, turno, dia, faixa: ordem, disciplina, docente: docentes.join(" / "), local: ""}`); disciplina `fora da sala` não muda `local` (a planilha já trata assim). Estado `problema` quando a faixa não existe no semestre, quando o `inicio` não bate com o `horario` configurado daquela ordem, quando a página tem dois turnos, ou quando o título colide com página anterior.

- [ ] **Step 4: Rodar e ver passar** — `pnpm vitest run lib/horario-oficial/conversor`.

- [ ] **Step 5: Commit** — `git add lib/horario-oficial/conversor*.{ts} && git commit -m "feat(horario): convert extracted blocks into model classes with mapping problems"`

---

### Task 7: Conferência e gravação na tela

**Files:**
- Create: `components/schedule/pdf-logica.ts`
- Create: `components/schedule/pdf-conferencia.tsx`
- Create: `components/schedule/importar-pdf-dialog.tsx`
- Create: `components/schedule/importar-pdf-button.tsx`
- Modify: `app/(private)/preparacao/horario-oficial/page.tsx`
- Test: `components/schedule/pdf-logica.test.ts`
- Test: `components/schedule/importar-pdf-dialog.test.tsx`

**Interfaces:**
- Consumes: `ResultadoConversao` e `AulaConvertida` de `lib/horario-oficial/conversor`; `aplicarHorarioOficial` de `@/components/classes/store`; `registrarImportacaoHorario` de `./schedule-store`; `contarMudancas` de `./schedule-logic`; `Notice`, `MetricCard`, `Button`, `Table`, `Dialog` de `components/ui` e `components/shared`.
- Produces:
  ```ts
  // pdf-logica.ts
  export type LinhaConferencia = {
    id: string; turma: string; quando: string; disciplina: string
    docente: string; estado: EstadoAula; detalhe: string
  }
  export function linhasDeConferencia(r: ResultadoConversao): LinhaConferencia[]
  export function resumoDaLeitura(r: ResultadoConversao, totalPaginas: number): string[]
  export function filtrarConferencia(linhas: LinhaConferencia[], estado: EstadoAula | "", termo: string): LinhaConferencia[]
  ```

- [ ] **Step 1: Escrever `pdf-logica.test.ts`** — com um `ResultadoConversao` montado à mão:
- `linhasDeConferencia` produz uma linha por aula, com `quando` no formato `segunda · 3ª aula da manhã` e `detalhe` trazendo `linhasOriginais` quando `estado === "revisar"`.
- `resumoDaLeitura` inclui `"<n> páginas processadas"`, `"<n> turmas sem aula publicada"` e `"<n> páginas ignoradas (capa)"`.
- `filtrarConferencia(linhas, "problema", "")` devolve só as de problema; `filtrarConferencia(linhas, "", "matemática")` filtra por disciplina ou turma, sem diferenciar acento (reusar `normalizarTitulo`).

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run components/schedule/pdf-logica`.

- [ ] **Step 3: Implementar `pdf-logica.ts`** — `quando` monta `dia.minúscula · Nª aula da <turno minúsculo>`, igual ao `quandoFaixa` de `classes/store.ts` para não desencontrar das `mudancas`.

- [ ] **Step 4: Rodar e ver passar** — `pnpm vitest run components/schedule/pdf-logica`.

- [ ] **Step 5: Escrever `importar-pdf-dialog.test.tsx`**:
- Renderiza com `open`; mostra a zona de arquivo antes de qualquer envio.
- `fetch` mockado devolvendo `{erro: "PDF acima de 8 MB."}` → mostra o erro e não avança para a conferência.
- `fetch` mockado devolvendo uma extração de 1 página com 1 aula válida → mostra a tabela com a disciplina, e o botão de gravar diz 1.
- Clicar em gravar chama `aplicarHorarioOficial` com a aula e `onGravado` com a versão; **aula com `estado === "problema"` não vai para `aplicarHorarioOficial`**.
- `linhasDeConferencia` vazia → botão de gravar desabilitado.

- [ ] **Step 6: Rodar e ver falhar** — `pnpm vitest run components/schedule/importar-pdf-dialog`.

- [ ] **Step 7: Implementar os três componentes.** Diálogo em 3 etapas (`0 | 1 | 2` no `useState`): arquivo (input `accept="application/pdf,.pdf"`, envio como `body: file` com `Content-Type: application/pdf` e header `x-nome-arquivo`), conferência (`pdf-conferencia.tsx`: `MetricCard`s de páginas/turmas/pendências, `Notice` por pendência com o texto original, tabela filtrável por estado e busca), confirmar (`converterPaginas` → só `aulas.filter(a => a.estado !== "problema").map(a => a.aula)` para `aplicarHorarioOficial`, depois `registrarImportacaoHorario({ arquivo: \`${nome} · sha256:${sha256}\`, paginas: totalPaginas, por: usuario.nome, mudancas })`). Reaproveitar a casca de `ImportDialog`: `Dialog`/`DialogFooter`, `max-h-[320px] overflow-auto`, `Notice` por tom.

- [ ] **Step 8: Escrever `importar-pdf-button.tsx`** espelhando `importar-planilha-button.tsx` (botão `variant="outline"` com ícone `FileText`, abre o diálogo) e ligá-lo em `app/(private)/preparacao/horario-oficial/page.tsx` ao lado de `<ImportarPlanilhaButton />`.

- [ ] **Step 9: Rodar e ver passar** — `pnpm vitest run components/schedule`.

- [ ] **Step 10: Rodar tudo, o lint e o build** — `pnpm test`, `pnpm lint`, `pnpm build`. Esperado: testes verdes e sem erros de lint. No build, o **único** erro aceito é o preexistente `Route "/salas/mapa/placas": unstable value new Date()`; qualquer erro citando `horario-oficial`, `pdfjs` ou `lib/` é nosso e tem de sumir.

- [ ] **Step 11: Conferir na tela** — `pnpm dev`, abrir `/preparacao/horario-oficial`, importar o PDF de referência, conferir os números contra a spec (185 páginas, ~1.918 blocos lidos, 49 páginas sem bloco) e gravar.

- [ ] **Step 12: Commit**

```bash
git add components/schedule "app/(private)/preparacao/horario-oficial/page.tsx"
git commit -m "feat(horario): import the official pdf schedule with a review step before saving"
```

---

### Task 8: Sobreposição das células sobre o PDF

Opcional por design — é a única tarefa que pode ser cortada sem deixar a tela incompleta (a conferência com texto original já existe na Task 7).

**Files:**
- Create: `components/schedule/pdf-lupa.tsx`
- Test: `components/schedule/pdf-lupa.test.tsx`

**Interfaces:**
- Consumes: o `File` ainda em memória no navegador; `pdfjs-dist/build/pdf.mjs` + worker no cliente; `BlocoLido.bbox`.
- Produces: `export function PdfLupa({ arquivo, blocos, pagina }: { arquivo: File; blocos: BlocoLido[]; pagina: number }): JSX.Element`

- [ ] **Step 1: Escrever o teste** — renderiza com um `File` vazio e mostra a mensagem de carregamento; com `blocos = []` mostra "nenhuma célula nesta página"; um bloco produz um `<rect>` com o `bbox` e `data-estado="revisar"` quando `revisar`.

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run components/schedule/pdf-lupa`.

- [ ] **Step 3: Implementar `pdf-lupa.tsx`** — `getDocument({data: await arquivo.arrayBuffer(), isEvalSupported:false})`, renderizar a página em `<canvas>` com `scale` ajustado ao contêiner, sobrepor `<svg viewBox="0 0 <w> <h">` com um `<rect>` por `bbox` do `pagina`: verde (`stroke="#16a34a"`) para `ok`/`revisar=false`, laranja tracejado (`stroke="#f97316" strokeDasharray="4 2"`) para `revisar`. Importar `pdfjs-dist/build/pdf.mjs` com `next/dynamic` e `ssr: false`, e apontar `GlobalWorkerOptions.workerSrc` para `pdfjs-dist/build/pdf.worker.min.mjs` servido do próprio app.

- [ ] **Step 4: Rodar e ver passar** — `pnpm vitest run components/schedule/pdf-lupa`.

- [ ] **Step 5: Ligar na etapa de conferência** com um botão que abre/fecha o painel, e `Mostrar contornos` desligável.

- [ ] **Step 6: Commit** — `git add components/schedule/pdf-lupa*.{ts,tsx} && git commit -m "feat(horario): overlay extracted cells on the source pdf page for review"`

## Fora deste plano

- Escrita em `@aloca/banco` (`versao_horario`, `aula`, `aula_faixa`) e arquivamento dos bytes do PDF.
- Sábado, OCR, e ajuste manual de bloco em pendência dentro da própria tela (a correção é na
tela da turma, que já tem editor de aula).
</content>

---

## Registro de entrega (2026-11-21)

Tasks 1–7 entregues e commitadas uma por uma. **Task 8 (sobreposição das células sobre o PDF)
não foi feita** — o plano já a marcava como a única cortável sem deixar a tela incompleta, e a
conferência com o texto original de cada célula cobre a necessidade que ela atendia.

### Onde o código divergiu do plano, e por quê

Cada item abaixo foi descoberto **rodando contra o documento real**, não previsto no papel.

| Plano dizia | Ficou | Por quê |
| --- | --- | --- |
| `nivel` derivado do prefixo do título, senão `Técnico integrado` | `null` quando o título não diz | `EDIFICAÇÕES - 213A` não declara nível; o cadastro declara. Chutar polui. |
| Página com blocos em dois turnos → problema, não grava | uma turma por turno, sem problema | **43 de 163** páginas fazem isso. A regra descartaria 26% do arquivo. |
| Relógio divergente → problema, não grava | grava no N-ésimo slot, `descompasso` próprio, um aviso somado | A Nª aula posiciona a célula; o relógio é metadado. Descartar perdia hora de aula. |
| `revisar` quando nº de linhas ≠ 2 | `revisar` só quando o corte **não** foi medido | 1.117 de 1.536 aulas (73%) saíam marcadas, inclusive células lidas perfeitas. Agora 66 (4%), e são as ambíguas de verdade. |
| `local: ""` sempre | `local` recebe o laboratório, ou `"fora"` | O fluxo de planilha já faz assim; ignorar jogava informação fora. |
| `Curso` de `registry-store`, `Dia` de `schedule-logic` | `registry-data` e `classes/detail-data` | Nenhum dos dois é exportado de onde o plano dizia. |
| `pdf-conferencia.tsx` + `importar-pdf-button.tsx` | um `importar-pdf-dialog.tsx` só | Duas camadas de wrapper para uma tela que o `Dialog` já delimita. |
| hash calculado depois de extrair | hash e tamanho **antes** | `pdfjs` transfere o `ArrayBuffer` ao worker; depois, `bytes.length` lê 0. |

### Evidência

- `pnpm test`: 890 testes em 82 arquivos, verdes. `pnpm lint`: limpo. `pnpm tsc --noEmit`: limpo.
- `pnpm build`: compila; o único erro é o preexistente `Route "/salas/mapa/placas": unstable value new Date()`.
- Documento de referência inteiro pela rota: 185 páginas, 1.908 blocos, 49 sem bloco, 22 capas
  ignoradas, 1.536 aulas, 66 a revisar, 917 com descompasso de relógio, 106 problemas (quase
  todos curso não cadastrado — o cadastro de demonstração tem 7 cursos, o documento tem 24).
- Fixture de 6 páginas fora do git (`fixtures/gerar.md`); sem ele, os testes de extrator, rota e
  integração pulam com aviso.

### O que a entrega **não** fez

- Task 8 (lupa sobre o PDF).
- Escrita em `@aloca/banco` e arquivamento dos bytes do PDF — só a referência `{nome, bytes,
  sha256}` sai na resposta da rota.
- Conferência na tela com login real: o `better-auth` do protótipo tem sign-up por e-mail
  desabilitado, então o diálogo foi exercitado por teste de componente (`importar-pdf-dialog.test.tsx`),
  que cobre upload → conferência → gravar → store, inclusive os caminhos em que nada é gravável.

### Achados do revisor (2ª rodada) e o que viram de verdade

O revisor estourou o timeout de 30 min sem devolver relatório, mas deixou as verificações no
log. Confirmei cada uma antes de agir:

1. **A rota não funcionava no runtime do Next** — confirmado e corrigido. `curl` na rota real
   devolvia `Setting up fake worker failed: Cannot find module '…/.next/dev/server/chunks/
   pdf.worker.mjs'`. O pdfjs importa o worker por caminho de arquivo; empacotado, o caminho
   padrão não existe. Os testes chamam `POST()` dentro do Node, onde resolve — **890 testes
   verdes nunca exercitaram o caminho em que a feature roda.** Conserto: `GlobalWorkerOptions
   .workerSrc` apontando para o arquivo real em `node_modules`, resolvido antes do primeiro
   `getDocument`. Verificado no servidor de desenvolvimento vivo: 185 páginas, 1.908 blocos,
   HTTP 200, ~3 s, 675 KB de resposta.
   - Detalhe que custou duas tentativas: `_setupFakeWorkerGlobal` é getter memoizado — uma
     rejeição fica congelada no processo. O segundo "continua quebrado" era processo velho.
2. **Célula dividida no mesmo slot** — confirmado e corrigido. Duas metades lado a lado (mesmo
   `y` 273–326, `x` 114–185 e 185–257). 154 slots, 308 de 1.536 linhas (20%). A store guarda
   `gradeEditada[dia, faixa]`: a segunda sobrescrevia a primeira **em silêncio**, enquanto a
   conferência mostrava as duas como se fossem gravar. Agora viram uma linha só com as duas
   disciplinas, docentes e laboratórios, marcada para revisar. 1.382 aulas, 1.382 chaves
   únicas — a contagem da tela passa a ser o que a store comporta.
3. **Ordem de validação / vazamento de caminho interno** — o sintoma que o revisor viu
   (`?paginas=abc` devolvendo erro de worker com caminho do servidor) era consequência do item 1,
   não da ordem: com o worker resolvendo, `paginas=abc`, `5-2`, `999` e `1;rm -rf` devolvem as
   mensagens certas. **Fica em aberto**, porém, o `catch` genérico da rota devolver `erro.message`
   cru: erro interno não deveria chegar ao cliente com mensagem de biblioteca. Não consertei
   nesta rodada para não misturar com os dois defeitos de dados.

## Rodada 3 — o fluxo provado no app, e a dependência que impedia de usar

**O que faltava:** até aqui eu tinha provado a rota com `curl` e testes chamando `POST()` no
Node. Ninguém tinha logado, clicado em "Gravar" e visto o resultado na tela onde o trabalho
acontece. Sem isso não dá para dizer "está funcionando".

**A dependência que bloqueava o uso não era do código:** `pnpm db:administrador` falhava com
`password authentication failed for user "aloca"` porque a porta 5432 desta máquina pertence a
outro projeto (container `app-db-1`, postgres:17). O banco do aloca não subia. Resolvido sem
tocar no outro projeto: `docker-compose.override.local.yml` (gitignored) publica o `aloca-banco`
na **5433** e o `.env` local aponta `DATABASE_URL` para lá. Migrações aplicadas.

**Fluxo completo, navegador, login real** (conta `verificacao.importacao`, criada por
`incluirUsuario` do próprio app para não tocar na senha do admin semeado):

| Etapa | O que apareceu |
|---|---|
| Login → `/preparacao/horario-oficial` | botão "Importar PDF do horário oficial" presente |
| Subir `horario-recorte.pdf` | "Lendo o PDF…" → "PDF lido: 6 páginas", 2.51 MB, `a604ba82de79` |
| Conferência | "2 páginas de capa ignoradas", "13 células saem marcadas para revisar", "10 aulas têm o relógio da margem diferente do semestre configurado", "1 problema impede aquela aula de entrar: Curso ELETROTÉNICA não cadastrado", "1 turma tem grade vazia" |
| Célula mesclada | `DESENHO ASSISTIDO POR COMPUTADOR LOURIVAL LOPES/DET / INFORMÁTICA BÁSICA` · `LaBIM I / CHRISTIANO` · "a revisar" |
| Gravar | "O horário gravou." / "Versão 3 do horário registrada." / `horario-recorte.pdf · 6 páginas` na lista |
| `/alocacao/turmas` | **`211C · Edificações` presente** — os dados chegaram onde se usa |

Cada número da tela bate com o que medi no documento fora do app. Isso é a prova que os 890
testes não conseguiam dar.

**Vazamento de erro interno, fechado** (`b2d6f88`). `ErroDeEntrada` marca o que a pessoa causou
(content-type, assinatura, tamanho, seleção de páginas) e recebe a explicação. Exceção do pdfjs
para arquivo ilegível → 400 com frase fixa. Qualquer outra → log no servidor + 500 sem detalhe.
Verificado na rota viva: corrompido devolve frase fixa, `paginas=abc` com PDF válido devolve
"Use páginas como 2, 5-8, 12.", e nenhuma resposta contém `/home/`, `.next`, `node_modules` ou
`pdfjs`.

**Estado:** 895 testes / 82 arquivos, `tsc` e lint limpos, `pnpm build` compila com só o erro
preexistente de `/salas/mapa/placas` (`new Date()` em Client Component — arquivo que esta branch
não toca).

**Deixei ligado de propósito** (a pessoa decide): `aloca-banco` na 5433, dev server na 3199,
conta `verificacao.importacao` com senha `Verifica!2026-import`. Para desfazer o último:
`docker exec aloca-banco psql -U aloca -d aloca -c 'delete from usuario where login=$$verificacao.importacao$$'`.

## Rodada 4 — revisão de concorrência e da tela, com medição

Veredito do revisor: **CHANGES_REQUESTED**. Confirmei cada achado antes de agir; um deles estava
errado, e digo qual.

**Corrigido e provado na rota viva:**

| Achado | Prova antes | Prova depois |
|---|---|---|
| Rota sem autenticação | `POST` sem cookie → **HTTP 200, 675 KB** do horário de toda a instituição | `POST` sem cookie → **HTTP 401**; com sessão → 200, 185 páginas |
| `loading task` vazado | `await leitura.promise` fora do `try` → `destroy()` nunca rodava quando o PDF não abre | abertura dentro do `try`; `destroy()` em todo caminho de saída |
| Corpo lido sem prazo | `leitor.read()` esperava para sempre (slowloris) | prazo de 30s; corpo `cancel()` acima de 8 MB |
| Extrações sem limite | nenhuma | semáforo (2 vagas, fila 3) com 429 antes de a pessoa enviar 8 MB |
| Conferência sem página nem local | colunas: `Dia Faixa Disciplina Docente Situação` | `Pg Dia Faixa Disciplina Docente Local Situação` + título verbatim do PDF no cabeçalho do grupo |

**Onde o revisor errou:** chamou de crítico "917 aulas com slot duvidoso só mostram contagem
agregada". Não é verdade — o relógio por linha **já estava na tela**, dentro da nota de cada
linha ("o PDF marca 13:00 e o semestre tem 13:30 na 1ª aula da Tarde"). 10 ocorrências na captura
que eu tinha feito da conferência. O que faltava era página e local, não relógio.

**A medição que mudou o diagnóstico.** Disparei um upload de 185 páginas e, durante ele, medi uma
página banal do próprio app:

```
upload: HTTP 200 em 4.664509s
t+300ms  GET /login  HTTP 200    200ms
t+600ms  GET /login  HTTP 200   4271ms   <- o app inteiro parado
t+900ms  GET /login  HTTP 200     89ms
```

O Node 24 não expõe `Worker` global, então o pdfjs cai no *fake worker*: o parse roda na thread
que atende a requisição e **congela o event loop por ~4,3s**. Consequência medida: seis uploads
concorrentes devolveram 200, 200, 200, 200, 200, 200 — **nenhum 429**, com tempos 4.8s, 9.3s,
13.5s, 17.7s, 22.0s, 26.3s. O semáforo existe, está compartilhado (probe: uma instância do
módulo, seis checagens), mas nunca vê concorrência, porque não há concorrência para ver: a requisição
seguinte só começa quando a anterior devolve a thread. Ele continua valendo por duas razões —
recusa antes de a pessoa enviar 8 MB, e passa a segurar de verdade quando a extração sair da
thread principal.

**Fica em aberto, e é a única coisa grande que falta:** tirar o parse da thread principal
(`worker_threads` rodando o extrator, com bytes transferidos e resultado por mensagem). É entrega
própria porque o empacotamento é a parte arriscada — o mesmo tipo de problema que o `workerSrc`
já deu: o arquivo do worker precisa existir em disco no runtime, e em build do Next isso não é
óbvio. Até lá, o custo real é conhecido: **~4s de app parado por importação de 185 páginas**, um
gesto que a equipe faz uma vez por semestre.

---

## Reversão de arquitetura: a extração saiu do servidor (`6994250`)

A pergunta que fechou a entrega foi "esse worker é necessário mesmo, ou tem alternativa melhor?".
A resposta é **não**, e ela só apareceu porque medimos em vez de argumentar.

O ponto cego estava em que **a rota só existia para rodar o pdfjs**. O resto do pipeline já rodava
no navegador: `converterPaginas` é chamado dentro de `importar-pdf-dialog.tsx`, e `celula.ts`,
`titulo.ts` e `modelo.ts` não importam nada do Node. O POC original fazia exatamente o que passou a
ser a implementação: `grade.mjs` importa `pdfjs-dist/legacy/build/pdf.mjs` e entra por
`<script type="module">`.

Medição lado a lado, no mesmo documento de 185 páginas:

| | rota no servidor | navegador |
|---|---|---|
| tempo de extração | ~4,3 s | **2,4 s** |
| efeito no app | `GET /login` levou **4271 ms** | nada fora da própria aba |
| causa | fake worker na thread do event loop | Web Worker de verdade |

O navegador foi ~2× mais rápido **e** não congelou porque lá o worker já existe e não precisa ser
empacotado — exatamente o risco que motivaria o `worker_threads` não existe do outro lado. O worker
sai como asset do bundler (`.next/static/media/pdf.worker.min.*.mjs`), verificado no output do build.

**O que apagam-se com a rota:** checagem de sessão, limite de 8 MB no corpo, timeout de leitura
contra slowloris, semáforo, o hack de `workerSrc` resolvido com `node:fs`, o upload de 1,4 MB e o
download de 675 KB. O PDF com nomes de professores deixa de transitar pela rede — ele já não ia para
o git, mas agora também não sai da máquina.

**O que ficou:** `leitura.ts` (valida, lê, hash, chama o extrator), `extrator.ts` puro sem `node:*`,
`arquivo.ts` com hash em WebCrypto — o mesmo módulo roda no navegador e nos testes Node, que é por
que os 893 testes continuam valendo sem mudar de ambiente.

### A correção que medi e revert

A primeira leitura dos números atribuiu a tarefa longa de 1320 ms ao laço que percorre as 185
páginas. Escrevi o `setTimeout(0)` a cada 12 páginas para ceder a thread. **Re-medi: 1638 ms antes,
1620 ms depois — efeito zero.** O offset dentro da página desmente a atribuição: a tarefa de 1308 ms
começa **+3036 ms depois do upload**, ou seja, *depois* que a extração terminou. Medida separada em
Node: `converterPaginas` leva **48 ms**, `extrairDocumento` leva 9214 ms no Node (sem worker) e ~2,4 s
no navegador, em tarefas curtas. O que bloqueia 1,3 s é o React montando a tabela de conferência com
1382 linhas. Reverti o ceder-a-thread e deixei o comentário no lugar do experimento.

**Custo conhecido que permanece:** ~1,3 s de UI travada ao montar a conferência (medido em `next dev`;
produção deve ser menor, **não medido**). O remédio é paginação ou virtualização da lista de
conferência, não a extração.

**Prova final, no navegador, com o documento real:** zero requisições `fetch`/`xhr` durante a
importação, 1382 aulas na conferência, "Versão 3 do horário registrada", e `211C · Edificações`
visível em `/alocacao/turmas`.

### Quando a extração volta para o servidor

Na entrega do banco, quando existir uma fila para segurar o trabalho: arquivar o PDF e reprocessar
com proveniência é job assíncrono, não request síncrono. Voltar a fazer parse em request — mesmo com
`worker_threads` — reproduziria o problema que acabamos de remover.
