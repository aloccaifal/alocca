"use client";

import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  Shuffle,
  Trash2,
} from "lucide-react";
import { cn } from "cn";

import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { InfoNote } from "@/components/shared/info-note";
import { StatusChip } from "@/components/shared/status-chip";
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
import { TooltipProvider } from "@/components/ui/tooltip";

import type { alocacao, cadastros } from "@aloca/contracts";
import { hrefDaTurma } from "@/lib/turmas/url";

import type { AcoesDaTurma } from "./acoes";
import { avisoSemEstimativa, type SalaParaEscolha } from "./class-data-dialogs";
import { type CursoParaEscolha, motivoNaoExclui } from "./class-admin-dialogs";
import { DialogosDaTurma, type DialogoDaTurma } from "./class-detail-dialogs";
import type { AulaGrade } from "./detail-logic";
import {
  aulasDeSabadoDoBanco,
  aulasNaMesmaFaixaDoBanco,
  aulasNoContraturnoDoBanco,
  aulasSemSalaDoBanco,
  dadosDoBanco,
  disciplinasDoBanco,
  gradeDoBanco,
} from "./db-view";
import {
  dias,
  explicacaoDetalheTurma,
  explicacaoEstimativa,
} from "./detail-data";
import {
  explicacaoQuantidade,
  rotuloSituacao,
  tomSituacao,
  type Turno,
} from "./classes-data";
import { codigoDaTurma } from "./logic";

const tintaReferencia: Record<Turno, string> = {
  "Manhã": "bg-grade-manha",
  Tarde: "bg-grade-tarde",
  Noite: "bg-grade-noite",
};

