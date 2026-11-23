import type { Resultado } from "@/lib/server/resultado";
import { casarTurmas, type TurmaParaCasar } from "@/lib/turmas/casar";

import {
  numeroPl,
  repetidaAntes,
  textoPl,
  type ConfigImportacao,
} from "../import/spreadsheet";

export type LinhaParaImportar = { turma: string; alunos: number };

export type ResumoDaImportacao = {
  gravadas: number;
  recusadas: { turma: string; motivo: string }[];
};

/** A que o servidor responde: o que a tela do botão recebe (a action, ou um dublê nos testes). */
export type GravarEstimativas = (linhas: LinhaParaImportar[]) => Promise<Resultado<ResumoDaImportacao>>;

export type LinhaEstimativa = {
  turmaTxt: string;
  turmaId: number | null;
  /** Por que a turma não casou; vazio quando casou. */
  motivoTurma: string;
  alunos: number | null;
  alunosTxt: string;
};

export function configEstimativas(
  turmas: TurmaParaCasar[],
  gravarNoServidor: GravarEstimativas,
): ConfigImportacao<LinhaEstimativa> {
  return {
    titulo: "Importar estimativas de alunos por planilha",
    arquivoModelo: "modelo_estimativas_de_alunos.csv",
    chave: "a turma",
    instrucoes: [
      "Uma linha por turma do semestre de trabalho, como no levantamento da C.R.A. A turma precisa existir: a planilha não cria turmas.",
    ],
    campos: [
      {
        chave: "turma",
        titulo: "Turma",
        obrigatorio: true,
        instrucao:
          "Nome da turma, como no horário oficial, com o turno se o código existir em mais de um (ex.: 211C Manhã). Não diferencia maiúsculas de minúsculas.",
        exemplo: "911C",
      },
      {
        chave: "alunos",
        titulo: "Estimativa de alunos",
        obrigatorio: true,
        instrucao: "Quantidade de alunos esperada no semestre.",
        exemplo: 40,
      },
    ],
    exemplo: [
      { turma: "911C", alunos: "40" },
      { turma: "912C", alunos: "36" },
      { turma: "211C", alunos: "32" },
    ],
    ler: (bruta) => {
      const turmaTxt = textoPl(bruta.turma);
      const [casada] = casarTurmas([{ turma: turmaTxt }], turmas);
      return {
        turmaTxt,
        turmaId: casada.turmaId ?? null,
        motivoTurma: casada.motivo ?? "",
        alunos: numeroPl(bruta.alunos),
        alunosTxt: textoPl(bruta.alunos),
      };
    },
    validar: (l, indice, todas) => {
      if (l.turmaId === null) return { problema: l.motivoTurma };
      if (l.alunos === null) return { problema: "Estimativa de alunos não informada" };
      if (!Number.isFinite(l.alunos) || l.alunos <= 0)
        return { problema: "A estimativa de alunos deve ser um número maior que zero." };
      // O serviço só aceita inteiro: a prévia diz já, e não a recusa depois de confirmar.
      if (!Number.isInteger(l.alunos)) return { problema: "A estimativa de alunos deve ser um número inteiro." };

      const repetida = repetidaAntes(todas, indice, (x) => String(x.turmaId ?? x.turmaTxt));
      if (repetida) return { problema: `Turma repetida na planilha (linha ${repetida})` };

      return { acao: "atualiza" };
    },
    colunas: ["Turma", "Estimativa de alunos"],
    celulas: (l) => [l.turmaTxt, l.alunosTxt],
    gravar: async (linhas) => {
      const resultado = await gravarNoServidor(
        linhas.filter((l) => l.alunos !== null).map((l) => ({ turma: l.turmaTxt, alunos: l.alunos! })),
      );
      if (!resultado.ok) return { erro: resultado.motivo };
      const { gravadas, recusadas } = resultado.dados;
      return {
        mensagem: `${gravadas} ${gravadas === 1 ? "gravada" : "gravadas"}.`,
        recusadas: recusadas.map((r) => ({ linha: r.turma, motivo: r.motivo })),
      };
    },
  };
}
