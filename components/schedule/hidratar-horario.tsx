"use client";

import { useEffect, useRef } from "react";

import { restaurarHorarioDoBanco, type AulaDoHorario } from "@/components/classes/store";
import { restaurarCursosDoBanco } from "@/components/registry/registry-store";
import { registrarImportacaoDoBanco } from "./schedule-store";

type AulaLida = {
  turma: string;
  turno: "Manhã" | "Tarde" | "Noite";
  cursoSigla: string;
  cursoNome: string;
  nivel: string;
  dia: string;
  ordem: number;
  disciplina: string;
  docente: string | null;
  laboratorio: string | null;
};

type Resposta = {
  versao: number | null;
  importadaPor?: string;
  arquivo: string | null;
  importadoEm: string | null;
  turmas: { codigo: string; turno: string; cursoSigla: string; cursoNome: string; nivel: string }[];
  aulas: AulaLida[];
};

/**
 * Traz para a tela o horário que está no banco. Sem isto, a importação é gravada e some: os stores são
 * memória do navegador e recarregar a página voltava ao fixture. Roda uma vez por carregamento.
 */
export function HidratarHorario() {
  const jaFoi = useRef(false);

  useEffect(() => {
    if (jaFoi.current) return;
    jaFoi.current = true;
    void (async () => {
      try {
        const resposta = await fetch("/api/horario-oficial/versao");
        if (!resposta.ok) return;
        const dados = (await resposta.json()) as Resposta;
        if (!dados.versao || !dados.aulas.length) return;

        restaurarCursosDoBanco(
          dados.turmas.map((t) => ({
            sigla: t.cursoSigla,
            nome: t.cursoNome,
            nivel: t.nivel as "Técnico integrado",
            bloco: null,
            inativo: false,
          })),
        );
        restaurarHorarioDoBanco(
          dados.aulas.map((a) => ({
            curso: a.cursoNome,
            codigo: a.turma,
            turno: a.turno,
            dia: a.dia as AulaDoHorario["dia"],
            faixa: a.ordem,
            disciplina: a.disciplina,
            docente: a.docente ?? "",
            local: a.laboratorio ?? "",
          })),
        );
        if (dados.arquivo) {
          registrarImportacaoDoBanco({
            arquivo: dados.arquivo,
            paginas: null,
            em: dados.importadoEm ? new Date(dados.importadoEm).toLocaleDateString("pt-BR") : "—",
            por: dados.importadaPor ?? "banco",
            versao: dados.versao,
          });
        }
      } catch {
        // Sem banco, sem hidratação: a tela continua com o que já tinha.
      }
    })();
  }, []);

  return null;
}
