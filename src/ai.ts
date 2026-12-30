import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { getAsyncDb } from './db.js';

export const AI_MODEL = process.env.ANTHROPIC_MODEL?.trim() || 'claude-opus-5-5';

export function aiEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!aiEnabled()) throw new AiError('IA desligada: ANTHROPIC_API_KEY não configurada.');
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 10 * 60 * 1000, maxRetries: 2 });
  return client;
}

export class AiError extends Error {}

export const NO_AI_CONSENT = 'Paciente sem termo de IA assinado: a IA não lê nem redige nada deste caso. Lance os resultados à mão ou registre o termo assinado na ficha do paciente.';

export const LN_CONSENT_ONLY = 'O termo deste paciente é colhido no prontuário do sistema da clínica e chega pela integração; não se registra aqui.';

export const LN_CODE_LOCKED = 'O código deste paciente liga o cadastro ao sistema da clínica e não pode ser alterado.';

export const NO_AI_CONSENT_VERSION = 'Paciente com a versão anterior do termo de IA clínica: a IA não lê nem redige exame de laboratório deste caso. Colha o aceite da v1.1 do termo no prontuário do paciente; até lá, lance os resultados à mão.';

/**
 * Versão mínima do termo `ia_clinica` do LN que cobre exame de laboratório (decisão do dono,
 * 2026-12-30): a v1.0 só cobre bioimpedância, relatório e minutas; laudo de laboratório, análise
 * e conduta exigem a v1.1. Todas as chamadas de IA daqui são de laboratório, então vale para todas.
 * Contrato com o LN: uma versão futura que TIRE o laboratório precisa subir o major e mudar isto.
 */
export const MIN_LN_LAB_VERSION = '1.1';

const parseVersion = (v: string): [number, number] | null => {
  const m = /^(\d{1,3})\.(\d{1,3})$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2])] : null;
};

/** A versão do termo do LN cobre laboratório? Comparação numérica major.minor; vazia ou ilegível = não. */
export function lnVersionCoversLab(version: string | null | undefined): boolean {
  const v = parseVersion(version ?? '');
  const min = parseVersion(MIN_LN_LAB_VERSION);
  if (!v || !min) return false;
  return v[0] > min[0] || (v[0] === min[0] && v[1] >= min[1]);
}

export type AiConsentCheck = 'ok' | 'sem_termo' | 'versao_anterior';

/**
 * Origem do paciente = LN (o app da clínica): existe caso dele criado pela integração
 * (`cases.origin = 'ln'`, gravado SÓ pelo POST /api/integration/cases). Conta também caso
 * excluído: a origem não se perde. Não usa `consent_method`, que o formulário local regrava
 * (revisão c0, 30/12).
 */
const FROM_LN_SQL = "EXISTS (SELECT 1 FROM cases lc WHERE lc.patient_id = p.id AND lc.origin = 'ln')";

export async function patientFromLn(patientId: number): Promise<boolean> {
  const row = (await getAsyncDb().prepare(`SELECT ${FROM_LN_SQL} AS from_ln FROM patients p WHERE p.id = ?`).get(patientId)) as { from_ln?: unknown } | undefined;
  return Number(row?.from_ln ?? 0) === 1 || row?.from_ln === true;
}

/**
 * Termo do paciente do caso permite IA? Precisa de `assinado`. Paciente de ORIGEM LN: também a
 * versão do termo vinda do LN que cobre laboratório — com a v1.0 fica travado até o LN empurrar a
 * v1.1 (o formulário local não vale para ele: a rota recusa). Paciente local: termo local, como antes.
 */
export async function aiConsentCheck(caseId: number): Promise<AiConsentCheck> {
  const row = (await getAsyncDb().prepare(`SELECT p.consent_status, p.consent_method, p.consent_version, ${FROM_LN_SQL} AS from_ln FROM cases c JOIN patients p ON p.id = c.patient_id WHERE c.id = ?`).get(caseId)) as
    { consent_status?: unknown; consent_method?: unknown; consent_version?: unknown; from_ln?: unknown } | undefined;
  if (row?.consent_status !== 'assinado') return 'sem_termo';
  const fromLn = Number(row.from_ln ?? 0) === 1 || row.from_ln === true;
  if (!fromLn) return 'ok';
  // o termo tem de ter vindo do LN (PATCH/POST da integração) E na versão que cobre laboratório
  const lnTerm = typeof row.consent_method === 'string' && row.consent_method.startsWith('ln:ia_clinica');
  if (!lnTerm) return 'sem_termo';
  return lnVersionCoversLab(typeof row.consent_version === 'string' ? row.consent_version : null) ? 'ok' : 'versao_anterior';
}

