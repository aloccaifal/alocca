"use client";

import { Fragment } from "react";
import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  MoreHorizontal,
  Pencil,
  Plus,
  Shuffle,
} from "lucide-react";
import { cn } from "cn";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { InfoNote } from "@/components/salas/info-note";
import { StatusChip } from "@/components/salas/status-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  aulasSemSalaDaTurma,
  dadosDaTurma,
  disciplinasDaTurma,
  gradeDaTurma,
  type AulaGrade,
} from "./detail-logic";
import { LessonDialog } from "./lesson-dialog";
import {
  EstimateDialog,
  RoomAdjustDialog,
  SubjectDialog,
} from "./class-data-dialogs";
import {
  dias,
  explicacaoDetalheTurma,
  explicacaoEstimativa,
  horariosPorTurno,
  motivosAcao,
} from "./detail-data";
import { limparAviso, useAviso, useTurmas } from "./store";
import { useSalasDadas } from "../fits/fits-store";
import {
  explicacaoQuantidade,
  rotuloSituacao,
  tomSituacao,
  type Turma,
  type Turno,
} from "./classes-data";

/**
 * Detalhe da turma (Figma 111:2): dados da sala de referência, grade da semana,
 * aulas sem sala e disciplinas com sala. A grade se escreve nesta tela — cada
 * faixa é um botão que abre o diálogo da aula. O que ainda não tem rota atrás de
 * si está presente, focável e explicado.
 */

/*
 * Tinta da célula. O turno é a tinta da aula na sala de referência — é o que faz
 * a grade se ler de longe: verde pálido de manhã, laranja de tarde, lilás de
 * noite. Laboratório/fora da sala é azul; aula vaga é o âmbar forte, porque é
 * buraco que precisa ser preenchido.
 */
const tintaReferencia: Record<Turno, string> = {
  "Manhã": "bg-grade-manha",
  Tarde: "bg-grade-tarde",
  Noite: "bg-grade-noite",
};

/** "Incluir aula" sem faixa: o diálogo abre vazio, a pessoa escolhe o horário. */
const NOVA = "nova" as const;

const tomDaCelula: Record<Exclude<AulaGrade["tipo"], "referencia">, string> = {
  laboratorio: "bg-grade-fora text-info-foreground",
  fora: "bg-grade-fora text-info-foreground",
  vaga: "bg-grade-vaga text-warning-foreground",
};

function UnavailableAction({
  rotulo,
  motivo,
  icone: Icone,
  variante = "outline",
  tamanho = "default",
  compacta = false,
}: {
  rotulo: string;
  motivo: string;
  icone?: typeof ArrowLeft;
  variante?: "default" | "outline" | "ghost";
  tamanho?: "default" | "sm";
  compacta?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          aria-disabled
          variant={variante}
          size={tamanho}
          className={cn(
            "aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-primary",
            compacta &&
              "h-auto bg-transparent p-0 text-[11px] font-normal text-warning-foreground underline-offset-2 hover:bg-transparent hover:underline hover:text-warning-foreground",
          )}
        >
          {Icone ? <Icone className="size-4" /> : null}
          {rotulo}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-64 text-[13px]">
        {motivo}
      </TooltipContent>
    </Tooltip>
  );
}

function DetailField({
  rotulo,
  explicacao,
  children,
}: {
  rotulo: string;
  explicacao?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        {rotulo}
        {explicacao ? <InfoNote assunto={rotulo} texto={explicacao} /> : null}
      </div>
      <div className="mt-1 text-[15px] font-semibold text-foreground">
        {children}
      </div>
    </div>
  );
}

