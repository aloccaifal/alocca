# @aloca/documents

Os documentos do sistema (arquitetura, A6; plano dos serviços, S11):

| Documento | Caso de uso | Formatos | Função |
|---|---|---|---|
| Mapa de salas | UC40 (RF062 a RF064) | PDF, XLSX, CSV UTF-8 | `htmlDoMapa`, `mapaEmXlsx`, `mapaEmCsv` |
| Placas das salas | UC43 (RF066) | PDF, uma placa por página | `htmlDasPlacas` |
| Formulário de vistoria | UC26 (RF016) | PDF | `htmlDoFormulario` |

O pacote não conhece o banco. Os serviços (`@aloca/services`) montam os dados nas formas dos contratos (`documentos.MapaParaExportar`, `PlacasParaImprimir`, `FormularioImpresso`) e chamam estas funções. Um leiaute novo não toca nas regras (RNF010).

## Como o PDF é gerado

1. A função monta o documento HTML inteiro, com o tamanho do papel no `@page` (A4 deitado no mapa; A4 em pé nas placas e no formulário) e o estilo em preto e branco.
2. O serviço envia o HTML ao Gotenberg (`gotenberg()`), um contêiner com o Chromium, e recebe o PDF.

O Gotenberg sobe com `pnpm pdf:subir` (porta 3001). A aplicação usa `GOTENBERG_URL`. Fora do ar, a conversão falha com `FalhaNoPdf`, que traz uma mensagem para a tela.

## Decisões da fase I

- **HTML montado em TypeScript, não em componentes React.** A A6 previa componentes React renderizados no servidor. O Next.js não deixa usar `react-dom/server` (`renderToStaticMarkup`) no código que roda nas páginas e nas ações de servidor, que é onde os serviços rodam. Então o pacote monta o HTML com `html\`...\``, que escapa todo valor (o nome de uma turma ou de um uso fixo nunca vira marcação). A prévia na tela mostra o mesmo HTML num `iframe` (`srcDoc`), e o objetivo da A6 continua: o que se vê na prévia é o que sai no PDF.
- **CSV com ponto e vírgula e BOM.** É o que o Excel em português abre direto, com os acentos (RNF009). A importação aceita os dois separadores.
- **Bloco e andar como colunas da planilha.** No PDF, eles são as linhas de grupo, como no documento do D.A.A; na planilha, viram colunas para filtrar.
- **Mapa filtrado por um turno.** As colunas passam a ser turma, curso, alunos considerados e observação, como na tela de exportação do protótipo.
- **Turmas sem sala.** No PDF do mapa, vão numa lista depois da tabela; no XLSX, numa aba própria; no CSV, depois de uma linha vazia, com os próprios títulos.
- **CSV sem fórmula.** A célula que começa com `=`, `+`, `-`, `@` ou tabulação ganha um apóstrofo, para a planilha não executar o que alguém digitou (CWE-1236).
- **Uma placa por folha (RF066).** A placa tem 270mm de altura, e um script na página reduz a grade em passos de 5% até ela caber. Ele roda no Chromium do Gotenberg e na prévia da tela, que medem o texto de verdade. O texto encolhe, mas nada fica escondido.

## Testes

- `pnpm test:servicos` roda `test/documents.test.ts`: escape, tabela, CSV, placas, formulário e o cliente do Gotenberg com o `fetch` simulado.
- `pnpm test:pdf` roda `test/gotenberg`, com o Gotenberg de pé: o tamanho da página e uma placa por página. Sem ele, os testes são pulados.