export async function aiConsentGiven(caseId: number): Promise<boolean> {
  return (await aiConsentCheck(caseId)) === 'ok';
}

/** Mensagem da trava para a tela do caso; null = liberado. */
export function aiConsentMessage(check: AiConsentCheck): string | null {
  return check === 'ok' ? null : check === 'versao_anterior' ? NO_AI_CONSENT_VERSION : NO_AI_CONSENT;
}

/**
 * Cliente para as chamadas com dado do paciente (extração, relatórios, conduta, fórmulas).
 * Trava dura: sem termo assinado (ou, vindo do LN, sem a versão que cobre laboratório) não há
 * chamada, seja qual for a rota que pediu.
 */
async function clinicalClient(caseId: number): Promise<Anthropic> {
  const anthropic = getClient();
  const message = aiConsentMessage(await aiConsentCheck(caseId));
  if (message) throw new AiError(message);
  return anthropic;
}

/* ------------------------------------------------------------ extração */

export const ExtractionSchema = z.object({
  lab_name: z.string().nullable(),
  pages_read: z.number().int(),
  results: z.array(
    z.object({
      exam_raw: z.string(),
      exam_canonical: z.string().nullable(),
      value_raw: z.string(),
      unit_raw: z.string().nullable(),
      lab_reference: z.string().nullable(),
      lab_flag: z.string().nullable(),
      collection_date: z.string().nullable(),
      page: z.number().int().nullable(),
      confidence: z.enum(['alta', 'media', 'baixa']),
    }),
  ),
  warnings: z.array(z.string()),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

const EXTRACTION_SYSTEM = `Você extrai resultados de exames laboratoriais de um laudo (PDF ou foto/imagem) de laboratório brasileiro para revisão médica.

Regras invioláveis:
- Transcreva cada resultado EXATAMENTE como está no laudo: valor com vírgula decimal, sinal < ou >, unidade e intervalo de referência do laboratório. Nunca converta, arredonde, complete dígitos ou "corrija" o laudo.
- Um resultado por linha do laudo. Resultados repetidos em datas diferentes viram linhas separadas, cada uma com a sua data de coleta (AAAA-MM-DD).
- Preencha "exam_canonical" SOMENTE quando o nome do laudo corresponder sem dúvida a um id ou alias do catálogo fornecido. Em dúvida, deixe null. Nunca combine exames biologicamente distintos com nomes parecidos (25-OH vitamina D ≠ 1,25-di-hidroxivitamina D; ferro ≠ ferritina; T4 livre ≠ T4 total; BUN ≠ ureia).
- "lab_flag" é a sinalização do próprio laboratório (ex.: "↑", "alto", "*", "crítico"); null se não houver.
- "confidence": "alta" só quando o texto é nítido e inequívoco; "media" para leitura por OCR, foto ou layout confuso; "baixa" quando houver qualquer dúvida de dígito, casa decimal, unidade ou de a qual exame o valor pertence.
- Em imagem/foto: se parte estiver cortada, borrada ou ilegível, registre em "warnings" e use confiança "baixa" nos itens afetados.
- NUNCA inclua nome, CPF, RG, telefone, endereço, convênio ou qualquer identificador do paciente em nenhum campo. Não interprete, não classifique, não sugira conduta.`;

export type FileMime = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';

export async function extractFromFile(file: Buffer, mime: FileMime, catalog: Array<{ exam: string; aliases: string[] }>, caseId: number): Promise<Extraction> {
  const anthropic = await clinicalClient(caseId);
  const catalogText = catalog.map((c) => `- ${c.exam}: ${c.aliases.join(' | ') || '(sem aliases)'}`).join('\n');
  const data = file.toString('base64');
  const fileBlock: Anthropic.ContentBlockParam =
    mime === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: mime, data } };
  try {
    const response = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system: [{ type: 'text', text: EXTRACTION_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [
        {
          role: 'user',
          content: [
            fileBlock,
            { type: 'text', text: `Catálogo de exames canônicos (id: aliases):\n${catalogText}\n\nExtraia todos os resultados de todas as páginas do laudo acima.` },
          ],
        },
      ],
      output_config: { effort: 'high', format: zodOutputFormat(ExtractionSchema) },
    });
    await recordUsage(caseId, 'extracao', response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === 'refusal') throw new AiError('O modelo recusou processar este documento.');
    if (response.stop_reason === 'max_tokens') throw new AiError('Resposta truncada: arquivo grande demais para uma extração; divida o arquivo.');
    if (!response.parsed_output) throw new AiError('A resposta da IA não pôde ser interpretada.');
    return response.parsed_output;
  } catch (error) {
    throw translate(error);
  }
}

