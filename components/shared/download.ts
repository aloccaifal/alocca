/** O nome do arquivo que o servidor mandou no `content-disposition`, preferindo o codificado (RFC 6266). */
export function nomeDoAnexo(disposicao: string | null, padrao: string): string {
  if (!disposicao) return padrao
  const codificado = /filename\*=UTF-8''([^;]+)/i.exec(disposicao)
  if (codificado) return decodeURIComponent(codificado[1])
  const simples = /filename="([^"]+)"/i.exec(disposicao)
  return simples ? simples[1] : padrao
}

/**
 * Baixa o documento de uma rota de download (`/api/documentos/…`). Pede pelo `fetch`, e não por um link,
 * para a recusa do servidor (sem permissão, gerador de PDF fora do ar) aparecer na tela em vez de abrir
 * uma página com o texto do erro. Devolve o motivo da recusa, ou `null` quando baixou.
 */
export async function baixarDocumento(url: string, nomePadrao: string): Promise<string | null> {
  let resposta: Response
  try {
    resposta = await fetch(url)
  } catch {
    return "O servidor não respondeu. Tente de novo."
  }
  if (!resposta.ok) return (await resposta.text()) || "Não deu para gerar o arquivo."
  const link = document.createElement("a")
  link.href = URL.createObjectURL(await resposta.blob())
  link.download = nomeDoAnexo(resposta.headers.get("content-disposition"), nomePadrao)
  link.click()
  URL.revokeObjectURL(link.href)
  return null
}
