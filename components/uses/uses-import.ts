import { cursosAtuais, salasAtuais } from "../registry/registry-store"
import type { Turma, Turno } from "../classes/classes-data"
import {
  normalizarTitulo,
  repetidaAntes,
  textoPl,
  turnoPl,
  type ConfigImportacao,
} from "../import/spreadsheet"
import {
  destinacaoDaSala,
  importarUsos,
  usoFixoDaSala,
  type LinhaUsoImportada,
} from "./uses-store"

export type LinhaUso = {
  tipo: "uso" | "destinacao" | null;
  tipoTxt: string;
  sala: string;
  turno: Turno | null;
  turnoTxt: string;
  atividade: string;
  curso: string;
  cursoTxt: string;
}

const TIPO_POR_TEXTO: Record<string, "uso" | "destinacao"> = {
  "uso fixo": "uso",
  "uso nao letivo": "uso",
  destinacao: "destinacao",
}

function cursoCadastrado(texto: string): string {
  const alvo = normalizarTitulo(texto);
  if (!alvo) return "";
  const achado = cursosAtuais().find(
    (c) => normalizarTitulo(c.nome) === alvo || normalizarTitulo(c.sigla) === alvo,
  );
  return achado?.nome ?? "";
}

const rotuloTipo = (l: LinhaUso) =>
  l.tipo === "uso" ? "Uso fixo" : l.tipo === "destinacao" ? "Destinação" : l.tipoTxt;

const detalhe = (l: LinhaUso) =>
  l.tipo === "destinacao" ? l.curso || l.cursoTxt : l.atividade;

export function configUsos(turmas: Turma[]): ConfigImportacao<LinhaUso> {
  return {
    titulo: "Importar usos fixos e destinações por planilha",
    arquivoModelo: "modelo_usos_fixos_e_destinacoes.csv",
    chave: "a sala e o turno",
    instrucoes: [
      "Uma linha por sala e turno. Uso fixo e destinação ocupam o mesmo turno da sala, então a linha substitui o que estiver lá.",
      "Uso fixo é a atividade não letiva que toma o turno inteiro. Destinação guarda a sala para um curso, sem turma definida.",
    ],
    campos: [
      { chave: "tipo", titulo: "Tipo", obrigatorio: true, instrucao: "Uso fixo ou Destinação.", exemplo: "Uso fixo" },
      { chave: "sala", titulo: "Sala", obrigatorio: true, instrucao: "O código da sala.", exemplo: "BPRI-1-21" },
      { chave: "turno", titulo: "Turno", obrigatorio: true, instrucao: "Manhã, Tarde ou Noite.", exemplo: "Manhã" },
      { chave: "atividade", titulo: "Atividade", instrucao: "Obrigatório quando o tipo é Uso fixo.", exemplo: "Sala de projetos e monitoria" },
      { chave: "curso", titulo: "Curso", instrucao: "Obrigatório quando o tipo é Destinação: a sigla ou o nome do curso.", exemplo: "" },
    ],
    exemplo: [
      { tipo: "Uso fixo", sala: "BPRI-1-21", turno: "Manhã", atividade: "Sala de projetos e monitoria", curso: "" },
      { tipo: "Uso fixo", sala: "BPRI-T-05", turno: "Noite", atividade: "Ensaios do coral do campus", curso: "" },
      { tipo: "Destinação", sala: "BINF-1-05", turno: "Noite", atividade: "", curso: "DS" },
    ],
    ler: (bruta) => {
      const tipoTxt = textoPl(bruta.tipo);
      const turnoTxt = textoPl(bruta.turno);
      const cursoTxt = textoPl(bruta.curso);
      return {
        tipo: TIPO_POR_TEXTO[normalizarTitulo(tipoTxt)] ?? null,
        tipoTxt,
        sala: textoPl(bruta.sala).toUpperCase(),
        turno: (turnoPl(turnoTxt) as Turno | null) ?? null,
        turnoTxt,
        atividade: textoPl(bruta.atividade),
        curso: cursoCadastrado(cursoTxt),
        cursoTxt,
      };
    },
    validar: (l, indice, todas) => {
      if (!l.tipo)
        return { problema: `Tipo inválido: ${l.tipoTxt || "vazio"} (use Uso fixo ou Destinação)` };

      const sala = salasAtuais().find((s) => s.codigo === l.sala);
      if (!sala) return { problema: `Sala ${l.sala || "vazia"} não cadastrada` };
      if (sala.situacao === "Desativada") return { problema: `Sala ${l.sala} desativada (RN11)` };

      if (!l.turno)
        return { problema: `Turno inválido: ${l.turnoTxt || "vazio"} (use Manhã, Tarde ou Noite)` };
      if (l.tipo === "uso" && !l.atividade) return { problema: "Informe a atividade do uso fixo" };
      if (l.tipo === "destinacao" && !l.curso)
        return { problema: `Curso ${l.cursoTxt || "vazio"} não cadastrado` };

      const dona = turmas.find((t) => t.sala === l.sala && t.turno === l.turno);
      if (dona) return { problema: `A sala é de referência da ${dona.codigo} nesse turno` };

      const repetida = repetidaAntes(todas, indice, (x) => `${x.sala}|${x.turno}`);
      if (repetida) return { problema: `Sala e turno repetidos na planilha (linha ${repetida})` };

      const uso = usoFixoDaSala(l.sala, l.turno);
      const destinacao = destinacaoDaSala(l.sala, l.turno);
      const nota: string[] = [];
      if (l.tipo === "uso") {
        if (uso) nota.push(uso.atividade === l.atividade ? "Sem mudança" : `hoje: ${uso.atividade}`);
        else if (destinacao) nota.push(`substitui a destinação ${destinacao.curso}`);
      } else {
        if (destinacao)
          nota.push(destinacao.curso === l.curso ? "Sem mudança" : `hoje: ${destinacao.curso}`);
        else if (uso) nota.push(`substitui o uso fixo ${uso.atividade}`);
      }
      return { acao: uso || destinacao ? "atualiza" : "inclui", nota: nota.join("; ") };
    },
    colunas: ["Tipo", "Sala", "Turno", "Atividade ou curso"],
    celulas: (l) => [rotuloTipo(l), l.sala, l.turno ?? l.turnoTxt, detalhe(l)],
    gravar: (linhas) => {
      const prontas: LinhaUsoImportada[] = linhas
        .filter((l) => l.tipo && l.turno)
        .map((l) => ({
          tipo: l.tipo!,
          sala: l.sala,
          turno: l.turno!,
          atividade: l.atividade,
          curso: l.curso,
        }));
      importarUsos(prontas);
    },
  };
}
