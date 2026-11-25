"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { horario } from "@aloca/contracts";

import { EmptyState } from "@/components/shared/empty-state";
import { FileDrop } from "@/components/shared/file-drop";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ConversionContext } from "@/lib/official-schedule/converter";
import { montar, type SemestreDaImportacao } from "@/lib/official-schedule/payload";
import type { Resultado } from "@/lib/server/resultado";

import { type AcoesDaImportacaoDoHorario, PdfImportFlow, SEM_SEMESTRE } from "./pdf-import-flow";
import { VersionChanges } from "./version-changes";

export type AcoesDoHorario = AcoesDaImportacaoDoHorario & {
  /** Lê a planilha no servidor: as aulas que entram e as linhas com problema. */
  lerPlanilha: (dados: FormData) => Promise<Resultado<horario.LeituraDaPlanilhaDoHorario>>;
};

const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", dateStyle: "short", timeStyle: "short" });

/**
 * O horário oficial do semestre da tela, pelo banco (RF024 a RF027): a importação do PDF ou da planilha
 * modelo, sempre com a prévia do serviço antes de gravar, e as versões já importadas. As mudanças de uma
 * versão aparecem logo depois de importá-la: o banco guarda as versões, não a lista de mudanças de cada uma.
 */
export function SchedulePanel({
  initialTab: abaInicial = "importacao",
  semestre,
  contexto,
  versoes,
  erro,
  acoes,
}: {
  initialTab?: string;
  /** O semestre da tela; nulo sem um, e então a importação não grava. */
  semestre: SemestreDaImportacao | null;
  /** O cadastro do banco para conferir o PDF; nulo quando não pôde ser lido. */
  contexto: ConversionContext | null;
  /** As versões do semestre; nulas quando a leitura foi recusada. */
  versoes: horario.VersaoDoHorario[] | null;
  erro?: string;
  acoes: AcoesDoHorario;
}) {
  const [tab, setTab] = useState(abaInicial);
  const [ultima, setUltima] = useState<horario.ResultadoDaImportacao | null>(null);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="importacao">Importação</TabsTrigger>
        <TabsTrigger value="versao">Nova versão do horário</TabsTrigger>
      </TabsList>

      <TabsContent value="importacao">
        <ImportTab semestre={semestre} contexto={contexto} versoes={versoes} erro={erro} acoes={acoes} onGravado={setUltima} />
      </TabsContent>

      <TabsContent value="versao">
        {ultima ? (
          <VersionChanges resultado={ultima} />
        ) : (
          <SectionCard>
            <EmptyState
              titulo="Nenhuma importação nesta visita"
              texto="As mudanças de uma versão aparecem aqui logo depois de importá-la. O banco guarda as versões, mas não a lista de mudanças de cada uma; antes de gravar, a importação mostra a prévia."
            />
          </SectionCard>
        )}
      </TabsContent>
    </Tabs>
  );
}

