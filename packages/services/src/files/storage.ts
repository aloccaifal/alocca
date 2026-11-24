/**
 * Onde ficam os arquivos enviados (arquitetura, A9; banco, B13): num volume
 * do servidor, fora do banco, que guarda só o caminho. O código usa esta
 * interface, para trocar por armazenamento de objetos depois sem mexer nas
 * regras.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, normalize, resolve, sep } from "node:path"

export interface Armazenamento {
  /** Grava o arquivo no caminho; o caminho é relativo à raiz do armazenamento. */
  gravar(caminho: string, conteudo: Uint8Array): Promise<void>
  /** O conteúdo do arquivo; `null` quando não existe. */
  ler(caminho: string): Promise<Buffer | null>
  /** Apaga o arquivo; não falha se ele já não existe. */
  apagar(caminho: string): Promise<void>
}

/** A pasta de desenvolvimento, quando `ALOCA_ARQUIVOS` não está definida. Fica fora do git. */
export const PASTA_PADRAO = "arquivos"

/**
 * Confere que o caminho é relativo e não sai da raiz. Os caminhos são gerados
 * pelos serviços, mas o que vem do banco passa pela mesma conferência.
 */
export function caminhoSeguro(caminho: string) {
  const limpo = normalize(caminho).replace(/\\/g, "/")
  if (!caminho || isAbsolute(caminho) || limpo.startsWith("../") || limpo === ".." || limpo.includes("/../")) {
    throw new Error(`Caminho de arquivo inválido: ${caminho}`)
  }
  return limpo
}

/** Arquivos numa pasta do servidor (o volume da implantação). */
export function armazenamentoEmDisco(raiz: string): Armazenamento {
  const base = resolve(raiz)
  const local = (caminho: string) => {
    const completo = resolve(base, caminhoSeguro(caminho))
    if (!completo.startsWith(base + sep)) throw new Error(`Caminho de arquivo inválido: ${caminho}`)
    return completo
  }
  return {
    async gravar(caminho, conteudo) {
      const destino = local(caminho)
      await mkdir(dirname(destino), { recursive: true })
      // `wx`: nunca sobrescreve; cada envio ganha um nome novo.
      await writeFile(destino, conteudo, { flag: "wx" })
    },
    async ler(caminho) {
      try {
        return await readFile(local(caminho))
      } catch (erro) {
        if ((erro as NodeJS.ErrnoException).code === "ENOENT") return null
        throw erro
      }
    },
    async apagar(caminho) {
      await rm(local(caminho), { force: true })
    },
  }
}

const global = globalThis as typeof globalThis & { __alocaArquivos?: Armazenamento }

/** O armazenamento do app: a pasta de `ALOCA_ARQUIVOS`, ou `arquivos/` em desenvolvimento. */
export function armazenamentoPadrao(): Armazenamento {
  global.__alocaArquivos ??= armazenamentoEmDisco(process.env.ALOCA_ARQUIVOS || PASTA_PADRAO)
  return global.__alocaArquivos
}