/* ------------------------------------------------------- relatórios */

const SystemBlock = z.object({ sistema: z.string(), texto: z.string() });

export const ReportsSchema = z.object({
  resumido: z.object({
    visao_geral: z.string(),
    por_sistema: z.array(SystemBlock),
    pontos_favoraveis: z.string(),
    pontos_atencao: z.string(),
    mensagem_final: z.string(),
  }),
  tecnico: z.object({
    sintese: z.string(),
    por_sistema: z.array(z.object({ sistema: z.string(), achados: z.string(), correlacao_clinica: z.string() })),
    leitura_integrada: z.string(),
    limitacoes: z.string(),
  }),
});
export type Reports = z.infer<typeof ReportsSchema>;

const REPORTS_SYSTEM = `Você redige, em português do Brasil, DOIS relatórios a partir de exames já classificados por um motor de regras do próprio médico nutrólogo, mais o pré-questionário do paciente (sexo, idade, queixas, comorbidades, medicamentos, observações do médico). Ambos são MINUTAS para revisão médica.

Regras:
- Use apenas os fatos fornecidos: valores, classificações (alvo ótimo e faixa de normalidade), score por sistema, queixas e contexto. Não invente valores, faixas, diagnósticos ou causas. Não recomende, não prescreva, não sugira suplemento, dose, dieta ou periodicidade: a conduta é uma etapa separada, do médico.
- Organize a leitura por sistemas/órgãos na ordem em que vierem nos dados; faça a leitura INTEGRADA correlacionando sistemas entre si e com as queixas (ex.: fadiga + ferritina baixa + vitamina D baixa), sempre como hipótese para correlação clínica.
- RESUMIDO (paciente): linguagem simples, acolhedora e não alarmista; sem números de alvo interno; sem jargão sem explicação; cada sistema em 1 a 3 frases; "pontos de atenção" diz que serão contextualizados na consulta; "mensagem_final" lembra que a interpretação depende da história clínica e da consulta.
- TÉCNICO (para outros médicos): objetivo e denso; cite exame, valor, unidade, referência e classificação; aponte padrões, limitações da leitura (confiança baixa, unidade não comparável, regra ambígua) e o que não foi avaliado.
- Se não houver classificações (tabela sem regras ativas), diga isso claramente nos dois.
Cada campo é texto corrido (sem markdown).`;

export async function writeReports(payload: unknown, caseId: number): Promise<Reports> {
  const anthropic = await clinicalClient(caseId);
  try {
    const response = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 12000,
      system: [{ type: 'text', text: REPORTS_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `Dados do caso (JSON):\n${JSON.stringify(payload, null, 1)}` }],
      output_config: { effort: 'high', format: zodOutputFormat(ReportsSchema) },
    });
    await recordUsage(caseId, 'relatorios', response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === 'refusal') throw new AiError('O modelo recusou redigir esta análise.');
    if (!response.parsed_output) throw new AiError('A resposta da IA não pôde ser interpretada.');
    return response.parsed_output;
  } catch (error) {
    throw translate(error);
  }
}

/* ---------------------------------------------------------- conduta */

export const ConductSchema = z.object({
  itens: z.array(
    z.object({
      tipo: z.enum(['suplementacao', 'estilo_de_vida', 'seguimento', 'exame', 'encaminhamento', 'medicamentoso', 'outro']),
      titulo: z.string(),
      justificativa: z.string(),
      exames: z.array(z.string()),
      fontes: z.array(z.string()),
    }),
  ),
  pesquisa_openevidence: z.string(),
});
export type Conduct = z.infer<typeof ConductSchema>;

