"use client";

import { useMemo, useState } from "react";
import { FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileDrop } from "@/components/shared/file-drop";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import { WizardSteps } from "@/components/shared/wizard-steps";

import { aplicarHorarioOficial } from "@/components/classes/store";
import { usuario } from "@/components/layout/header-data";
import { converterPaginas } from "@/lib/horario-oficial/conversor";

import { registrarImportacaoHorario } from "./schedule-store";
import { gruposDaConferencia, resumoConferencia } from "./pdf-logica";
import { lerPdfLocal, type ResultadoLeitura } from "@/lib/horario-oficial/leitura";

const ETAPAS = ["Selecionar PDF", "Conferir antes de gravar"];
const MAX_LISTAS = 12;

function tamanho(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function ImportarPdfButton() {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAberto(true)}>
        <FileText />
        Importar PDF do horário oficial
      </Button>
      {aberto ? <ImportarPdfDialog onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function ImportarPdfDialog({ onFechar }: { onFechar: () => void }) {
  const [etapa, setEtapa] = useState<0 | 1>(0);
  const [nome, setNome] = useState("");
  const [paginas, setPaginas] = useState("todas");
  const [extracao, setExtracao] = useState<ResultadoLeitura | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  const resultado = useMemo(
    () => (extracao ? converterPaginas(extracao.paginas) : null),
    [extracao],
  );
  const resumo = resultado ? resumoConferencia(resultado) : null;
  const grupos = resultado ? gruposDaConferencia(resultado.aulas) : [];

  async function receber(arquivoRecebido: File | undefined) {
    if (!arquivoRecebido) return;
    setNome(arquivoRecebido.name);
    if (!/\.pdf$/i.test(arquivoRecebido.name)) {
      setErro("Envie o PDF do horário oficial que o sistema aSc gera.");
      setExtracao(null);
      return;
    }
    setErro("");
    setCarregando(true);
    try {
      setExtracao(await lerPdfLocal(arquivoRecebido, paginas.trim() || "todas"));
      setEtapa(1);
    } catch (e) {
      setExtracao(null);
      setErro(e instanceof Error ? e.message : "Não foi possível ler o PDF.");
    } finally {
      setCarregando(false);
    }
  }

  function descartar() {
    setEtapa(0);
    setNome("");
    setExtracao(null);
    setErro("");
  }

  function gravar() {
    if (!resultado || !extracao) return;
    const { mudancas } = aplicarHorarioOficial(resultado.aulas.map((a) => a.aula));
    registrarImportacaoHorario({
      arquivo: extracao.arquivo.nome,
      paginas: extracao.totalPaginas,
      por: usuario.nome,
      mudancas,
    });
    onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Importar horário oficial em PDF</DialogTitle>
          <DialogDescription>
            O PDF que o sistema aSc gera, página por turma. Nada entra na grade até você
            confirmar.
          </DialogDescription>
        </DialogHeader>

        <WizardSteps etapas={ETAPAS} atual={etapa} />

        {etapa === 0 ? (
          <div className="grid gap-3.5">
            <FileDrop
              rotulo="Arraste o PDF do horário oficial aqui"
              dica="O horário em PDF exportado do aSc. A leitura acontece no seu navegador; o arquivo não é enviado a servidor nenhum."
              aceito=".pdf,application/pdf"
              onArquivo={receber}
            />

            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Páginas a ler</span>
              <Input
                value={paginas}
                onChange={(e) => setPaginas(e.target.value)}
                placeholder="todas, 2, 2-4, 2,3,43"
                aria-label="Páginas a ler"
                className="h-9 bg-card"
              />
              <span className="text-[13px] text-muted-foreground">
                Use intervalos para conferir uma parte do arquivo antes do resto.
              </span>
            </label>

            {erro ? (
              <Notice tom="critico" titulo="O PDF não pôde ser lido.">
                {erro}
              </Notice>
            ) : null}
            {carregando ? (
              <div role="status" className="text-sm text-muted-foreground">
                Lendo o PDF…
              </div>
            ) : null}

            <DialogFooter>
              <span className="mr-auto text-sm text-muted-foreground">
                {nome || "Nenhum arquivo selecionado"}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onFechar}>
                Cancelar
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="grid gap-3.5">
            {extracao && resumo ? (
              <Notice tom="ok" titulo={`PDF lido: ${extracao.totalPaginas} ${extracao.totalPaginas === 1 ? "página" : "páginas"}.`}>
                {resumo.aulas} {resumo.aulas === 1 ? "aula" : "aulas"} em {resumo.turmas}{" "}
                {resumo.turmas === 1 ? "turma" : "turmas"}
                {resumo.ignoradas
                  ? `, ${resumo.ignoradas} ${resumo.ignoradas === 1 ? "página de capa ignorada" : "páginas de capa ignoradas"}`
                  : ""}
                . {extracao.arquivo.nome} · {tamanho(extracao.arquivo.bytes)} ·{" "}
                {extracao.arquivo.sha256.slice(0, 12)}…
              </Notice>
            ) : null}

            {resumo?.revisar ? (
              <Notice tom="atencao" titulo={`${resumo.revisar} ${resumo.revisar === 1 ? "célula sai marcada para revisar" : "células saem marcadas para revisar"}.`}>
                A célula entra na grade mesmo assim, com o texto do PDF na nota. O acerto é na
                tela da turma, não aqui.
              </Notice>
            ) : null}

            {resumo?.descompassos ? (
              <Notice
                tom="info"
                titulo={`${resumo.descompassos} ${resumo.descompassos === 1 ? "aula tem o relógio da margem diferente do semestre configurado" : "aulas têm o relógio da margem diferente do semestre configurado"}.`}
              >
                A aula entrou no slot certo (a Nª aula do turno). Se o PDF é a referência, ajuste
                as faixas do semestre em Preparação — corrigir uma vez aqui vale para todas.
              </Notice>
            ) : null}

            {resultado?.problemas.length ? (
              <Notice tom="critico" titulo={`${resultado.problemas.length} ${resultado.problemas.length === 1 ? "problema impede aquela aula de entrar" : "problemas impedem aquelas aulas de entrar"}.`}>
                <ul className="mt-1 grid gap-0.5">
                  {resultado.problemas.slice(0, MAX_LISTAS).map((p) => (
                    <li key={`${p.pagina}-${p.turma}-${p.motivo}`}>
                      Página {p.pagina}
                      {p.turma ? ` · ${p.turma}` : ""}: {p.motivo}
                    </li>
                  ))}
                  {resultado.problemas.length > MAX_LISTAS ? (
                    <li>… e mais {resultado.problemas.length - MAX_LISTAS}.</li>
                  ) : null}
                </ul>
              </Notice>
            ) : null}

            {resultado?.turmasSemAula.length ? (
              <Notice tom="info" titulo={`${resultado.turmasSemAula.length} ${resultado.turmasSemAula.length === 1 ? "turma tem grade vazia" : "turmas têm grade vazia"}.`}>
                {resultado.turmasSemAula.slice(0, MAX_LISTAS).join(", ")}
                {resultado.turmasSemAula.length > MAX_LISTAS ? ", …" : ""}
              </Notice>
            ) : null}

            <div className="grid max-h-[45vh] gap-2 overflow-auto">
              {grupos.map((grupo) => (
                <details key={grupo.chave} open={grupo.aulas.length <= 12}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <b>{grupo.codigo}</b>
                    <span className="text-muted-foreground">
                      {grupo.curso} · {grupo.turno} · {grupo.aulas.length}{" "}
                      {grupo.aulas.length === 1 ? "aula" : "aulas"}
                    </span>
                    {grupo.revisar ? (
                      <StatusChip tom="atencao">
                        {grupo.revisar} {grupo.revisar === 1 ? "a revisar" : "a revisar"}
                      </StatusChip>
                    ) : null}
                    {/* O curso vem do cadastro; sem o título do PDF ao lado, um casamento
                        errado pela normalização aparece como nome plausível. */}
                    <span className="w-full text-xs text-muted-foreground">
                      no PDF: “{grupo.aulas[0]?.tituloVerbatim}”
                    </span>
                  </summary>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[46px]">Pg</TableHead>
                        <TableHead className="w-[90px]">Dia</TableHead>
                        <TableHead className="w-[60px]">Faixa</TableHead>
                        <TableHead>Disciplina</TableHead>
                        <TableHead>Docente</TableHead>
                        <TableHead>Local</TableHead>
                        <TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grupo.aulas.map((a, i) => (
                        <TableRow
                          key={`${a.aula.dia}-${a.aula.faixa}-${i}`}
                          className={a.estado === "revisar" ? "bg-warning-bg/60" : undefined}
                        >
                          <TableCell className="tabular-nums text-muted-foreground">
                            {a.pagina}
                          </TableCell>
                          <TableCell>{a.aula.dia}</TableCell>
                          <TableCell className="tabular-nums">{a.aula.faixa}</TableCell>
                          <TableCell>{a.aula.disciplina}</TableCell>
                          <TableCell className="text-[13px]">{a.aula.docente}</TableCell>
                          <TableCell className="text-[13px]">{a.aula.local || "—"}</TableCell>
                          <TableCell className="text-[13px]">
                            {a.estado === "revisar" ? (
                              <span className="text-warning-foreground">
                                a revisar
                                {a.nota ? (
                                  <span className="ml-1 text-muted-foreground">· {a.nota}</span>
                                ) : null}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                {a.acao === "atualiza" ? "atualiza" : "inclui"}
                                {a.nota ? ` · ${a.nota}` : ""}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </details>
              ))}
            </div>

            <DialogFooter>
              <span className="mr-auto text-sm text-muted-foreground">
                {resultado?.aulas.length ?? 0} aulas prontas
              </span>
              <Button type="button" variant="outline" size="sm" onClick={descartar}>
                Descartar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!resultado?.aulas.length}
                onClick={gravar}
              >
                Gravar {resultado?.aulas.length ?? 0}{" "}
                {resultado?.aulas.length === 1 ? "aula" : "aulas"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
