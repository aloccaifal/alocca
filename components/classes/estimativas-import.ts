import {
  normalizarTitulo,
  numeroPl,
  repetidaAntes,
  textoPl,
  type ConfigImportacao,
} from "../import/spreadsheet";
import type { Turma } from "./classes-data";
import { definirEstimativa } from "./store";

export type LinhaEstimativa = {
  turmaTxt: string;
  turma: Turma | null;
  alunos: number | null;
  alunosTxt: string;
};

export function configEstimativas(turmas: Turma[]): ConfigImportacao<LinhaEstimativa> {
  const porCodigo = new Map(
    turmas.map((t) => [normalizarTitulo(t.codigo), t]),
  );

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
        instrucao: "Nome da turma, como no horário oficial. Não diferencia maiúsculas de minúsculas.",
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
      return {
        turmaTxt,
        turma: porCodigo.get(normalizarTitulo(turmaTxt)) ?? null,
        alunos: numeroPl(bruta.alunos),
        alunosTxt: textoPl(bruta.alunos),
      };
    },
    validar: (l, indice, todas) => {
      if (!l.turma) return { problema: "Turma não encontrada no semestre" };
      if (l.alunos === null) return { problema: "Estimativa de alunos não informada" };
      if (!Number.isFinite(l.alunos) || l.alunos <= 0)
        return { problema: "A estimativa de alunos deve ser um número maior que zero." };

      const repetida = repetidaAntes(todas, indice, (x) => x.turma?.id ?? x.turmaTxt);
      if (repetida) return { problema: `Turma repetida na planilha (linha ${repetida})` };

      return {
        acao: "atualiza",
        nota:
          l.turma.alunos === l.alunos
            ? "Sem mudança"
            : l.turma.alunos
              ? `Hoje: ${l.turma.alunos}`
              : "sem estimativa hoje",
      };
    },
    colunas: ["Turma", "Estimativa de alunos"],
    celulas: (l) => [l.turmaTxt, l.alunosTxt],
    gravar: (linhas) => {
      for (const l of linhas) if (l.turma && l.alunos) definirEstimativa(l.turma.id, l.alunos);
    },
  };
}
