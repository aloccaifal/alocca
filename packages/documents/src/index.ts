/**
 * Documentos do sistema (arquitetura, A6; plano dos serviços, S11): o mapa de
 * salas, as placas e o formulário de vistoria em HTML, para a prévia na tela
 * e para o PDF pelo Gotenberg, e o mapa em planilha (XLSX e CSV UTF-8).
 *
 * Não conhece o banco: recebe os dados já montados pelos serviços, nas formas
 * dos contratos. Um leiaute novo não toca nas regras (RNF010).
 */
export { DIA_DA_PLACA, emBr, nomeDoArquivo, rotuloDoAndar } from "./common"
export { type ConversorDePdf, FalhaNoPdf, gotenberg, GOTENBERG_PADRAO, gotenbergDisponivel, urlDoGotenberg } from "./gotenberg"
export { escapar, html, Html } from "./html"
export { htmlDoFormulario, nomeDoFormulario } from "./inspection-form"
export { htmlDoMapa, mapaEmCsv, mapaEmXlsx, nomeDoMapa, tabelaDoMapa, type TabelaDoMapa } from "./map"
export { type Orientacao, pagina } from "./page"
export { htmlDasPlacas, nomeDasPlacas } from "./signs"
