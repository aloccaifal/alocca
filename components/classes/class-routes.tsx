"use client";

import { AllocationPanel } from "@/components/allocation/panel";

import { ClassDetail } from "./class-detail";
import { useTurmaDaRota } from "./class-route";

export function ClassDetailRota({ slug }: { slug: string }) {
  const turma = useTurmaDaRota(slug);
  return turma ? <ClassDetail turma={turma} /> : null;
}

export function AlocacaoTurmaRota({ slug }: { slug: string }) {
  const turma = useTurmaDaRota(slug);
  return turma ? <AllocationPanel turma={turma} /> : null;
}