const CONDUCT_SYSTEM = `Você é assistente de um médico nutrólogo. A partir de exames já classificados, do pré-questionário e da biblioteca de orientações do próprio médico, proponha uma lista de SUGESTÕES de conduta para ele revisar, aprovar, editar ou rejeitar. Nada do que você escrever chega ao paciente sem a aprovação explícita do médico.

Como trabalhar:
1. Primeiro use a ferramenta de busca na web para 2 a 5 consultas objetivas sobre os pontos críticos do caso (ex.: "vitamin D deficiency supplementation adults guideline", "hyperferritinemia evaluation"). Prefira diretrizes de sociedades, PubMed/PMC e revisões recentes. Registre em "pesquisa_openevidence" um resumo do que encontrou e do que não encontrou; em cada item, "fontes" lista as URLs usadas (vazio se nenhuma). O médico fará a consulta complementar no OpenEvidence por um botão do sistema; não tente acessar o OpenEvidence.
2. Baseie as sugestões em nutrologia e medicina baseada em evidências, priorizando a biblioteca do médico quando ela cobrir o achado (cite o código da orientação na justificativa).
3. Cada item: tipo (suplementacao, estilo_de_vida, seguimento, exame, encaminhamento, medicamentoso, outro), título curto, justificativa com o exame e o valor que a motiva, exames relacionados (ids canônicos), fontes. Para suplementação e medicamento, descreva a opção e a faixa usual citada pela fonte, deixando claro que dose e duração são decisão do médico. Para seguimento, proponha o intervalo de repetição (ex.: 3 ou 6 meses) com a razão.
4. Não repita a mesma sugestão para exames dentro do alvo. Não invente achados. Se os dados forem insuficientes, diga em "pesquisa_openevidence" e proponha apenas o que se sustenta.

Responda SOMENTE com um JSON válido no formato {"itens":[{"tipo","titulo","justificativa","exames":[],"fontes":[]}],"pesquisa_openevidence":""}, sem texto antes ou depois e sem cercas de código.`;

export async function suggestConduct(payload: unknown, caseId: number): Promise<{ conduct: Conduct; searches: number }> {
  const anthropic = await clinicalClient(caseId);
  try {
    // Passo 1: pesquisa + rascunho em texto livre (com ferramenta de busca).
    const research = await anthropic.messages.create({
      model: AI_MODEL,
      max_tokens: 8000,
      system: [{ type: 'text', text: CONDUCT_SYSTEM.replace(/Responda SOMENTE com um JSON[^]*$/, 'Escreva o resultado em texto corrido e organizado: primeiro um parágrafo "Pesquisa" (o que encontrou e o que não encontrou, com as URLs), depois uma lista numerada de sugestões, cada uma com tipo, título, justificativa com exame e valor, exames relacionados (ids canônicos) e fontes (URLs).'), cache_control: { type: 'ephemeral' } }],
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }],
      messages: [{ role: 'user', content: `Dados do caso (JSON):\n${JSON.stringify(payload, null, 1)}` }],
      output_config: { effort: 'high' },
    });
    await recordUsage(caseId, 'conduta_pesquisa', research.usage.input_tokens, research.usage.output_tokens);
    if (research.stop_reason === 'refusal') throw new AiError('O modelo recusou sugerir conduta para este caso.');
    const searches = research.content.filter((b) => b.type === 'server_tool_use' && b.name === 'web_search').length;
    const draft = research.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (!draft) throw new AiError('A IA não produziu o rascunho de conduta.');
    // Passo 2: estruturação com saída tipada (sem ferramentas): nunca vem inválida.
    const structured = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 8000,
      system: 'Converta o rascunho de conduta abaixo, sem acrescentar nem remover sugestões, para o formato estruturado. "tipo" deve ser um de: suplementacao, estilo_de_vida, seguimento, exame, encaminhamento, medicamentoso, outro. "exames" são ids canônicos em snake_case. "fontes" são as URLs citadas (vazio se nenhuma). "pesquisa_openevidence" é o parágrafo de pesquisa.',
      messages: [{ role: 'user', content: draft }],
      output_config: { effort: 'low', format: zodOutputFormat(ConductSchema) },
    });
    await recordUsage(caseId, 'conduta_estrutura', structured.usage.input_tokens, structured.usage.output_tokens);
    if (!structured.parsed_output) throw new AiError('A lista de sugestões não pôde ser estruturada; tente de novo.');
    return { conduct: structured.parsed_output, searches };
  } catch (error) {
    throw translate(error);
  }
}

