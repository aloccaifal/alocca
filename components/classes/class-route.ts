"use client";

import { useSyncExternalStore } from "react";
import { notFound } from "next/navigation";

import { turmas as fixture, type Turma } from "./classes-data";
import { useHorarioCarregado, useTurmas } from "./store";

const semInscricao = () => () => {};

function decodificar(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function useTurmaDaRota(slug: string): Turma | null {
  const todas = useTurmas();
  const carregado = useHorarioCarregado();
  const montado = useSyncExternalStore(
    semInscricao,
    () => true,
    () => false,
  );
  const id = decodificar(slug);
  const turma =
    todas.find((t) => t.id === id) ?? fixture.find((t) => t.id === id) ?? null;

  // As turmas do PDF só chegam depois que o horário do banco é lido: antes disso, faltar não é 404.
  if (!turma && montado && carregado) notFound();
  return turma;
}
