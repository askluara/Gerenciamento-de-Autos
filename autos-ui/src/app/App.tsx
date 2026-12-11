import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  AlertTriangle, ArrowLeft, Bell, CalendarDays, Check, ChevronDown,
  Edit3, FilePlus2, FileText, Filter,
  LogOut, MoreHorizontal, Plus, Printer, Search,
  ShieldCheck, Trash2, UploadCloud, UsersRound, X,
} from "lucide-react";

type Screen = "autos" | "novo";
type Status = "Aguardando Defesa" | "Em Defesa" | "Em Parecer" | "Multa Emitida" | "Arquivado" | "Não Apresentou Defesa";
type DbAuto = {
  id_auto: string;
  contribuinte_criado?: boolean;
  numero_auto: string;
  data_auto: string;
  prazo_defesa?: string | null;
  local_ocorrencia?: string | null;
  descricao_detalhada?: string | null;
  status_processo?: string | null;
  fk_fiscal_matricula?: string | null;
  fk_contribuinte_id_contribuinte?: string | null;
  assinatura_autuado?: string | null;
  url_auto?: string | null;

  nome_fantasia?: string | null;
  nome_contribuinte?: string | null;
  cpf?: string | null;
  cnpj?: string | null;
  cnae?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  nome_fiscal?: string | null;

  inicio_fiscalizacao?: string | null;
  fim_fiscalizacao?: string | null;
  tipo_infracao?: string | null;
  base_legal?: string | null;
  valor_base?: number | null;
    infracao?: InfracaoAuto[] | null;

  responsavel_assinou?: boolean | null;
  testemunha_nome?: string | null;
  testemunha_matricula?: string | null;
  observacoes?: string | null;
  imagens_urls?: string[] | null;
};
type Contribuinte = { id_contribuinte: string; nome?: string; razao_social?: string; cpf?: string; cnpj?: string; tipo?: string; rua?: string; numero?: string; bairro?: string };
type Fiscal = { matricula_fiscal: string; nome: string };
type CatalogoInfracao = {
  id_catalogo: number;
  codigo: string;
  descricao: string;
  dispositivo_conduta: string;
  fundamentacao_legal: string;
  ufm_minima: number;
  ufm_maxima: number;
  ativo: boolean;
  categoria?: {
    id_categoria: number;
    nome: string;
  } | null;
};

type InfracaoAuto = {
  id_infracao: string;
  fk_catalogo_infracao: number;
  codigo_catalogo: string;
  categoria_nome?: string | null;
  descricao: string;
  dispositivo_conduta: string;
  fundamentacao_legal: string;
  valor_base: number;
  ufm_minima: number;
  ufm_maxima: number;
};
type Auto = {
  id: string;
  id_auto: string;
  contribuinte: string;
  documento: string;
  contribuinteId: string;
  razaoSocial: string;
  nomeFantasia: string;
  cnae: string;
  rua: string;
  numero: string;
  bairro: string;

  infracao: string;
   infracoes: InfracaoAuto[];
  baseLegal: string;
  data: string;
  dataISO: string;
  local: string;
  fiscal: string;
  fiscalMatricula: string;

  inicioFiscalizacao: string;
  fimFiscalizacao: string;
  responsavelAssinou: boolean | null;
  assinatura: string;
  testemunhaNome: string;
  testemunhaMatricula: string;
  observacoes: string;
  imagens: string[];

  valor: string;
  valor_base?: number | null;
  status: Status;
  descricao: string;
  prazo?: string | null;
  url?: string | null;
};
function podeCadastrarAuto(perfil?: string) {
  return perfil === "FISCAL" || perfil === "ADMINISTRADOR";
}

type Usuario = { login?: string; nome?: string; perfil?: string; matricula_fiscal?: string; matricula_admin?: string };

const statusToUi: Record<string, Status> = {
  "Em Aberto": "Aguardando Defesa", "Defesa Apresentada": "Em Defesa",
  "Em Julgamento": "Em Parecer", "Encerrado com Multa": "Multa Emitida",
  "Arquivado": "Arquivado", "Não Apresentou Defesa": "Não Apresentou Defesa",
};
const statusToDb: Record<Status, string> = {
  "Aguardando Defesa": "Em Aberto", "Em Defesa": "Defesa Apresentada",
  "Em Parecer": "Em Julgamento", "Multa Emitida": "Encerrado com Multa",
  "Arquivado": "Arquivado", "Não Apresentou Defesa": "Não Apresentou Defesa",
};
const statusStyle: Record<Status, string> = {
  "Aguardando Defesa": "border-amber-300 bg-amber-50 text-amber-800",
  "Em Defesa": "border-sky-300 bg-sky-50 text-sky-800",
  "Em Parecer": "border-violet-300 bg-violet-50 text-violet-800",
  "Multa Emitida": "border-rose-300 bg-rose-50 text-rose-800",
  "Arquivado": "border-stone-300 bg-stone-100 text-stone-600",
  "Não Apresentou Defesa": "border-orange-300 bg-orange-50 text-orange-800",
};
const inputClass = "h-11 w-full border border-border bg-white px-3.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10";
const labelClass = "mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground";
const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value?: string | null) => value ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";
const formatDateTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Não informado";
const documentOf = (c?: Contribuinte) => c?.cpf || c?.cnpj || "—";
const nameOf = (c?: Contribuinte) => c?.nome || c?.razao_social || "Contribuinte não identificado";

const onlyDigits = (value: string) => value.replace(/\D/g, "");
function maskDocumento(value: string) {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 11) return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}
function cpfOk(d: string) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); if (((s * 10) % 11) % 10 !== Number(d[n])) return false; }
  return true;
}
function cnpjOk(d: string) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  for (const n of [12, 13]) { const w = n === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2]; let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * w[i]; const r = s % 11; if ((r < 2 ? 0 : 11 - r) !== Number(d[n])) return false; }
  return true;
}
function DocumentoField() {
  const [valor, setValor] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const d = onlyDigits(valor);
  const tipo = d.length === 11 ? "CPF" : d.length === 14 ? "CNPJ" : "";
  const valido = tipo === "CPF" ? cpfOk(d) : tipo === "CNPJ" ? cnpjOk(d) : false;
  useEffect(() => { ref.current?.setCustomValidity(valido ? "" : "Informe um CPF ou CNPJ válido."); }, [valido]);
  useEffect(() => {
    const form = ref.current?.form;
    const limpar = () => setValor("");
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);
  const cor = !d ? "text-muted-foreground" : valido ? "text-emerald-700" : tipo ? "text-destructive" : "text-muted-foreground";
  const dica = !d ? "O sistema identifica automaticamente se é CPF ou CNPJ."
    : valido ? `${tipo} válido. O contribuinte será localizado ou cadastrado automaticamente.`
    : tipo ? `${tipo} inválido. Confira os dígitos.` : "Continue digitando: o CPF tem 11 dígitos e o CNPJ tem 14.";
  return (
    <Field label="CPF ou CNPJ" required>
      <input ref={ref} name="documento" required inputMode="numeric" autoComplete="off" value={valor} onChange={(e) => setValor(maskDocumento(e.target.value))} placeholder="Digite o CPF ou o CNPJ" className={inputClass} />
      <span className={`mt-1.5 block text-xs ${cor}`}>{dica}</span>
    </Field>
  );
}

async function api<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.mensagem || data.erro || `Falha na requisição (${response.status}).`);
  return data as T;
}

