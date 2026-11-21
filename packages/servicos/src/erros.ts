/**
 * Erros dos serviços (plano dos serviços, S5).
 *
 * Cada erro tem um `tipo` e uma mensagem em português para a tela. Na
 * integração, a ação de servidor devolve `{ ok: false, erro }` com eles, em vez
 * de lançar. Depois, a rota da API os transforma em problem+json:
 *
 * | tipo               | HTTP |
 * |--------------------|------|
 * | `sem_permissao`    | 403  |
 * | `nao_encontrado`   | 404  |
 * | `entrada_invalida` | 400  |
 * | `conflito`         | 409  |
 * | `regra`            | 422  |
 */
import { ConflitoDeUso, type Recusa, RecusaDoBanco, SalaInexistente, traduzirRecusa, type UsoDaSala } from "@aloca/banco"
import { UsuarioRecusado } from "@aloca/banco/autenticacao"
import { type Area, type Nivel, ROTULO_DA_AREA } from "@aloca/contratos"
import { z } from "zod"

export type TipoDeErro = "sem_permissao" | "nao_encontrado" | "entrada_invalida" | "conflito" | "regra"

/** Erros de cada campo da entrada, pelo caminho do campo (`"faixas.0"`). */
export type ErrosDosCampos = Record<string, string[]>

export abstract class ErroDoServico extends Error {
  abstract readonly tipo: TipoDeErro
  /** Regra de negócio ou requisito, como "RN31". */
  readonly regra?: string

  constructor(mensagem: string, opcoes: { regra?: string; cause?: unknown } = {}) {
    super(mensagem, { cause: opcoes.cause })
    this.regra = opcoes.regra
  }

  /** O que a tela recebe: sem pilha nem causa, que podem ter detalhes do servidor. */
  paraATela(): ErroParaATela {
    return { tipo: this.tipo, mensagem: this.message, ...(this.regra ? { regra: this.regra } : {}) }
  }
}

export interface ErroParaATela {
  tipo: TipoDeErro
  mensagem: string
  regra?: string
  campos?: ErrosDosCampos
  conflitos?: UsoDaSala[]
}

/** Quem pediu não tem o nível exigido na área (RN45). */
export class SemPermissao extends ErroDoServico {
  readonly tipo = "sem_permissao"
  constructor(
    readonly area: Area,
    readonly nivel: Exclude<Nivel, "sem_acesso">,
  ) {
    const verbo = nivel === "consultar" ? "consultar" : "alterar"
    super(`Você não tem permissão para ${verbo} ${ROTULO_DA_AREA[area]}. Fale com o Administrador.`, { regra: "RN45" })
    this.name = "SemPermissao"
  }
}

/** O registro pedido não existe (ou foi excluído enquanto a tela estava aberta). */
export class NaoEncontrado extends ErroDoServico {
  readonly tipo = "nao_encontrado"
  constructor(mensagem = "Registro não encontrado. Atualize a tela e tente de novo.") {
    super(mensagem)
    this.name = "NaoEncontrado"
  }
}

/** A entrada não passou no contrato. `campos` diz o erro de cada campo. */
export class EntradaInvalida extends ErroDoServico {
  readonly tipo = "entrada_invalida"
  constructor(
    readonly campos: ErrosDosCampos,
    mensagem = "Confira os campos destacados.",
  ) {
    super(mensagem)
    this.name = "EntradaInvalida"
  }

  static doZod(erro: z.ZodError) {
    const campos: ErrosDosCampos = {}
    for (const problema of erro.issues) {
      const caminho = problema.path.map(String).join(".")
      ;(campos[caminho] ??= []).push(problema.message)
    }
    return new EntradaInvalida(campos)
  }

  override paraATela(): ErroParaATela {
    return { ...super.paraATela(), campos: this.campos }
  }
}

/** O pedido colide com o que já existe: uso da sala na mesma faixa, nome repetido, registro em uso. */
export class Conflito extends ErroDoServico {
  readonly tipo = "conflito"
  /** Os usos que impedem, quando é conflito de uso de sala (RN31). */
  readonly conflitos?: UsoDaSala[]

  constructor(
    mensagem: string,
    opcoes: { regra?: string; cause?: unknown; conflitos?: UsoDaSala[] } = {},
  ) {
    super(mensagem, opcoes)
    this.name = "Conflito"
    this.conflitos = opcoes.conflitos
  }

  override paraATela(): ErroParaATela {
    return { ...super.paraATela(), ...(this.conflitos ? { conflitos: this.conflitos } : {}) }
  }
}

/** Uma regra de negócio recusou o pedido, como excluir um semestre que já tem turmas. */
export class RegraRecusada extends ErroDoServico {
  readonly tipo = "regra"
  constructor(mensagem: string, opcoes: { regra?: string; cause?: unknown } = {}) {
    super(mensagem, opcoes)
    this.name = "RegraRecusada"
  }
}

/** Códigos do PostgreSQL que são colisão com o que já existe. Os outros são regra. */
const CODIGOS_DE_CONFLITO = new Set(["23505", "23P01", "23503", "23001"])

function daRecusa(recusa: Recusa, causa: unknown): ErroDoServico {
  const opcoes = { regra: recusa.regra, cause: causa }
  return CODIGOS_DE_CONFLITO.has(recusa.codigo)
    ? new Conflito(recusa.mensagem, opcoes)
    : new RegraRecusada(recusa.mensagem, opcoes)
}

/**
 * Traduz o que veio do banco ou dos serviços do banco para um erro do serviço.
 * O que não é recusa (falha de conexão, erro de programação) segue como veio.
 */
export function traduzirErro(erro: unknown): unknown {
  if (erro instanceof ErroDoServico) return erro
  if (erro instanceof z.ZodError) return EntradaInvalida.doZod(erro)
  if (erro instanceof ConflitoDeUso) {
    return new Conflito(erro.message, { regra: erro.regra, conflitos: erro.conflitos, cause: erro })
  }
  if (erro instanceof SalaInexistente) return new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  if (erro instanceof UsuarioRecusado) {
    return erro.message === "Usuário não encontrado." ? new NaoEncontrado(erro.message) : new RegraRecusada(erro.message)
  }
  if (erro instanceof RecusaDoBanco) return daRecusa(erro.recusa, erro)
  const recusa = traduzirRecusa(erro)
  return recusa ? daRecusa(recusa, erro) : erro
}