const tomDaCelula: Record<Exclude<AulaGrade["tipo"], "referencia">, string> = {
  laboratorio: "bg-grade-fora text-info-foreground",
  fora: "bg-grade-fora text-info-foreground",
  vaga: "bg-grade-vaga text-warning-foreground",
};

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
  tinta,
  onAbrir,
}: {
  aula: AulaGrade;
  tinta: string;
  onAbrir: (aula: AulaGrade) => void;
}) {
  const cor = aula.tipo === "referencia" ? tinta : tomDaCelula[aula.tipo];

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

/** Uma ação que grava: abre o diálogo dela. */
function WriteAction({
  rotulo,
  icone: Icone,
  variante = "outline",
  onClick,
}: {
  rotulo: string;
  icone?: typeof ArrowLeft;
  variante?: "outline" | "ghost";
  onClick: () => void;
}) {
  return (
    <Button type="button" variant={variante} size="sm" onClick={onClick}>
      {Icone ? <Icone className="size-4" /> : null}
      {rotulo}
    </Button>
  );
}

export function ClassDetail({
  turma,
  faixas,
  turnos,
  salas,
  cursos,
  acoes,
}: {
  turma: alocacao.TurmaDetalhada;
  /** As faixas de aula do turno da turma, na ordem: as linhas da grade. */
  faixas: cadastros.FaixaDoTurno[];
  /** Os turnos do semestre com as faixas, para a aula de contraturno. */
  turnos: cadastros.TurnoComFaixas[];
  /** As salas ativas do cadastro, para o ajuste de sala e o laboratório da aula. */
  salas: SalaParaEscolha[];
  /** Os cursos ativos, para trocar o curso da turma. */
  cursos: CursoParaEscolha[];
  /** As Server Actions da página, que os diálogos chamam. */
  acoes: AcoesDaTurma;
}) {
  const [dialogo, setDialogo] = useState<DialogoDaTurma | null>(null);
  /** O que a última gravação deixou a avisar, como a aula que ficou sem sala. */
  const [aviso, setAviso] = useState<string | null>(null);
  const dados = dadosDoBanco(turma);
  const grade = gradeDoBanco(turma, faixas);
  const disciplinas = disciplinasDoBanco(turma);
  const semSala = aulasSemSalaDoBanco(turma);
  const contraturno = aulasNoContraturnoDoBanco(turma);
  const sabado = aulasDeSabadoDoBanco(turma);
  const mesmaFaixa = aulasNaMesmaFaixaDoBanco(turma, faixas);
  const codigo = codigoDaTurma(turma.nome);
  const tinta = tintaReferencia[turma.turno.nome as Turno] ?? tintaReferencia["Manhã"];
  const abrir = (proximo: DialogoDaTurma) => {
    setAviso(null);
    setDialogo(proximo);
  };
  const abrirAula = (aula: AulaGrade | null) => abrir({ tipo: "aula", aula });

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6">
        {aviso ? (
          <div role="status">
            <Notice tom="atencao">{aviso}</Notice>
          </div>
        ) : null}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-tight font-semibold">
              {codigo}
              {" · "}
              <span className="font-normal text-muted-foreground">{turma.curso.nome}</span>
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted-foreground">
              {[turma.turno.nome, `semestre ${turma.semestre.codigo}`].join(" · ")}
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
            <Button type="button" variant="outline" onClick={() => abrir({ tipo: "historico" })}>
              <History className="size-4" />
              Histórico
            </Button>
            <Button type="button" variant="outline" onClick={() => abrir({ tipo: "dados" })}>
              <Pencil className="size-4" />
              Alterar dados
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Mais ações">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {turma.origemCadastro === "manual" ? (
                  <DropdownMenuItem
                    className="text-destructive"
                    onSelect={() => abrir({ tipo: "excluir" })}
                  >
                    <Trash2 className="size-4" />
                    Excluir turma
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                    <span>Excluir turma</span>
                    <span className="text-xs text-muted-foreground">{motivoNaoExclui}</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Link
              href={hrefDaTurma(turma, "alocar")}
              className={buttonVariants({ variant: "default" })}
            >
              <Shuffle className="size-4" />
              {turma.salaReferencia ? "Trocar sala" : "Alocar sala"}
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
                <>
                  <span className="font-normal text-muted-foreground">
                    sem estimativa
                  </span>
                  <p className="mt-1 text-[13px] font-normal text-warning">
                    {avisoSemEstimativa}
                  </p>
                </>
              )}
              <div className="mt-1.5">
                <WriteAction rotulo="Editar" onClick={() => abrir({ tipo: "estimativa" })} />
              </div>
            </DetailField>

            <DetailField rotulo="Turma de origem">
              {dados.turmaOrigem ??
                (turma.deIngresso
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

            {/* A turma do banco não traz o bloco: o campo só aparece quando houver valor. */}
            {dados.bloco !== "—" ? (
              <DetailField rotulo="Bloco de referência do curso">{dados.bloco}</DetailField>
            ) : null}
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
                    className={cn("size-3 rounded-sm", tinta)}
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
            acao={<WriteAction rotulo="Incluir aula" icone={Plus} onClick={() => abrirAula(null)} />}
          />
          {faixas.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              O turno {turma.turno.nome.toLowerCase()} ainda não tem faixas de aula cadastradas.
            </p>
          ) : (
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
  
                {faixas.map((faixa, indiceFaixa) => {
                  // A grade vem dia a dia; a linha da faixa pega a mesma posição em cada dia.
                  const primeira = grade[indiceFaixa];
                  return (
                    <Fragment key={faixa.id}>
                      <div className="flex items-center justify-end gap-1 pr-1.5 font-mono text-[11.5px] font-medium text-muted-foreground">
                        <span>{faixa.ordem}ª</span>
                        <span>·</span>
                        <span>{primeira.horario}</span>
                      </div>
                      {dias.map((dia, indiceDia) => (
                        <LessonCell
                          key={`${dia}-${faixa.ordem}`}
                          aula={grade[indiceDia * faixas.length + indiceFaixa]}
                          tinta={tinta}
                          onAbrir={abrirAula}
                        />
                      ))}
                    </Fragment>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCard>

        {sabado.length ? (
          <SectionCard>
            <SectionTitle
              titulo="Aulas de sábado"
              descricao="A grade vai de segunda a sexta. As aulas de sábado se alteram e se excluem aqui."
            />
            <ul className="flex flex-col gap-2 p-5">
              {sabado.map((aula) => (
                <li key={aula.chave}>
                  <button
                    type="button"
                    onClick={() => abrirAula(aula)}
                    title="Alterar ou excluir a aula"
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[7px] border border-border px-3 py-2 text-left text-[13px] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="font-bold">{aula.disciplina}</span>
                    <span className="text-muted-foreground">
                      {aula.dia}, {aula.horario}
                    </span>
                    <span className="text-muted-foreground">{aula.sala ?? "sem sala"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}

        {mesmaFaixa.length ? (
          <SectionCard>
            <SectionTitle
              titulo="Outras aulas na mesma faixa"
              descricao="A turma dividida em grupos ou em laboratórios tem mais de uma aula na faixa, e a grade mostra uma. As outras se alteram aqui."
            />
            <ul className="flex flex-col gap-2 p-5">
              {mesmaFaixa.map((aula) => (
                <li key={aula.chave}>
                  <button
                    type="button"
                    onClick={() => abrirAula(aula)}
                    title="Alterar ou excluir a aula"
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[7px] border border-border px-3 py-2 text-left text-[13px] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="font-bold">{aula.disciplina}</span>
                    <span className="text-muted-foreground">
                      {aula.dia}, {aula.horario}
                    </span>
                    <span className="text-muted-foreground">{aula.sala ?? "sem sala"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}

        {contraturno.length ? (
          <SectionCard>
            <SectionTitle
              titulo="Aulas no contraturno"
              descricao="Aulas da turma fora do turno dela. Não cabem na grade acima."
            />
            <ul className="flex flex-col gap-2 p-5">
              {contraturno.map((aula) => (
                <li key={aula.chave}>
                  <button
                    type="button"
                    onClick={() => abrirAula(aula)}
                    title="Alterar ou excluir a aula"
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[7px] border border-border px-3 py-2 text-left text-[13px] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="font-bold">{aula.disciplina}</span>
                    <span className="text-muted-foreground">
                      {aula.dia}, {aula.horario} · {aula.turno}
                    </span>
                    <span className="text-muted-foreground">{aula.sala ?? "sem sala"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}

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
                    <TableCell className="text-muted-foreground">sem sala</TableCell>
                    <TableCell>

                      <Link
                        href={`/alocacao/encaixes?aula=${aula.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Encaixar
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
                <TableHead className="w-[22%]">Disciplina</TableHead>
                <TableHead className="w-[22%]">Docente</TableHead>
                {/* "Alunos": o nome inteiro (quantidade de alunos considerada) fica na explicação; por extenso, a coluna não cabia em 1280 px. */}
                <TableHead className="w-[10%]">
                  <span className="flex items-center gap-1.5">
                    Alunos
                    <InfoNote
                      assunto="quantidade de alunos considerada"
                      texto={explicacaoQuantidade}
                    />
                  </span>
                </TableHead>
                <TableHead className="w-[12%]">Sala</TableHead>
                <TableHead className="w-[16%]">Origem</TableHead>
                <TableHead className="w-[18%]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {disciplinas.map((disciplina) => (
                <TableRow key={disciplina.id}>
                  <TableCell className="font-bold whitespace-normal">
                    {disciplina.disciplina}
                  </TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">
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
                      <span className="text-muted-foreground">
                        {disciplina.foraDaSala ? "fora da sala" : "sem sala"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">
                    {disciplina.origem}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {disciplina.ajustaSala ? (
                        <WriteAction
                          rotulo="Ajustar sala"
                          onClick={() => abrir({ tipo: "sala", disciplinaTurmaId: disciplina.id })}
                        />
                      ) : null}
                      <WriteAction
                        rotulo="Alterar"
                        variante="ghost"
                        onClick={() => abrir({ tipo: "disciplina", disciplinaTurmaId: disciplina.id })}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>

        <DialogosDaTurma
          dialogo={dialogo}
          turma={turma}
          turnos={turnos}
          salas={salas}
          cursos={cursos}
          acoes={acoes}
          onFechar={(mensagem) => {
            setDialogo(null);
            setAviso(mensagem ?? null);
          }}
        />
      </div>
    </TooltipProvider>
  );
}
