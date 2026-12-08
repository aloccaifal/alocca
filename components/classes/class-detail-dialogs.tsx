"use client";

import type { alocacao, cadastros } from "@aloca/contracts";

import type { AcoesDaTurma } from "./acoes";
import {
  ClassDataDialog,
  ClassHistoryDialog,
  type CursoParaEscolha,
  DeleteClassDialog,
} from "./class-admin-dialogs";
import {
  EstimateDialog,
  RoomAdjustDialog,
  SubjectDialog,
  type SalaParaEscolha,
} from "./class-data-dialogs";
import type { AulaGrade } from "./detail-logic";
import { LessonDialog } from "./lesson-dialog";

/** O diálogo aberto na página da turma. */
export type DialogoDaTurma =
  | { tipo: "estimativa" }
  | { tipo: "aula"; aula: AulaGrade | null }
  | { tipo: "sala"; disciplinaTurmaId: number }
  | { tipo: "disciplina"; disciplinaTurmaId: number }
  | { tipo: "dados" }
  | { tipo: "excluir" }
  | { tipo: "historico" };

/**
 * Liga o diálogo aberto à ação da página que ele grava. Fecha com a mensagem para a
 * página quando a gravação deixou algo a avisar (aula sem sala).
 */
export function DialogosDaTurma({
  dialogo,
  turma,
  turnos,
  salas,
  cursos,
  acoes,
  onFechar,
}: {
  dialogo: DialogoDaTurma | null;
  turma: alocacao.TurmaDetalhada;
  turnos: cadastros.TurnoComFaixas[];
  salas: SalaParaEscolha[];
  cursos: CursoParaEscolha[];
  acoes: AcoesDaTurma;
  onFechar: (aviso?: string) => void;
}) {
  if (!dialogo) return null;

  switch (dialogo.tipo) {
    case "dados":
      return <ClassDataDialog turma={turma} cursos={cursos} alterar={acoes.alterarTurma} onFechar={() => onFechar()} />;
    case "excluir":
      return <DeleteClassDialog turma={turma} excluir={acoes.excluirTurma} onFechar={() => onFechar()} />;
    case "historico":
      return (
        <ClassHistoryDialog
          turma={turma}
          cursos={cursos}
          salas={salas}
          ler={acoes.historicoDaTurma}
          onFechar={() => onFechar()}
        />
      );
    case "estimativa":
      return (
        <EstimateDialog
          turma={turma}
          registrar={acoes.registrarEstimativa}
          onFechar={() => onFechar()}
        />
      );
    case "aula":
      return (
        <LessonDialog
          turma={turma}
          turnos={turnos}
          aula={dialogo.aula}
          salas={salas}
          salvar={acoes.salvarAula}
          excluir={acoes.excluirAula}
          onFechar={onFechar}
        />
      );
    case "sala":
    case "disciplina": {
      const disciplina = turma.disciplinas.find((d) => d.id === dialogo.disciplinaTurmaId);
      // A disciplina saiu da turma (a página releu): não há o que abrir.
      if (!disciplina) return null;
      return dialogo.tipo === "sala" ? (
        <RoomAdjustDialog
          turma={turma}
          disciplina={disciplina}
          salas={salas}
          ajustar={acoes.ajustarSalaDaDisciplina}
          previaDoAjuste={acoes.previaDoAjuste}
          salasParaAjuste={acoes.salasParaAjuste}
          onFechar={onFechar}
        />
      ) : (
        <SubjectDialog
          turma={turma}
          disciplina={disciplina}
          alterar={acoes.alterarDisciplina}
          excluir={acoes.excluirDisciplina}
          onFechar={() => onFechar()}
        />
      );
    }
  }
}