function LessonCell({
  aula,
  turno,
  onAbrir,
}: {
  aula: AulaGrade;
  turno: Turno;
  onAbrir: (aula: AulaGrade) => void;
}) {
  const cor =
    aula.tipo === "referencia"
      ? tintaReferencia[turno]
      : tomDaCelula[aula.tipo];

  /*
    A faixa é o botão: clicar nela é a mesma coisa que pedir para mexer naquela
    aula. O motivo escrito no title é o que o protótipo diz em cada caso.
  */
  return (
    <button
      type="button"
      data-aula={`${aula.dia}-${aula.periodo}`}
      onClick={() => onAbrir(aula)}
      title={
        aula.tipo === "vaga"
          ? "Incluir aula nesta faixa de horário"
          : `${aula.dia}, ${aula.periodo}ª aula (${aula.horario}) — alterar ou excluir a aula`
      }
      className={cn(
        "flex min-h-[46px] flex-col items-center justify-center gap-px rounded-[7px] px-1.5 py-3 text-center text-[12.5px] leading-[1.3] font-semibold text-foreground",
        "outline-offset-[-2px] hover:outline-2 hover:outline-ring focus-visible:outline-2 focus-visible:outline-ring",
        cor,
      )}
    >
      <span>{aula.disciplina}</span>
      <span className="text-[11px] font-medium opacity-70">
        {aula.tipo === "vaga"
          ? "incluir aula"
          : (aula.sala ?? (aula.tipo === "fora" ? "fora da sala" : "sem sala"))}
      </span>
    </button>
  );
}

