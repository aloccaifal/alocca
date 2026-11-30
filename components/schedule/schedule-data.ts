export const explicacoesHorario = {
  tela:
    "O horário publicado pelo D.E é o que define a grade de cada turma. A importação lê turma, disciplina, docente, dia e faixa de horário e escreve na grade — nada entra antes da conferência.",
  laboratorios:
    "O horário traz o laboratório como texto. Aqui a planilha pede o código da sala cadastrada; nome que não bate com nenhuma sala fica como problema na prévia, para ser corrigido antes de gravar.",
  mudancas:
    "A sala é mantida nas aulas que não mudaram e nas alteradas, quando continua livre na nova faixa.",
  turmaNova:
    "Turma que ainda não existe entra sem estimativa de alunos. A estimativa é uma pendência à parte, e inventar zero escondia o trabalho.",
}

/** "12 mantidas · 4 encerradas · 1 nova": o resumo de uma versão do horário, com a concordância de cada número. */
export function resumoDaVersao({ mantidas, encerradas, novas }: { mantidas: number; encerradas: number; novas: number }): string {
  const de = (n: number, uma: string, varias: string) => `${n} ${n === 1 ? uma : varias}`
  return `${de(mantidas, "mantida", "mantidas")} · ${de(encerradas, "encerrada", "encerradas")} · ${de(novas, "nova", "novas")}`
}
