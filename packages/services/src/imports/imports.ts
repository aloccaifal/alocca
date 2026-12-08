/**
 * Importação por planilha modelo (UC46; RF088 a RF096, RF123; RN43, RN44).
 *
 * Três operações para os cadastros que se importam: a planilha modelo, a
 * prévia e a gravação. Cada importação fica na área do seu cadastro (RN45): a
 * planilha modelo pede consultar a área; a prévia e a gravação, alterar, porque
 * a prévia passa a planilha pelas operações que gravam, numa transação desfeita.
 */
import { importacao as c } from "@aloca/contracts"

import { importacaoDeUsuarios } from "../administration/users-import"
import { importacaoDeUsosFixos } from "../allocation/fixed-uses-import"
import { lerSemestre } from "../allocation/periods"
import { importacaoDeReservasRecorrentes } from "../availability/bookings-import"
import type { Contexto } from "../context"
import { RegraRecusada } from "../errors"
import { importacaoDeItensVistoria } from "../inspection/catalog-import"
import { importacaoDeVistorias } from "../inspection/inspections-import"
import { daSessao, exigir } from "../operation"
import { importacaoDeCursos } from "../registry/courses-import"
import { importacaoDeDisciplinasForaDaSala } from "../registry/out-of-class-import"
import { importacaoDeSalas } from "../registry/rooms-import"
import { importacaoDeDiasSemAula } from "../semesters/school-days-import"
import { gravar, type Importacao, type ImportacaoEmGrupo, previaDe, type SemestreDaImportacao } from "./engine"
import { assinaturaDe, bytesDoArquivo, gerarModelo, lerPlanilha } from "./spreadsheet"

const IMPORTACOES: { readonly [K in c.CadastroImportavel]: Importacao<unknown> | ImportacaoEmGrupo<unknown> } = {
  salas: importacaoDeSalas,
  cursos: importacaoDeCursos,
  "itens-vistoria": importacaoDeItensVistoria,
  vistorias: importacaoDeVistorias,
  "disciplinas-fora-da-sala": importacaoDeDisciplinasForaDaSala,
  "dias-sem-aula": importacaoDeDiasSemAula,
  "usos-fixos": importacaoDeUsosFixos,
  "reservas-recorrentes": importacaoDeReservasRecorrentes,
  usuarios: importacaoDeUsuarios,
}

/** O semestre dos cadastros que são de um semestre. O encerrado não muda. */
async function semestreDa(ctx: Contexto, cadastro: c.CadastroImportavel, semestreId?: number): Promise<SemestreDaImportacao | null> {
  if (!c.CADASTROS_DO_SEMESTRE.has(cadastro)) return null
  const semestre = await lerSemestre(ctx.db, semestreId!)
  if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado.`)
  return semestre
}

/** A planilha modelo do cadastro, com as instruções e uma linha de exemplo (RF088). */
export const planilhaModelo = daSessao({
  entrada: c.planilhaModelo,
  async executar(ctx, { cadastro, semestreId }): Promise<c.ArquivoGerado> {
    exigir(ctx, c.AREA_DO_CADASTRO[cadastro], "consultar")
    const importacao = IMPORTACOES[cadastro]
    const semestre = await semestreDa(ctx, cadastro, semestreId)
    return gerarModelo({
      titulo: c.ROTULO_DO_CADASTRO[cadastro],
      arquivo: importacao.arquivo,
      instrucoes: await importacao.instrucoes(ctx, semestre),
      chave: importacao.chave,
      colunas: c.COLUNAS_DA_PLANILHA[cadastro],
    })
  },
})

/**
 * Confere a planilha linha por linha, sem gravar: o que cada uma inclui ou
 * atualiza, e por que a que tem problema não entra (RF089, RNF007).
 */
export const previaDaImportacao = daSessao({
  entrada: c.previaDaImportacao,
  async executar(ctx, { cadastro, semestreId, arquivo }): Promise<c.PreviaDaImportacao> {
    exigir(ctx, c.AREA_DO_CADASTRO[cadastro], "consultar_e_alterar")
    const semestre = await semestreDa(ctx, cadastro, semestreId)
    const bytes = await bytesDoArquivo(arquivo)
    const lidas = await lerPlanilha(bytes, c.COLUNAS_DA_PLANILHA[cadastro])
    return previaDe(ctx, IMPORTACOES[cadastro], lidas, semestre, assinaturaDe(bytes, { cadastro, semestreId: semestre?.id }))
  },
})

/**
 * Grava as linhas que a prévia mostrou sem problema e a pessoa confirmou (RN43).
 * Confere que a planilha é a mesma da prévia e passa cada linha de novo pelas
 * regras: a que deixou de servir fica de fora, com o motivo.
 */
export const importar = daSessao({
  entrada: c.importar,
  async executar(ctx, { cadastro, semestreId, arquivo, assinatura, linhas }): Promise<c.ResultadoDaImportacao> {
    exigir(ctx, c.AREA_DO_CADASTRO[cadastro], "consultar_e_alterar")
    const semestre = await semestreDa(ctx, cadastro, semestreId)
    const bytes = await bytesDoArquivo(arquivo)
    // A assinatura liga a gravação à planilha, ao cadastro e ao semestre da prévia.
    if (assinaturaDe(bytes, { cadastro, semestreId: semestre?.id }) !== assinatura) {
      throw new RegraRecusada("A planilha, o cadastro ou o semestre não são os mesmos da prévia. Valide de novo antes de gravar.", { regra: "RN43" })
    }
    const lidas = await lerPlanilha(bytes, c.COLUNAS_DA_PLANILHA[cadastro])
    return gravar(ctx, IMPORTACOES[cadastro], lidas, semestre, new Set(linhas))
  },
})
