/**
 * A leitura do PDF cancelada pela pessoa. Fica fora do extractor para a tela poder reconhecer o
 * cancelamento sem trazer o pdfjs ao bundle: o leitor só carrega quando há um PDF para ler.
 */
export class ExtractionCancelled extends Error {}
