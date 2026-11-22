"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { WizardSteps } from "@/components/shared/wizard-steps";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import type { NivelCurso } from "@/components/registry/registry-data";
import { criarCurso, cursosAtuais } from "@/components/registry/registry-store";
import { aplicarHorarioOficial } from "@/components/classes/store";
import { usuario } from "@/components/layout/header-data";
import { type ResultadoLeitura, lerPdfLocal } from "@/lib/horario-oficial/leitura";
import { contextoAtual, converterPaginas } from "@/lib/horario-oficial/conversor";
import { ExtracaoCancelada } from "@/lib/horario-oficial/extrator";
import { ConferenciaTurma, type DecisaoTurma, chaveTurma } from "./conferencia-turma";
import {
  chaveDoNome,
  type CursoParaCriar,
  planoDaImportacao,
  turmasAprovadas,
  turmasGravaveis,
} from "./importar-pdf-plano";
import { registrarImportacaoHorario } from "./schedule-store";
import { payloadDasTurmas } from "@/lib/horario-oficial/payload";

const ETAPAS = ["Arquivo", "Processando", "Importar", "Pronto"];
const NIVEIS: NivelCurso[] = ["Técnico integrado", "Subsequente", "PROEJA", "Superior"];

type EdicaoCurso = {
  sigla: string;
  /** null enquanto ninguém escolheu: o título não dizia e a tela não chuta no lugar da pessoa. */
  nivel: NivelCurso | null;
  marcado: boolean;
  /** Sigla de curso já cadastrado que é o mesmo curso; null é criar um novo. */
  vincular: string | null;
};
type Registro = { aulas: number; turmas: number; criados: string[]; recusas: string[]; versao: number | null };

/**
 * Importação do PDF do horário oficial. O padrão é automático: o sistema lê tudo, mostra UM plano
 * (o que entra, quais cursos faltam, o que fica de fora) e grava num clique. Revisar turma por
 * turma existe, mas é caminho opcional — 200 turmas por semestre não se revisam uma a uma.
 */
