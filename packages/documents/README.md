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
- **Turmas sem sala no PDF do mapa.** Vão numa lista depois da tabela; na planilha, numa aba própria.

## Testes

- `pnpm test:servicos` roda `test/documents.test.ts`: escape, tabela, CSV, placas, formulário e o cliente do Gotenberg com o `fetch` simulado.
- `pnpm test:pdf` roda `test/gotenberg`, com o Gotenberg de pé: o tamanho da página e uma placa por página. Sem ele, os testes são pulados.