function StatusBadge({ status }: { status: Status }) {
  return <span className={`inline-flex whitespace-nowrap border px-2.5 py-1 text-[11px] font-bold ${statusStyle[status] || statusStyle["Aguardando Defesa"]}`}>{status}</span>;
}
function DetailField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 break-words text-sm font-semibold">
        {value || "Não informado"}
      </p>
    </div>
  );
}
function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="block"><span className={labelClass}>{label}{required && <span className="ml-1 text-destructive">*</span>}</span>{children}</label>;
}
function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col gap-5 border-l-4 border-accent pl-5 md:flex-row md:items-end md:justify-between"><div><p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p><h1 className="font-['Segoe_UI'] text-3xl font-bold tracking-tight md:text-4xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p></div>{action && <div className="shrink-0">{action}</div>}</div>;
}
function FormSection({ number, title, description, children }: { number: string; title: string; description: string; children: ReactNode }) {
  return <section className="border border-border bg-card"><div className="flex gap-4 border-b border-border p-5"><span className="font-['Segoe_UI'] text-xs font-bold text-primary">{number}</span><div><h2 className="font-['Segoe_UI'] text-lg font-bold">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div></div><div className="p-5 md:p-6">{children}</div></section>;
}

function CadastroContribuinteModal({ documento, concluir, fechar }: {
  documento: string;
  concluir: (contribuinte: Contribuinte) => void;
  fechar: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const elemento = dialog.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  async function cadastrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    setErro("");
    const dados = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const resultado = await api<{ contribuinte: Contribuinte }>("/api/contribuintes", {
        method: "POST",
        body: JSON.stringify({ ...dados, documento }),
      });
      concluir(resultado.contribuinte);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível cadastrar o contribuinte.");
      setSalvando(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="cadastro-contribuinte-titulo"
      className="fixed inset-0 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-lg border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      onCancel={(event) => { event.preventDefault(); if (!salvando) fechar(); }}>
      <h2 id="cadastro-contribuinte-titulo" className="mb-4 text-xl font-bold">Cadastrar contribuinte</h2>
      <form onSubmit={cadastrar}>
        <fieldset disabled={salvando} className="grid gap-4 sm:grid-cols-2">
          <Field label="CPF ou CNPJ"><input value={documento} readOnly className={inputClass} /></Field>
          <Field label="Nome / Razão social" required><input name="nome" required maxLength={150} className={inputClass} /></Field>
          <Field label="CEP" required><input name="cep" required maxLength={9} inputMode="numeric" className={inputClass} /></Field>
          <Field label="Logradouro / Rua" required><input name="rua" required maxLength={150} className={inputClass} /></Field>
          <Field label="Número"><input name="numero" maxLength={20} className={inputClass} /></Field>
          <Field label="Bairro"><input name="bairro" maxLength={100} className={inputClass} /></Field>
          <Field label="E-mail"><input name="email" type="email" maxLength={150} className={inputClass} /></Field>
          <Field label="Telefone"><input name="telefone" type="tel" maxLength={15} className={inputClass} /></Field>
        </fieldset>
        {erro && <p role="alert" className="mt-4 text-sm text-red-700">{erro}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={salvando} onClick={fechar} className="border border-border px-4 py-2 text-sm font-semibold">Cancelar</button>
          <button type="submit" disabled={salvando} className="bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">{salvando ? "Salvando..." : "Salvar contribuinte"}</button>
        </div>
      </form>
    </dialog>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("autos");
  const [autos, setAutos] = useState<Auto[]>([]);
  const [contribuintes, setContribuintes] = useState<Contribuinte[]>([]);
  const [fiscais, setFiscais] = useState<Fiscal[]>([]);
  const [catalogoInfracoes, setCatalogoInfracoes] = useState<CatalogoInfracao[]>([]);
const [infracoesSelecionadas, setInfracoesSelecionadas] = useState<
  { id_catalogo: number; ufm_aplicada: number }[]
>([]);
const [infracaoCatalogoSelecionada, setInfracaoCatalogoSelecionada] = useState<number | "">("");
const [ufmAplicada, setUfmAplicada] = useState("");
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "Todos">("Todos");
  const [selectedAuto, setSelectedAuto] = useState<Auto | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Auto | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [documentoAuto, setDocumentoAuto] = useState("");
  const [contribuinteAuto, setContribuinteAuto] = useState<Contribuinte | null>(null);
  const [statusBusca, setStatusBusca] = useState<"inicial" | "buscando" | "encontrado" | "ausente" | "erro">("inicial");
  const [erroBusca, setErroBusca] = useState("");
  const [cadastroContribuinteAberto, setCadastroContribuinteAberto] = useState(false);
  const buscaContribuinte = useRef<AbortController | null>(null);

  function showNotice(message: string) { setNotice(message); window.setTimeout(() => setNotice(""), 4000); }

  async function loadAutos(perfil = usuario?.perfil) {
  const rows = await api<DbAuto[]>("/api/autos");

  const options: { contribuintes: Contribuinte[]; fiscais: Fiscal[] } =
    podeCadastrarAuto(perfil)
      ? await api("/api/autos/opcoes")
      : { contribuintes: [], fiscais: [] };
    setContribuintes(options.contribuintes || []);
    setFiscais(options.fiscais || []);
const mapped = (rows || []).map((row) => {
  const c = (options.contribuintes || []).find(
    (item) => item.id_contribuinte === row.fk_contribuinte_id_contribuinte
  );

  const f = (options.fiscais || []).find(
    (item) => item.matricula_fiscal === row.fk_fiscal_matricula
  );

  const documentoOriginal = row.cnpj || row.cpf || documentOf(c);
  const descricaoSalva = row.descricao_detalhada || "";

const description = descricaoSalva.startsWith("Descrição: ")
  ? descricaoSalva
      .slice("Descrição: ".length)
      .split(/\n(?=(?:Enquadramento|Base legal|Período da fiscalização|Responsável assinou|Testemunha|Observações):)/)[0]
  : descricaoSalva;

  return {
    id: row.numero_auto || `AUTO-${row.id_auto}`,
    id_auto: row.id_auto,

    contribuinte: row.nome_fantasia || row.nome_contribuinte || nameOf(c),
    razaoSocial: row.nome_contribuinte || nameOf(c),
    nomeFantasia: row.nome_fantasia || "",
    documento: documentoOriginal && documentoOriginal !== "—"
      ? maskDocumento(documentoOriginal)
      : "—",
    contribuinteId: row.fk_contribuinte_id_contribuinte || "",

    cnae: row.cnae || "",
    rua: row.rua || "",
    numero: row.numero || "",
    bairro: row.bairro || "",

    infracao: row.tipo_infracao || "Não informado",
        infracoes: row.infracao || [],
    baseLegal: row.base_legal || "Não informado",

    data: formatDate(row.data_auto),
    dataISO: row.data_auto?.slice(0, 10) || "",
    local: row.local_ocorrencia || "—",

    fiscal: row.nome_fiscal || f?.nome || row.fk_fiscal_matricula || "—",
    fiscalMatricula: row.fk_fiscal_matricula || "",

    inicioFiscalizacao: row.inicio_fiscalizacao || "",
    fimFiscalizacao: row.fim_fiscalizacao || "",

    responsavelAssinou: row.responsavel_assinou ?? null,
    assinatura: row.assinatura_autuado || "",
    testemunhaNome: row.testemunha_nome || "",
    testemunhaMatricula: row.testemunha_matricula || "",
    observacoes: row.observacoes || "",
    imagens: row.imagens_urls || [],

    valor_base: row.valor_base ?? null,
    valor: row.valor_base != null ? String(row.valor_base) : "—",

    status: statusToUi[row.status_processo || "Em Aberto"] || "Aguardando Defesa",
    descricao: description,
    prazo: row.prazo_defesa,
    url: row.url_auto,
  } satisfies Auto;
});
    setAutos(mapped);
    return mapped;
  }


  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await api<{ logado: boolean; usuario?: Usuario }>("/api/verificar-sessao");
        if (!session.logado) { window.location.replace("/"); return; }
        if (active) setUsuario(session.usuario || null);

const perfil = session.usuario?.perfil;

if (podeCadastrarAuto(perfil)) {
  const catalogo = await api<CatalogoInfracao[]>("/api/catalogo-infracoes");

  if (active) {
    setCatalogoInfracoes(
      (catalogo || []).filter((item) => item.ativo === true)
    );
  }
}

await loadAutos(perfil);
      } catch (error) {
        if (active) showNotice(error instanceof Error ? error.message : "Não foi possível carregar o sistema.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  const filteredAutos = useMemo(() => {
    const term = query.trim().toLowerCase();
    return autos.filter((item) => {
      const matches = [item.id, item.contribuinte, item.documento, item.infracao, item.fiscal, item.local].some((value) => value.toLowerCase().includes(term));
      return matches && (statusFilter === "Todos" || item.status === statusFilter);
    });
  }, [autos, query, statusFilter]);
  const podeCadastrar = podeCadastrarAuto(usuario?.perfil);

  useEffect(() => {
    function atualizarTela() {
      const cadastro = podeCadastrar && window.location.hash === "#cadastrar";
      redefinirContribuinte();
      setInfracoesSelecionadas([]);
      setInfracaoCatalogoSelecionada("");
      setUfmAplicada("");
      setSelectedAuto(null);
      setEditMode(false);
      setScreen(cadastro ? "novo" : "autos");
    }

    atualizarTela();
    window.addEventListener("hashchange", atualizarTela);
    return () => window.removeEventListener("hashchange", atualizarTela);
  }, [podeCadastrar]);

  function navigate(next: Screen) {
    window.location.hash = next === "novo" && podeCadastrar ? "#cadastrar" : "";
  }

  function redefinirContribuinte(documento = "") {
    buscaContribuinte.current?.abort();
    setDocumentoAuto(documento);
    setContribuinteAuto(null);
    setStatusBusca("inicial");
    setErroBusca("");
    setCadastroContribuinteAberto(false);
  }

  async function pesquisarContribuinte() {
    if (!documentoAuto || statusBusca === "buscando") return;
    const controller = new AbortController();
    buscaContribuinte.current = controller;
    setStatusBusca("buscando");
    setContribuinteAuto(null);
    try {
      const { contribuinte } = await api<{ contribuinte: Contribuinte | null }>(
        `/api/autos/contribuinte?documento=${encodeURIComponent(documentoAuto)}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setContribuinteAuto(contribuinte);
      setStatusBusca(contribuinte ? "encontrado" : "ausente");
    } catch (error) {
      if (controller.signal.aborted) return;
      setErroBusca(error instanceof Error ? error.message : "Não foi possível consultar o contribuinte.");
      setStatusBusca("erro");
    }
  }

  async function handleCreateAuto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contribuinteAuto || busy) return;
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const dataInicio = String(form.get("data_inicio") || "");
    const horaInicio = String(form.get("hora_inicio") || "");
    const dataFim = String(form.get("data_fim") || "");
    const horaFim = String(form.get("hora_fim") || "");
    const descricao = String(form.get("descricao_detalhada") || "").trim();


    // Captura dos novos campos do formulário
    const localOcorrencia = String(form.get("local_ocorrencia") || "").trim();

    const assinou = String(form.get("responsavel_assinou") || "");
    const testemunhaNome = String(form.get("testemunha_nome") || "").trim();
    const testemunhaMatricula = String(form.get("testemunha_matricula") || "").trim();
    const observacoes = String(form.get("observacoes") || "").trim();
    const fiscalMatricula = usuario?.perfil === "ADMINISTRADOR"
      ? String(form.get("fiscal_responsavel") || "").trim()
      : usuario?.matricula_fiscal || "";
    if (!fiscalMatricula) {
      showNotice("Informe o fiscal responsável pelo auto.");
      setBusy(false);
      return;
    }
    const numeroAuto = String(form.get("numero_auto") || "").trim();
    const imagens = form.getAll("imagens").filter((item): item is File => item instanceof File && item.size > 0);

    if (new Date(`${dataFim}T${horaFim}`) < new Date(`${dataInicio}T${horaInicio}`)) {
      showNotice("O término da fiscalização não pode ser anterior ao início."); setBusy(false); return;
    }
    if (imagens.length > 6 || imagens.some((file) => !file.type.startsWith("image/") || file.size > 2 * 1024 * 1024)) {
      showNotice("Adicione até 6 imagens, cada uma com no máximo 2 MB."); setBusy(false); return;
    }
    if (infracoesSelecionadas.length === 0) {
  showNotice("Adicione pelo menos uma infração antes de cadastrar o auto.");
  setBusy(false);
  return;
}
    const prazo = new Date(`${dataInicio}T12:00:00`); prazo.setDate(prazo.getDate() + 15);

    try {
      const imagensUrls: string[] = [];
      for (const file of imagens) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1] || ""); reader.onerror = reject; reader.readAsDataURL(file);
        });
        const uploaded = await api<{ url: string }>("/api/autos/imagens", { method: "POST", body: JSON.stringify({ nome: file.name, tipo: file.type, base64 }) });
        imagensUrls.push(uploaded.url);
      }

      const payload = {
        numero_auto: numeroAuto,
        data_auto: dataInicio,
        prazo_defesa: prazo.toISOString().slice(0, 10),
        local_ocorrencia: localOcorrencia,

        descricao_detalhada: descricao,
        status_processo: "Em Aberto",
        fk_fiscal_matricula: fiscalMatricula,
        fk_contribuinte_id_contribuinte: contribuinteAuto.id_contribuinte,
        nome_fantasia: String(form.get("nome_fantasia") || "").trim(),
        documento: documentoAuto,
        cnae: String(form.get("cnae") || "").trim(),
        inicio_fiscalizacao: `${dataInicio}T${horaInicio}:00`,
        fim_fiscalizacao: `${dataFim}T${horaFim}:00`,

        responsavel_assinou: assinou === "Sim",
        assinatura_autuado: assinou,
        testemunha_nome: testemunhaNome || null,
        testemunha_matricula: testemunhaMatricula || null,
        observacoes: observacoes || null,
        infracoes: infracoesSelecionadas.map((item) => ({
  id_catalogo: item.id_catalogo,
  ufm_aplicada: item.ufm_aplicada,
})),
        imagens_urls: imagensUrls,
      };

      const created = await api<DbAuto>("/api/autos", { method: "POST", body: JSON.stringify(payload) });
await loadAutos();

setInfracoesSelecionadas([]);
setInfracaoCatalogoSelecionada("");
setUfmAplicada("");

showNotice(`Auto ${created.numero_auto || payload.numero_auto} cadastrado com sucesso.`);
navigate("autos");
    } catch (error) { showNotice(error instanceof Error ? error.message : "Não foi possível cadastrar o auto."); }
    finally { setBusy(false); }
  }


async function handleUpdateAuto(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (
    !selectedAuto || !podeGerenciarAuto(selectedAuto)
  ) {
    showNotice("Você não tem permissão para editar este auto.");
    return;
  }

  setBusy(true);
  const form = new FormData(event.currentTarget);

  const imagensAtuais = selectedAuto.imagens || [];
  const imagens = form.getAll("imagens").filter(
    (item): item is File => item instanceof File && item.size > 0
  );

  if (
    imagensAtuais.length + imagens.length > 6 ||
    imagens.some(
      (file) => !file.type.startsWith("image/") || file.size > 2 * 1024 * 1024
    )
  ) {
    showNotice("O auto pode ter até 6 imagens, cada uma com no máximo 2 MB.");
    setBusy(false);
    return;
  }

  try {
    const novasImagensUrls: string[] = [];

    for (const file of imagens) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const uploaded = await api<{ url: string }>("/api/autos/imagens", {
        method: "POST",
        body: JSON.stringify({
          nome: file.name,
          tipo: file.type,
          base64,
        }),
      });

      novasImagensUrls.push(uploaded.url);
    }

    const payload = {
      numero_auto: String(form.get("numero_auto") || "").trim(),
      data_auto: String(form.get("data_auto") || ""),
      local_ocorrencia: String(form.get("local_ocorrencia") || "").trim(),


      descricao_detalhada: String(form.get("descricao_detalhada") || "").trim(),
      status_processo: statusToDb[form.get("status_processo") as Status] || "Em Aberto",
      prazo_defesa: String(form.get("prazo_defesa") || "") || null,
      imagens_urls: [...imagensAtuais, ...novasImagensUrls],
    };

    await api(`/api/autos/${selectedAuto.id_auto}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });

    const updatedRows = await loadAutos();
    const updated = updatedRows.find(
      (item) => item.id_auto === selectedAuto.id_auto
    );

    setSelectedAuto(updated || null);
    setEditMode(false);
    showNotice("Auto atualizado com sucesso.");
  } catch (error) {
    showNotice(
      error instanceof Error
        ? error.message
        : "Não foi possível atualizar o auto."
    );
  } finally {
    setBusy(false);
  }
}

  async function confirmDelete() {
    if (!deleteTarget) return;

    if (!podeGerenciarAuto(deleteTarget)) {
      showNotice("Você não tem permissão para excluir este auto.");
      setDeleteTarget(null);
      return;
    }

    setBusy(true);
    try {
      await api(`/api/autos/${deleteTarget.id_auto}`, { method: "DELETE" });
      setDeleteTarget(null); setSelectedAuto(null); await loadAutos(); showNotice("Auto de infração excluído com sucesso.");
    } catch (error) { showNotice(error instanceof Error ? error.message : "Não foi possível excluir o auto."); }
    finally { setBusy(false); }
  }


  async function logout() {
    try { await api("/api/logout"); } finally { window.location.replace("/"); }
  }

const podeGerenciarAuto = (auto: Auto) =>
  usuario?.perfil === "ADMINISTRADOR" || Boolean(
    usuario?.perfil === "FISCAL" &&
    usuario?.matricula_fiscal &&
    usuario.matricula_fiscal === auto.fiscalMatricula
  );
  if (loading) return <div className="grid min-h-screen place-items-center bg-background text-sm font-semibold text-muted-foreground">Carregando suas telas e consultando o banco de dados...</div>;

  return (
    <div className="min-h-screen bg-background font-['Segoe_UI'] text-foreground selection:bg-accent selection:text-accent-foreground">
      <div>
        <header className="sticky top-0 z-20 flex h-[70px] items-center border-b border-[#e2e8f0] bg-white px-4 max-[900px]:pl-16 md:px-7"><div><p className="text-base font-bold text-[#1e293b]">Sistema de Gerenciamento de Autos de Infração</p><p className="text-xs text-[#64748b]">Prefeitura Municipal · Gerência de Posturas</p></div><div className="ml-auto flex items-center gap-3"><div className="text-right"><p className="text-[11px] font-semibold uppercase text-[#64748b]">{usuario?.perfil || "Usuário"}</p><p className="text-xs text-[#334155]">{usuario?.matricula_fiscal || usuario?.matricula_admin || usuario?.login || "Sessão ativa"}</p></div><div className="grid h-9 w-9 place-items-center rounded-full bg-[#2563eb] text-sm font-bold text-white">{(usuario?.nome || usuario?.login || "U").slice(0, 1).toUpperCase()}</div><button onClick={logout} className="ml-1 grid h-9 w-9 place-items-center rounded-md border border-[#e2e8f0] text-[#64748b] hover:bg-slate-50 hover:text-[#1b3899]" title="Encerrar sessão"><LogOut size={17} /></button></div></header>

        <main className="mx-auto max-w-[1500px] px-4 py-7 md:px-8 md:py-10">
          {screen === "autos" && <div><PageHeading eyebrow="Consulta" title="Autos de infração" description="Consulte registros por protocolo, CPF/CNPJ, contribuinte, local ou situação." action={podeCadastrarAuto(usuario?.perfil) ? <button onClick={() => navigate("novo")} className="flex h-11 items-center gap-2 bg-primary px-5 text-sm font-bold text-primary-foreground"><Plus size={17} /> Novo auto</button> : undefined}/><section className="mb-5 border border-border bg-card p-4 md:p-5"><div className="grid gap-3 md:grid-cols-[minmax(260px,1fr)_220px_auto]"><div className="relative"><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nº auto, CPF/CNPJ ou contribuinte" className={`${inputClass} pl-10`} /></div><div className="relative"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as Status | "Todos")} className={`${inputClass} appearance-none pr-9`}><option>Todos</option>{Object.keys(statusStyle).map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" /></div><button onClick={() => { setQuery(""); setStatusFilter("Todos"); }} className="flex h-11 items-center justify-center gap-2 border border-border px-4 text-sm font-bold hover:bg-muted"><Filter size={16} /> Limpar filtros</button></div></section><section className="border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-5 py-4"><p className="text-sm font-bold">{filteredAutos.length} autos encontrados</p><button onClick={() => exportCsv(filteredAutos)} className="text-xs font-bold text-muted-foreground hover:text-primary">Exportar CSV</button></div>{filteredAutos.length ? <AutoTable autos={filteredAutos} onSelect={setSelectedAuto} /> : <div className="py-20 text-center"><Search className="mx-auto mb-4 text-muted-foreground/50" /><p className="font-bold">Nenhum auto encontrado.</p><p className="mt-1 text-sm text-muted-foreground">Revise os critérios e tente novamente.</p></div>}</section></div>}

          {screen === "novo" && <div><button onClick={() => navigate("autos")} className="mb-5 flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-primary"><ArrowLeft size={15} /> Voltar para autos</button><PageHeading eyebrow="Cadastro" title="Novo auto de infração" description="Preencha os dados do estabelecimento, da fiscalização e da ocorrência." />
            <form onSubmit={handleCreateAuto} className="grid gap-6 xl:grid-cols-[1fr_310px]"><div className="space-y-6">
              <FormSection number="00" title="Identificação do auto" description="Informe o número que consta na versão física do documento."><Field label="Número do auto de infração" required><input name="numero_auto" required className={inputClass} placeholder="Digite o número impresso no auto físico" /></Field></FormSection>
              <FormSection number="01" title="Identificação do contribuinte" description="Pesquise pelo CPF ou CNPJ para vincular o cadastro ao auto.">
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="CPF ou CNPJ" required>
                    <input required inputMode="numeric" autoComplete="off" value={documentoAuto} disabled={busy}
                      onChange={(event) => redefinirContribuinte(maskDocumento(event.target.value))}
                      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void pesquisarContribuinte(); } }}
                      placeholder="Digite o CPF ou o CNPJ" className={inputClass} />
                  </Field>
                  <button type="button" disabled={busy || !documentoAuto || statusBusca === "buscando"}
                    onClick={pesquisarContribuinte} className="flex h-11 items-center gap-2 bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60">
                    <Search size={16} /> {statusBusca === "buscando" ? "Pesquisando..." : "Pesquisar"}
                  </button>
                </div>
                {statusBusca === "erro" && <p role="alert" className="mt-3 text-sm text-red-700">{erroBusca}</p>}
                {statusBusca === "ausente" && (
                  <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p role="status">{usuario?.perfil === "ADMINISTRADOR"
                      ? "Contribuinte não encontrado. Cadastre-o para continuar."
                      : "Contribuinte não encontrado. Solicite o cadastro a um administrador para continuar."}</p>
                    {usuario?.perfil === "ADMINISTRADOR" && (
                      <button type="button" onClick={() => setCadastroContribuinteAberto(true)}
                        className="mt-2 font-bold text-primary underline">Cadastrar contribuinte</button>
                    )}
                  </div>
                )}
                {contribuinteAuto && (
                  <div className="mt-4 grid gap-4 rounded-md border border-border bg-muted/40 p-4 md:grid-cols-2">
                    <DetailField label="Nome / Razão social" value={nameOf(contribuinteAuto)} />
                    <DetailField label="Endereço cadastrado" value={[contribuinteAuto.rua, contribuinteAuto.numero, contribuinteAuto.bairro].filter(Boolean).join(", ")} />
                  </div>
                )}
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field label="Nome fantasia"><input name="nome_fantasia" className={inputClass} /></Field>
                  <Field label="CNAE da atividade" required><input name="cnae" required className={inputClass} placeholder="Ex.: 5611-2/01" /></Field>
                </div>
              </FormSection>
              <FormSection number="02" title="Período da fiscalização" description="Registre a data e o horário de início e término da ação fiscal."><div className="grid gap-4 md:grid-cols-2"><Field label="Data de início" required><input name="data_inicio" type="date" required defaultValue={today()} className={inputClass} /></Field><Field label="Hora de início" required><input name="hora_inicio" type="time" required className={inputClass} /></Field><Field label="Data de término" required><input name="data_fim" type="date" required defaultValue={today()} className={inputClass} /></Field><Field label="Hora de término" required><input name="hora_fim" type="time" required className={inputClass} /></Field></div></FormSection>
              <FormSection
  number="03"
  title="Descrição da ocorrência"
  description="Informe o local exato e descreva objetivamente os fatos constatados durante a fiscalização."
>
  <div className="grid gap-4">
    <Field label="Endereço da Infração" required>
      <input
        name="local_ocorrencia"
        required
        className={inputClass}
        placeholder="Endereço / local onde a infração foi cometida"
      />
    </Field>

    <Field label="Descrição" required>
      <textarea
        name="descricao_detalhada"
        required
        rows={4}
        className={inputClass}
        placeholder="Relate os fatos observados, as condições encontradas e demais informações relevantes..."
      />
    </Field>
  </div>
</FormSection>

<FormSection
  number="04"
  title="Infrações do auto"
  description="Selecione uma ou mais infrações do catálogo oficial. Os dados legais serão preenchidos automaticamente."
>
  <div className="space-y-4">
    <Field label="Infração do catálogo">
      <select
        value={infracaoCatalogoSelecionada}
        onChange={(event) => {
          const id = event.target.value ? Number(event.target.value) : "";
          setInfracaoCatalogoSelecionada(id);

          const item = catalogoInfracoes.find(
            (infracao) => infracao.id_catalogo === id
          );

          setUfmAplicada(item ? String(item.ufm_minima) : "");
        }}
        className={inputClass}
      >
        <option value="">Selecione uma infração</option>
        {catalogoInfracoes.map((item) => (
          <option key={item.id_catalogo} value={item.id_catalogo}>
            {item.codigo} - {item.descricao}
          </option>
        ))}
      </select>
    </Field>

    {(() => {
      const item = catalogoInfracoes.find(
        (infracao) => infracao.id_catalogo === infracaoCatalogoSelecionada
      );

      if (!item) return null;

      const valorFixo = item.ufm_minima === item.ufm_maxima;

      return (
        <div className="space-y-3 border border-border bg-muted/30 p-4">
          <p><b>Código:</b> {item.codigo}</p>
          <p><b>Categoria:</b> {item.categoria?.nome || "Não informada"}</p>
          <p><b>Descrição:</b> {item.descricao}</p>
          <p><b>Conduta:</b> {item.dispositivo_conduta}</p>
          <p><b>Fundamentação legal:</b> {item.fundamentacao_legal}</p>

          <Field label="Valor aplicado (UFMs)">
            <input
              type="number"
              min={item.ufm_minima}
              max={item.ufm_maxima}
              step="1"
              value={ufmAplicada}
              disabled={valorFixo}
              onChange={(event) => setUfmAplicada(event.target.value)}
              className={inputClass}
            />
          </Field>

          <p className="text-xs text-muted-foreground">
            {valorFixo
              ? `Valor fixo: ${item.ufm_minima} UFMs.`
              : `Escolha um valor inteiro entre ${item.ufm_minima} e ${item.ufm_maxima} UFMs.`}
          </p>

          <button
            type="button"
            className="bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
            onClick={() => {
              const valor = Number(ufmAplicada);

              if (
                !Number.isInteger(valor) ||
                valor < item.ufm_minima ||
                valor > item.ufm_maxima
              ) {
                showNotice(
                  `Informe um valor inteiro entre ${item.ufm_minima} e ${item.ufm_maxima} UFMs.`
                );
                return;
              }

              if (
                infracoesSelecionadas.some(
                  (infracao) => infracao.id_catalogo === item.id_catalogo
                )
              ) {
                showNotice("Essa infração já foi adicionada ao auto.");
                return;
              }

              setInfracoesSelecionadas((atuais) => [
                ...atuais,
                {
                  id_catalogo: item.id_catalogo,
                  ufm_aplicada: valor,
                },
              ]);

              setInfracaoCatalogoSelecionada("");
              setUfmAplicada("");
            }}
          >
            Adicionar infração
          </button>
        </div>
      );
    })()}

    <div className="space-y-3">
      <h4 className="font-bold">Infrações selecionadas</h4>

      {infracoesSelecionadas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma infração adicionada.
        </p>
      ) : (
        infracoesSelecionadas.map((selecionada) => {
          const item = catalogoInfracoes.find(
            (infracao) => infracao.id_catalogo === selecionada.id_catalogo
          );

          if (!item) return null;

          return (
            <div
              key={selecionada.id_catalogo}
              className="flex items-start justify-between gap-3 border border-border p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold">{item.codigo}</p>
                <p className="text-sm">{item.descricao}</p>
                <p className="text-xs text-muted-foreground">
                  {selecionada.ufm_aplicada} UFMs
                </p>
              </div>

              <button
                type="button"
                className="shrink-0 text-sm font-bold text-red-600"
                onClick={() =>
                  setInfracoesSelecionadas((atuais) =>
                    atuais.filter(
                      (infracao) =>
                        infracao.id_catalogo !== selecionada.id_catalogo
                    )
                  )
                }
              >
                Remover
              </button>
            </div>
          );
        })
      )}
    </div>
  </div>
