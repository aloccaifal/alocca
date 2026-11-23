"use client";

import { useSyncExternalStore } from "react";
import { notFound } from "next/navigation";

import { turmas as fixture, type Turma } from "./classes-data";
import { useTurmas } from "./store";

const semInscricao = () => () => {};

export function useTurmaDaRota(slug: string): Turma | null {
  const todas = useTurmas();
  const montado = useSyncExternalStore(
    semInscricao,
    () => true,
    () => false,
  );
  const turma =
    todas.find((t) => t.id === slug) ?? fixture.find((t) => t.id === slug) ?? null;

  if (!turma && montado) notFound();
  return turma;
}
