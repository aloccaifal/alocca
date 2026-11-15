import { AREA_ADMIN } from "./user-data"
import {
  importarUsuarios,
  papeisAtuais,
  pode,
  usuariosAtuais,
  type RegistroUsuario,
} from "./user-store"
import {
  normalizarTitulo,
  repetidaAntes,
  textoPl,
  type ConfigImportacao,
} from "../import/spreadsheet"

/**
 * A planilha de contas que a tela de usuários aceita: uma linha por servidor,
 * com o papel de cada um separado por ponto e vírgula. O login é a chave — é ele
 * que diz se a linha cria uma conta ou corrige a que já existe.
 */

/** "alocação; mapeamento" → ["alocação", "mapeamento"], sem repetição. */
function papeisDaCelula(valor: string): string[] {
  const vistos = new Set<string>()
  for (const parte of valor.split(/[;|,]/)) {
    const nome = parte.trim()
    if (nome) vistos.add(nome)
  }
  return [...vistos]
}

const ATIVO_POR_TEXTO: Record<string, boolean> = {
  "": true,
  ativo: true,
  sim: true,
  "true": true,
  "1": true,
  inativo: false,
  nao: false,
  "false": false,
  "0": false,
}

export function configUsuarios(): ConfigImportacao<RegistroUsuario> {
  return {
    titulo: "Importar usuários por planilha",
    arquivoModelo: "modelo_usuarios.csv",
    chave: "o usuário (login da conta institucional)",
    instrucoes: [
      "Uma linha por servidor. O login é o da conta institucional, em minúsculo.",
      "Separe os papéis de uma mesma linha com ponto e vírgula: alocação; mapeamento.",
      "Situação aceita ativo ou inativo; vazia entra como ativo.",
    ],
    campos: [
      { chave: "nome", titulo: "Nome", obrigatorio: true, exemplo: "Ana Ribeiro" },
      {
        chave: "login",
        titulo: "Usuário",
        obrigatorio: true,
        instrucao: "Letras minúsculas, números e ponto.",
        exemplo: "ana.ribeiro",
      },
      { chave: "ramal", titulo: "Ramal", exemplo: "2145" },
      {
        chave: "papeis",
        titulo: "Papéis",
        obrigatorio: true,
        instrucao: "Separados por ponto e vírgula.",
        exemplo: "alocação; mapeamento",
      },
      { chave: "situacao", titulo: "Situação", exemplo: "ativo" },
    ],
    exemplo: [
      {
        nome: "Ana Ribeiro",
        login: "ana.ribeiro",
        ramal: "2145",
        papeis: "alocação",
        situacao: "ativo",
      },
      {
        nome: "Caio Souza",
        login: "caio.souza",
        ramal: "2146",
        papeis: "mapeamento",
        situacao: "inativo",
      },
    ],
    ler: (b) => ({
      nome: textoPl(b.nome),
      login: textoPl(b.login).toLowerCase(),
      ramal: textoPl(b.ramal),
      papeis: papeisDaCelula(textoPl(b.papeis)),
      ativo: ATIVO_POR_TEXTO[textoPl(b.situacao).toLowerCase()] ?? true,
    }),
    validar: (l, i, todas) => {
      // sem direito sobre a Administração nenhuma linha entra: a prévia diz por quê
      if (!pode(AREA_ADMIN, "A")) return { problema: "Seu papel não permite alterar Administração" }
      if (!l.nome) return { problema: "Nome não informado" }
      if (!l.login) return { problema: "Usuário não informado" }
      if (!/^[a-z0-9._-]+$/.test(l.login))
        return { problema: "Usuário com caracteres inválidos" }
      if (!l.papeis.length) return { problema: "Nenhum papel na linha" }

      const repetido = repetidaAntes(todas, i, (x) => x.login)
      if (repetido) return { problema: `Usuário repetido na planilha (linha ${repetido})` }

      const existentes = papeisAtuais().map((p) => p.nome)
      const desconhecido = l.papeis.find(
        (p) => !existentes.some((e) => normalizarTitulo(e) === normalizarTitulo(p)),
      )
      if (desconhecido) return { problema: `Papel ${desconhecido} não cadastrado` }

      const ja = usuariosAtuais().some((u) => u.login === l.login)
      return { acao: ja ? "atualiza" : "inclui", nota: ja ? "já tinha conta" : "" }
    },
    colunas: ["Nome", "Usuário", "Ramal", "Papéis", "Situação"],
    celulas: (l) => [
      l.nome,
      l.login,
      l.ramal,
      l.papeis.join("; "),
      l.ativo ? "Ativo" : "Inativo",
    ],
    gravar: (linhas) => {
      importarUsuarios(
        linhas.map((l) => ({
          nome: l.nome,
          login: l.login,
          ramal: l.ramal,
          // o papel cadastrado é o que vale: a planilha pode vir com outra caixa
          papeis: l.papeis.map(
            (p) =>
              papeisAtuais().find((e) => normalizarTitulo(e.nome) === normalizarTitulo(p))
                ?.nome ?? p,
          ),
          ativo: l.ativo,
        })),
      )
    },
    resumo: (validas) => {
      const existentes = new Set(usuariosAtuais().map((u) => u.login))
      const novas = validas.filter((l) => !existentes.has(l.login)).length
      return [
        `${novas} ${novas === 1 ? "conta nova" : "contas novas"} e ${
          validas.length - novas
        } já cadastradas, que serão atualizadas.`,
      ]
    },
  }
}