</FormSection>

              <FormSection number="05" title="Assinatura do responsável" description="Informe se o responsável pelo estabelecimento assinou o auto."><Field label="O responsável assinou o auto?" required><select name="responsavel_assinou" required defaultValue="" className={inputClass}><option value="" disabled>Selecione uma opção</option><option value="Sim">Sim</option><option value="Não">Não</option></select></Field></FormSection>
              <FormSection number="06" title="Testemunha" description="Registre os dados da testemunha, se houver. Preferencialmente outro agente de fiscalização."><div className="grid gap-4 md:grid-cols-2"><Field label="Nome da testemunha"><input name="testemunha_nome" className={inputClass} placeholder="Nome completo" /></Field><Field label="Matrícula da testemunha"><input name="testemunha_matricula" className={inputClass} placeholder="Matrícula funcional" /></Field></div></FormSection>
              <FormSection number="07" title="Agente responsável pela lavratura" description={usuario?.perfil === "ADMINISTRADOR" ? "Selecione o fiscal que lavrou o auto." : "O agente responsável é identificado automaticamente pela sessão autenticada."}>
                {usuario?.perfil === "ADMINISTRADOR" ? (
                  <Field label="Fiscal responsável" required>
                    <select name="fiscal_responsavel" required defaultValue="" className={inputClass}>
                      <option value="" disabled>Selecione o fiscal</option>
                      {fiscais.map((fiscal) => (
                        <option key={fiscal.matricula_fiscal} value={fiscal.matricula_fiscal}>{fiscal.nome} · {fiscal.matricula_fiscal}</option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2"><Field label="Agente de fiscalização"><input readOnly value={fiscais.find((f) => f.matricula_fiscal === usuario?.matricula_fiscal)?.nome || usuario?.nome || "Agente não identificado"} className={`${inputClass} bg-muted`} /></Field><Field label="Matrícula"><input readOnly value={usuario?.matricula_fiscal || "Matrícula não vinculada à sessão"} className={`${inputClass} bg-muted`} /></Field></div>
                )}
              </FormSection>
              <FormSection number="08" title="Observações" description="Acrescente informações complementares relevantes para o processo."><Field label="Observações"><textarea name="observacoes" rows={4} className="w-full resize-y border border-border bg-white p-3.5 text-sm outline-none focus:border-primary" placeholder="Informações adicionais..." /></Field></FormSection>
              <FormSection number="09" title="Imagens da fiscalização" description="Adicione fotografias que documentem a ocorrência (até 6 imagens, 2 MB cada)."><Field label="Adicionar imagens"><input name="imagens" type="file" accept="image/*" multiple className="block w-full border border-dashed border-border bg-muted/30 p-4 text-sm file:mr-4 file:border-0 file:bg-primary file:px-4 file:py-2 file:font-bold file:text-primary-foreground" /></Field><p className="mt-2 text-xs text-muted-foreground">As imagens serão armazenadas no Supabase Storage, no bucket autos-evidencias.</p></FormSection>
            </div><aside><div className="sticky top-24 border border-border bg-card"><div className="border-b border-border p-5"><p className="font-['Segoe_UI'] text-lg font-bold">Resumo da lavratura</p></div><div className="space-y-5 p-5">{[["Número do auto", "Informado pelo fiscal"], ["Agente responsável", usuario?.perfil === "ADMINISTRADOR" ? "Fiscal selecionado no formulário" : fiscais.find((f) => f.matricula_fiscal === usuario?.matricula_fiscal)?.nome || usuario?.nome || "Sessão autenticada"], ["Prazo de defesa", "15 dias após o início"], ["Situação inicial", "Em Aberto"]].map(([label, value]) => <div key={label}><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div>)}<div className="border-l-2 border-amber-500 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"><b>Atenção:</b> confira os dados antes de gerar o auto.</div><button disabled={busy || !contribuinteAuto} type="submit" className="flex h-12 w-full items-center justify-center gap-2 bg-primary text-sm font-bold text-primary-foreground disabled:opacity-60"><FilePlus2 size={18} /> {busy ? "Salvando..." : "Gerar auto"}</button><button
  type="reset"
  onClick={() => {
    redefinirContribuinte();
    setInfracoesSelecionadas([]);
    setInfracaoCatalogoSelecionada("");
    setUfmAplicada("");
  }}
  className="h-11 w-full border border-border text-sm font-bold hover:bg-muted"
>
  Limpar formulário
</button></div></div></aside></form></div>}

        </main>
      </div>


      {screen === "novo" && cadastroContribuinteAberto && usuario?.perfil === "ADMINISTRADOR" && (
        <CadastroContribuinteModal documento={documentoAuto}
          fechar={() => setCadastroContribuinteAberto(false)}
          concluir={(contribuinte) => {
            setContribuinteAuto(contribuinte);
            setStatusBusca("encontrado");
            setCadastroContribuinteAberto(false);
          }} />
      )}


{selectedAuto && (
  <div
  id="auto-impressao-container"
  className="fixed inset-0 z-50 flex justify-end bg-black/40"
    onMouseDown={(event) =>
      event.target === event.currentTarget &&
      (setSelectedAuto(null), setEditMode(false))
    }
  >
    <aside id="auto-impressao" className="h-full w-full max-w-[900px] overflow-y-auto bg-background shadow-2xl">

<div className="sticky top-0 z-10 flex items-center justify-end gap-2 border-b border-border bg-background px-5 py-4 print:hidden">

  {!editMode && (
    <button
      onClick={() => window.print()}
      className="flex items-center gap-2 border border-border px-3 py-2 text-sm font-semibold hover:bg-muted"
    >
      <Printer size={17} />
      Imprimir / Salvar em PDF
    </button>
  )}

  <button
    onClick={() => {
      setSelectedAuto(null);
      setEditMode(false);
    }}
    className="p-2 hover:bg-muted"
  >
    <X size={20} />
  </button>
</div>


      <div className="p-5 md:p-7">
        {!editMode ? (
          <>
            <div className="mb-7 flex flex-wrap items-start justify-between gap-4 print:hidden">
              <div>
                <h2 className="font-['Segoe_UI'] text-2xl font-bold">
                  {selectedAuto.razaoSocial || selectedAuto.contribuinte}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {selectedAuto.documento}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Auto nº {selectedAuto.id}
                </p>
              </div>
              <StatusBadge status={selectedAuto.status} />
            </div>

            <div className="space-y-5">
              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  01 — Identificação do contribuinte
                </h3>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <DetailField label="Razão social / Nome" value={selectedAuto.razaoSocial} />
                  <DetailField label="Nome fantasia" value={selectedAuto.nomeFantasia} />
                  <DetailField label="CPF / CNPJ" value={selectedAuto.documento} />
                  <DetailField label="CNAE" value={selectedAuto.cnae} />
                  <DetailField label="Rua" value={selectedAuto.rua} />
                  <DetailField label="Número" value={selectedAuto.numero} />
                  <DetailField label="Bairro" value={selectedAuto.bairro} />
                </div>
              </section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  02 — Período da fiscalização
                </h3>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <DetailField label="Início" value={formatDateTime(selectedAuto.inicioFiscalizacao)} />
                  <DetailField label="Término" value={formatDateTime(selectedAuto.fimFiscalizacao)} />
                </div>
              </section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  03 — Descrição da ocorrência
                </h3>
                <div className="space-y-4 p-4">
                  <DetailField label="Local da ocorrência" value={selectedAuto.local} />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Descrição detalhada
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-7">
                      {selectedAuto.descricao || "Não informado"}
                    </p>
                  </div>
                </div>
              </section>

<section className="border border-border bg-card">
  <h3 className="border-b border-border p-4 font-bold">
    04 — Infrações do auto
  </h3>

  <div className="space-y-4 p-4">
    {selectedAuto.infracoes.length === 0 ? (
      <p className="text-sm text-muted-foreground">
        Nenhuma infração registrada.
      </p>
    ) : (
      selectedAuto.infracoes.map((item) => (
        <div
          key={item.id_infracao}
          className="space-y-2 border border-border p-4"
        >
          <p className="font-bold">
            {item.codigo_catalogo || "Infração"}
            {item.categoria_nome ? ` — ${item.categoria_nome}` : ""}
          </p>

          <DetailField label="Descrição" value={item.descricao} />
          <DetailField
            label="Conduta"
            value={item.dispositivo_conduta || "Não informada"}
          />
          <DetailField
            label="Fundamentação legal"
            value={item.fundamentacao_legal || "Não informada"}
          />
          <DetailField
            label="Valor aplicado"
            value={`${item.valor_base} UFMs`}
          />
        </div>
      ))
    )}
  </div>
</section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  05 — Assinatura do responsável
                </h3>
                <div className="p-4">
                  <DetailField
                    label="O responsável assinou?"
                    value={
                      selectedAuto.responsavelAssinou === null
                        ? selectedAuto.assinatura || "Não informado"
                        : selectedAuto.responsavelAssinou ? "Sim" : "Não"
                    }
                  />
                </div>
              </section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  06 — Testemunha
                </h3>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <DetailField label="Nome" value={selectedAuto.testemunhaNome} />
                  <DetailField label="Matrícula" value={selectedAuto.testemunhaMatricula} />
                </div>
              </section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  07 — Agente responsável pela lavratura
                </h3>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <DetailField label="Agente" value={selectedAuto.fiscal} />
                  <DetailField label="Matrícula" value={selectedAuto.fiscalMatricula} />
                </div>
              </section>

              <section className="border border-border bg-card">
                <h3 className="border-b border-border p-4 font-bold">
                  08 — Observações
                </h3>
                <div className="p-4">
                  <p className="whitespace-pre-line text-sm leading-7">
                    {selectedAuto.observacoes || "Nenhuma observação informada."}
                  </p>
                </div>
              </section>

              <section className="border border-border bg-card print:hidden">
                <h3 className="border-b border-border p-4 font-bold">
                  09 — Imagens da fiscalização
                </h3>
                <div className="space-y-3 p-4">
                  {selectedAuto.imagens.length > 0 ? (
                    selectedAuto.imagens.map((url, index) => (
                      <a
                        key={`${url}-${index}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-11 items-center gap-2 border border-border px-4 text-sm font-semibold text-primary hover:bg-muted"
                      >
                        <UploadCloud size={17} />
                        Visualizar imagem {index + 1}
                      </a>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nenhuma imagem anexada.
                    </p>
                  )}

                  {selectedAuto.url && (
                    <a
                      href={selectedAuto.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 items-center gap-2 border border-border px-4 text-sm font-semibold text-primary hover:bg-muted"
                    >
                      <FileText size={17} />
                      Abrir documento anexado
                    </a>
                  )}
                </div>
              </section>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              {podeGerenciarAuto(selectedAuto) ? (
                <>
                  <button
                    onClick={() => setEditMode(true)}
                    className="flex h-11 items-center gap-2 bg-primary px-5 text-sm font-bold text-primary-foreground"
                  >
                    <Edit3 size={16} /> Editar auto
                  </button>
                  <button
                    onClick={() => setDeleteTarget(selectedAuto)}
                    className="flex h-11 items-center gap-2 border border-destructive px-5 text-sm font-bold text-destructive hover:bg-red-50"
                  >
                    <Trash2 size={16} /> Excluir auto
                  </button>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  A edição e a exclusão são permitidas ao fiscal responsável e a administradores.
                </p>
              )}
            </div>
          </>
        ) : (
          <>
            <h2 className="mb-5 font-['Segoe_UI'] text-2xl font-bold">
              Editar auto de infração
            </h2>
            <form onSubmit={handleUpdateAuto} className="space-y-4">
              <Field label="Número do auto" required>
                <input name="numero_auto" required defaultValue={selectedAuto.id} className={inputClass} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Data" required>
                  <input name="data_auto" type="date" required defaultValue={selectedAuto.dataISO} className={inputClass} />
                </Field>
                <Field label="Situação" required>
                  <select name="status_processo" defaultValue={selectedAuto.status} className={inputClass}>
                    {Object.keys(statusToDb).map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
              </div>
              <div className="border border-border bg-muted/40 p-3 text-sm">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Agente responsável pela lavratura
                </span>
                <span className="mt-1 block font-semibold">
                  {selectedAuto.fiscal} — Matrícula {selectedAuto.fiscalMatricula}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  A autoria do auto não pode ser alterada.
                </span>
              </div>
              <Field label="Local da ocorrência" required>
                <input name="local_ocorrencia" required defaultValue={selectedAuto.local === "—" ? "" : selectedAuto.local} className={inputClass} />
              </Field>

              <Field label="Prazo de defesa">
                <input name="prazo_defesa" type="date" defaultValue={selectedAuto.prazo?.slice(0, 10) || ""} className={inputClass} />
              </Field>
              <Field label="Descrição detalhada" required>
                <textarea name="descricao_detalhada" required rows={6} defaultValue={selectedAuto.descricao} className="w-full border border-border bg-white p-3.5 text-sm outline-none focus:border-primary" />
              </Field>
              <section className="border border-border bg-card">
  <h3 className="border-b border-border p-4 font-bold">
    04 — Infrações do auto
  </h3>

  <div className="space-y-4 p-4">
    {selectedAuto.infracoes.length === 0 ? (
      <p className="text-sm text-muted-foreground">
        Nenhuma infração registrada.
      </p>
    ) : (
      selectedAuto.infracoes.map((item) => (
        <div
          key={item.id_infracao}
          className="space-y-2 border border-border p-4"
        >
          <p className="font-bold">
            {item.codigo_catalogo} — {item.categoria_nome || "Infração"}
          </p>

          <DetailField label="Descrição" value={item.descricao} />
          <DetailField
            label="Conduta"
            value={item.dispositivo_conduta || "Não informada"}
          />
          <DetailField
            label="Fundamentação legal"
            value={item.fundamentacao_legal || "Não informada"}
          />
          <DetailField
            label="Valor aplicado"
            value={`${item.valor_base} UFMs`}
          />
        </div>
      ))
    )}

    <p className="text-xs text-muted-foreground">
      As infrações e seus enquadramentos não podem ser alterados após a lavratura.
    </p>
  </div>
</section>

<FormSection
  number="09"
  title="Imagens da fiscalização"
  description="Adicione novas fotografias para documentar a ocorrência."
>
  <Field label="Adicionar imagens">
    <input
      name="imagens"
      type="file"
      accept="image/*"
      multiple
      disabled={busy || selectedAuto.imagens.length >= 6}
      className="block w-full border border-dashed border-border bg-muted/30 p-4 text-sm file:mr-4 file:border-0 file:bg-primary file:px-4 file:py-2 file:font-bold file:text-primary-foreground"
    />
  </Field>
  <p className="mt-2 text-xs text-muted-foreground">
    {selectedAuto.imagens.length} de 6 imagens já cadastradas.
    As imagens existentes serão preservadas. Cada nova imagem deve ter no máximo 2 MB.
  </p>
</FormSection>

              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditMode(false)} className="h-10 border border-border px-5 text-sm font-bold">
                  Cancelar
                </button>
                <button disabled={busy} type="submit" className="h-10 bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-60">
                  {busy ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </aside>
  </div>
)}


      {deleteTarget && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-4"><div className="w-full max-w-md bg-card p-6 shadow-2xl"><div className="mb-5 grid h-12 w-12 place-items-center bg-red-50 text-destructive"><AlertTriangle size={23} /></div><h2 className="font-['Segoe_UI'] text-xl font-bold">Excluir auto de infração?</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Deseja realmente excluir o auto <b className="text-foreground">{deleteTarget.id}</b>? Esta ação não poderá ser desfeita.</p><div className="mt-7 flex justify-end gap-3"><button onClick={() => setDeleteTarget(null)} className="h-10 border border-border px-5 text-sm font-bold">Cancelar</button><button disabled={busy} onClick={confirmDelete} className="h-10 bg-destructive px-5 text-sm font-bold text-white disabled:opacity-60">{busy ? "Excluindo..." : "Confirmar exclusão"}</button></div></div></div>}
      {notice && <div className="fixed bottom-5 right-5 z-[70] flex max-w-sm items-center gap-3 border-l-4 border-emerald-500 bg-[#163f32] px-5 py-4 text-sm font-semibold text-white shadow-xl"><Check size={18} className="text-emerald-300" />{notice}<button onClick={() => setNotice("")} className="ml-2 text-white/60"><X size={16} /></button></div>}
    </div>
  );
}

function AutoTable({ autos, onSelect }: { autos: Auto[]; onSelect: (item: Auto) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1050px]">
        <thead>
          <tr className="border-b border-border bg-muted/60 text-left">
            {["Nº auto", "Razão social", "Nome fantasia", "Infração", "Data", "Situação", ""].map((head, index) => (
              <th key={`${head}-${index}`} className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {autos.map((item) => (
            <tr
              key={item.id_auto}
              onClick={() => onSelect(item)}
              className="cursor-pointer transition hover:bg-secondary/60"
            >
              <td className="px-5 py-4 font-['Segoe_UI'] text-xs font-bold text-primary">
                {item.id}
              </td>
              <td className="px-5 py-4">
                <p className="text-sm font-bold">{item.razaoSocial || "—"}</p>
                <p className="mt-1 font-['Segoe_UI'] text-[10px] text-muted-foreground">{item.documento}</p>
              </td>
              <td className="px-5 py-4 text-sm">
                {item.nomeFantasia || "—"}
              </td>
              <td className="max-w-[220px] px-5 py-4 text-xs text-foreground/80">
                {item.infracao}
              </td>
              <td className="px-5 py-4 text-xs font-semibold">{item.data}</td>
              <td className="px-5 py-4">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-5 py-4">
                <button
                  aria-label={`Abrir ${item.id}`}
                  className="p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                >
                  <MoreHorizontal size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function exportCsv(autos: Auto[]) {
  const rows = [["Nº auto", "Contribuinte", "Documento", "Infracao", "Data", "Local", "Fiscal", "Status"], ...autos.map((a) => [a.id, a.contribuinte, a.documento, a.infracao, a.data, a.local, a.fiscal, a.status])];
  const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(";")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "autos-de-infracao.csv"; anchor.click(); URL.revokeObjectURL(url);
}