export function ImportarPdfFluxo({ arquivo, onDescartar }: { arquivo: File; onDescartar: () => void }) {
  const [etapa, setEtapa] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [progresso, setProgresso] = useState<{ lidas: number; total: number } | null>(null);
  const [extracao, setExtracao] = useState<ResultadoLeitura | null>(null);
  const [erro, setErro] = useState("");
  const [decisoes, setDecisoes] = useState<Record<string, DecisaoTurma>>({});
  const [edicoes, setEdicoes] = useState<Record<string, EdicaoCurso>>({});
  const [indice, setIndice] = useState(0);
  const [pendencia, setPendencia] = useState<number | null>(null);
  const [versaoCadastro, setVersaoCadastro] = useState(0);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [avisoPersistencia, setAvisoPersistencia] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const conversao = useMemo(
    () => (extracao ? converterPaginas(extracao.paginas) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extracao, versaoCadastro],
  );
  const turmas = useMemo(() => conversao?.turmas ?? [], [conversao]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plano = useMemo(() => planoDaImportacao(turmas, cursosAtuais()), [turmas, versaoCadastro]);
  const aulasTotais = turmas.reduce((s, t) => s + t.aulas.length, 0);
  // Curso marcado sem nível é decisão que ninguém tomou: a tela não escreve por inércia.
  const semNivel = plano.cursosFaltando.filter(
    (c) => edicaoDe(c).marcado && !edicaoDe(c).vincular && !edicaoDe(c).nivel,
  );

  // O que a pessoa vê é o que decide: uma aprovação órfã de um grupo que mudou de chave não pode
  // virar escrita, e uma turma pulada não pode voltar aprovada.
  const decisoesEficazes = useMemo(() => {
    const validas = new Set(turmas.map(chaveTurma));
    const eficazes: Record<string, DecisaoTurma> = {};
    for (const [chave, decisao] of Object.entries(decisoes)) {
      if (validas.has(chave)) {
        eficazes[chave] = decisao;
        continue;
      }
      if (!chave.endsWith("|")) continue;
      const codigo = chave.slice(0, chave.indexOf("|"));
      const herdeiras = turmas.filter((t) => chaveTurma(t).startsWith(`${codigo}|`));
      if (herdeiras.length === 1) eficazes[chaveTurma(herdeiras[0])] = decisao;
    }
    return eficazes;
  }, [decisoes, turmas]);

  const aprovaveis = useMemo(
    () =>
      turmas.filter(
        (t) =>
          t.situacao === "ok" &&
          t.cursoSigla !== null &&
          !t.aulas.some((a) => a.descompasso !== null || a.estado !== "ok"),
      ),
    [turmas],
  );
  const atual = turmas[indice];
  const pendentes = plano.ambiguas;

  useEffect(() => {
    if ((etapa !== 2 && etapa !== 4) || turmas.length < 2) return;
    function tecla(e: KeyboardEvent) {
      if (e.key === "ArrowRight") setIndice((i) => Math.min(turmas.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndice((i) => Math.max(0, i - 1));
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [etapa, turmas.length]);

  async function processar() {
    setErro("");
    setProgresso({ lidas: 0, total: 0 });
    setEtapa(1);
    const controllerNovo = new AbortController();
    controller.current = controllerNovo;
    try {
      const resultado = await lerPdfLocal(arquivo, "todas", {
        sinal: controllerNovo.signal,
        onProgresso: ({ lidas, total }) => setProgresso({ lidas, total }),
      });
      setExtracao(resultado);
      setIndice(0);
      setEtapa(2);
    } catch (e) {
      if (e instanceof ExtracaoCancelada) {
        setProgresso(null);
        setEtapa(0);
        return;
      }
      setExtracao(null);
      setProgresso(null);
      setErro(e instanceof Error ? e.message : "Não foi possível ler o PDF.");
      setEtapa(0);
    } finally {
      controller.current = null;
    }
  }

  function edicaoDe(curso: CursoParaCriar): EdicaoCurso {
    return (
      edicoes[curso.nome] ??
      { sigla: curso.sigla, nivel: curso.nivel, marcado: true, vincular: null }
    );
  }

  function editar(curso: CursoParaCriar, parte: Partial<EdicaoCurso>) {
    setEdicoes((e) => ({ ...e, [curso.nome]: { ...edicaoDe(curso), ...parte } }));
  }

  /**
   * Escreve. No caminho automático os cursos marcados são criados primeiro e a conversão é refeita
   * em seguida, porque é ela que descobre quais turmas passaram a ter curso. No caminho manual só
   * entram as turmas aprovadas uma a uma — "sem decisão" nunca é aprovação.
   */
  async function escrever(auto: boolean) {
    if (!extracao) return;
    const criados: string[] = [];
    const recusas: string[] = [];
    if (auto) {
      for (const curso of plano.cursosFaltando) {
        const edicao = edicaoDe(curso);
        if (!edicao.marcado) continue;
        if (edicao.vincular) continue;
        const sigla = edicao.sigla.trim().toUpperCase();
        if (!edicao.nivel) {
          recusas.push(`${curso.nome}: escolha o nível antes de importar`);
          continue;
        }
        const resultado = criarCurso({ sigla, nome: curso.nome, nivel: edicao.nivel, bloco: "" });
        if (resultado.ok) criados.push(sigla);
        else recusas.push(`${curso.nome}: ${resultado.motivo}`);
      }
    }
    const apelidos: Record<string, string> = {};
    for (const curso of plano.cursosFaltando) {
      const edicao = edicaoDe(curso);
      if (edicao.marcado && edicao.vincular) apelidos[chaveDoNome(curso.nome)] = edicao.vincular;
    }
    const agora = converterPaginas(extracao.paginas, { ...contextoAtual(), apelidos });
    const gravaveis = auto
      ? turmasGravaveis(agora.turmas, decisoesEficazes)
      : turmasAprovadas(agora.turmas, decisoesEficazes);
    const aulas = gravaveis.flatMap((t) => t.aulas.map((a) => a.aula));
    if (aulas.length === 0) {
      setErro("Nada para gravar: nenhuma turma com curso cadastrado.");
      return;
    }
    const { mudancas } = aplicarHorarioOficial(aulas);

    // O banco manda na numeração: se ele der o número, é esse que a tela mostra, para não ter duas
    // contagens de versão convivendo. Se ele falhar, a memória segura o resto e diz a verdade.
    const payload = payloadDasTurmas(gravaveis, extracao.arquivo.nome, "pdf");
    let versaoNoBanco: number | null = null;
    let avisoPersistencia: string | null = null;
    if ("erro" in payload) {
      avisoPersistencia = payload.erro;
    } else {
      try {
        const resposta = await fetch("/api/horario-oficial/versao", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        const resultado = await resposta.json();
        if (resposta.ok && resultado.ok) versaoNoBanco = resultado.versao as number;
        else avisoPersistencia = String(resultado.motivo ?? "falha desconhecida no banco");
      } catch (e) {
        avisoPersistencia = e instanceof Error ? e.message : "o servidor não respondeu";
      }
    }
    const versao = registrarImportacaoHorario({
      arquivo: extracao.arquivo.nome,
      paginas: extracao.totalPaginas,
      por: usuario.nome,
      mudancas,
      versao: versaoNoBanco ?? undefined,
    });
    setErro("");
    setAvisoPersistencia(avisoPersistencia ? `Não gravou no banco (${avisoPersistencia}). Está só neste navegador, e some ao recarregar.` : null);
    setVersaoCadastro((v) => v + 1);
    setPendencia(null);
    setRegistro({
      aulas: aulas.length,
      turmas: gravaveis.length,
      criados,
      recusas,
      versao,
    });
    setEtapa(3);
  }

  const decididas = Object.keys(decisoesEficazes).length;
  const puladas = Object.values(decisoesEficazes).filter((d) => d === "pulada").length;
  const aprovadas = Object.values(decisoesEficazes).filter((d) => d === "aprovada").length;

  return (
    <SectionCard>
      <div className="grid gap-3.5 px-6 py-5">
        <WizardSteps etapas={ETAPAS} atual={etapa === 4 ? 2 : etapa} />

        {erro ? (
          <Notice tom="critico" titulo="A importação parou.">
            {erro}
          </Notice>
        ) : null}

        {etapa === 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{arquivo.name}</span>
            <Button type="button" size="sm" onClick={() => void processar()}>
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

        {etapa === 1 ? (
          <div className="grid gap-2">
            <p className="text-sm">
              {progresso && progresso.total > 0
                ? `${progresso.lidas} de ${progresso.total} páginas`
                : "Abrindo o PDF…"}
            </p>
            <Progress
              value={progresso && progresso.total ? (progresso.lidas / progresso.total) * 100 : 0}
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

        {etapa === 2 ? (
          <div className="grid gap-3">
            <div className="grid gap-1 text-sm">
              <p>
                <b>{plano.prontas.length}</b> turmas com curso cadastrado ·{" "}
                <b>{plano.prontas.reduce((s, t) => s + t.aulas.length, 0)}</b> aulas prontas para
                entrar.
              </p>
              {plano.cursosFaltando.length ? (
                <p>
                  <b>{plano.cursosFaltando.length}</b> cursos do PDF ainda não estão no cadastro.
                  Sem eles,{" "}
                  <b>
                    {plano.cursosFaltando.reduce((s, c) => s + c.aulas, 0)} aulas{" "}
                    {plano.cursosFaltando.reduce((s, c) => s + c.aulas, 0) === 1 ? "fica" : "ficam"}{" "}
                    para fora
                  </b>
                  . Confira a sigla — depois de criada, ela não muda mais.
                </p>
              ) : null}
              {plano.semGrade.length ? (
                <p className="text-muted-foreground">
                  {plano.semGrade.length}{" "}
                  {plano.semGrade.length === 1 ? "turma anunciada" : "turmas anunciadas"} sem nenhuma
                  aula no PDF ficam de fora — não vale cadastrar curso por elas.
                </p>
              ) : null}
              {plano.ambiguas.length ? (
                <p className="text-muted-foreground">
                  {plano.ambiguas.length}{" "}
                  {plano.ambiguas.length === 1 ? "turma tem" : "turmas têm"} célula que o leitor não
                  separou com certeza. Entram igual e ficam listadas para conferir depois.
                </p>
              ) : null}
            </div>

            {plano.cursosFaltando.length ? (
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
                    {plano.cursosFaltando.map((curso) => {
                      const edicao = edicaoDe(curso);
                      const possivel = curso.possivel;
                      const vinculado = possivel !== null && edicao.vincular === possivel.sigla;
                      return (
                        <tr key={curso.nome} className="border-b last:border-b-0">
                          <td className="px-2 py-1.5">
                            <input
                              type="checkbox"
                              checked={edicao.marcado}
                              onChange={(e) => editar(curso, { marcado: e.target.checked })}
                              aria-label={`cadastrar ${curso.nome}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            {possivel && vinculado ? (
                              <span className="font-mono text-xs">{possivel.sigla}</span>
                            ) : (
                              <Input
                                value={edicao.sigla}
                                onChange={(e) => editar(curso, { sigla: e.target.value })}
                                className="h-8 px-2 font-mono"
                                aria-label={`sigla de ${curso.nome}`}
                              />
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            {curso.nome}
                            {possivel ? (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-warning-foreground">
                                {vinculado ? (
                                  <span>
                                    vai usar <b>{possivel.nome}</b> do cadastro
                                  </span>
                                ) : (
                                  <span>
                                    parece ser <b>{possivel.nome}</b> do cadastro
                                  </span>
                                )}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-1.5 text-[11px]"
                                  onClick={() =>
                                    editar(curso, {
                                      vincular: vinculado ? null : possivel.sigla,
                                    })
                                  }
                                >
                                  {vinculado
                                    ? `criar ${curso.sigla} mesmo assim`
                                    : `usar ${possivel.sigla}`}
                                </Button>
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5">
                            {possivel && vinculado ? (
                              <span className="text-xs text-muted-foreground">já cadastrado</span>
                            ) : (
                              <>
                                <select
                                  value={edicao.nivel ?? ""}
                                  onChange={(e) =>
                                    editar(curso, {
                                      nivel: e.target.value === "" ? null : (e.target.value as NivelCurso),
                                    })
                                  }
                                  aria-label={`nível de ${curso.nome}`}
                                  className="h-8 w-full rounded-md border border-input bg-transparent px-2"
                                >
                                  <option value="">— escolher —</option>
                                  {NIVEIS.map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))}
                                </select>
                                {curso.nivel === null ? (
                                  <span className="text-[11px] text-warning-foreground">
                                    o título não dizia
                                  </span>
                                ) : null}
                              </>
                            )}
                          </td>
                          <td className="px-2 py-1.5 tabular-nums">{curso.turmas}</td>
                          <td className="px-2 py-1.5 tabular-nums">{curso.aulas}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <Button type="button" size="sm" disabled={semNivel.length > 0} onClick={() => void escrever(true)}>
                {`Importar tudo (${aulasTotais} aulas)`}
              </Button>
              {semNivel.length > 0 ? (
                <span className="text-xs text-warning-foreground">
                  {`${semNivel.length} ${semNivel.length === 1 ? "curso" : "cursos"} sem nível: ${semNivel
                    .map((c) => c.nome)
                    .join(", ")}`}
                </span>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => setEtapa(4)}>
                Revisar turma por turma
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onDescartar}>
                Descartar
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">
                {turmas.length} turmas · {aulasTotais} aulas lidas
              </span>
            </div>
          </div>
        ) : null}

        {etapa === 3 && registro ? (
          <div className="grid gap-3">
            {avisoPersistencia ? (
              <Notice tom="atencao" titulo="Gravado só neste navegador.">
                {avisoPersistencia}
              </Notice>
            ) : null}
            <Notice tom="ok" titulo={`Versão ${registro.versao} registrada.`}>
              {`${registro.aulas} aulas de ${registro.turmas} turmas entraram na grade.`}
              {registro.criados.length
                ? ` Cursos criados: ${registro.criados.join(", ")}.`
                : ""}
              {registro.recusas.length ? ` Não foi possível: ${registro.recusas.join("; ")}.` : ""}
            </Notice>

            {pendentes.length ? (
              <div className="grid gap-2">
                <p className="text-sm">
                  <b>{pendentes.length}</b>{" "}
                  {pendentes.length === 1
                    ? "turma tem célula que precisa ser conferida"
                    : "turmas têm célula que precisa ser conferida"}
                  .
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {pendentes.map((t, i) => (
                    <Button
                      key={chaveTurma(t)}
                      type="button"
                      variant={pendencia === i ? "default" : "outline"}
                      size="sm"
                      onClick={() => setPendencia(i)}
                    >
                      {`${t.codigo} · ${t.turno ?? "sem turno"}`}
                    </Button>
                  ))}
                </div>
                {pendencia !== null && pendentes[pendencia] ? (
                  <ConferenciaTurma
                    turma={pendentes[pendencia]}
                    indice={pendencia + 1}
                    total={pendentes.length}
                    decisao={null}
                    onAprovar={() => {}}
                    onPular={() => {}}
                    onCadastrarCurso={() => {}}
                    modo="inspecionar"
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

        {etapa === 4 ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIndice((i) => Math.max(0, i - 1))}
                disabled={indice === 0}
                aria-label="Turma anterior"
              >
                ‹
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIndice((i) => Math.min(turmas.length - 1, i + 1))}
                disabled={indice === turmas.length - 1}
                aria-label="Próxima turma"
              >
                ›
              </Button>
              <span className="text-sm text-muted-foreground">
                {aprovadas} aprovada{aprovadas === 1 ? "" : "s"} · {puladas} pulada
                {puladas === 1 ? "" : "s"} · {turmas.length - decididas} sem decisão
              </span>
              {aprovaveis.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDecisoes((d) => {
                      const novos = { ...d };
                      for (const t of aprovaveis) {
                        const chave = chaveTurma(t);
                        if (decisoesEficazes[chave] !== "pulada") novos[chave] = "aprovada";
                      }
                      return novos;
                    })
                  }
                >
                  {`Aprovar as ${aprovaveis.length} sem problema`}
                </Button>
              ) : null}
            </div>

            {atual ? (
              <ConferenciaTurma
                turma={atual}
                indice={indice + 1}
                total={turmas.length}
                decisao={decisoesEficazes[chaveTurma(atual)] ?? null}
                onAprovar={(chave) => setDecisoes((d) => ({ ...d, [chave]: "aprovada" }))}
                onPular={(chave) => setDecisoes((d) => ({ ...d, [chave]: "pulada" }))}
                onCadastrarCurso={() =>
                  setErro("Para cadastrar curso e importar o resto, volte ao plano de importação.")
                }
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Este PDF não trouxe nenhuma turma de horário — só páginas de capa.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEtapa(2)}>
                Voltar ao plano
              </Button>
              <Button type="button" size="sm" className="ml-auto" onClick={() => void escrever(false)}>
                Gravar só as aprovadas
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