/* ---------------------------------------------------------- fórmulas */

export const FormulaDraftSchema = z.object({
  nome: z.string(),
  composicao: z.string(),
  posologia: z.string(),
  indicacoes: z.string(),
  exames: z.array(z.string()),
  contraindicacoes: z.string(),
  observacoes: z.string(),
});
export type FormulaDraft = z.infer<typeof FormulaDraftSchema>;

const FORMULA_SYSTEM = `Você ajuda um médico nutrólogo a montar o BANCO de fórmulas manipuladas, medicamentos e suplementos da clínica. A partir de um nome ou intenção, redija um rascunho completo para ele revisar: ele é o único responsável pelo que entra no banco e por qualquer prescrição.

- "composicao": componentes com dose por unidade/dose, um por linha (ex.: "Colecalciferol 10.000 UI"); use faixas usuais da literatura e diga quando houver variação.
- "posologia": como tomar (frequência, horário, duração sugerida), em linguagem para a receita.
- "indicacoes": quando usar, incluindo os achados laboratoriais que motivam.
- "exames": ids canônicos em snake_case dos exames relacionados (ex.: vitamina_d_25oh, ferritina).
- "contraindicacoes": contraindicações, interações relevantes e exames de monitorização.
- "observacoes": cautelas, alternativas e o que o médico deve conferir.
Não invente marcas; não prometa efeitos; seja específico e conservador.`;

export async function draftFormula(name: string, kind: string, intent: string, catalog: string[]): Promise<FormulaDraft> {
  const anthropic = getClient();
  try {
    const response = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: FORMULA_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `Tipo: ${kind}\nNome/intenção: ${name}\n${intent ? `Detalhes do médico: ${intent}\n` : ''}Ids de exames disponíveis: ${catalog.join(', ')}` }],
      output_config: { effort: 'medium', format: zodOutputFormat(FormulaDraftSchema) },
    });
    await recordUsage(0, 'formula_rascunho', response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === 'refusal') throw new AiError('O modelo recusou redigir esta fórmula.');
    if (!response.parsed_output) throw new AiError('A resposta da IA não pôde ser interpretada.');
    return response.parsed_output;
  } catch (error) {
    throw translate(error);
  }
}

export const FormulaSuggestionsSchema = z.object({
  sugestoes: z.array(z.object({ formula_id: z.number().int(), justificativa: z.string(), ajuste: z.string() })),
  observacao: z.string(),
});
export type FormulaSuggestions = z.infer<typeof FormulaSuggestionsSchema>;

const FORMULA_SUGGEST_SYSTEM = `Você é assistente de um médico nutrólogo. Receberá os exames já classificados, o pré-questionário e o BANCO de fórmulas/medicamentos/suplementos do próprio médico (só itens ativos). Indique quais itens do banco se aplicam a este caso, como SUGESTÃO para o médico aprovar.

- Use apenas itens do banco (pelo formula_id). Não invente fórmulas nem doses fora do que o item descreve; se couber ajuste (ex.: dose dentro da faixa do item, duração), descreva em "ajuste" deixando claro que é decisão do médico.
- "justificativa": exame, valor e classificação que motivam, mais contraindicações do item que precisam ser checadas com os dados do paciente (medicamentos, comorbidades).
- Não sugira item para achado dentro do alvo. Se nada do banco se aplica, devolva lista vazia e explique em "observacao".`;

export async function suggestFormulas(payload: unknown, caseId: number): Promise<FormulaSuggestions> {
  const anthropic = await clinicalClient(caseId);
  try {
    const response = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 6000,
      system: [{ type: 'text', text: FORMULA_SUGGEST_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `Dados (JSON):\n${JSON.stringify(payload, null, 1)}` }],
      output_config: { effort: 'high', format: zodOutputFormat(FormulaSuggestionsSchema) },
    });
    await recordUsage(caseId, 'formulas', response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === 'refusal') throw new AiError('O modelo recusou sugerir fórmulas para este caso.');
    if (!response.parsed_output) throw new AiError('A resposta da IA não pôde ser interpretada.');
    return response.parsed_output;
  } catch (error) {
    throw translate(error);
  }
}