function ImportTab({
  semestre,
  contexto,
  versoes,
  erro,
  acoes,
  onGravado,
}: {
  semestre: SemestreDaImportacao | null;
  contexto: ConversionContext | null;
  versoes: horario.VersaoDoHorario[] | null;
  erro?: string;
  acoes: AcoesDoHorario;
  onGravado: (resultado: horario.ResultadoDaImportacao) => void;
}) {
  const [pdf, setPdf] = useState<File | null>(null);
  const [planilha, setPlanilha] = useState<File | null>(null);
  const [recusa, setRecusa] = useState("");

  function receber(arquivo: File | undefined) {
    if (!arquivo) return;
    setRecusa("");
    if (/\.pdf$/i.test(arquivo.name)) {
      if (!contexto) return setRecusa("O cadastro não pôde ser lido, e sem ele o PDF não se confere. Tente de novo.");
      return setPdf(arquivo);
    }
    if (/\.(xlsx|csv)$/i.test(arquivo.name)) return setPlanilha(arquivo);
    setRecusa("Envie o PDF do horário oficial ou a planilha modelo (XLSX ou CSV).");
  }

  return (
    <div className="grid gap-4">
      {!semestre ? (
        <Notice tom="atencao" titulo="A importação não tem onde gravar.">
          {SEM_SEMESTRE}
        </Notice>
      ) : null}

      {pdf && contexto ? (
        <PdfImportFlow arquivo={pdf} onDiscard={() => setPdf(null)} semestre={semestre} contexto={contexto} acoes={acoes} onGravado={onGravado} />
      ) : planilha ? (
        <SpreadsheetFlow arquivo={planilha} semestre={semestre} acoes={acoes} onGravado={onGravado} onDescartar={() => setPlanilha(null)} />
      ) : (
        <SectionCard>
          <div className="grid gap-3.5 px-6 py-5">
            <FileDrop
              rotulo="Arraste o horário oficial aqui"
              dica="O PDF que o aSc exporta, ou a planilha modelo (XLSX ou CSV)."
              aceito=".pdf,.xlsx,.csv"
              onArquivo={receber}
            />
            <div>
              <Button asChild variant="ghost" size="sm">
                <a href="/api/planilhas-modelo/horario-oficial" download>
                  <Download />
                  Baixar planilha modelo
                </a>
              </Button>
            </div>
            {recusa ? (
              <Notice tom="critico" titulo="O arquivo não pôde ser usado.">
                {recusa}
              </Notice>
            ) : null}
          </div>
        </SectionCard>
      )}

      <SectionCard>
        <SectionTitle titulo="Importações deste semestre" />
        {!versoes ? (
          <div className="px-6 pb-5">
            <Notice tom="critico" titulo="Não deu para ler as versões do horário.">
              {erro ?? "Tente de novo."}
            </Notice>
          </div>
        ) : versoes.length === 0 ? (
          <p className="px-6 pb-5 text-sm text-muted-foreground">Nenhuma versão importada neste semestre.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[36%]">Arquivo</TableHead>
                <TableHead className="w-[14%]">Formato</TableHead>
                <TableHead className="w-[30%]">Enviado em</TableHead>
                <TableHead>Versão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versoes.map((v) => (
                <TableRow key={v.versionNumber}>
                  <TableCell className="font-mono text-[13px]">{v.arquivo}</TableCell>
                  <TableCell>{v.formato === "pdf" ? "PDF" : "Planilha"}</TableCell>
                  <TableCell className="text-[13px]">
                    {quando.format(new Date(v.em))} <span className="text-muted-foreground">por {v.por}</span>
                  </TableCell>
                  <TableCell>
                    <StatusChip tom={v.versionNumber > 1 ? "info" : "neutro"}>versão {v.versionNumber}</StatusChip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </div>
  );
}

/**
 * A planilha modelo do horário, lida no servidor como o leitor do PDF lê (RF025): as aulas que entram, as
 * linhas com problema, a prévia da versão e só então a gravação. A planilha é sempre parcial: deixar uma
 * turma de fora não a encerra.
 */
function SpreadsheetFlow({
  arquivo,
  semestre,
  acoes,
  onGravado,
  onDescartar,
}: {
  arquivo: File;
  semestre: SemestreDaImportacao | null;
  acoes: AcoesDoHorario;
  onGravado: (resultado: horario.ResultadoDaImportacao) => void;
  onDescartar: () => void;
}) {
  const [leitura, setLeitura] = useState<horario.LeituraDaPlanilhaDoHorario | null>(null);
  const [previa, setPrevia] = useState<{ payload: horario.ImportacaoDoHorario; resultado: horario.ResultadoDaImportacao } | null>(null);
  const [gravada, setGravada] = useState<horario.ResultadoDaImportacao | null>(null);
  const [erro, setErro] = useState("");
  const [trabalhando, setTrabalhando] = useState(false);

  async function rodar<T>(fazer: () => Promise<Resultado<T>>, depois: (dados: T) => void) {
    setTrabalhando(true);
    setErro("");
    try {
      const r = await fazer();
      if (r.ok) depois(r.dados);
      else setErro(r.motivo);
    } catch {
      setErro("O servidor não respondeu. Tente de novo.");
    } finally {
      setTrabalhando(false);
    }
  }

  function ler() {
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    void rodar(() => acoes.lerPlanilha(dados), setLeitura);
  }

  function verPrevia() {
    if (!leitura) return;
    if (!semestre) return setErro(SEM_SEMESTRE);
    const payload = montar(leitura.lessons, arquivo.name, "planilha", { escopo: "parcial", semestre });
    if ("error" in payload) return setErro(payload.error);
    void rodar(() => acoes.previa(payload), (resultado) => setPrevia({ payload, resultado }));
  }

  function confirmar() {
    if (!previa) return;
    void rodar(
      () => acoes.importar(previa.payload),
      (resultado) => {
        setGravada(resultado);
        onGravado(resultado);
      },
    );
  }

  return (
    <SectionCard>
      <div className="grid gap-3.5 px-6 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13px]">{arquivo.name}</span>
          {!leitura ? (
            <Button type="button" size="sm" disabled={trabalhando} onClick={ler}>
              Ler planilha
            </Button>
          ) : null}
          {!gravada ? (
            <Button type="button" variant="ghost" size="sm" onClick={onDescartar}>
              Descartar
            </Button>
          ) : null}
        </div>

        {erro ? (
          <Notice tom="critico" titulo="A importação parou.">
            {erro}
          </Notice>
        ) : null}

        {gravada ? (
          <>
            <Notice tom="ok" titulo={`Versão ${gravada.versao} registrada.`}>
              {`${gravada.mantidas} mantidas · ${gravada.encerradas} encerradas · ${gravada.novas} novas. As mudanças estão na aba Nova versão do horário.`}
            </Notice>
            <div>
              <Button type="button" size="sm" onClick={onDescartar}>
                Concluir
              </Button>
            </div>
          </>
        ) : previa ? (
          <>
            <Notice tom="info" titulo={`Prévia da versão ${previa.resultado.versao}: nada foi gravado ainda.`}>
              {`${previa.payload.lessons.length} aulas da planilha.`}
            </Notice>
            <VersionChanges resultado={previa.resultado} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={trabalhando} onClick={confirmar}>
                Confirmar e gravar
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={trabalhando} onClick={() => setPrevia(null)}>
                Voltar
              </Button>
            </div>
          </>
        ) : leitura ? (
          <>
            <p className="text-sm">
              <b>{leitura.lessons.length}</b> {leitura.lessons.length === 1 ? "aula entra" : "aulas entram"} de <b>{leitura.linhas}</b>{" "}
              {leitura.linhas === 1 ? "linha preenchida" : "linhas preenchidas"}.
            </p>
            {leitura.problemas.length ? (
              <>
                <Notice tom="atencao" titulo={leitura.problemas.length === 1 ? "1 linha não pode entrar." : `${leitura.problemas.length} linhas não podem entrar.`}>
                  O que está certo entra; o que tem problema continua na planilha, para corrigir e importar de novo.
                </Notice>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[64px]">Linha</TableHead>
                      <TableHead>Turma e disciplina</TableHead>
                      <TableHead>Problema</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leitura.problemas.map((p) => (
                      <TableRow key={p.linha}>
                        <TableCell className="tabular-nums text-muted-foreground">{p.linha}</TableCell>
                        <TableCell>{[p.valores.turma, p.valores.disciplina].filter(Boolean).join(" · ")}</TableCell>
                        <TableCell className="text-destructive">{p.problema}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            ) : null}
            <div>
              <Button type="button" size="sm" disabled={trabalhando || leitura.lessons.length === 0} onClick={verPrevia}>
                Ver prévia
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </SectionCard>
  );
}
