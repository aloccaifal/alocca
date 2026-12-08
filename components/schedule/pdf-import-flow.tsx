"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { WizardSteps } from "@/components/shared/wizard-steps";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import type { NivelCurso } from "@/components/registry/registry-data";
import type { horario } from "@aloca/contracts";
import type { Curso } from "@/components/registry/registry-data";
import { motivoDaPendencia } from "@/components/backlog/derive";
import type { ReadResult } from "@/lib/official-schedule/reading";
import { type ConversionContext, type ConvertedLesson, convertPages } from "@/lib/official-schedule/converter";
import { aplicarCorrecoes, type Correcao, naoReconhecida } from "@/lib/official-schedule/corrections";
import { ExtractionCancelled } from "@/lib/official-schedule/cancelled";
import type { Resultado } from "@/lib/server/resultado";
import { CellsToCheck, type CelulaAConferir } from "./cells-to-check";
import { ClassReview, type ClassDecision, classKey } from "./class-review";
import { LessonCorrectionDialog } from "./lesson-correction";
import {
  chaveDoNome,
  type CourseToCreate,
  importPlan,
  approvedClasses,
  writableClasses,
} from "./pdf-import-plan";
import { classesPayload, type SemestreDaImportacao } from "@/lib/official-schedule/payload";
import { VersionChanges } from "./version-changes";
import { resumoDaVersao } from "./schedule-data";
import { titleCase } from "@/lib/official-schedule/text-case";

const STEPS = ["Arquivo", "Processando", "Importar", "Prévia", "Pronto"];

/** A prévia e a gravação da nova versão, pelo serviço. */
export type AcoesDaImportacaoDoHorario = {
  previa: (payload: horario.ImportacaoDoHorario) => Promise<Resultado<horario.ResultadoDaImportacao>>;
  importar: (payload: horario.ImportacaoDoHorario) => Promise<Resultado<horario.ResultadoDaImportacao>>;
};
const LEVELS: NivelCurso[] = ["Técnico integrado", "Subsequente", "PROEJA", "Superior"];

type CourseEdit = {
  sigla: string;
  /** null enquanto ninguém escolheu: o título não dizia e a tela não chuta no lugar da pessoa. */
  nivel: NivelCurso | null;
  marked: boolean;
  /** Sigla de curso já cadastrado que é o mesmo curso; null é criar um novo. */
  link: string | null;
};
type Pendency = {
  turma: string;
  disciplina: string;
  dia: string;
  faixas: number[];
  motivo: keyof typeof motivoDaPendencia;
  aulaManualId: number | null;
};
export const SEM_SEMESTRE = "Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho antes de importar.";

type DatabaseSummary = { inicio: string; mantidas: number; encerradas: number; novas: number; pendencias: Pendency[] };
type RegistryEntry = {
  lessons: number;
  classes: number;
  created: string[];
  refusals: string[];
  versao: number;
  summary: DatabaseSummary;
};
/** O que vai para o banco, conferido na prévia antes de gravar. */
type Preparada = {
  payload: horario.ImportacaoDoHorario;
  resultado: horario.ResultadoDaImportacao;
  lessons: number;
  classes: number;
  created: string[];
  refusals: string[];
};

const dateOnScreen = (iso: string) => iso.split("-").reverse().join("/");
const slotsLabel = (orders: number[]) =>
  orders.length > 1 ? `${orders[0]}ª–${orders[orders.length - 1]}ª` : `${orders[0]}ª`;

/**
 * Importação do PDF do horário oficial. O padrão é automático: o sistema lê tudo, mostra UM plano
 * (o que entra, quais cursos faltam, o que fica de fora) e grava num clique. Revisar turma por
 * turma existe, mas é caminho opcional — 200 turmas por semestre não se revisam uma a uma.
 */