export function ClassDetail({ turma: turmaDoFixture }: { turma: Turma }) {
  /*
    A sala de referência muda nesta sessão quando alguém aloca a turma; o fixture
    é só o ponto de partida. Ler a loja é o que faz a tela mostrar a sala que a
    pessoa acabou de escolher.
  */
  const todas = useTurmas();
  const turma = todas.find((t) => t.id === turmaDoFixture.id) ?? turmaDoFixture;
  const aviso = useAviso();
  const dados = dadosDaTurma(turma);
  const grade = gradeDaTurma(turma);
  const disciplinas = disciplinasDaTurma(turma);
  const semSala = aulasSemSalaDaTurma(turma);
  /* Sala que a sessão já deu a uma aula sem sala, dada em Encaixes. */
  const salasDadas = useSalasDadas();
  const horarios = horariosPorTurno[turma.turno];

  /*
    A faixa cuja aula está em edição, ou a sentinela NOVA para "Incluir aula" sem
    faixa. Montar o diálogo só quando há abertura é o que faz ele abrir sempre
    com a faixa clicada, nunca com a aula anterior na memória.
  */
  const [aberta, setAberta] = useState<AulaGrade | typeof NOVA | null>(null);
  const aulaAberta = aberta === NOVA ? null : aberta;

  /*
    O que a pessoa escolheu ajustar nos dados da turma: quantos alunos, a sala de
    uma disciplina, ou a própria disciplina. Um aberto por vez — cada diálogo
    escreve num dado diferente.
  */
  const [estimativaAberta, setEstimativaAberta] = useState(false);
  const [ajusteDe, setAjusteDe] = useState<string | null>(null);
  const [disciplinaEmEdicao, setDisciplinaEmEdicao] = useState<string | null>(null);

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6">
        {aviso ? (
          /*
            O que a última ação fez, escrito uma vez na tela que recebe a pessoa.
            Some ao fechar — não é estado permanente da turma.
          */
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm text-info"
          >
            <span>{aviso}</span>
            <button
              type="button"
              onClick={limparAviso}
              className="font-medium underline-offset-2 hover:underline"
            >
              Entendi
            </button>
          </div>
        ) : null}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-tight font-semibold">
              {turma.codigo}
              {" · "}
              <span className="font-normal text-muted-foreground">{turma.curso}</span>
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted-foreground">
              {[turma.turno, turma.nivel, "ano letivo 2026.1/2026.2"]
                .filter(Boolean)
                .join(" · ")}
              <InfoNote
                assunto="sala de referência desta turma"
                texto={explicacaoDetalheTurma}
              />
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/alocacao/turmas"
              className={buttonVariants({ variant: "outline" })}
            >
              <ArrowLeft className="size-4" />
              Voltar
            </Link>
            <UnavailableAction
              rotulo="Histórico"
              motivo={motivosAcao.historico}
            />
            <UnavailableAction
              rotulo="Alterar dados"
              motivo={motivosAcao.alterarDados}
              icone={Pencil}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Mais ações">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {/*
                  Item desativado com o motivo escrito: dentro de menu, tooltip
                  não abre no teclado, então o motivo fica visível na própria
                  lista.
                */}
                <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                  <span>Excluir turma</span>
                  <span className="text-xs text-muted-foreground">
                    {motivosAcao.excluir}
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {/*
              Sala tem destino: a troca acontece na tela de alocação, que mostra as
              salas que servem e por que servem.
            */}
            <Link
              href={`/alocacao/turmas/${turma.id}/alocar`}
              className={buttonVariants({ variant: "default" })}
            >
              <Shuffle className="size-4" />
              {turma.sala ? "Trocar sala" : "Alocar sala"}
            </Link>
          </div>
        </div>

        <SectionCard>
          <SectionTitle
            titulo="Dados da turma"
            extra={<StatusChip tom={tomSituacao[dados.situacao]}>{rotuloSituacao[dados.situacao]}</StatusChip>}
          />
          <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <DetailField rotulo="Sala de referência" explicacao={explicacaoDetalheTurma}>
              {dados.sala ? (
                <>
                  <span className="font-mono">{dados.sala}</span>
                  <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">
                    {dados.cadeiras ?? "—"} cadeiras
                  </span>
                </>
              ) : (
                <span className="font-normal text-muted-foreground">sem sala</span>
              )}
            </DetailField>

            <DetailField rotulo="Estimativa de alunos" explicacao={explicacaoEstimativa}>
              {dados.estimativa !== null ? (
                <>
                  {dados.estimativa} alunos
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {dados.estimativaAlteradaEm
                      ? `alterada em ${dados.estimativaAlteradaEm}`
                      : "estimativa"}
                  </span>
                </>
              ) : (
                <span className="font-normal text-muted-foreground">
                  sem estimativa
                </span>
              )}
              <div className="mt-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEstimativaAberta(true)}
                >
                  Editar
                </Button>
              </div>
            </DetailField>

            <DetailField rotulo="Turma de origem">
              {dados.turmaOrigem ??
                (turma.ingresso
                  ? "turma nova neste semestre"
                  : "continua de semestre anterior")}
            </DetailField>

            <DetailField
              rotulo="Quantidade de alunos considerada"
              explicacao={explicacaoQuantidade}
            >
              {dados.quantidade !== null ? (
                `${dados.quantidade} alunos`
              ) : (
                <span className="font-normal text-muted-foreground">
                  ainda não definida
                </span>
              )}
            </DetailField>

            <DetailField rotulo="Bloco de referência do curso">{dados.bloco}</DetailField>
            <DetailField rotulo="Aulas na semana">{dados.aulasNaSemana}</DetailField>
            <DetailField rotulo="Origem">{dados.origem}</DetailField>
          </div>
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Grade da semana"
            descricao="Sala de cada aula, conforme o horário oficial e a alocação."
            extra={
              <div className="flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground">
                <span className="flex items-center gap-2">
                  <span
                    className={cn("size-3 rounded-sm", tintaReferencia[turma.turno])}
                  />
                  Na sala de referência
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded-sm bg-grade-fora" />
                  Laboratório ou fora da sala
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded-sm bg-grade-vaga" />
                  Aula vaga
                </span>
              </div>
            }
            acao={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAberta(NOVA)}
              >
                <Plus className="size-4" />
                Incluir aula
              </Button>
            }
          />
          <div className="overflow-x-auto p-5">
            <div className="grid min-w-[760px] grid-cols-[96px_repeat(5,minmax(0,1fr))] gap-[3px]">
              <div />
              {dias.map((dia) => (
                <div
                  key={dia}
                  className="px-1.5 py-1.5 text-center text-[12.5px] font-medium text-foreground"
                >
                  {dia}
                </div>
              ))}

              {horarios.map((horario, indiceAula) => (
                <Fragment key={horario.periodo}>
                  <div className="flex items-center justify-end gap-1 pr-1.5 font-mono text-[11.5px] font-medium text-muted-foreground">
                    <span>{horario.periodo}ª</span>
                    <span>·</span>
                    <span>{horario.horario}</span>
                  </div>
                  {dias.map((dia) => (
                    <LessonCell
                      key={`${dia}-${horario.periodo}`}
                      aula={
                        grade[
                          dias.indexOf(dia) * horarios.length + indiceAula
                        ]
                      }
                      turno={turma.turno}
                      onAbrir={(aula) => setAberta(aula)}
                    />
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Aulas sem sala"
            descricao="Contraturno ou sala ocupada. Recebem sala em Encaixes."
          />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[18%]">Disciplina</TableHead>
                <TableHead className="w-[26%]">Quando</TableHead>
                <TableHead className="w-[30%]">Motivo</TableHead>
                <TableHead className="w-[12%]">Sala</TableHead>
                <TableHead className="w-[14%]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {semSala.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    Nenhuma aula sem sala nesta turma.
                  </TableCell>
                </TableRow>
              ) : (
                semSala.map((aula) => (
                  <TableRow key={aula.id}>
                    <TableCell className="font-bold">{aula.disciplina}</TableCell>
                    <TableCell>{aula.quando}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {aula.motivo}
                    </TableCell>
                    <TableCell
                      className={
                        salasDadas[aula.id]
                          ? "font-mono"
                          : "text-muted-foreground"
                      }
                    >
                      {salasDadas[aula.id] ?? "sem sala"}
                    </TableCell>
                    <TableCell>
                      {/*
                        Encaixes é a tela que dá sala a esta aula. O link leva com a
                        faixa já aberta: quem pediu para encaixar não precisa
                        procurar a aula de novo na lista.
                      */}
                      <Link
                        href={`/alocacao/encaixes?aula=${aula.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        {salasDadas[aula.id] ? "Ver encaixe" : "Encaixar"}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Disciplinas e salas"
            descricao="Ajuste a sala só de uma disciplina quando ela tiver mais alunos ou precisar de outro tipo de sala."
          />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[18%]">Disciplina</TableHead>
                <TableHead className="w-[16%]">Docente</TableHead>
                <TableHead className="w-[16%]">
                  <span className="flex items-center gap-1.5">
                    Quantidade de alunos considerada
                    <InfoNote
                      assunto="quantidade de alunos considerada"
                      texto={explicacaoQuantidade}
                    />
                  </span>
                </TableHead>
                <TableHead className="w-[14%]">Sala</TableHead>
                <TableHead className="w-[18%]">Origem</TableHead>
                <TableHead className="w-[18%]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {disciplinas.map((disciplina) => (
                <TableRow key={disciplina.disciplina}>
                  <TableCell className="font-bold">
                    {disciplina.disciplina}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {disciplina.docente}
                  </TableCell>
                  <TableCell>
                    {disciplina.alunos ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {disciplina.sala ? (
                      <span className="font-mono text-[13px]">
                        {disciplina.sala}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">fora da sala</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {disciplina.origem}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {disciplina.ajustaSala ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAjusteDe(disciplina.disciplina)}
                        >
                          Ajustar sala
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDisciplinaEmEdicao(disciplina.disciplina)}
                      >
                        Alterar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>

        {aberta ? (
          <LessonDialog
            turma={turma}
            turmas={todas}
            aula={aulaAberta}
            disciplinas={disciplinas.map((d) => d.disciplina)}
            onFechar={() => setAberta(null)}
          />
        ) : null}

        {estimativaAberta ? (
          <EstimateDialog turma={turma} onFechar={() => setEstimativaAberta(false)} />
        ) : null}

        {ajusteDe ? (
          <RoomAdjustDialog
            turma={turma}
            disciplina={ajusteDe}
            onFechar={() => setAjusteDe(null)}
          />
        ) : null}

        {disciplinaEmEdicao ? (
          <SubjectDialog
            turma={turma}
            disciplina={disciplinaEmEdicao}
            docente={
              disciplinas.find((d) => d.disciplina === disciplinaEmEdicao)?.docente ?? ""
            }
            onFechar={() => setDisciplinaEmEdicao(null)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
