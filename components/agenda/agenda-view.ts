/**
 * O que cada faixa da agenda mostra, a partir do que o serviço devolveu: a cor, o texto e o que o
 * clique pode fazer. As regras (quem está na sala, por que está livre) são do serviço; aqui só se escolhe
 * o que aparece.
 */
import { disponibilidade } from "@aloca/contracts";

/**
 * O tipo da faixa na tela (RF068): a aula da turma, a turma em laboratório, a disciplina fora da sala
 * (Educação Física ou Arte), a turma fora por outro motivo, a aula vaga, o uso fixo e a reserva, além das
 * eventualidades da data.
 */
export type TipoDaCelula =
  | "aula"
  | "reserva"
  | "fixo"
  | "excecao"
  | "laboratorio"
  | "fora-da-sala"
  | "fora"
  | "vaga"
  | "livre"
  | "indisponivel"
  | "sem-aula";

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

/**
 * A turma da sala de referência que não está na sala (RN32), pelo motivo do serviço: em laboratório, numa
 * disciplina fora da sala (Educação Física ou Arte, pelo nome da disciplina), em outra sala ou sem sala.
 */
function daTurmaForaDaSala(l: Extract<disponibilidade.LiberacaoNaAgenda, { tipo: "turma_fora_da_sala" }>): Omit<CelulaVisual, "maisUsos" | "ocupada"> {
  const { rotulo, detalhe } = disponibilidade.marcaDaFaixaLivre(l);
  const tipo: TipoDaCelula = l.motivo === "laboratorio" ? "laboratorio" : l.motivo === "disciplina_fora_da_sala" ? "fora-da-sala" : "fora";
  return { tipo, texto: rotulo, detalhe, turma: l.turma };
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
      return daTurmaForaDaSala(l);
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

// ---------------------------------------------------------------------------
// Cores (RF068): a aula tem a cor do turno; os outros usos, a cor do seu tipo, como no protótipo.
// ---------------------------------------------------------------------------

/** A tinta da aula em cada turno, a mesma da grade da turma. */
const TINTA_DO_TURNO: Readonly<Record<string, string>> = {
  manha: "bg-grade-manha text-foreground",
  tarde: "bg-grade-tarde text-foreground",
  noite: "bg-grade-noite text-foreground",
};

const TOM_DO_TIPO: Readonly<Record<Exclude<TipoDaCelula, "aula">, string>> = {
  reserva: "bg-info-bg text-info",
  fixo: "bg-grade-fixo text-secondary-foreground",
  excecao: "bg-warning-bg text-warning",
  laboratorio: "bg-grade-fora text-info-foreground",
  // Fora da sala também, mas numa disciplina, e não em laboratório: a borda tracejada separa as duas.
  "fora-da-sala": "border border-dashed border-info-border bg-grade-fora/50 text-info-foreground",
  fora: "border border-dashed border-warning-border bg-card text-warning",
  vaga: "bg-grade-vaga text-warning-foreground",
  livre: "bg-card text-muted-foreground",
  indisponivel: "bg-destructive-bg text-destructive",
  "sem-aula": "bg-secondary/50 text-muted-foreground",
};

/** "Manhã" → "manha": o turno pelo nome, sem acento nem maiúscula. */
const chaveDoTurno = (turno: string) =>
  turno
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/** As classes da faixa: a aula na cor do turno (uma cor por turno), o resto na cor do tipo de uso. */
export function corDaCelula(tipo: TipoDaCelula, turno?: string): string {
  if (tipo !== "aula") return TOM_DO_TIPO[tipo];
  return (turno && TINTA_DO_TURNO[chaveDoTurno(turno)]) || "bg-primary/12 text-foreground";
}

/** A legenda da agenda: cada item com as amostras de cor. A aula mostra as três cores de turno. */
export const LEGENDA_DA_AGENDA: readonly { rotulo: string; cores: string[] }[] = [
  { rotulo: "Aula (cor do turno)", cores: [TINTA_DO_TURNO.manha, TINTA_DO_TURNO.tarde, TINTA_DO_TURNO.noite] },
  { rotulo: "Turma em laboratório", cores: [TOM_DO_TIPO.laboratorio] },
  { rotulo: "Educação Física ou Arte", cores: [TOM_DO_TIPO["fora-da-sala"]] },
  { rotulo: "Aula vaga", cores: [TOM_DO_TIPO.vaga] },
  { rotulo: "Uso fixo", cores: [TOM_DO_TIPO.fixo] },
  { rotulo: "Reserva", cores: [TOM_DO_TIPO.reserva] },
  { rotulo: "Exceção", cores: [TOM_DO_TIPO.excecao] },
  { rotulo: "Turma fora", cores: [TOM_DO_TIPO.fora] },
  { rotulo: "Faixa livre", cores: [TOM_DO_TIPO.livre] },
];
