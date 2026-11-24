/**
 * O que cada faixa da agenda mostra, a partir do que o serviço devolveu: a cor, o texto e o que o
 * clique pode fazer. As regras (quem está na sala, por que está livre) são do serviço; aqui só se escolhe
 * o que aparece.
 */
import { disponibilidade } from "@aloca/contracts";

export type TipoDaCelula = "aula" | "reserva" | "fixo" | "excecao" | "fora" | "vaga" | "livre" | "indisponivel" | "sem-aula";

export interface CelulaVisual {
  tipo: TipoDaCelula;
  texto: string;
  detalhe?: string;
  /** A aula que ocupa a faixa e pode ganhar uma eventualidade; o clique registra nela. */
  aula?: { aulaId: number; turma: disponibilidade.TurmaResumida; disciplina: string };
  /** A eventualidade que mexe na faixa (liberou, trouxe ou remanejou a aula). */
  eventualidadeId?: number;
  reservaId?: number;
  /** A turma da faixa, para a eventualidade de turma fora. */
  turma?: disponibilidade.TurmaResumida;
  /** Usos além do primeiro: conflito, que o serviço aponta (RN52). */
  maisUsos: number;
  /** A faixa tem uso: não dá para reservar (RN31). */
  ocupada: boolean;
}

const PRIORIDADE: disponibilidade.UsoNaAgenda["tipo"][] = ["indisponivel", "reserva", "uso_fixo", "troca_na_data", "remanejamento", "aula"];

function doUso(uso: disponibilidade.UsoNaAgenda): Omit<CelulaVisual, "maisUsos" | "ocupada"> {
  switch (uso.tipo) {
    case "aula":
      return { tipo: "aula", texto: uso.turma.nome, detalhe: uso.disciplina, turma: uso.turma, aula: { aulaId: uso.aulaId, turma: uso.turma, disciplina: uso.disciplina } };
    case "troca_na_data":
      return {
        tipo: "excecao",
        texto: uso.turma.nome,
        detalhe: `${uso.disciplina} · veio da ${uso.salaDeOrigem ?? "outra sala"}`,
        turma: uso.turma,
        eventualidadeId: uso.eventualidadeId,
      };
    case "remanejamento":
      return {
        tipo: "excecao",
        texto: uso.turma.nome,
        detalhe: `${uso.disciplina} · remanejada de ${uso.de.data.split("-").reverse().slice(0, 2).join("/")}`,
        turma: uso.turma,
        eventualidadeId: uso.eventualidadeId,
      };
    case "uso_fixo":
      return { tipo: "fixo", texto: uso.atividade };
    case "indisponivel":
      return { tipo: "indisponivel", texto: "Indisponível", detalhe: uso.motivo };
    case "reserva":
      return { tipo: "reserva", texto: disponibilidade.ROTULO_DA_FINALIDADE[uso.finalidade], detalhe: uso.responsavel, reservaId: uso.reservaId };
  }
}

function daLiberacao(l: disponibilidade.LiberacaoNaAgenda): Omit<CelulaVisual, "maisUsos" | "ocupada"> {
  switch (l.tipo) {
    case "turma_fora":
      return { tipo: "fora", texto: "Turma fora", detalhe: l.turma.nome, turma: l.turma, eventualidadeId: l.eventualidadeId };
    case "aula_nao_ocorre":
      return { tipo: "excecao", texto: "Aula não ocorre", detalhe: `${l.turma.nome} · ${l.disciplina}`, turma: l.turma, eventualidadeId: l.eventualidadeId };
    case "troca_na_data":
      return {
        tipo: "excecao",
        texto: "Aula em outra sala",
        detalhe: `${l.turma.nome} · ${l.salaDestino ?? "outra sala"}`,
        turma: l.turma,
        eventualidadeId: l.eventualidadeId,
      };
    case "remanejamento":
      return { tipo: "excecao", texto: "Aula remanejada", detalhe: `${l.turma.nome} · ${l.disciplina}`, turma: l.turma, eventualidadeId: l.eventualidadeId };
    case "aula_vaga":
      return { tipo: "vaga", texto: "Aula vaga", detalhe: l.turma.nome, turma: l.turma };
    case "turma_fora_da_sala":
      return { tipo: "fora", texto: "Turma fora da sala", detalhe: l.turma.nome, turma: l.turma };
  }
}

/** A faixa como a tela a mostra. Dia sem aula só vale para a faixa sem uso: a reserva continua aparecendo. */
export function celulaVisual(celula: disponibilidade.CelulaDaAgenda, diaSemAula: string | null): CelulaVisual {
  const usos = [...celula.usos].sort((a, b) => PRIORIDADE.indexOf(a.tipo) - PRIORIDADE.indexOf(b.tipo));
  if (usos.length) {
    // A reserva fica à frente da aula na tela, mas a aula continua na faixa: o clique ainda pode registrar nela.
    const aula = usos.find((u) => u.tipo === "aula");
    const mostrado = doUso(usos[0]);
    return { ...mostrado, ...(aula && !mostrado.aula ? { aula: { aulaId: aula.aulaId, turma: aula.turma, disciplina: aula.disciplina } } : {}), maisUsos: usos.length - 1, ocupada: true };
  }
  if (diaSemAula) return { tipo: "sem-aula", texto: "Dia sem aula", detalhe: diaSemAula, maisUsos: 0, ocupada: false };
  if (celula.livrePor.length) return { ...daLiberacao(celula.livrePor[0]), maisUsos: 0, ocupada: false };
  return { tipo: "livre", texto: "Livre", maisUsos: 0, ocupada: false };
}
