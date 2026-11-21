"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { WizardSteps } from "@/components/shared/wizard-steps";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import type { NivelCurso } from "@/components/registry/registry-data";
import { type ResultadoLeitura, lerPdfLocal } from "@/lib/horario-oficial/leitura";
import { converterPaginas } from "@/lib/horario-oficial/conversor";
import { ExtracaoCancelada } from "@/lib/horario-oficial/extrator";
import { ConferenciaTurma, type DecisaoTurma, chaveTurma } from "./conferencia-turma";
import { FormCursoFaltante } from "./form-curso-faltante";

const ETAPAS = ["Arquivo", "Processando", "Conferir", "Gravar"];

/**
 * Turma que pode ser aprovada sem ninguém olhar: grade lida limpa, curso já cadastrado e nenhum
 * desacordo de relógio. Qualquer uma dessas falhas tira a turma do lote — aprovar em bloco o que
 * precisa de julgamento é exatamente o jeito como um import errado entra silenciosamente.
 */
function aprovavelEmBloco(t: {
  situacao: string;
  cursoSigla: string | null;
  aulas: { descompasso: unknown; estado: string }[];
}): boolean {
  return (
    t.situacao === "ok" &&
    t.cursoSigla !== null &&
    !t.aulas.some((a) => a.descompasso !== null || a.estado !== "ok")
  );
}

/**
 * Importação do PDF do horário oficial, uma turma por vez. O PDF é lido no navegador, nada sai
 * da máquina, e nada é escrito até a pessoa decidir turma por turma.
 */
export function ImportarPdfFluxo({
  arquivo,
  onDescartar,
}: {
  arquivo: File;
  onDescartar: () => void;
}) {
  const [etapa, setEtapa] = useState<0 | 1 | 2>(0);
  const [progresso, setProgresso] = useState<{ lidas: number; total: number } | null>(null);
  const [extracao, setExtracao] = useState<ResultadoLeitura | null>(null);
  const [erro, setErro] = useState("");
  const [decisoes, setDecisoes] = useState<Record<string, DecisaoTurma>>({});
  const [indice, setIndice] = useState(0);
  const [cadastro, setCadastro] = useState<{ nome: string; nivel: NivelCurso | null } | null>(null);
  // Cadastrar um curso muda o contexto do conversor; sem re-derivar, a turma continuaria "problema".
  const [versaoCadastro, setVersaoCadastro] = useState(0);
  const controller = useRef<AbortController | null>(null);

  const conversao = useMemo(
    () => (extracao ? converterPaginas(extracao.paginas) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extracao, versaoCadastro],
  );
  const turmas = useMemo(() => conversao?.turmas ?? [], [conversao]);

  // O grupo sem turno (curso não cadastrado, grade vazia) vira grupos por turno quando o curso é
  // cadastrado. Sem levar a decisão junto, a aprovação ficaria órfã e a turma voltaria pendente.
  const decisoesEficazes = useMemo(() => {
    const validas = new Set(turmas.map(chaveTurma));
    const eficazes: Record<string, DecisaoTurma> = {};
    for (const [chave, decisao] of Object.entries(decisoes)) {
      if (validas.has(chave)) {
        eficazes[chave] = decisao;
        continue;
      }
      const codigo = chave.slice(0, chave.indexOf("|"));
      const herdeiras = turmas.filter((t) => chaveTurma(t).startsWith(`${codigo}|`));
      if (herdeiras.length === 1) eficazes[chaveTurma(herdeiras[0])] = decisao;
    }
    return eficazes;
  }, [decisoes, turmas]);

  const aprovaveis = useMemo(() => turmas.filter(aprovavelEmBloco), [turmas]);
  const atual = turmas[indice];

  // Setas do teclado navegam entre turmas: a mão fica no teclado enquanto se confere a lista.
  useEffect(() => {
    if (etapa !== 2 || turmas.length < 2) return;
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
      // Cancelar é decisão, não erro: volta para o arquivo sem aviso vermelho.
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

  function cancelarLeitura() {
    controller.current?.abort();
  }

  function decidir(chave: string, decisao: DecisaoTurma) {
    setDecisoes((d) => ({ ...d, [chave]: decisao }));
  }

  function aprovarLote() {
    setDecisoes((d) => {
      const novos = { ...d };
      for (const t of aprovaveis) {
        const chave = chaveTurma(t);
        // Quem pulou uma turma decidiu; o lote não desfaz decisão contrária.
        if (novos[chave] !== "pulada") novos[chave] = "aprovada";
      }
      return novos;
    });
  }

  function cursoCriado() {
    setCadastro(null);
    setVersaoCadastro((v) => v + 1);
  }

  const decididas = Object.keys(decisoesEficazes).length;
  const puladas = Object.values(decisoesEficazes).filter((d) => d === "pulada").length;
  const aprovadas = Object.values(decisoesEficazes).filter((d) => d === "aprovada").length;

  return (
    <SectionCard>
      <div className="grid gap-3.5 px-6 py-5">
        <WizardSteps etapas={ETAPAS} atual={etapa} />

        {erro ? (
          <Notice tom="critico" titulo="A leitura do PDF falhou.">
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
              conferir.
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
              <Button type="button" variant="outline" size="sm" onClick={cancelarLeitura}>
                Cancelar leitura
              </Button>
            </div>
          </div>
        ) : null}

        {etapa === 2 && atual ? (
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
                <Button type="button" variant="outline" size="sm" onClick={aprovarLote}>
                  {`Aprovar as ${aprovaveis.length} sem problema`}
                </Button>
              ) : null}
            </div>

            {cadastro ? (
              <FormCursoFaltante
                cursoNoPdf={cadastro.nome}
                nivelDoPdf={cadastro.nivel}
                onCriado={cursoCriado}
                onCancelar={() => setCadastro(null)}
              />
            ) : null}

            <ConferenciaTurma
              turma={atual}
              indice={indice + 1}
              total={turmas.length}
              decisao={decisoesEficazes[chaveTurma(atual)] ?? null}
              onAprovar={(chave) => decidir(chave, "aprovada")}
              onPular={(chave) => decidir(chave, "pulada")}
              onCadastrarCurso={(cursoNoPdf) => setCadastro({ nome: cursoNoPdf, nivel: atual.nivel })}
            />
          </div>
        ) : null}

        {etapa === 2 && !atual ? (
          <p className="text-sm text-muted-foreground">
            Este PDF não trouxe nenhuma turma de horário — só páginas de capa.
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