export const FormularyExtractSchema = z.object({
  formulas: z.array(FormulaDraftSchema.extend({ tipo: z.enum(['manipulada', 'medicamento', 'suplemento']) })),
  observacoes: z.string(),
});
export type FormularyExtract = z.infer<typeof FormularyExtractSchema>;

const FORMULARY_SYSTEM = `Você recebe um documento do próprio médico (formulário de fórmulas manipuladas, lista de medicamentos ou suplementos, receitas-modelo). Extraia CADA item como uma fórmula do banco, fiel ao documento:
- "nome" curto; "tipo": manipulada (composição com vários ativos ou dose personalizada), medicamento (industrializado) ou suplemento.
- "composicao": componentes e doses exatamente como no documento, um por linha. Não invente doses: se faltar, escreva "(dose não informada no documento)".
- "posologia", "indicacoes", "contraindicacoes": só o que o documento disser; vazio quando não houver. "exames": ids canônicos do catálogo fornecido que se relacionem claramente.
- "observacoes" do item: trechos ambíguos ou ilegíveis. Em "observacoes" gerais: o que não foi possível extrair.
Não acrescente itens que não estejam no documento.`;

export async function extractFormulary(source: { kind: 'pdf'; data: Buffer } | { kind: 'text'; text: string }, catalog: string[]): Promise<FormularyExtract> {
  const anthropic = getClient();
  const intro = `Ids de exames do catálogo: ${catalog.join(', ')}\n\nExtraia todas as fórmulas, medicamentos e suplementos do documento.`;
  const content: Anthropic.ContentBlockParam[] = source.kind === 'pdf'
    ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: source.data.toString('base64') } }, { type: 'text', text: intro }]
    : [{ type: 'text', text: `${intro}\n\n=== DOCUMENTO ===\n${source.text.slice(0, 150000)}` }];
  try {
    const response = await anthropic.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system: [{ type: 'text', text: FORMULARY_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content }],
      output_config: { effort: 'high', format: zodOutputFormat(FormularyExtractSchema) },
    });
    await recordUsage(0, 'formulario_extracao', response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === 'refusal') throw new AiError('O modelo recusou ler este documento.');
    if (response.stop_reason === 'max_tokens') throw new AiError('Documento grande demais para uma leitura; divida o arquivo.');
    if (!response.parsed_output) throw new AiError('A resposta da IA não pôde ser interpretada.');
    return response.parsed_output;
  } catch (error) {
    throw translate(error);
  }
}

/* ------------------------------------------------- compat. e utilidades */

export const NarrativeSchema = ReportsSchema;
export type Narrative = Reports;
export const writeNarrative = writeReports;

async function recordUsage(caseId: number, purpose: string, input: number, output: number): Promise<void> {
  try {
    await getAsyncDb().prepare('INSERT INTO ai_usage(case_id, purpose, model, input_tokens, output_tokens) VALUES (?, ?, ?, ?, ?)').run(caseId, purpose, AI_MODEL, input, output);
  } catch {
    // registro de uso nunca derruba a operação
  }
}

function translate(error: unknown): Error {
  if (error instanceof AiError) return error;
  if (error instanceof SyntaxError) return new AiError('A IA devolveu um JSON inválido; tente de novo.');
  if (error instanceof Anthropic.AuthenticationError) return new AiError('Chave da Anthropic inválida.');
  if (error instanceof Anthropic.RateLimitError) return new AiError('Limite de uso da IA atingido; tente novamente em alguns minutos.');
  if (error instanceof Anthropic.BadRequestError) return new AiError(`Pedido rejeitado pela API da IA (${error.status}): ${error.message.slice(0, 160)}`);
  if (error instanceof Anthropic.APIConnectionError) return new AiError('Sem conexão com a API da IA.');
  if (error instanceof Anthropic.APIError) return new AiError(`Erro da API da IA (${error.status ?? 'sem status'}).`);
  return error instanceof Error ? error : new Error(String(error));
}
