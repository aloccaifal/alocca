"use client";

import { AllocationPanel } from "@/components/allocation/panel";

import { useTurmaDaRota } from "./class-route";

export function AlocacaoTurmaRota({ slug }: { slug: string }) {
  const turma = useTurmaDaRota(slug);
  return turma ? <AllocationPanel turma={turma} /> : null;
}