export function PdfImportFlow({
  arquivo,
  onDiscard: onDescartar,
  semestre,
  contexto,
  acoes,
  onGravado,
}: {
  arquivo: File;
  onDiscard: () => void;
  /** O semestre de trabalho do banco; nulo quando não há um, e então nada grava. */
  semestre: SemestreDaImportacao | null;
  /** Os cursos, as turmas, as faixas e as disciplinas fora da sala do banco, para conferir as páginas. */
  contexto: ConversionContext;
  acoes: AcoesDaImportacaoDoHorario;
  /** A versão gravada, para a tela mostrar o que ela mudou. */
  onGravado?: (resultado: horario.ResultadoDaImportacao) => void;
}) {
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [progress, setProgress] = useState<{ pagesRead: number; total: number } | null>(null);
  const [extraction, setExtraction] = useState<ReadResult | null>(null);
  const [error, setError] = useState("");
  const [decisions, setDecisions] = useState<Record<string, ClassDecision>>({});
  const [edits, setEdits] = useState<Record<string, CourseEdit>>({});
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState<number | null>(null);
  const [record, setRecord] = useState<RegistryEntry | null>(null);
  const [preparada, setPreparada] = useState<Preparada | null>(null);
  const [gravando, setGravando] = useState(false);
  /** "Vale a partir de"; vazio deixa o servidor decidir (início do semestre na 1ª versão, hoje nas outras). */
  const [validFrom, setValidFrom] = useState("");
  /** As correções da prévia (RF023), pelo id da aula lida. Vão para o banco na confirmação. */
  const [correcoes, setCorrecoes] = useState<Record<string, Correcao>>({});
  const [corrigindo, setCorrigindo] = useState<{ aula: ConvertedLesson; turma: string } | null>(null);
  const controller = useRef<AbortController | null>(null);

  const conversion = useMemo(() => (extraction ? convertPages(extraction.paginas, contexto) : null), [extraction, contexto]);
  const classes = useMemo(
    () => (conversion ? aplicarCorrecoes(conversion.classes, correcoes, contexto.timeSlots) : []),
    [conversion, correcoes, contexto.timeSlots],
  );
  // RF022: as células e as páginas que o leitor não reconheceu, listadas antes de gravar. A célula
  // corrigida continua na lista, com o que a pessoa deu, para ela ver o que vai para o banco.
  const aConferir = useMemo<CelulaAConferir[]>(() => {
    if (!conversion) return [];
    const atuais = new Map(classes.flatMap((t) => t.lessons.map((a) => [a.id, a] as const)));
    return conversion.classes.flatMap((t) =>
      t.lessons.filter(naoReconhecida).map((lida) => ({ turma: t.codigo, turno: t.turno, lida, atual: atuais.get(lida.id) ?? lida })),
    );
  }, [conversion, classes]);
  const paginasNaoReconhecidas = useMemo(() => (conversion?.problems ?? []).filter((p) => !p.missingCourse), [conversion]);
  const plan = useMemo(() => importPlan(classes, contexto.courses), [classes, contexto.courses]);
  const totalLessons = classes.reduce((s, t) => s + t.lessons.length, 0);
  // Curso marcado sem nível é decisão que ninguém tomou: a tela não escreve por inércia.
  const withoutLevel = plan.missingCourses.filter(
    (c) => editOf(c).marked && !editOf(c).link && !editOf(c).nivel,
  );

  // O que a pessoa vê é o que decide: uma aprovação órfã de um grupo que mudou de chave não pode
  // virar escrita, e uma turma pulada não pode voltar aprovada.
  const effectiveDecisions = useMemo(() => {
    const valid = new Set(classes.map(classKey));
    const effective: Record<string, ClassDecision> = {};
    for (const [key, decision] of Object.entries(decisions)) {
      if (valid.has(key)) {
        effective[key] = decision;
        continue;
      }
      if (!key.endsWith("|")) continue;
      const code = key.slice(0, key.indexOf("|"));
      const heirs = classes.filter((t) => classKey(t).startsWith(`${code}|`));
      if (heirs.length === 1) effective[classKey(heirs[0])] = decision;
    }
    return effective;
  }, [decisions, classes]);

  const approvable = useMemo(
    () =>
      classes.filter(
        (t) =>
          t.situacao === "ok" &&
          t.courseAcronym !== null &&
          !t.lessons.some((a) => a.mismatch !== null || a.status !== "ok"),
      ),
    [classes],
  );
  const current = classes[index];
  const pendingItems = plan.ambiguous;

  useEffect(() => {
    if ((step !== 2 && step !== 4) || classes.length < 2) return;
    function key(e: KeyboardEvent) {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(classes.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [step, classes.length]);

  async function runProcessing() {
    setError("");
    setProgress({ pagesRead: 0, total: 0 });
    setStep(1);
    const newController = new AbortController();
    controller.current = newController;
    try {
      // O leitor traz o pdfjs (centenas de KB): só carrega quando há um PDF para ler.
      const { readLocalPdf } = await import("@/lib/official-schedule/reading");
      const result = await readLocalPdf(arquivo, "todas", {
        signal: newController.signal,
        onProgress: ({ pagesRead, total }) => setProgress({ pagesRead, total }),
      });
      setExtraction(result);
      setIndex(0);
      setStep(2);
    } catch (e) {
      if (e instanceof ExtractionCancelled) {
        setProgress(null);
        setStep(0);
        return;
      }
      setExtraction(null);
      setProgress(null);
      setError(e instanceof Error ? e.message : "Não foi possível ler o PDF.");
      setStep(0);
    } finally {
      controller.current = null;
    }
  }

  function editOf(course: CourseToCreate): CourseEdit {
    return (
      edits[course.nome] ??
      { sigla: course.sigla, nivel: course.nivel, marked: true, link: null }
    );
  }

  function startEditing(course: CourseToCreate, part: Partial<CourseEdit>) {
    setEdits((e) => ({ ...e, [course.nome]: { ...editOf(course), ...part } }));
  }

  /**
   * Prepara a nova versão e pede a prévia ao serviço, sem gravar. No caminho automático, os cursos marcados
   * entram como cursos a criar (o serviço os cadastra na mesma transação da importação) e a conversão é
   * refeita com eles, porque é ela que descobre quais turmas passaram a ter curso. No caminho manual só
   * entram as turmas aprovadas uma a uma — "sem decisão" nunca é aprovação.
   */
  async function write(auto: boolean) {
    if (!extraction) return;
    // Sem semestre de trabalho não há onde gravar.
    if (!semestre) {
      setError(SEM_SEMESTRE);
      return;
    }
    const created: string[] = [];
    const refusals: string[] = [];
    const novos: Curso[] = [];
    if (auto) {
      for (const course of plan.missingCourses) {
        const edit = editOf(course);
        if (!edit.marked || edit.link) continue;
        const acronym = edit.sigla.trim().toUpperCase();
        if (!edit.nivel) {
          refusals.push(`${course.nome}: escolha o nível antes de importar`);
          continue;
        }
        if (!/^[A-Z0-9]{2,8}$/.test(acronym)) {
          refusals.push(`${course.nome}: a sigla deve ter de 2 a 8 letras ou números`);
          continue;
        }
        novos.push({ sigla: acronym, nome: titleCase(course.nome), nivel: edit.nivel, bloco: null, inativo: false });
        created.push(acronym);
      }
    }
    const aliases: Record<string, string> = {};
    for (const course of plan.missingCourses) {
      const edit = editOf(course);
      if (edit.marked && edit.link) aliases[chaveDoNome(course.nome)] = edit.link;
    }
    const cursos = [...contexto.courses, ...novos];
    const now = convertPages(extraction.paginas, { ...contexto, courses: cursos, aliases });
    // As correções da prévia entram no lugar do que o leitor leu (RF023).
    const nowClasses = aplicarCorrecoes(now.classes, correcoes, contexto.timeSlots);
    const writable = auto ? writableClasses(nowClasses, effectiveDecisions) : approvedClasses(nowClasses, effectiveDecisions);
    const lessons = writable.flatMap((t) => t.lessons.map((a) => a.lesson));
    if (lessons.length === 0) {
      setError("Nada para gravar: nenhuma turma com curso cadastrado.");
      return;
    }
    // "Completo" diz ao banco que o PDF é o semestre inteiro, e ele encerra as turmas que ficaram de
    // fora. Se a pessoa deixou alguma turma de fora (pulou, desmarcou o curso), o envio é parcial:
    // deixar de fora não é tirar do horário.
    const leftOut = nowClasses.some((t) => t.lessons.length > 0 && !writable.includes(t));
    const payload = classesPayload(writable, extraction.arquivo.nome, "pdf", {
      escopo: auto && !leftOut ? "completo" : "parcial",
      ...(validFrom ? { valeAPartirDe: validFrom } : {}),
      semestre,
      cursos,
    });
    if ("error" in payload) {
      setError(payload.error);
      return;
    }
    setGravando(true);
    try {
      // O banco manda: a prévia diz o que a versão muda; se ele recusa (data, permissão, entrada), nada muda.
      const r = await acoes.previa(payload);
      if (!r.ok) return setError(r.motivo);
      setError("");
      // Uma entrada por turma e turno: a turma com aulas no contraturno aparece duas vezes, mas é uma turma só.
      const turmas = new Set(writable.map((t) => `${t.courseAcronym ?? t.courseInPdf}|${t.codigo}`)).size;
      setPreparada({ payload, resultado: r.dados, lessons: lessons.length, classes: turmas, created, refusals });
      setStep(5);
    } catch {
      setError("O servidor não respondeu. Tente de novo.");
    } finally {
      setGravando(false);
    }
  }

  /** Grava a versão que a prévia mostrou. */
  async function confirmar() {
    if (!preparada) return;
    setGravando(true);
    try {
      const r = await acoes.importar(preparada.payload);
      if (!r.ok) return setError(r.motivo);
      setError("");
      setPending(null);
      setRecord({
        lessons: preparada.lessons,
        classes: preparada.classes,
        created: preparada.created,
        refusals: preparada.refusals,
        versao: r.dados.versao,
        summary: { inicio: r.dados.inicio, mantidas: r.dados.mantidas, encerradas: r.dados.encerradas, novas: r.dados.novas, pendencias: r.dados.pendencias },
      });
      setStep(3);
      onGravado?.(r.dados);
    } catch {
      setError("O servidor não respondeu. Tente de novo.");
    } finally {
      setGravando(false);
    }
  }

  const validFromField = (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor="vale-a-partir-de">Vale a partir de</label>
      <Input
        id="vale-a-partir-de"
        type="date"
        value={validFrom}
        onChange={(e) => setValidFrom(e.target.value)}
        className="h-8 w-40"
      />
      <span className="text-xs text-muted-foreground">
        Em branco: o início do semestre na primeira versão, hoje nas seguintes.
      </span>
    </div>
  );

  const decided = Object.keys(effectiveDecisions).length;
  const skipped = Object.values(effectiveDecisions).filter((d) => d === "pulada").length;
  const approved = Object.values(effectiveDecisions).filter((d) => d === "aprovada").length;

  return (
    <SectionCard>
      <div className="grid gap-3.5 px-6 py-5">
        <WizardSteps etapas={STEPS} atual={step === 4 ? 2 : step === 5 ? 3 : step === 3 ? 4 : step} />

        {error ? (
          <Notice tom="critico" titulo="A importação parou.">
            {error}
          </Notice>
        ) : null}

        {step === 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{arquivo.name}</span>
            <Button type="button" size="sm" onClick={() => void runProcessing()}>
              Processar PDF
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onDescartar}>
              Descartar
            </Button>
            <span className="w-full text-xs text-muted-foreground">
              A leitura acontece neste navegador, página por página. Nada é gravado antes de você
              confirmar o plano.
            </span>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-2">
            <p className="text-sm">
              {progress && progress.total > 0
                ? `${progress.pagesRead} de ${progress.total} páginas`
                : "Abrindo o PDF…"}
            </p>
            <Progress
              value={progress && progress.total ? (progress.pagesRead / progress.total) * 100 : 0}
            />
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => controller.current?.abort()}
              >
                Cancelar leitura
              </Button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-3">
            <div className="grid gap-1 text-sm">
              <p>
                <b>{plan.ready.length}</b> turmas com curso cadastrado ·{" "}
                <b>{plan.ready.reduce((s, t) => s + t.lessons.length, 0)}</b> aulas prontas para
                entrar.
              </p>
              {plan.missingCourses.length ? (
                <p>
                  <b>{plan.missingCourses.length}</b>{" "}
                  {plan.missingCourses.length === 1
                    ? "curso do PDF ainda não está no cadastro."
                    : "cursos do PDF ainda não estão no cadastro."}
                  Sem eles,{" "}
                  <b>
                    {plan.missingCourses.reduce((s, c) => s + c.lessons, 0)} aulas{" "}
                    {plan.missingCourses.reduce((s, c) => s + c.lessons, 0) === 1 ? "fica" : "ficam"}{" "}
                    para fora
                  </b>
                  . Confira a sigla — depois de criada, ela não muda mais.
                </p>
              ) : null}
              {plan.withoutGrid.length ? (
                <p className="text-muted-foreground">
                  {plan.withoutGrid.length}{" "}
                  {plan.withoutGrid.length === 1
                    ? "turma anunciada sem nenhuma aula no PDF fica de fora — não vale cadastrar curso por ela."
                    : "turmas anunciadas sem nenhuma aula no PDF ficam de fora — não vale cadastrar curso por elas."}
                </p>
              ) : null}
              {plan.ambiguous.length ? (
                <p className="text-muted-foreground">
                  {plan.ambiguous.length}{" "}
                  {plan.ambiguous.length === 1 ? "turma tem" : "turmas têm"} célula que o leitor não
                  separou com certeza. Entram igual; corrija na lista o que foi lido errado.
                </p>
              ) : null}
            </div>

            <CellsToCheck
              celulas={aConferir}
              paginas={paginasNaoReconhecidas}
              onCorrigir={(c) => setCorrigindo({ aula: c.atual, turma: c.turma })}
            />

            {plan.missingCourses.length ? (
              <div className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                      <th className="w-8 px-2 py-1.5" aria-label="usar" />
                      <th className="w-28 px-2 py-1.5">Sigla</th>
                      <th className="px-2 py-1.5">Curso no PDF</th>
                      <th className="w-44 px-2 py-1.5">Nível</th>
                      <th className="w-28 px-2 py-1.5">Turmas</th>
                      <th className="w-24 px-2 py-1.5">Aulas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.missingCourses.map((course) => {
                      const edit = editOf(course);
                      const possible = course.possible;
                      const linked = possible !== null && edit.link === possible.sigla;
                      return (
                        <tr key={course.nome} className="border-b last:border-b-0">
                          <td className="px-2 py-1.5">
                            <input
                              type="checkbox"
                              checked={edit.marked}
                              onChange={(e) => startEditing(course, { marked: e.target.checked })}
                              aria-label={`cadastrar ${course.nome}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            {possible && linked ? (
                              <span className="font-mono text-xs">{possible.sigla}</span>
                            ) : (
                              <Input
                                value={edit.sigla}
                                onChange={(e) => startEditing(course, { sigla: e.target.value })}
                                className="h-8 px-2 font-mono"
                                aria-label={`sigla de ${course.nome}`}
                              />
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            {course.nome}
                            {possible ? (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-warning-foreground">
                                {linked ? (
                                  <span>
                                    vai usar <b>{possible.nome}</b> do cadastro
                                  </span>
                                ) : (
                                  <span>
                                    parece ser <b>{possible.nome}</b> do cadastro
                                  </span>
                                )}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-1.5 text-[11px]"
                                  onClick={() =>
                                    startEditing(course, {
                                      link: linked ? null : possible.sigla,
                                    })
                                  }
                                >
                                  {linked
                                    ? `criar ${course.sigla} mesmo assim`
                                    : `usar ${possible.sigla}`}
                                </Button>
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5">
                            {possible && linked ? (
                              <span className="text-xs text-muted-foreground">já cadastrado</span>
                            ) : (
                              <>
                                <select
                                  value={edit.nivel ?? ""}
                                  onChange={(e) =>
                                    startEditing(course, {
                                      nivel: e.target.value === "" ? null : (e.target.value as NivelCurso),
                                    })
                                  }
                                  aria-label={`nível de ${course.nome}`}
                                  className="h-8 w-full rounded-md border border-input bg-transparent px-2"
                                >
                                  <option value="">— escolher —</option>
                                  {LEVELS.map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))}
                                </select>
                                {course.nivel === null ? (
                                  <span className="text-[11px] text-warning-foreground">
                                    o título não dizia
                                  </span>
                                ) : null}
                              </>
                            )}
                          </td>
                          <td className="px-2 py-1.5 tabular-nums">{course.classes}</td>
                          <td className="px-2 py-1.5 tabular-nums">{course.lessons}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="border-t pt-3">{validFromField}</div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={gravando || withoutLevel.length > 0} onClick={() => void write(true)}>
                {`Importar tudo (${totalLessons} aulas)`}
              </Button>
              {withoutLevel.length > 0 ? (
                <span className="text-xs text-warning-foreground">
                  {`${withoutLevel.length} ${withoutLevel.length === 1 ? "curso" : "cursos"} sem nível: ${withoutLevel
                    .map((c) => c.nome)
                    .join(", ")}`}
                </span>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => setStep(4)}>
                Revisar turma por turma
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onDescartar}>
                Descartar
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">
                {classes.length} turmas · {totalLessons} aulas lidas
              </span>
            </div>
          </div>
        ) : null}

        {step === 3 && record ? (
          <div className="grid gap-3">
            <Notice tom="ok" titulo={`Versão ${record.versao} registrada.`}>
              {`${record.lessons} ${record.lessons === 1 ? "aula" : "aulas"} de ${record.classes} ${record.classes === 1 ? "turma" : "turmas"} ${record.lessons === 1 ? "entrou" : "entraram"} na grade.`}
              {record.created.length
                ? ` Cursos criados: ${record.created.join(", ")}.`
                : ""}
              {record.refusals.length ? ` Não foi possível: ${record.refusals.join("; ")}.` : ""}
            </Notice>

            <p className="text-sm">
              {`Vale a partir de ${dateOnScreen(record.summary.inicio)} · ${resumoDaVersao(record.summary)}`}
            </p>

            {record.summary.pendencias.length ? (
              <Notice
                tom="atencao"
                titulo={
                  record.summary.pendencias.length === 1
                    ? "1 aula do PDF não entrou."
                    : `${record.summary.pendencias.length} aulas do PDF não entraram.`
                }
              >
                {/* O aviso põe o conteúdo num <span>: linhas em bloco, sem lista dentro de inline. */}
                {record.summary.pendencias.map((p) => (
                  <span key={`${p.turma}|${p.disciplina}|${p.dia}|${p.faixas.join(",")}`} className="block">
                    {`${p.turma} · ${p.disciplina} · ${p.dia} ${slotsLabel(p.faixas)}: ${motivoDaPendencia[p.motivo]}`}
                  </span>
                ))}
                <span className="block text-xs text-muted-foreground">
                  Resolva na turma, em Alocação: a aula feita à mão fica até alguém trocá-la, e no choque do PDF entrou a primeira aula.
                </span>
              </Notice>
            ) : null}

            {pendingItems.length ? (
              <div className="grid gap-2">
                <p className="text-sm">
                  <b>{pendingItems.length}</b>{" "}
                  {pendingItems.length === 1
                    ? "turma tem célula que precisa ser conferida"
                    : "turmas têm célula que precisa ser conferida"}
                  .
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {pendingItems.map((t, i) => (
                    <Button
                      key={classKey(t)}
                      type="button"
                      variant={pending === i ? "default" : "outline"}
                      size="sm"
                      onClick={() => setPending(i)}
                    >
                      {`${t.codigo} · ${t.turno ?? "sem turno"}`}
                    </Button>
                  ))}
                </div>
                {pending !== null && pendingItems[pending] ? (
                  <ClassReview
                    schoolClass={pendingItems[pending]}
                    index={pending + 1}
                    total={pendingItems.length}
                    decision={null}
                    onApprove={() => {}}
                    onSkip={() => {}}
                    onRegisterCourse={() => {}}
                    mode="inspecionar"
                  />
                ) : null}
              </div>
            ) : null}

            <div>
              <Button type="button" size="sm" onClick={onDescartar}>
                Concluir
              </Button>
            </div>
          </div>
        ) : null}

        {step === 5 && preparada ? (
          <div className="grid gap-3">
            <Notice tom="info" titulo={`Prévia da versão ${preparada.resultado.versao}: nada foi gravado ainda.`}>
              {`${preparada.lessons} ${preparada.lessons === 1 ? "aula" : "aulas"} de ${preparada.classes} ${preparada.classes === 1 ? "turma" : "turmas"}.`}
              {preparada.created.length ? ` Cursos que serão criados: ${preparada.created.join(", ")}.` : ""}
              {preparada.refusals.length ? ` Fica de fora: ${preparada.refusals.join("; ")}.` : ""}
            </Notice>
            {aConferir.length || paginasNaoReconhecidas.length ? (
              <div className="grid gap-1">
                <CellsToCheck celulas={aConferir} paginas={paginasNaoReconhecidas} />
                <p className="text-xs text-muted-foreground">Para corrigir uma célula, volte ao plano.</p>
              </div>
            ) : null}
            <VersionChanges resultado={preparada.resultado} titulo={`Versão ${preparada.resultado.versao} · vale a partir de ${dateOnScreen(preparada.resultado.inicio)}`} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={gravando} onClick={() => void confirmar()}>
                Confirmar e gravar
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={gravando} onClick={() => setStep(2)}>
                Voltar ao plano
              </Button>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                aria-label="Turma anterior"
              >
                ‹
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIndex((i) => Math.min(classes.length - 1, i + 1))}
                disabled={index === classes.length - 1}
                aria-label="Próxima turma"
              >
                ›
              </Button>
              <span className="text-sm text-muted-foreground">
                {approved} aprovada{approved === 1 ? "" : "s"} · {skipped} pulada
                {skipped === 1 ? "" : "s"} · {classes.length - decided} sem decisão
              </span>
              {approvable.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDecisions((d) => {
                      const added = { ...d };
                      for (const t of approvable) {
                        const key = classKey(t);
                        if (effectiveDecisions[key] !== "pulada") added[key] = "aprovada";
                      }
                      return added;
                    })
                  }
                >
                  {`Aprovar as ${approvable.length} sem problema`}
                </Button>
              ) : null}
            </div>

            {current ? (
              <ClassReview
                schoolClass={current}
                index={index + 1}
                total={classes.length}
                decision={effectiveDecisions[classKey(current)] ?? null}
                onApprove={(key) => setDecisions((d) => ({ ...d, [key]: "aprovada" }))}
                onSkip={(key) => setDecisions((d) => ({ ...d, [key]: "pulada" }))}
                onRegisterCourse={() =>
                  setError("Para cadastrar curso e importar o resto, volte ao plano de importação.")
                }
                onCorrect={(aula) => setCorrigindo({ aula, turma: current.codigo })}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Este PDF não trouxe nenhuma turma de horário — só páginas de capa.
              </p>
            )}

            <div className="border-t pt-3">{validFromField}</div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(2)}>
                Voltar ao plano
              </Button>
              <Button type="button" size="sm" className="ml-auto" onClick={() => void write(false)}>
                Gravar só as aprovadas
              </Button>
            </div>
          </div>
        ) : null}

        {corrigindo ? (
          <LessonCorrectionDialog
            aula={corrigindo.aula}
            turma={corrigindo.turma}
            faixas={contexto.timeSlots}
            onAplicar={(correcao) => {
              setCorrecoes((atuais) => ({ ...atuais, [corrigindo.aula.id]: correcao }));
              setCorrigindo(null);
            }}
            onFechar={() => setCorrigindo(null)}
          />
        ) : null}
      </div>
    </SectionCard>
  );
}
