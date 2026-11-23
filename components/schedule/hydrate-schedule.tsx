"use client";

import { useEffect, useRef } from "react";

import { marcarHorarioCarregado, restaurarHorarioDoBanco, type AulaDoHorario } from "@/components/classes/store";
import { restaurarCursosDoBanco } from "@/components/registry/registry-store";
import { recordDatabaseHistory } from "./schedule-store";

type ReadLesson = {
  schoolClass: string;
  turno: "Manhã" | "Tarde" | "Noite";
  courseAcronym: string;
  courseName: string;
  nivel: string;
  dia: string;
  order: number;
  disciplina: string;
  docente: string | null;
  lab: string | null;
};

type ApiResponse = {
  versao: number | null;
  importadaPor?: string;
  versions?: { versionNumber: number; arquivo: string; em: string; por: string }[];
  arquivo: string | null;
  importedAt: string | null;
  classes: { codigo: string; turno: string; courseAcronym: string; courseName: string; nivel: string }[];
  lessons: ReadLesson[];
};

/**
 * Traz para os stores o horário que está no banco e devolve se trouxe algo. Os stores são memória do
 * navegador: sem isto, recarregar a página voltava ao fixture. A tela de importação chama de novo
 * depois de gravar, para mostrar o que o banco guardou e não uma cópia calculada à parte.
 */
export async function hydrateFromDatabase({ history = true }: { history?: boolean } = {}): Promise<"ok" | "vazio" | "falha"> {
  try {
    const response = await fetch("/api/horario-oficial/versao");
    if (!response.ok) return "falha";
    const data = (await response.json()) as ApiResponse;
    // Sem aula no banco não há o que trazer. Aula feita à mão sem versão importada também conta.
    if (!data.lessons.length) return "vazio";

    restaurarCursosDoBanco(
      data.classes.map((t) => ({
        sigla: t.courseAcronym,
        nome: t.courseName,
        nivel: t.nivel as "Técnico integrado",
        bloco: null,
        inativo: false,
      })),
    );
    restaurarHorarioDoBanco(
      data.lessons.map((a) => ({
        curso: a.courseName,
        codigo: a.schoolClass,
        turno: a.turno,
        dia: a.dia as AulaDoHorario["dia"],
        faixa: a.order,
        disciplina: a.disciplina,
        docente: a.docente ?? "",
        local: a.lab ?? "",
      })),
    );
    // Quem acabou de importar registra a versão com as mudanças dela; trocar o histórico pelo do banco
    // aqui apagaria essas mudanças e duplicaria a versão.
    if (history) recordDatabaseHistory(
      (data.versions ?? []).map((v) => ({
        versionNumber: v.versionNumber,
        arquivo: v.arquivo,
        em: new Date(v.em).toLocaleDateString("pt-BR"),
        por: v.por,
      })),
    );
    return "ok";
  } catch {
    // Sem banco, sem hidratação: a tela continua com o que já tinha.
    return "falha";
  }
}

/** Roda a hidratação uma vez por carregamento. */
export function HydrateSchedule() {
  const alreadyDone = useRef(false);

  useEffect(() => {
    if (alreadyDone.current) return;
    alreadyDone.current = true;
    void hydrateFromDatabase().finally(marcarHorarioCarregado);
  }, []);

  return null;
}
