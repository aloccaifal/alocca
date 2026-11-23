"use client";

import { useEffect, useRef } from "react";

import { restaurarHorarioDoBanco, type AulaDoHorario } from "@/components/classes/store";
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
 * Traz para a tela o horário que está no banco. Sem isto, a importação é gravada e some: os stores são
 * memória do navegador e recarregar a página voltava ao fixture. Roda uma vez por carregamento.
 */
export function HydrateSchedule() {
  const alreadyDone = useRef(false);

  useEffect(() => {
    if (alreadyDone.current) return;
    alreadyDone.current = true;
    void (async () => {
      try {
        const response = await fetch("/api/horario-oficial/versao");
        if (!response.ok) return;
        const data = (await response.json()) as ApiResponse;
        if (!data.versao || !data.lessons.length) return;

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
        recordDatabaseHistory(
          (data.versions ?? []).map((v) => ({
            versionNumber: v.versionNumber,
            arquivo: v.arquivo,
            em: new Date(v.em).toLocaleDateString("pt-BR"),
            por: v.por,
          })),
        );
      } catch {
        // Sem banco, sem hidratação: a tela continua com o que já tinha.
      }
    })();
  }, []);

  return null;
}
