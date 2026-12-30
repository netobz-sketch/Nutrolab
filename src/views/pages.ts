import { CALCS, CLASSIFICATIONS, CLASSIFICATION_LABEL, COMPLAINTS, CONTEXTS, formatNumber, gaugeSvg, scoreBand, SYSTEMS } from '../engine/index.js';
import type { Score } from '../engine/index.js';
import type { SessionUser } from '../auth.js';
import { formatCpf } from '../cpf.js';
import type { ConductTemplate, Formula, Patient } from '../db.js';
import type { Evaluation, Guidance, Rule } from '../engine/index.js';
import { lnPatientUrl, type CentralPasswordLinks } from '../ln-link.js';
import { attr, brandMark, fmtDate, h, icon, option, statusTag } from './html.js';
import { LN_CODE_LOCKED, LN_CONSENT_ONLY } from '../ai.js';

export interface CaseRow {
  id: number;
  patient_id: number | null;
  cycle_phase: string;
  contraceptive: string;
  hrt: string;
  patient_code: string;
  patient_name: string;
  complaints: string[];
  menopause: string;
  ai_notes: string;
  doctor_notes: string;
  sex: string | null;
  birth_date: string | null;
  contexts: string[];
  medications: string;
  supplements: string;
  comorbidities: string;
  goal: string;
  notes: string;
  status: string;
  created_at: string;
  results_count?: number;
  analyses_count?: number;
  last_collection?: string | null;
  origin: 'manual' | 'ln';
  ln_patient_id: string | null;
}
export interface FileRow { id: number; original_name: string; size: number; created_at: string; mime: string }
export interface ResultRow { id: number; exam_raw: string; exam_canonical: string | null; value_raw: string; unit_raw: string | null; lab_reference: string | null; lab_flag: string | null; collection_date: string | null; source_file: string | null; page: number | null; confidence: string; origin: string; checked: boolean; excluded: boolean }
export interface AnalysisRow { id: number; created_at: string; table_version: string; ai_used: boolean; ai_model: string | null; score: number | null; finalized_at: string | null }
export interface ConductRow { id: number; kind: string; title: string; rationale: string; exams: string[]; sources: string[]; origin: string; status: string }

export function loginPage(error: string | null, next: string, mode: 'profissional' | 'email' = 'profissional'): string {
  const form = mode === 'email'
    ? `<form method="post" action="/login"><input type="hidden" name="next" value="${attr(next)}">
<label>E-mail</label><input name="email" type="email" autocomplete="username" required autofocus>
<label>Senha</label><input name="password" type="password" autocomplete="current-password" required>
<p><button class="btn" type="submit" style="width:100%">Entrar</button></p></form>
<p style="text-align:center;margin:0 0 6px"><a href="/login" class="small">Entrar como profissional (CPF e conselho)</a></p>`
    : `<form method="post" action="/login"><input type="hidden" name="next" value="${attr(next)}">
<label>Nome completo</label><input name="name" autocomplete="name" required autofocus placeholder="como está no conselho">
<label>CPF</label><input name="cpf" inputmode="numeric" autocomplete="off" required placeholder="000.000.000-00">
<label>Número do conselho (CRM ou CRN)</label><input name="council_number" autocomplete="off" required placeholder="ex.: 123456">
<label>Senha</label><input name="password" type="password" autocomplete="current-password" required>
<p><button class="btn" type="submit" style="width:100%">Entrar</button></p></form>
<p class="muted small" style="margin:0 0 8px">A verificação automática do registro no conselho será ativada em breve; por ora, o acesso é restrito a profissionais cadastrados pelo administrador.</p>
<p style="text-align:center;margin:0 0 6px"><a href="/login?modo=email" class="small">Entrar com e-mail e senha</a></p>`;
  return `<div class="card"><a class="brand" href="/login">${brandMark('login')}</a>
<h1 style="text-align:center;font-size:20px">${mode === 'email' ? 'Entrar' : 'Acesso profissional'}</h1>${error ? `<div class="flash err">${h(error)}</div>` : ''}
${form}
<p style="text-align:center;margin:0 0 10px"><a href="/esqueci" class="small">Esqueci a senha</a></p>
<p class="muted small" style="text-align:center;margin:0">Apoio à decisão clínica. Acesso restrito a médicos e nutricionistas.</p></div>`;
}

export function profilePage(user: SessionUser | null, error: string | null, councils: Record<string, string>, ufs: string[]): string {
  const u = user;
  return `<div class="pagehead"><div><div class="crumbs">Conta</div><h1>Meu cadastro profissional</h1><div class="sub">Nome, CPF e número do conselho são os dados usados na tela de acesso profissional.</div></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="/perfil" class="card"><div class="grid">
<div><label>Nome completo (como no conselho)</label><input name="name" required value="${attr(u?.name ?? '')}"></div>
<div><label>E-mail</label><input name="email" type="email" required value="${attr(u?.email ?? '')}"${u?.gotrue_sub ? ' readonly title="Vem do acesso LN Medicina Integrada; altere lá."' : ''}></div>
<div><label>CPF</label><input name="cpf" inputmode="numeric" value="${attr(formatCpf(u?.cpf ?? null))}" placeholder="000.000.000-00"></div>
<div><label>Profissão</label><select name="profession">${option('', 'não informada', u?.profession ?? '')}${option('medico', 'Médico(a)', u?.profession ?? '')}${option('nutricionista', 'Nutricionista', u?.profession ?? '')}</select></div>
<div><label>Conselho</label><select name="council">${option('', 'não informado', u?.council ?? '')}${Object.entries(councils).map(([k, l]) => option(k, l, u?.council ?? '')).join('')}</select></div>
<div><label>Número do conselho</label><input name="council_number" value="${attr(u?.council_number ?? '')}"></div>
<div><label>UF do conselho</label><select name="council_state">${option('', '—', u?.council_state ?? '')}${ufs.map((x) => option(x, x, u?.council_state ?? '')).join('')}</select></div>
</div>
<p class="muted small">Situação no conselho: <b>não verificada</b> (a consulta automática ao CRM/CRN será ativada depois).</p>
<p><button class="btn" type="submit">Salvar</button> <a class="btn sec" href="/senha">Alterar senha</a></p></form>`;
}

/** Aviso de que a senha do login por e-mail é a do acesso LN Medicina Integrada. */
export function centralPasswordNotice(links: CentralPasswordLinks, kind: 'change' | 'recover'): string {
  const href = kind === 'change' ? links.settings : links.recover;
  const label = kind === 'change' ? 'Trocar a senha no acesso LN Medicina Integrada' : 'Recuperar a senha no acesso LN Medicina Integrada';
  return `<div class="flash warn central-password"><b>Sua senha é a do acesso LN Medicina Integrada.</b> É ela que vale no login por e-mail do NutroLab.${href ? ` <a href="${attr(href)}" rel="noopener">${label}</a>` : ''}</div>`;
}

export function forgotPage(message: string | null, mailOn: boolean, done = false, central: CentralPasswordLinks | null = null): string {
  const local = central ? '<h2 style="font-size:15px;margin:14px 0 4px">Senha local de emergência</h2><p class="muted small">Vale só no login profissional (CPF e conselho) e quando o acesso central estiver fora do ar.</p>' : '';
  const body = mailOn
    ? `<form method="post" action="/esqueci"><label>E-mail cadastrado</label><input name="email" type="email" required autofocus><p><button class="btn" type="submit" style="width:100%">Enviar link de redefinição</button></p></form>`
    : `<p>O envio de e-mail ainda não está configurado neste servidor. Peça ao administrador um <b>link de redefinição</b> (ele gera em Configurações → Usuários e envia para você por mensagem).</p>`;
  return `<div class="card"><a class="brand" href="/login">${brandMark('login')}</a><h1 style="text-align:center;font-size:20px">Esqueci a senha</h1>${central && !done ? centralPasswordNotice(central, 'recover') : ''}${message ? `<div class="flash ${done ? 'ok' : 'err'}">${h(message)}</div>` : ''}${done ? '' : local + body}<p style="text-align:center;margin:10px 0 0"><a href="/login" class="small">Voltar ao login</a></p></div>`;
}

export function resetPage(token: string, error: string | null, dead: boolean): string {
  return `<div class="card"><a class="brand" href="/login">${brandMark('login')}</a><h1 style="text-align:center;font-size:20px">Definir nova senha</h1>${error ? `<div class="flash err">${h(error)}</div>` : ''}${dead ? '' : `<form method="post" action="/redefinir/${attr(token)}"><label>Nova senha (mín. 10 caracteres)</label><input name="password" type="password" autocomplete="new-password" minlength="10" required autofocus><label>Confirmar nova senha</label><input name="confirm" type="password" autocomplete="new-password" required><p><button class="btn" type="submit" style="width:100%">Salvar e entrar</button></p></form>`}<p style="text-align:center;margin:10px 0 0"><a href="/login" class="small">Voltar ao login</a></p></div>`;
}

export function casesPage(cases: CaseRow[], tableVersion: string, aiOn: boolean, lnBase: string | null = null): string {
  const originCell = (c: CaseRow) => {
    if (c.origin !== 'ln') return '<td><span class="muted small">Manual</span></td>';
    const link = lnPatientUrl(lnBase, c.ln_patient_id);
    return `<td><span class="tag">LN</span>${link ? ` <a class="small" href="${attr(link)}" target="_blank" rel="noopener noreferrer">prontuário</a>` : ''}</td>`;
  };
  const rows = cases.map((c) => `<tr><td><a href="/casos/${c.id}" style="font-weight:600;text-decoration:none">${h(c.patient_code)}</a></td>${originCell(c)}<td>${h(c.sex ?? '—')}</td><td>${fmtDate(c.last_collection)}</td><td class="num">${c.results_count ?? 0}</td><td class="num">${c.analyses_count ?? 0}</td><td>${statusTag(c.status)}</td><td class="muted">${fmtDate(c.created_at)}</td></tr>`).join('');
  const open = cases.filter((c) => c.status === 'aberto').length;
  const reviewed = cases.filter((c) => c.status === 'revisado').length;
  return `<div class="pagehead"><div><div class="crumbs">LN Medicina Integrada · Exames</div><h1>Casos</h1><div class="sub">Tabela clínica: ${h(tableVersion)}</div></div><a class="btn" href="/casos/novo">Novo caso</a></div>
${tableVersion === 'sem regras ativas' ? '<div class="flash warn">A tabela clínica não tem regras ativas: os exames serão organizados, mas nenhum resultado será classificado. Ative regras em <a href="/regras">Regras</a>.</div>' : ''}
${aiOn ? '' : '<div class="flash warn">IA desligada (sem ANTHROPIC_API_KEY): leitura automática de PDF e redação ficam indisponíveis; o lançamento manual e o motor de regras funcionam normalmente.</div>'}
<div class="kpis"><div class="kpi"><span class="k">Casos</span><span class="v">${cases.length}</span><span class="d">últimos 200</span></div><div class="kpi warn"><span class="k">Em aberto</span><span class="v">${open}</span><span class="d">aguardando revisão</span></div><div class="kpi ok"><span class="k">Revisados</span><span class="v">${reviewed}</span><span class="d">pelo médico</span></div></div>
<div class="card flush">${cases.length ? `<div class="tablewrap"><table><thead><tr><th>Código</th><th>Origem</th><th>Sexo</th><th>Última coleta</th><th class="num">Resultados</th><th class="num">Análises</th><th>Status</th><th>Criado</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="card-body muted">Nenhum caso ainda. Crie o primeiro.</div>'}</div>`;
}

function contextChips(selected: string[], name = 'contexts'): string {
  return `<div class="chips">${Object.entries(CONTEXTS).filter(([k]) => k !== 'geral').map(([k, label]) => `<label><input type="checkbox" name="${name}" value="${k}"${selected.includes(k) ? ' checked' : ''}>${h(label)}</label>`).join('')}</div>`;
}

export function caseFormPage(c: CaseRow | null, error: string | null, patients: Patient[] = [], selectedPatient: number | null = null): string {
  const v = (k: keyof CaseRow) => (c ? attr(c[k] ?? '') : '');
  const patientSelect = `<div style="grid-column:span 2"><label>Paciente</label><select name="patient_id">${option('', 'novo paciente (usa o nome abaixo)', selectedPatient ? String(selectedPatient) : '')}${patients.map((p) => option(String(p.id), `${p.name} · ${p.code}${p.consent_status !== 'assinado' ? ' · LGPD pendente' : ''}`, selectedPatient ? String(selectedPatient) : '')).join('')}</select><p class="muted small">Escolha um paciente cadastrado para reaproveitar histórico e consentimento, ou deixe em branco para criar um novo com o nome abaixo.</p></div>`;
  const complaintChips = `<div class="chips">${Object.entries(COMPLAINTS).map(([k, label]) => `<label><input type="checkbox" name="complaints" value="${k}"${c?.complaints.includes(k) ? ' checked' : ''}>${h(label)}</label>`).join('')}</div>`;
  const meno = c?.menopause ?? '';
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / ${c ? h(c.patient_code) : 'novo'}</div><h1>${c ? 'Pré-questionário' : 'Novo caso: pré-questionário'}</h1><div class="sub">Etapa 1 de 5. Estes dados orientam a interpretação e a redação; só o que estiver confirmado deve ser marcado.</div></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${c ? `/casos/${c.id}/editar` : '/casos'}">
<div class="card"><h2 style="margin-top:0">Identificação</h2><div class="grid">
${c ? '' : patientSelect}
<div><label>Nome do paciente</label><input name="patient_name" maxlength="120" value="${v('patient_name')}" placeholder="nome completo"></div>
<div><label>Código (pseudônimo nos arquivos)</label><input name="patient_code" maxlength="40" value="${v('patient_code')}" placeholder="automático se vazio"></div>
<div><label>Data de nascimento</label><input name="birth_date" type="date" value="${v('birth_date')}"></div>
<div><label>Sexo biológico</label><select name="sex">${option('', 'não informado', c?.sex ?? '')}${option('F', 'Feminino', c?.sex ?? '')}${option('M', 'Masculino', c?.sex ?? '')}</select></div>
<div><label>Menopausa (se mulher)</label><select name="menopause">${option('', 'não se aplica / não informado', meno)}${option('nao', 'Não (ciclos regulares)', meno)}${option('peri', 'Perimenopausa', meno)}${option('pos', 'Pós-menopausa', meno)}</select></div>
</div></div>
<div class="card"><h2 style="margin-top:0">Contexto hormonal feminino</h2><p class="muted small" style="margin-top:0">Estradiol, progesterona, FSH, LH, SHBG e DHEA-S são interpretados conforme estas respostas. Sem a fase do ciclo, os hormônios do ciclo ficam "não comparáveis"; em anticoncepcional hormonal, as faixas do ciclo não se aplicam e o relatório avisa.</p><div class="grid">
<div><label>Fase do ciclo na coleta</label><select name="cycle_phase">${option('', 'não sei / não se aplica', c?.cycle_phase ?? '')}${option('folicular', 'Folicular (dia 1 a ~13)', c?.cycle_phase ?? '')}${option('ovulatoria', 'Ovulatória (~dia 12 a 16)', c?.cycle_phase ?? '')}${option('lutea', 'Lútea (após a ovulação)', c?.cycle_phase ?? '')}</select></div>
<div><label>Anticoncepcional hormonal</label><select name="contraceptive">${option('', 'não / não se aplica', c?.contraceptive ?? '')}${option('combinado', 'Combinado (pílula, anel, adesivo, injetável)', c?.contraceptive ?? '')}${option('progestagenio', 'Só progestagênio (pílula, implante, injetável)', c?.contraceptive ?? '')}${option('diu_hormonal', 'DIU hormonal', c?.contraceptive ?? '')}</select></div>
<div><label>Reposição hormonal (TRH)</label><select name="hrt">${option('', 'não', c?.hrt ?? '')}${option('sim', 'Sim', c?.hrt ?? '')}</select></div>
</div></div>
<div class="card"><h2 style="margin-top:0">Contexto clínico</h2>
<label>Contextos confirmados (afetam as regras: jejum, gestação, TRH…)</label>${contextChips(c?.contexts ?? [])}
<div class="grid">
<div><label>Comorbidades / diagnósticos</label><textarea name="comorbidities">${h(c?.comorbidities ?? '')}</textarea></div>
<div><label>Medicamentos em uso</label><textarea name="medications">${h(c?.medications ?? '')}</textarea></div>
<div><label>Suplementos em uso</label><textarea name="supplements">${h(c?.supplements ?? '')}</textarea></div>
<div><label>Objetivo terapêutico</label><textarea name="goal">${h(c?.goal ?? '')}</textarea></div>
</div></div>
<div class="card"><h2 style="margin-top:0">Queixas do paciente</h2>${complaintChips}</div>
<div class="card"><h2 style="margin-top:0">Observações para a interpretação</h2><label>Texto livre que ajuda a IA e o relatório (história, hábitos, exames anteriores, o que você quer destacar)</label><textarea name="ai_notes" style="min-height:120px">${h(c?.ai_notes ?? '')}</textarea>
<label>Observações internas (não vão para a IA nem para o relatório)</label><textarea name="notes">${h(c?.notes ?? '')}</textarea></div>
<p class="actions"><button class="btn" type="submit">${c ? 'Salvar' : 'Criar caso e anexar exames'}</button> <a class="btn sec" href="${c ? `/casos/${c.id}` : '/casos'}">Cancelar</a></p></form>`;
}

export function casePage(opts: { c: CaseRow; files: FileRow[]; results: ResultRow[]; evals: Evaluation[]; analyses: AnalysisRow[]; aiOn: boolean; isAdmin: boolean; tableVersion: string; examOptions: string[] }): string {
  const { c, files, results, evals, analyses, aiOn } = opts;
  const linkForm = (r: ResultRow, current: string | null) => `<form method="post" action="/casos/${c.id}/resultados/${r.id}/vincular" class="actions" style="gap:4px;margin-top:4px"><select name="exam_canonical" aria-label="Vincular a exame da tabela" style="min-height:30px;padding:2px 6px;font-size:12px;width:auto"><option value="">${current ? 'desvincular' : 'vincular a…'}</option>${opts.examOptions.map((x) => option(x, x, current)).join('')}</select><button class="btn sec sm" type="submit">OK</button></form>`;
  const evalOf = (id: number) => evals.find((e) => e.result.id === id);
  const ctx = c.contexts.map((k) => CONTEXTS[k] ?? k).join(', ') || 'nenhum confirmado';
  const inTarget = evals.filter((e) => e.classification === 'dentro_do_alvo' || e.classification === 'qualitativo_compativel').length;
  const outTarget = evals.filter((e) => ['abaixo_do_alvo', 'acima_do_alvo', 'qualitativo_nao_compativel'].includes(e.classification)).length;
  const critical = evals.filter((e) => e.critical).length;
  const manual = evals.filter((e) => e.parsed.kind === 'unparseable' || e.result.confidence === 'baixa' || e.classification === 'regra_ambigua').length;
  const dates = [...new Set(results.map((r) => r.collection_date).filter(Boolean))].sort();
  const age = evals.find((e) => e.ageAtCollection !== null)?.ageAtCollection ?? null;
  const sub = [c.sex === 'F' ? 'Feminino' : c.sex === 'M' ? 'Masculino' : 'sexo não informado', age !== null ? `${age} anos na coleta` : null, ...c.contexts.map((k) => CONTEXTS[k] ?? k), c.medications || null].filter(Boolean).join(' · ');
  const fileRows = files.map((f) => `<div class="row"><div style="display:flex;align-items:center;gap:12px;min-width:0"><span class="fileicon">${icon('file')}</span><div style="min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><a href="/casos/${c.id}/arquivos/${f.id}" style="color:inherit;text-decoration:none">${h(f.original_name)}</a></div><div class="muted small">${(f.size / 1024).toFixed(0)} KB · enviado ${fmtDate(f.created_at)}</div></div></div><div class="actions">${aiOn ? `<form method="post" action="/casos/${c.id}/arquivos/${f.id}/extrair" class="inline"><button class="btn soft sm" type="submit" onclick="this.disabled=true;this.textContent='Lendo o PDF...';this.form.submit()">Extrair com IA</button></form>` : '<span class="muted small">IA desligada</span>'}<form method="post" action="/casos/${c.id}/arquivos/${f.id}/excluir" class="inline" onsubmit="return confirm('Excluir o arquivo?')"><button class="btn danger sm" type="submit">Excluir</button></form></div></div>`).join('');
  const resultRows = results.map((r) => {
    const ev = evalOf(r.id);
    const cls = ev ? `<span class="tag c-${ev.classification}">${h(CLASSIFICATION_LABEL[ev.classification])}</span>${ev.critical ? ` <span class="tag crit">crítico ${ev.critical}</span>` : ''}` : '';
    const notes = ev?.notes.length ? `<div class="muted small">${h(ev.notes.join('; '))}</div>` : '';
    const conv = ev?.converted ? `<div class="muted small">= ${formatNumber(ev.converted.value, 3)} ${h(ev.converted.unit)}</div>` : '';
    const attention = ev && (ev.parsed.kind === 'unparseable' || r.confidence === 'baixa' || ev.classification === 'regra_ambigua');
    const target = ev?.rule ? (ev.rule.target_text ? h(ev.rule.target_text) : `${ev.rule.target_min ?? '…'}–${ev.rule.target_max ?? '…'} ${h(ev.rule.unit)}`) : '—';
    return `<tr${attention ? ' class="attention"' : ''}><td><div style="font-weight:600">${h(r.exam_raw)}</div><div class="muted small">${h(ev?.exam_canonical ?? r.exam_canonical ?? 'sem correspondência na tabela')}</div>${!ev?.exam_canonical || r.exam_canonical ? linkForm(r, r.exam_canonical) : ''}</td><td class="num" style="font-weight:600">${h(r.value_raw)} <span class="muted small">${h(r.unit_raw ?? '')}</span>${conv}</td><td class="muted">${h(r.lab_reference ?? '—')}${r.lab_flag ? ` <span class="lab">${h(r.lab_flag)}</span>` : ''}</td><td class="muted">${target}</td><td>${cls}${notes}</td><td class="small muted">${h(r.source_file ?? 'manual')}${r.page ? `, p. ${r.page}` : ''}${r.collection_date ? ` · ${fmtDate(r.collection_date)}` : ''}<br>${h(r.origin === 'ia' ? 'IA' : 'manual')} · ${h(r.confidence)}</td><td><form method="post" action="/casos/${c.id}/resultados/${r.id}/excluir" class="inline"><button class="btn sec sm" type="submit" aria-label="Remover resultado">×</button></form></td></tr>`;
  }).join('');
  const analysisRows = analyses.map((a) => `<div class="row"><div><a href="/casos/${c.id}/analises/${a.id}" style="font-weight:600;text-decoration:none">Análise #${a.id}</a> ${a.finalized_at ? '<span class="tag revisado">final</span>' : '<span class="tag aberto">minuta</span>'}<div class="muted small">${fmtDate(a.created_at)} · score ${a.score ?? '—'} · tabela ${h(a.table_version)} · ${a.ai_used ? `redação ${h(a.ai_model ?? 'IA')}` : 'motor de regras'}</div></div><div class="actions"><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/conduta">Conduta</a><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/imprimir?tipo=resumido">PDF</a></div></div>`).join('');
  const confidenceOpts = ['alta', 'media', 'baixa'].map((v) => option(v, v, 'alta')).join('');
  const included = results.filter((r) => !r.excluded);
  const unchecked = included.filter((r) => !r.checked).length;
  const stepper = `<div class="card" style="padding:12px 16px"><div class="actions" style="gap:6px 14px">
<a href="/casos/${c.id}/editar" class="small" style="text-decoration:none"><b>1</b> Pré-questionário ✓</a><span class="muted">›</span>
<a href="#arquivos" class="small" style="text-decoration:none"><b>2</b> Exames anexados ${files.length ? '✓' : ''}</a><span class="muted">›</span>
<a href="/casos/${c.id}/conferencia" class="small" style="text-decoration:none"><b>3</b> Conferência ${included.length && !unchecked ? '✓' : unchecked ? `(${unchecked} pendentes)` : ''}</a><span class="muted">›</span>
<span class="small"><b>4</b> Relatório + score ${analyses.length ? '✓' : ''}</span><span class="muted">›</span>
<span class="small"><b>5</b> Conduta e relatório final ${analyses.some((a) => a.finalized_at) ? '✓' : ''}</span></div></div>`;
  const statusForm = c.status === 'revisado' ? `<form method="post" action="/casos/${c.id}/status" class="inline"><input type="hidden" name="status" value="aberto"><button class="btn sec" type="submit">Reabrir</button></form>` : `<form method="post" action="/casos/${c.id}/status" class="inline"><input type="hidden" name="status" value="revisado"><button class="btn sec" type="submit">Marcar como revisado</button></form>`;
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / ${c.patient_id ? `<a href="/pacientes/${c.patient_id}">${h(c.patient_name || c.patient_code)}</a>` : h(c.patient_code)} / caso #${c.id}</div><h1 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Caso #${c.id} · ${h(c.patient_name || c.patient_code)} ${statusTag(c.status)}</h1><div class="sub">${h(sub)}</div></div><div class="actions"><a class="btn sec" href="/casos/${c.id}/editar">Editar</a>${statusForm}${opts.isAdmin ? `<form method="post" action="/casos/${c.id}/excluir" class="inline" onsubmit="return confirm('Excluir o caso, os PDFs e as análises? Esta ação não pode ser desfeita.')"><button class="btn danger" type="submit">Excluir caso</button></form>` : ''}</div></div>

${stepper}
<div class="kpis">
<div class="kpi"><span class="k">Resultados lançados</span><span class="v">${results.length}</span><span class="d">${files.length} PDF${files.length === 1 ? '' : 's'}${dates.length ? ` · coleta ${dates.map((d) => fmtDate(d)).join(', ')}` : ''}</span></div>
<div class="kpi ok"><span class="k">Dentro do alvo</span><span class="v">${inTarget}</span><span class="d">pelas regras ativas</span></div>
<div class="kpi warn"><span class="k">Fora do alvo</span><span class="v">${outTarget}</span><span class="d">${evals.filter((e) => ['abaixo_do_alvo', 'acima_do_alvo', 'qualitativo_nao_compativel'].includes(e.classification)).map((e) => e.exam_canonical).filter(Boolean).slice(0, 3).join(', ') || 'nenhum'}</span></div>
<div class="kpi${critical ? ' danger' : ''}"><span class="k">Crítico</span><span class="v">${critical}</span><span class="d">limites cadastrados</span></div>
<div class="kpi${manual ? ' danger' : ''}"><span class="k">Conferência manual</span><span class="v">${manual}</span><span class="d">${manual ? 'ver linhas destacadas' : 'nada pendente'}</span></div>
</div>

<div class="card"><div class="facts"><div><div class="k">Sexo biológico</div><div class="v">${h(c.sex === 'F' ? 'Feminino' : c.sex === 'M' ? 'Masculino' : 'não informado')}</div></div><div><div class="k">Nascimento</div><div class="v">${fmtDate(c.birth_date)}</div></div><div><div class="k">Contextos confirmados</div><div class="v">${h(ctx)}</div></div><div><div class="k">Medicamentos</div><div class="v">${h(c.medications || '—')}</div></div><div><div class="k">Suplementos</div><div class="v">${h(c.supplements || '—')}</div></div><div><div class="k">Comorbidades</div><div class="v">${h(c.comorbidities || '—')}</div></div><div><div class="k">Objetivo</div><div class="v">${h(c.goal || '—')}</div></div></div>${c.notes ? `<p style="margin:14px 0 0"><span class="k muted small">Observações do médico</span><br>${h(c.notes)}</p>` : ''}</div>

<div class="card flush"><div class="card-head"><h2>Resultados</h2><div class="actions"><a class="btn sm" href="/casos/${c.id}/conferencia">Etapa 3: conferir</a><a class="btn sec sm" href="#lancar">Lançar manualmente</a>${aiOn && files.length ? `<form method="post" action="/casos/${c.id}/arquivos/${files[0]?.id}/extrair" class="inline"><button class="btn soft sm" type="submit" onclick="this.disabled=true;this.textContent='Lendo o PDF...';this.form.submit()">Extrair do PDF com IA</button></form>` : ''}</div></div>
${results.length ? `<div class="tablewrap"><table><thead><tr><th>Exame</th><th class="num">Resultado</th><th>Ref. laboratório</th><th>Alvo cadastrado</th><th>Classificação</th><th>Origem</th><th></th></tr></thead><tbody>${resultRows}</tbody></table></div>` : '<div class="card-body muted">Nenhum resultado lançado. Envie um PDF e extraia com IA, ou lance manualmente abaixo.</div>'}
<div class="card-body" id="lancar"><details><summary>Lançar resultado manualmente</summary>
<form method="post" action="/casos/${c.id}/resultados"><div class="grid">
<div><label>Exame (como no laudo)</label><input name="exam_raw" required placeholder="ex.: 25-Hidroxi Vitamina D"></div>
<div><label>Resultado (como no laudo)</label><input name="value_raw" required placeholder="ex.: 28,4 ou <0,5 ou Não reagente"></div>
<div><label>Unidade</label><input name="unit_raw" placeholder="ex.: ng/mL"></div>
<div><label>Referência do laboratório</label><input name="lab_reference" placeholder="ex.: 30 a 100"></div>
<div><label>Sinalização do laboratório</label><input name="lab_flag" placeholder="ex.: ↓, alto, crítico"></div>
<div><label>Data da coleta</label><input name="collection_date" type="date"></div>
<div><label>Arquivo de origem</label><input name="source_file" placeholder="opcional"></div>
<div><label>Página</label><input name="page" type="number" min="1"></div>
<div><label>Confiança</label><select name="confidence">${confidenceOpts}</select></div>
</div><p><button class="btn" type="submit">Lançar</button></p></form></details></div></div>

<div class="two">
<div class="card"><h2 style="margin-top:0">Cálculos derivados</h2>${derivedList(evals, opts)}</div>
<div class="card"><h2 style="margin-top:0">Análises</h2>
<form method="post" action="/casos/${c.id}/analisar" class="actions" style="margin-bottom:10px"><button class="btn" type="submit" ${included.length && !unchecked ? '' : 'disabled'} onclick="this.disabled=true;this.textContent='Gerando...';this.form.submit()">Gerar relatório + score</button>${unchecked ? `<a class="btn sec" href="/casos/${c.id}/conferencia">Conferir ${unchecked} resultado(s) antes</a>` : ''}${aiOn ? `<label style="display:inline-flex;align-items:center;gap:6px;margin:0;font-weight:500;color:var(--ink)"><input type="checkbox" name="narrative" value="1" checked> redigir síntese e minuta com IA</label>` : '<span class="muted small">Redação automática indisponível (IA desligada).</span>'}</form>
${analysisRows || '<div class="muted small">Nenhuma análise gerada ainda.</div>'}
<div class="note" style="margin-top:12px">${icon('warn')}Minuta para revisão médica. Nada vai ao paciente sem a sua aprovação.</div></div>
</div>

<div class="card" id="arquivos"><h2 style="margin-top:0">Exames anexados (PDF ou imagem)</h2>${fileRows || '<div class="muted small">Nenhum arquivo enviado. Etapa 2: anexe os laudos em PDF, JPG ou PNG.</div>'}
<form method="post" action="/casos/${c.id}/arquivos" enctype="multipart/form-data" class="actions" style="margin-top:12px"><input type="file" name="pdf" accept="application/pdf,image/jpeg,image/png,image/webp" multiple required style="width:auto"><button class="btn sec" type="submit">Enviar</button><span class="muted small">Máximo 25 MB por arquivo. Fica neste servidor para rastreabilidade (página de origem) até o caso ser excluído.</span></form></div>`;
}

function derivedList(evals: Evaluation[], opts: { c: CaseRow }): string {
  void opts;
  const derivedEvals = evals.filter((e) => e.result.derived);
  if (!derivedEvals.length) return '<div class="muted small">Os índices (HOMA-IR, não-HDL, Friedewald, razões) aparecem no relatório quando os insumos da mesma coleta estiverem lançados e as condições forem atendidas.</div>';
  return derivedEvals.map((e) => `<div class="row"><div><div style="font-weight:600">${h(e.result.exam_raw)}</div></div><div class="actions"><span class="num" style="font-weight:700">${h(e.result.value_raw)}</span><span class="tag c-${e.classification}">${h(CLASSIFICATION_LABEL[e.classification])}</span></div></div>`).join('');
}

export function conferencePage(c: CaseRow, results: ResultRow[], evals: Evaluation[], examOptions: string[]): string {
  const evalOf = (id: number) => evals.find((e) => e.result.id === id);
  const rows = results.map((r) => {
    const ev = evalOf(r.id);
    const cls = ev && !r.excluded ? `<span class="tag c-${ev.classification}">${h(CLASSIFICATION_LABEL[ev.classification])}</span>` : '<span class="muted small">excluído</span>';
    const warn = r.confidence === 'baixa' || ev?.parsed.kind === 'unparseable' ? ' class="attention"' : '';
    const n = (field: string) => `${field}_${r.id}`;
    return `<tr${warn}>
<td><input type="checkbox" name="${n('include')}" value="1"${r.excluded ? '' : ' checked'} aria-label="Incluir na análise"></td>
<td><input type="checkbox" name="${n('checked')}" value="1"${r.checked ? ' checked' : ''} aria-label="Conferido"></td>
<td><input name="${n('exam_raw')}" value="${attr(r.exam_raw)}" style="min-width:160px"><select name="${n('exam_canonical')}" style="margin-top:4px;min-height:32px;padding:2px 6px;font-size:12px"><option value="">${ev?.exam_canonical && !r.exam_canonical ? `auto: ${h(ev.exam_canonical)}` : 'sem vínculo'}</option>${examOptions.map((x) => option(x, x, r.exam_canonical)).join('')}</select></td>
<td><input name="${n('value_raw')}" value="${attr(r.value_raw)}" style="min-width:90px" class="num"></td>
<td><input name="${n('unit_raw')}" value="${attr(r.unit_raw ?? '')}" style="min-width:80px"></td>
<td><input name="${n('lab_reference')}" value="${attr(r.lab_reference ?? '')}" style="min-width:110px"><input name="${n('lab_flag')}" value="${attr(r.lab_flag ?? '')}" placeholder="sinal do lab" style="margin-top:4px;min-height:32px;font-size:12px"></td>
<td><input name="${n('collection_date')}" type="date" value="${attr(r.collection_date ?? '')}" style="min-width:140px"></td>
<td>${cls}<div class="muted small">${h(r.source_file ?? 'manual')}${r.page ? `, p. ${r.page}` : ''} · ${h(r.origin === 'ia' ? 'IA' : 'manual')} · ${h(r.confidence)}${ev?.notes.length ? `<br>${h(ev.notes.join('; '))}` : ''}</div></td>
</tr>`;
  }).join('');
  const pending = results.filter((r) => !r.excluded && !r.checked).length;
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / <a href="/casos/${c.id}">${h(c.patient_code)}</a> / conferência</div><h1>Conferência dos exames</h1><div class="sub">Etapa 3 de 5. Confira nome, valor, unidade e referência de cada exame extraído; desmarque "incluir" para tirar um exame da análise. ${pending ? `<b>${pending} resultado(s) ainda sem conferência.</b>` : 'Todos conferidos.'}</div></div><div class="actions"><a class="btn sec" href="/casos/${c.id}">Voltar ao caso</a></div></div>
<form method="post" action="/casos/${c.id}/conferencia"><div class="card flush"><div class="card-head"><h2>Resultados extraídos (${results.length})</h2><div class="actions"><button class="btn sec sm" type="submit" name="action" value="salvar">Salvar alterações</button><button class="btn sm" type="submit" name="action" value="ok_todos">OK em todos os incluídos</button></div></div>
<div class="tablewrap"><table><thead><tr><th>Incluir</th><th>OK</th><th>Exame / vínculo</th><th>Valor</th><th>Unidade</th><th>Ref. lab / sinal</th><th>Coleta</th><th>Classificação atual</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">Nenhum resultado. Volte ao caso e extraia os exames.</td></tr>'}</tbody></table></div>
<div class="card-body actions"><button class="btn sec" type="submit" name="action" value="salvar">Salvar alterações</button><button class="btn" type="submit" name="action" value="ok_todos">OK em todos os incluídos</button><span class="muted small">Linhas destacadas vieram com confiança baixa ou valor ambíguo: confira no laudo.</span></div></div></form>`;
}

export function openEvidenceUrl(query: string): string {
  return `https://www.openevidence.com/ask?q=${encodeURIComponent(query)}`;
}

export function analysisPage(opts: { c: CaseRow; analysis: AnalysisRow; patientHtml: string; technicalHtml: string; score: Score | null; finalPatientHtml: string | null; finalTechnicalHtml: string | null; conductCount: number; criticalQuery: string; aiOn: boolean }): string {
  const { c, analysis: a, score } = opts;
  const band = score && score.total !== null ? scoreBand(score.total) : null;
  const sys = score?.bySystem.map((s) => `<div class="row"><div><div style="font-weight:600">${h(s.label)}</div><div class="muted small">${s.n} exame(s)</div></div><div class="actions"><div style="width:140px;height:8px;border-radius:999px;background:var(--neutral-soft);overflow:hidden"><div style="width:${s.score}%;height:100%;background:${s.score >= 80 ? 'var(--ok)' : s.score >= 60 ? 'var(--warn)' : 'var(--danger)'}"></div></div><span class="num" style="font-weight:700;min-width:36px;text-align:right">${s.score}</span></div></div>`).join('') ?? '';
  const finalized = !!a.finalized_at;
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / <a href="/casos/${c.id}">${h(c.patient_code)}</a> / análise</div><h1>Análise #${a.id} ${finalized ? '<span class="tag revisado">final</span>' : '<span class="tag aberto">minuta</span>'}</h1><div class="sub">Etapa 4 de 5 · ${fmtDate(a.created_at)} · tabela ${h(a.table_version)} · ${a.ai_used ? `redação ${h(a.ai_model ?? 'IA')}` : 'sem redação automática'}</div></div>
<div class="actions"><a class="btn sec" href="/casos/${c.id}">Voltar ao caso</a><a class="btn sec" href="${openEvidenceUrl(opts.criticalQuery)}" target="_blank" rel="noopener">Pesquisar no OpenEvidence</a><a class="btn sec" href="/casos/${c.id}/analises/${a.id}/formulas">Fórmulas e medicamentos</a><a class="btn ${finalized ? 'sec' : ''}" href="/casos/${c.id}/analises/${a.id}/conduta">${finalized ? 'Ver conduta' : `Etapa 5: conduta${opts.conductCount ? ` (${opts.conductCount})` : ''}`}</a></div></div>

<div class="two" style="margin-bottom:16px">
<div class="card" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><div>${gaugeSvg(score?.total ?? null, 200)}</div><div style="flex:1 1 200px"><div class="k muted small">Score de saúde laboratorial</div><div style="font-size:22px;font-weight:700">${band ? h(band.label) : 'Sem score'}</div><div class="muted small">${score ? `${score.counted} resultado(s) comparáveis com regras ativas. 100 = tudo no alvo ótimo.` : 'Nenhum resultado comparável.'}</div></div></div>
<div class="card"><h2 style="margin-top:0">Score por sistema</h2>${sys || '<div class="muted small">Sem sistemas avaliados.</div>'}</div>
</div>

<div class="card flush"><div class="card-head"><div class="actions"><a class="btn sec sm" href="#resumido">Relatório resumido (paciente)</a><a class="btn sec sm" href="#tecnico">Relatório técnico (médicos)</a></div><div class="actions"><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/imprimir?tipo=resumido">Imprimir / PDF resumido</a><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/imprimir?tipo=tecnico">Imprimir / PDF técnico</a><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/download?tipo=resumido">.md resumido</a><a class="btn sec sm" href="/casos/${c.id}/analises/${a.id}/download?tipo=tecnico">.md técnico</a></div></div>
<div class="card-body report" id="resumido"><h2 style="margin-top:0;border:0;color:var(--muted);font-size:13px;letter-spacing:.06em;text-transform:uppercase">Relatório resumido${finalized ? ' (final)' : ' (minuta)'}</h2>${opts.finalPatientHtml ?? opts.patientHtml}</div>
<div class="card-body report" id="tecnico" style="border-top:1px solid var(--line)"><h2 style="margin-top:0;border:0;color:var(--muted);font-size:13px;letter-spacing:.06em;text-transform:uppercase">Relatório técnico${finalized ? ' (final)' : ' (minuta)'}</h2>${opts.finalTechnicalHtml ?? opts.technicalHtml}</div></div>`;
}

export function conductPage(opts: { c: CaseRow; analysis: AnalysisRow; items: ConductRow[]; doctorNotes: string; aiOn: boolean; criticalQuery: string; error: string | null; searchNote: string | null; templates?: Array<{ id: number; name: string; profile: string; items: number; matches: boolean }> }): string {
  const { c, analysis: a, items } = opts;
  const finalized = !!a.finalized_at;
  const kinds = Object.entries(CONDUCT_KIND_LABEL_UI);
  const row = (i: ConductRow) => `<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/${i.id}" class="card" style="margin-bottom:10px;border-left:4px solid ${i.status === 'aprovada' ? 'var(--ok)' : i.status === 'rejeitada' ? 'var(--neutral)' : 'var(--warn)'}">
<div class="actions" style="justify-content:space-between"><div class="actions"><span class="tag ${i.status === 'aprovada' ? 'ativo' : i.status === 'rejeitada' ? 'inativo' : 'rascunho'}">${h(i.status)}</span><span class="muted small">${h(i.origin === 'ia' ? 'sugestão da IA' : i.origin === 'biblioteca' ? 'biblioteca' : 'inserido pelo médico')}${i.exams.length ? ` · ${h(i.exams.join(', '))}` : ''}</span></div>${finalized ? '' : `<div class="actions"><button class="btn sm" type="submit" name="action" value="aprovar">Aprovar</button><button class="btn sec sm" type="submit" name="action" value="rejeitar">Rejeitar</button><button class="btn sec sm" type="submit" name="action" value="salvar">Salvar edição</button><button class="btn danger sm" type="submit" name="action" value="excluir" onclick="return confirm('Excluir esta sugestão?')">Excluir</button></div>`}</div>
<div class="grid" style="margin-top:8px"><div><label>Tipo</label><select name="kind"${finalized ? ' disabled' : ''}>${kinds.map(([k, l]) => option(k, l, i.kind)).join('')}</select></div><div style="grid-column:span 2"><label>Título</label><input name="title" value="${attr(i.title)}"${finalized ? ' readonly' : ''}></div></div>
<label>Justificativa (vai só para o relatório técnico)</label><textarea name="rationale" style="min-height:70px"${finalized ? ' readonly' : ''}>${h(i.rationale)}</textarea>
${i.sources.length ? `<div class="muted small" style="margin-top:6px">Fontes: ${i.sources.map((u) => `<a href="${attr(u)}" target="_blank" rel="noopener">${h(u.replace(/^https?:\/\//, '').slice(0, 60))}</a>`).join(' · ')}</div>` : ''}</form>`;
  const approved = items.filter((i) => i.status === 'aprovada').length;
  const pending = items.filter((i) => i.status === 'sugerida').length;
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / <a href="/casos/${c.id}">${h(c.patient_code)}</a> / <a href="/casos/${c.id}/analises/${a.id}">análise #${a.id}</a> / conduta</div><h1>Conduta e orientações ${finalized ? '<span class="tag revisado">final</span>' : ''}</h1><div class="sub">Etapa 5 de 5. A IA sugere; só o que você aprovar entra no relatório final. ${approved} aprovada(s), ${pending} pendente(s).</div></div>
<div class="actions"><a class="btn sec" href="/casos/${c.id}/analises/${a.id}">Voltar à análise</a><a class="btn sec" href="/casos/${c.id}/analises/${a.id}/formulas">Fórmulas e medicamentos</a><a class="btn sec" href="${openEvidenceUrl(opts.criticalQuery)}" target="_blank" rel="noopener">Pesquisar no OpenEvidence</a>${finalized || !opts.aiOn ? '' : `<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/sugerir" class="inline"><button class="btn soft" type="submit" onclick="this.disabled=true;this.textContent='Pesquisando e redigindo...';this.form.submit()">Sugerir conduta com IA</button></form>`}</div></div>
${opts.error ? `<div class="flash err">${h(opts.error)}</div>` : ''}
${!finalized && opts.templates && opts.templates.length ? `<div class="card"><h2 style="margin-top:0">Modelos de conduta</h2>${opts.templates.filter((t) => t.matches).length ? `<div class="flash ok" style="margin-bottom:10px">Combinam com este caso: ${opts.templates.filter((t) => t.matches).map((t) => `<b>${h(t.name)}</b>`).join(', ')}.</div>` : ''}<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/modelo" class="actions"><select name="template_id" style="width:auto;min-width:260px">${opts.templates.map((t) => option(String(t.id), `${t.matches ? '★ ' : ''}${t.name} (${t.items} itens)`, opts.templates?.find((x) => x.matches)?.id === t.id ? String(t.id) : '')).join('')}</select><button class="btn sec" type="submit">Aplicar modelo</button><span class="muted small">Os itens entram como sugeridos, para você aprovar.</span></form></div>` : ''}
${opts.searchNote ? `<div class="card"><h2 style="margin-top:0">Pesquisa na literatura (resumo da IA)</h2><p class="muted small">A IA pesquisa em PubMed, diretrizes e fontes abertas. O OpenEvidence não oferece acesso automatizado; use o botão &quot;Pesquisar no OpenEvidence&quot; para a consulta direta com a pergunta já montada.</p><p style="margin:0;white-space:pre-line">${h(opts.searchNote)}</p></div>` : ''}
${items.map(row).join('') || '<div class="card muted">Nenhuma sugestão ainda. Clique em "Sugerir conduta com IA" ou adicione um item manualmente abaixo.</div>'}
${finalized ? '' : `<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/novo" class="card"><h2 style="margin-top:0">Adicionar item manualmente</h2><div class="grid"><div><label>Tipo</label><select name="kind">${kinds.map(([k, l]) => option(k, l, 'seguimento')).join('')}</select></div><div style="grid-column:span 2"><label>Título</label><input name="title" required placeholder="ex.: Repetir vitamina D em 3 meses"></div></div><label>Justificativa</label><textarea name="rationale" style="min-height:60px"></textarea><p><button class="btn sec" type="submit">Adicionar (já aprovado)</button></p></form>`}
<form method="post" action="/casos/${c.id}/analises/${a.id}/finalizar" class="card"><h2 style="margin-top:0">Observações do médico ao paciente</h2><textarea name="doctor_notes" style="min-height:110px"${finalized ? ' readonly' : ''}>${h(opts.doctorNotes)}</textarea>
<p class="actions" style="margin-bottom:0">${finalized ? `<a class="btn" href="/casos/${c.id}/analises/${a.id}">Ver relatórios finais</a><button class="btn sec" type="submit" name="action" value="reabrir">Reabrir para editar</button>` : `<button class="btn" type="submit" name="action" value="finalizar">Gerar relatório final (resumido + técnico)</button><span class="muted small">Entram só os itens aprovados e estas observações. Depois, imprima ou salve em PDF na página da análise.</span>`}</p></form>
${approved ? `<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/salvar-modelo" class="actions" style="margin-top:4px"><button class="btn sec sm" type="submit">Salvar conduta aprovada como modelo de perfil</button><span class="muted small">Cria um modelo reutilizável com os itens aprovados e os gatilhos deste caso.</span></form>` : ''}`;
}

const CONDUCT_KIND_LABEL_UI: Record<string, string> = {
  suplementacao: 'Suplementação',
  estilo_de_vida: 'Estilo de vida',
  seguimento: 'Seguimento',
  exame: 'Exames complementares',
  encaminhamento: 'Encaminhamento',
  medicamentoso: 'Medicamentoso',
  outro: 'Outros',
};

export function rulesPage(rules: Rule[], guidances: Guidance[]): string {
  const rows = rules.map((r) => {
    const target = r.target_text ? h(r.target_text) : `${r.target_min ?? '…'} – ${r.target_max ?? '…'}`;
    const cond = [r.sex !== 'todos' ? r.sex : null, r.age_min !== null || r.age_max !== null ? `${r.age_min ?? ''}–${r.age_max ?? ''} a` : null, ...r.contexts.filter((c) => c !== 'geral')].filter(Boolean).join(' · ') || 'geral';
    const normal = r.normal_min !== null || r.normal_max !== null ? `${r.normal_min ?? '…'} – ${r.normal_max ?? '…'}` : '<span class="muted">do laudo</span>';
    return `<tr><td><a href="/regras/${r.id}">${h(r.exam_canonical)}</a><div class="muted small">${h(SYSTEMS[r.system] ?? r.system)} · ${h(r.aliases.join(' | '))}</div></td><td>${h(cond)}</td><td class="num">${normal}</td><td class="num">${r.target_min !== null || r.target_max !== null || r.target_text ? `${target} ${h(r.unit)}` : '<span class="muted">definir</span>'}</td><td class="num">${r.critical_low ?? '—'} / ${r.critical_high ?? '—'}</td><td class="small">${h(r.guidance_ids.join(', ') || '—')}</td><td class="small">${h(r.clinical_source)}<div class="muted">v${h(r.version)} · ${fmtDate(r.reviewed_at)}</div></td><td>${statusTag(r.status)}</td></tr>`;
  }).join('');
  return `<div class="pagehead"><div><div class="crumbs"><a href="/regras">Exames e referências</a> / tabela completa</div><h1>Tabela completa</h1><div class="sub">Para cada exame: faixa de <b>normalidade</b> (sua, ou lida do laudo automaticamente quando vazia), alvo <b>ótimo</b> (classificação e score) e limites críticos. Só regras ativas classificam.</div></div><div class="actions"><a class="btn" href="/regras">Visão em barras</a><a class="btn sec" href="/regras/exportar.csv">Exportar CSV</a><form method="post" action="/regras/importar" enctype="multipart/form-data" class="actions inline"><input type="file" name="csv" accept=".csv,text/csv" required style="width:auto"><button class="btn sec" type="submit">Importar CSV</button></form><a class="btn sec" href="/regras/nova">Nova regra</a></div></div>
<p class="muted small">O CSV usa o mesmo formato de <code>skill/references/valores-otimizados.csv</code>; cada linha importada vira uma regra nova (edite ou exclua as antigas antes se for substituir).</p>
<p class="muted small">Catálogo inicial importado em rascunho com faixas laboratoriais usuais: revise, defina o ótimo e ative. Linhas com fonte "EXEMPLO" não podem ser ativadas. ${guidances.length} orientações cadastradas.</p>
<div class="card flush"><div class="tablewrap"><table><thead><tr><th>Exame / sistema / aliases</th><th>Condições</th><th class="num">Normalidade</th><th class="num">Alvo ótimo</th><th class="num">Crítico inf./sup.</th><th>Orientações</th><th>Fonte</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">Nenhuma regra.</td></tr>'}</tbody></table></div></div>`;
}

export function ruleFormPage(r: Rule | null, guidances: Guidance[], error: string | null, calcIds: string[]): string {
  const v = (x: number | string | null | undefined) => (x === null || x === undefined ? '' : attr(String(x)));
  const statusOpts = ['rascunho', 'ativo', 'inativo'].map((s) => option(s, s, r?.status ?? 'rascunho')).join('');
  return `<h1>${r ? `Regra #${r.id}` : 'Nova regra'}</h1>${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${r ? `/regras/${r.id}` : '/regras'}" class="card"><div class="grid">
<div><label>Exame canônico (snake_case)</label><input name="exam_canonical" required pattern="[a-z0-9_]+" value="${v(r?.exam_canonical)}" list="calcs"><datalist id="calcs">${calcIds.map((c) => `<option value="${c}">`).join('')}</datalist><p class="muted small">Para classificar um cálculo derivado, use o id dele (ex.: homa_ir).</p></div>
<div><label>Aliases (separados por |)</label><input name="aliases" value="${v(r?.aliases.join(' | '))}" placeholder="25(OH)D | Vitamina D 25-OH"></div>
<div><label>Sistema / órgão</label><select name="system">${Object.entries(SYSTEMS).map(([k, l]) => option(k, l, r?.system ?? 'outros')).join('')}</select></div>
<div><label>Normalidade: mínimo</label><input name="normal_min" type="number" step="any" value="${v(r?.normal_min)}" placeholder="vazio = usar o laudo"></div>
<div><label>Normalidade: máximo</label><input name="normal_max" type="number" step="any" value="${v(r?.normal_max)}" placeholder="vazio = usar o laudo"></div>
<div><label>Sexo</label><select name="sex">${option('todos', 'todos', r?.sex ?? 'todos')}${option('F', 'F', r?.sex ?? '')}${option('M', 'M', r?.sex ?? '')}</select></div>
<div><label>Idade mínima (anos)</label><input name="age_min" type="number" min="0" value="${v(r?.age_min)}"></div>
<div><label>Idade máxima (anos)</label><input name="age_max" type="number" min="0" value="${v(r?.age_max)}"></div>
<div><label>Unidade do alvo</label><input name="unit" required value="${v(r?.unit)}" placeholder="ng/mL"></div>
<div><label>Alvo ótimo: mínimo</label><input name="target_min" type="number" step="any" value="${v(r?.target_min)}"></div>
<div><label>Alvo ótimo: máximo</label><input name="target_max" type="number" step="any" value="${v(r?.target_max)}"></div>
<div><label>Alvo textual (qualitativo)</label><input name="target_text" value="${v(r?.target_text)}" placeholder="não reagente"></div>
<div><label>Limite crítico inferior</label><input name="critical_low" type="number" step="any" value="${v(r?.critical_low)}"></div>
<div><label>Limite crítico superior</label><input name="critical_high" type="number" step="any" value="${v(r?.critical_high)}"></div>
<div><label>Versão</label><input name="version" required value="${v(r?.version ?? '1.0')}"></div>
<div><label>Data da revisão médica</label><input name="reviewed_at" type="date" required value="${v(r?.reviewed_at ?? new Date().toISOString().slice(0, 10))}"></div>
<div><label>Status</label><select name="status">${statusOpts}</select></div>
</div>
<label>Contextos exigidos (todos precisam valer; nenhum = geral)</label>${contextChips(r?.contexts ?? [])}
<label>Orientações candidatas (entram só se o gatilho delas disparar)</label><div class="chips">${guidances.map((g) => `<label><input type="checkbox" name="guidance_ids" value="${attr(g.code)}"${r?.guidance_ids.includes(g.code) ? ' checked' : ''}>${h(g.code)} <span class="muted small">(${h(g.status)})</span></label>`).join('') || '<span class="muted">nenhuma cadastrada</span>'}</div>
<label>Fonte clínica</label><input name="clinical_source" required value="${v(r?.clinical_source)}" placeholder="Diretriz X 2024 / decisão do Dr. Y em 2026-10-28">
<p><button class="btn" type="submit">Salvar</button> <a class="btn sec" href="/regras">Cancelar</a>${r ? ` <button class="btn danger" type="submit" formaction="/regras/${r.id}/excluir" formnovalidate onclick="return confirm('Excluir a regra?')">Excluir</button>` : ''}</p></form>`;
}

export function guidancesPage(guidances: Guidance[]): string {
  const rows = guidances.map((g) => `<tr><td><a href="/orientacoes/${g.id}">${h(g.code)}</a><div class="muted small">${h(g.title)}</div></td><td>${h(g.exam_canonical ?? 'qualquer exame')} · ${h(g.trigger === 'critico' ? 'limite crítico' : g.trigger === 'manual' ? 'manual' : CLASSIFICATION_LABEL[g.trigger])}</td><td class="small">${h(g.patient_text.slice(0, 140))}${g.patient_text.length > 140 ? '…' : ''}</td><td>${g.requires_alert ? '<span class="tag crit">alerta</span>' : ''}</td><td class="small">${h(g.clinical_source)}<div class="muted">v${h(g.version)} · ${fmtDate(g.reviewed_at)}</div></td><td>${statusTag(g.status)}</td></tr>`).join('');
  return `<div class="pagehead"><div><div class="crumbs">Configuração clínica</div><h1>Orientações ao paciente</h1></div><a class="btn" href="/orientacoes/nova">Nova orientação</a></div>
<p class="muted">Só orientações <b>ativas</b> entram na minuta, e só quando o gatilho (exame + classificação) dispara numa regra que as lista.</p>
<div class="card flush"><div class="tablewrap"><table><thead><tr><th>Código</th><th>Gatilho</th><th>Texto ao paciente</th><th></th><th>Fonte</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">Nenhuma orientação.</td></tr>'}</tbody></table></div></div>`;
}

export function guidanceFormPage(g: Guidance | null, error: string | null): string {
  const v = (x: string | null | undefined) => attr(x ?? '');
  const triggers = [...CLASSIFICATIONS.map((c) => [c, CLASSIFICATION_LABEL[c]] as const), ['critico', 'fora de limite crítico'] as const, ['manual', 'manual (nunca automática)'] as const];
  return `<h1>${g ? `Orientação ${h(g.code)}` : 'Nova orientação'}</h1>${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${g ? `/orientacoes/${g.id}` : '/orientacoes'}" class="card"><div class="grid">
<div><label>Código (MAIÚSCULAS-E-HÍFENS)</label><input name="code" required pattern="[A-Z0-9][A-Z0-9-]*" value="${v(g?.code)}"></div>
<div><label>Título (para o médico)</label><input name="title" required value="${v(g?.title)}"></div>
<div><label>Exame canônico (vazio = qualquer)</label><input name="exam_canonical" pattern="[a-z0-9_]*" value="${v(g?.exam_canonical)}"></div>
<div><label>Gatilho</label><select name="trigger">${triggers.map(([k, label]) => option(k, label, g?.trigger ?? 'abaixo_do_alvo')).join('')}</select></div>
<div><label>Versão</label><input name="version" required value="${v(g?.version ?? '1.0')}"></div>
<div><label>Data da revisão médica</label><input name="reviewed_at" type="date" required value="${v(g?.reviewed_at ?? new Date().toISOString().slice(0, 10))}"></div>
<div><label>Status</label><select name="status">${['rascunho', 'ativo', 'inativo'].map((s) => option(s, s, g?.status ?? 'rascunho')).join('')}</select></div>
<div><label>Exige alerta prioritário</label><select name="requires_alert">${option('0', 'não', g?.requires_alert ? '1' : '0')}${option('1', 'sim', g?.requires_alert ? '1' : '0')}</select></div>
</div>
<label>Contextos exigidos</label>${contextChips(g?.contexts_required ?? [], 'contexts_required')}
<label>Contextos que impedem</label>${contextChips(g?.contexts_excluded ?? [], 'contexts_excluded')}
<label>Quando NÃO aplicar (nota para o médico)</label><textarea name="not_apply_note">${h(g?.not_apply_note ?? '')}</textarea>
<label>Texto exato ao paciente</label><textarea name="patient_text" required>${h(g?.patient_text ?? '')}</textarea>
<label>Fonte clínica</label><input name="clinical_source" required value="${v(g?.clinical_source)}">
<p><button class="btn" type="submit">Salvar</button> <a class="btn sec" href="/orientacoes">Cancelar</a>${g ? ` <button class="btn danger" type="submit" formaction="/orientacoes/${g.id}/excluir" formnovalidate onclick="return confirm('Excluir a orientação?')">Excluir</button>` : ''}</p></form>`;
}

export interface UserRow { id: number; email: string; name: string; role: string; created_at: string; disabled_at: string | null; cpf: string | null; council: string | null; council_number: string | null; council_state: string | null }

export function settingsPage(opts: { enabled: Set<string>; users: UserRow[]; aiOn: boolean; aiModel: string; error: string | null; usage: { calls: number; input: number; output: number }; mailOn: boolean; resetLink: { email: string; link: string; expiresAt: string } | null }): string {
  const calcRows = CALCS.map((c) => `<tr><td><label style="display:inline;font-weight:500"><input type="checkbox" name="calc" value="${c.id}"${opts.enabled.has(c.id) ? ' checked' : ''} style="width:auto"> ${h(c.name)}</label></td><td><code>${h(c.formula)}</code></td><td>${h(c.inputs.map((i) => `${i.exam} (${i.unit})`).join(', '))}</td></tr>`).join('');
  const userRows = opts.users.map((u) => `<tr><td>${h(u.name)}<div class="muted small">${h(u.council ? `${u.council} ${u.council_number ?? ''}${u.council_state ? `/${u.council_state}` : ''}` : 'sem conselho')}${u.cpf ? ' · CPF ok' : ''}</div></td><td>${h(u.email)}</td><td>${h(u.role)}</td><td>${u.disabled_at ? 'desativado' : 'ativo'}</td><td class="actions">${u.disabled_at ? '' : `<form method="post" action="/configuracoes/usuarios/${u.id}/redefinir" class="inline"><button class="btn sec sm" type="submit">Link de redefinição</button></form>`}<form method="post" action="/configuracoes/usuarios/${u.id}/${u.disabled_at ? 'ativar' : 'desativar'}" class="inline"><button class="btn sec sm" type="submit">${u.disabled_at ? 'Reativar' : 'Desativar'}</button></form></td></tr>`).join('');
  return `<div class="pagehead"><div><div class="crumbs">Administração</div><h1>Configurações</h1></div></div>${opts.error ? `<div class="flash err">${h(opts.error)}</div>` : ''}
<div class="card"><h2 style="margin-top:0">IA</h2><p>${opts.aiOn ? `Ligada · modelo <code>${h(opts.aiModel)}</code>. Uso acumulado: ${opts.usage.calls} chamadas, ${opts.usage.input.toLocaleString('pt-BR')} tokens de entrada, ${opts.usage.output.toLocaleString('pt-BR')} de saída.` : 'Desligada. Defina <code>ANTHROPIC_API_KEY</code> no ambiente do servidor para habilitar leitura de PDF e redação.'}</p><p class="muted small">A IA só extrai texto do PDF e redige; nunca classifica nem decide. A classificação é sempre do motor de regras.</p></div>
<form method="post" action="/configuracoes/calculos" class="card"><h2 style="margin-top:0">Cálculos derivados habilitados</h2><table><thead><tr><th>Índice</th><th>Fórmula</th><th>Insumos</th></tr></thead><tbody>${calcRows}</tbody></table><p><button class="btn" type="submit">Salvar</button></p></form>
${opts.resetLink ? `<div class="flash ok">Link de redefinição para <b>${h(opts.resetLink.email)}</b>, válido até ${fmtDate(opts.resetLink.expiresAt)} (UTC), uso único. Copie e envie por um canal seguro; ele não será mostrado de novo.<br><code style="word-break:break-all;user-select:all">${h(opts.resetLink.link)}</code></div>` : ''}
<div class="card"><h2 style="margin-top:0">Usuários</h2><p class="muted small">Recuperação de senha: ${opts.mailOn ? 'e-mail configurado; a tela "Esqueci a senha" envia o link sozinha.' : 'sem e-mail configurado (SMTP); gere o link aqui e envie ao usuário. Se o próprio administrador se trancar, use <code>node dist/scripts/reset-password.js e-mail</code> na VPS.'}</p><div class="tablewrap"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th><th></th></tr></thead><tbody>${userRows}</tbody></table>
</div><h3>Novo usuário</h3><form method="post" action="/configuracoes/usuarios"><div class="grid"><div><label>Nome completo (como no conselho)</label><input name="name" required></div><div><label>E-mail</label><input name="email" type="email" required></div><div><label>Senha (mín. 10)</label><input name="password" type="password" minlength="10" required></div><div><label>Papel no sistema</label><select name="role">${option('medico', 'profissional', 'medico')}${option('admin', 'administrador', 'medico')}</select></div><div><label>CPF</label><input name="cpf" inputmode="numeric" placeholder="000.000.000-00"></div><div><label>Conselho</label><select name="council">${option('', '—', '')}${option('CRM', 'CRM (médico)', '')}${option('CRN', 'CRN (nutricionista)', '')}</select></div><div><label>Número do conselho</label><input name="council_number"></div><div><label>UF</label><input name="council_state" maxlength="2" placeholder="SP"></div></div><p><button class="btn" type="submit">Criar</button></p></form></div>`;
}

export interface AuditRow { id: number; created_at: string; user: string; action: string; entity: string; entity_id: string | null; details: string | null }

export function auditPage(rows: AuditRow[]): string {
  return `<div class="pagehead"><div><div class="crumbs">Administração</div><h1>Auditoria</h1><div class="sub">Últimos 300 eventos</div></div></div><div class="card flush"><div class="tablewrap"><table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Entidade</th><th>Detalhes</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${fmtDate(r.created_at)}</td><td>${h(r.user)}</td><td>${h(r.action)}</td><td>${h(r.entity)} ${h(r.entity_id ?? '')}</td><td class="small muted">${h((r.details ?? '').slice(0, 200))}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nada registrado.</td></tr>'}</tbody></table></div></div>`;
}

/** Barra colorida das faixas: crítico ↓ | normal ↓ | ótimo | normal ↑ | crítico ↑ */
export function bandBar(r: Rule, compact = false): string {
  const vals = [r.critical_low, r.normal_min, r.target_min, r.target_max, r.normal_max, r.critical_high];
  const known = vals.filter((v): v is number => v !== null);
  const lo = known.length ? Math.min(...known) : 0;
  const hi = known.length ? Math.max(...known) : 1;
  const span = hi - lo || 1;
  const pad = span * 0.15;
  const left = lo - pad;
  const total = span + pad * 2;
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - left) / total) * 100));
  const b = { cl: r.critical_low, nl: r.normal_min, tl: r.target_min, th: r.target_max, nh: r.normal_max, ch: r.critical_high };
  const greenL = b.tl ?? b.nl ?? null;
  const greenR = b.th ?? b.nh ?? null;
  const segs: Array<[number, number, string, string]> = [];
  const startRed = 0;
  const amberL = b.nl !== null ? pct(b.nl) : greenL !== null ? pct(greenL) : 0;
  const gL = greenL !== null ? pct(greenL) : amberL;
  const gR = greenR !== null ? pct(greenR) : 100;
  const amberR = b.nh !== null ? pct(b.nh) : gR;
  segs.push([startRed, amberL, '#8b2f2f', 'crítico/baixo']);
  segs.push([amberL, gL, '#8a6d1f', 'normal baixo']);
  segs.push([gL, gR, '#2f7d4f', 'ótimo']);
  segs.push([gR, amberR, '#8a6d1f', 'normal alto']);
  segs.push([amberR, 100, '#8b2f2f', 'alto/crítico']);
  const bar = `<div style="display:flex;height:${compact ? 8 : 12}px;border-radius:6px;overflow:hidden">${segs.map(([a, c, color, title]) => `<div title="${title}" style="width:${Math.max(0, c - a)}%;background:${color}"></div>`).join('')}</div>`;
  if (compact) return `<div style="width:110px;flex:0 0 110px" aria-hidden="true">${bar}</div>`;
  const marks = [b.cl, b.nl, b.tl, b.th, b.nh, b.ch].map((v, i) => (v === null ? '' : `<span style="position:absolute;left:${pct(v)}%;top:14px;transform:translateX(-50%);font-size:10px;color:var(--muted);white-space:nowrap">${['c↓', 'n↓', 'ó↓', 'ó↑', 'n↑', 'c↑'][i]} ${v}</span>`)).join('');
  return `<div style="position:relative;height:30px;margin:6px 0 2px">${bar}${marks}</div>`;
}

/** Linha que ainda pede ação do médico: ativa/inativa sem "Conferido", ou rascunho (falta definir e ativar). */
export function rulePending(r: Rule): boolean {
  return r.status === 'rascunho' || !r.checked_at;
}

export function quickRulesPage(rules: Rule[], system: string | null, query = '', opts: { pendingOnly?: boolean; draftGuidances?: number } = {}): string {
  const groups = new Map<string, Rule[]>();
  const q = query.trim().toLowerCase();
  const pendingOnly = opts.pendingOnly === true;
  for (const r of rules) {
    if (system && r.system !== system) continue;
    if (pendingOnly && !rulePending(r)) continue;
    if (q && !(r.exam_canonical.includes(q) || r.aliases.some((a) => a.toLowerCase().includes(q)))) continue;
    groups.set(r.system, [...(groups.get(r.system) ?? []), r]);
  }
  const pendingIn = (k: string) => rules.filter((r) => (!k || r.system === k) && rulePending(r)).length;
  const tabHref = (k: string, pend: boolean) => { const p = [k ? `sistema=${k}` : '', pend ? 'pendentes=1' : ''].filter(Boolean).join('&'); return `/regras${p ? `?${p}` : ''}`; };
  const tabs = ['', ...Object.keys(SYSTEMS)].map((k) => { const n = pendingIn(k); return `<a class="btn ${(system ?? '') === k ? '' : 'sec'} sm" href="${tabHref(k, pendingOnly)}">${k ? h(SYSTEMS[k] ?? k) : 'Todos'}${n ? ` <span class="muted small">· ${n}</span>` : ' <span class="small">✓</span>'}</a>`; }).join('');
  const action = (r: Rule) => `/regras/${r.id}/rapido${pendingOnly ? '?pendentes=1' : ''}`;
  const checkedTag = (r: Rule) => r.checked_at ? `<span class="tag revisado" title="Conferido por você">conferido ${fmtDate(r.checked_at.slice(0, 10))}</span>` : '';
  const inp = (name: string, value: number | null, label: string) => `<input name="${name}" type="number" step="any" value="${value ?? ''}" placeholder="—" aria-label="${label}" class="num" style="width:76px;min-height:32px;padding:3px 6px;font-size:13px">`;
  const row = (r: Rule) => `<form method="post" action="${action(r)}" class="refrow" id="r${r.id}">
<input type="hidden" name="critical_low" value="${r.critical_low ?? ''}"><input type="hidden" name="critical_high" value="${r.critical_high ?? ''}">
${bandBar(r, true)}
<div class="refname"><b>${h(r.exam_canonical)}</b> <span class="muted small">${h(r.unit)}${r.sex !== 'todos' ? ` · ${h(r.sex)}` : ''}${r.contexts.some((c) => c !== 'geral') ? ` · ${h(r.contexts.filter((c) => c !== 'geral').join(', '))}` : ''}</span></div>
<div class="refband"><span class="muted small">Normal</span>${inp('normal_min', r.normal_min, 'normal mínimo')}<span class="muted">–</span>${inp('normal_max', r.normal_max, 'normal máximo')}</div>
<div class="refband"><span class="muted small">Ótimo</span>${inp('target_min', r.target_min, 'ótimo de')}<span class="muted">até</span>${inp('target_max', r.target_max, 'ótimo até')}</div>
<div class="refactions"><select name="status" aria-label="status" style="width:auto;min-height:32px;padding:3px 6px;font-size:13px">${['rascunho', 'ativo', 'inativo'].map((x) => option(x, x, r.status)).join('')}</select><button class="btn sec sm" type="submit">Salvar</button><button class="btn sm" type="submit" name="conferir" value="1" title="Salva os valores desta linha e marca como conferida por você">Conferido</button>${checkedTag(r)}<a class="btn sec sm" href="/regras/${r.id}" title="Aliases, unidade, sexo, idade, contexto, limites críticos, orientações e fonte">Mais</a></div></form>`;
  const body = [...groups.entries()].map(([sys, rs]) => `<h2>${h(SYSTEMS[sys] ?? sys)} <span class="muted small">(${rs.length})</span></h2><div class="card flush" style="padding:4px 0">${rs.map(row).join('')}</div>`).join('');
  const active = rules.filter((r) => r.status === 'ativo').length;
  const usable = rules.filter((r) => r.status !== 'rascunho');
  const checked = usable.filter((r) => r.checked_at).length;
  const drafts = rules.length - usable.length;
  const pct = usable.length ? Math.round((checked / usable.length) * 100) : 0;
  const progress = `<div class="card" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center"><div style="flex:1 1 260px;min-width:0"><b>Sua revisão: ${checked} de ${usable.length} linhas conferidas</b><div style="height:8px;background:var(--line2);border-radius:4px;margin-top:6px;overflow:hidden" role="progressbar" aria-valuemin="0" aria-valuemax="${usable.length}" aria-valuenow="${checked}" aria-label="Linhas conferidas"><div style="height:100%;width:${pct}%;background:#2f7d4f"></div></div><div class="muted small" style="margin-top:6px">Confira um sistema por vez: ajuste o valor se precisar e clique em <b>Conferido</b>. Mudar um valor depois apaga a marca daquela linha.</div></div><div class="small">${drafts ? `<div>${drafts} em rascunho: defina a faixa e ative (ou inative)</div>` : ''}${opts.draftGuidances ? `<div>${opts.draftGuidances} orientação(ões) em rascunho: <a href="/orientacoes">reescrever ou excluir</a></div>` : ''}</div><div><a class="btn ${pendingOnly ? '' : 'sec'} sm" href="${tabHref(system ?? '', !pendingOnly)}">${pendingOnly ? 'Mostrar tudo' : 'Só o que falta'}</a></div></div>`;
  return `<div class="pagehead"><div><div class="crumbs">Configuração clínica</div><h1>Referências dos exames</h1><div class="sub">${rules.length} linhas, ${active} ativas. Barra: vermelho = crítico, âmbar = normal fora do ótimo, verde = ótimo. Normal vazio usa a referência do laudo; limites críticos ficam em "Mais". Só linhas <b>ativas</b> classificam e pontuam.</div></div><div class="actions"><a class="btn sec" href="/regras/lista">Tabela completa e CSV</a><a class="btn sec" href="/regras/nova">Nova regra</a></div></div>
<form method="get" action="/regras" class="actions" style="margin-bottom:10px"><input type="search" name="q" value="${attr(query)}" placeholder="Buscar exame (ex.: ferritina, TSH, vitamina)" style="max-width:360px">${system ? `<input type="hidden" name="sistema" value="${attr(system)}">` : ''}${pendingOnly ? '<input type="hidden" name="pendentes" value="1">' : ''}<button class="btn sec" type="submit">Buscar</button>${q ? '<a class="btn sec" href="/regras">Limpar</a>' : ''}</form>
${progress}
<div class="actions" style="margin-bottom:14px">${tabs}</div>
${body || `<div class="card muted">${pendingOnly ? 'Nada pendente aqui. ✓' : 'Nenhum exame encontrado.'}</div>`}`;
}

export interface ReportListRow { analysis_id: number; case_id: number; patient_code: string; patient_name: string; score: number | null; created_at: string; finalized_at: string | null; ai_used: boolean }

export interface ReportSettings { clinic_name: string; clinic_info: string; signature: string; patient_intro: string; patient_closing: string; technical_footer: string; show_score: boolean; show_systems: boolean; show_guidances: boolean; logo: string }

export function reportsPage(rows: ReportListRow[], settings: ReportSettings, error: string | null, isAdmin: boolean): string {
  const list = rows.map((r) => `<tr><td><a href="/casos/${r.case_id}/analises/${r.analysis_id}" style="font-weight:600;text-decoration:none">#${r.analysis_id}</a></td><td><a href="/casos/${r.case_id}">${h(r.patient_code)}</a><div class="muted small">${h(r.patient_name || '')}</div></td><td class="num">${r.score ?? '—'}</td><td>${r.finalized_at ? '<span class="tag revisado">final</span>' : '<span class="tag aberto">minuta</span>'}</td><td>${fmtDate(r.created_at)}</td><td class="actions"><a class="btn sec sm" href="/casos/${r.case_id}/analises/${r.analysis_id}/imprimir?tipo=resumido">PDF resumido</a><a class="btn sec sm" href="/casos/${r.case_id}/analises/${r.analysis_id}/imprimir?tipo=tecnico">PDF técnico</a></td></tr>`).join('');
  const chk = (name: keyof ReportSettings, label: string) => `<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 14px 4px 0;color:var(--ink)"><input type="checkbox" name="${name}" value="1"${settings[name] ? ' checked' : ''}>${label}</label>`;
  return `<div class="pagehead"><div><div class="crumbs">Relatórios</div><h1>Relatórios</h1><div class="sub">Todos os relatórios gerados e o que entra neles (cabeçalho, textos padrão, assinatura).</div></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<div class="card flush"><div class="card-head"><h2>Relatórios gerados</h2></div><div class="tablewrap"><table><thead><tr><th>Análise</th><th>Paciente</th><th class="num">Score</th><th>Status</th><th>Gerado</th><th></th></tr></thead><tbody>${list || '<tr><td colspan="6" class="muted">Nenhum relatório ainda.</td></tr>'}</tbody></table></div></div>
${isAdmin ? `<form method="post" action="/relatorios/logo" enctype="multipart/form-data" class="card"><h2 style="margin-top:0">Logo da clínica</h2><div class="actions">${settings.logo ? `<img src="/branding/logo?v=${attr(settings.logo)}" alt="Logo da clínica" style="max-height:72px;max-width:260px;background:#fff;padding:6px;border-radius:8px;border:1px solid var(--line)">` : '<span class="muted small">Nenhuma logo enviada.</span>'}<input type="file" name="logo" accept="image/png,image/jpeg,image/svg+xml,image/webp" required style="width:auto"><button class="btn sec" type="submit">Enviar logo</button><span class="muted small">PNG, JPG, SVG ou WebP até 2 MB. Aparece no topo de todo relatório (tela e PDF).</span></div></form>` : ''}
<form method="post" action="/relatorios/config" class="card"><h2 style="margin-top:0">O que entra nos relatórios</h2>${isAdmin ? '' : '<p class="muted small">Só o administrador altera estes textos.</p>'}
<div class="grid"><div><label>Nome da clínica (cabeçalho)</label><input name="clinic_name" value="${attr(settings.clinic_name)}"${isAdmin ? '' : ' readonly'}></div><div><label>Dados da clínica (endereço, telefone, site)</label><input name="clinic_info" value="${attr(settings.clinic_info)}"${isAdmin ? '' : ' readonly'}></div><div><label>Assinatura (nome, CRM)</label><input name="signature" value="${attr(settings.signature)}"${isAdmin ? '' : ' readonly'}></div></div>
<label>Texto de abertura do relatório resumido (paciente)</label><textarea name="patient_intro"${isAdmin ? '' : ' readonly'}>${h(settings.patient_intro)}</textarea>
<label>Texto de encerramento do resumido</label><textarea name="patient_closing"${isAdmin ? '' : ' readonly'}>${h(settings.patient_closing)}</textarea>
<label>Rodapé do relatório técnico</label><textarea name="technical_footer"${isAdmin ? '' : ' readonly'}>${h(settings.technical_footer)}</textarea>
<div style="margin-top:10px">${chk('show_score', 'Mostrar score (velocímetro)')}${chk('show_systems', 'Mostrar leitura por sistema')}${chk('show_guidances', 'Incluir orientações da biblioteca no resumido')}</div>
${isAdmin ? '<p><button class="btn" type="submit">Salvar</button></p>' : ''}</form>`;
}

export const FORMULA_KIND_LABEL: Record<string, string> = { manipulada: 'Fórmula manipulada', medicamento: 'Medicamento', suplemento: 'Suplemento' };

export interface FormularyFileRow { id: number; original_name: string; mime: string; size: number; extracted_count: number | null; created_at: string }

export function formulasPage(formulas: Formula[], aiOn: boolean, error: string | null, files: FormularyFileRow[] = []): string {
  const kinds = ['manipulada', 'medicamento', 'suplemento'];
  const section = (k: string) => {
    const items = formulas.filter((f) => f.kind === k);
    return `<h2>${h(FORMULA_KIND_LABEL[k] ?? k)} <span class="muted small">(${items.length})</span></h2><div class="card flush"><div class="tablewrap"><table><thead><tr><th>Nome</th><th>Composição</th><th>Posologia</th><th>Exames</th><th>Status</th></tr></thead><tbody>${items.map((f) => `<tr><td><a href="/formulas/${f.id}" style="font-weight:600;text-decoration:none">${h(f.name)}</a></td><td class="small" style="white-space:pre-line">${h(f.composition.slice(0, 160))}${f.composition.length > 160 ? '…' : ''}</td><td class="small">${h(f.posology.slice(0, 100))}</td><td class="small muted">${h(f.exams.join(', '))}</td><td>${statusTag(f.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nenhum item.</td></tr>'}</tbody></table></div></div>`;
  };
  const fileRows = files.map((f) => `<div class="row"><div style="display:flex;align-items:center;gap:12px;min-width:0"><span class="fileicon">${icon('file')}</span><div style="min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${h(f.original_name)}</div><div class="muted small">${(f.size / 1024).toFixed(0)} KB · ${fmtDate(f.created_at)} · ${f.extracted_count === null ? 'ainda não lido' : `${f.extracted_count} item(ns) gerados em rascunho`}</div></div></div><div class="actions">${aiOn ? `<form method="post" action="/formulas/arquivos/${f.id}/extrair" class="inline"><button class="btn soft sm" type="submit" onclick="this.disabled=true;this.textContent='Lendo...';this.form.submit()">${f.extracted_count === null ? 'Gerar fórmulas com IA' : 'Ler de novo'}</button></form>` : ''}<form method="post" action="/formulas/arquivos/${f.id}/excluir" class="inline" onsubmit="return confirm('Excluir o arquivo? Os itens já gerados continuam no banco.')"><button class="btn danger sm" type="submit">Excluir</button></form></div></div>`).join('');
  return `<div class="pagehead"><div><div class="crumbs">Banco do médico</div><h1>Fórmulas</h1><div class="sub">Seu banco de fórmulas manipuladas, medicamentos e suplementos. Anexe seus formulários (Word ou PDF) e a IA gera os itens em rascunho; só itens <b>ativos</b> entram nas sugestões dos casos.</div></div><div class="actions"><a class="btn" href="/formulas/nova">Novo item</a></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<div class="card"><h2 style="margin-top:0">Arquivos do seu formulário</h2>${fileRows || '<div class="muted small">Nenhum arquivo. Anexe o seu formulário em .docx ou .pdf.</div>'}
<form method="post" action="/formulas/arquivos" enctype="multipart/form-data" class="actions" style="margin-top:12px"><input type="file" name="arquivo" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple required style="width:auto"><button class="btn sec" type="submit">Anexar</button><span class="muted small">Word (.docx) e PDF, até 25 MB. Depois clique em "Gerar fórmulas com IA" em cada arquivo.</span></form></div>
${aiOn ? `<form method="post" action="/formulas/rascunho-ia" class="card"><h2 style="margin-top:0">Criar rascunho com IA</h2><div class="grid"><div><label>Tipo</label><select name="kind">${kinds.map((k) => option(k, FORMULA_KIND_LABEL[k] ?? k, 'manipulada')).join('')}</select></div><div style="grid-column:span 2"><label>Nome ou intenção</label><input name="name" required placeholder="ex.: Fórmula para vitamina D baixa com K2 e magnésio"></div></div><label>Detalhes (opcional: componentes que quer, doses de referência, público)</label><textarea name="intent" style="min-height:60px"></textarea><p><button class="btn soft" type="submit" onclick="this.disabled=true;this.textContent='Redigindo...';this.form.submit()">Gerar rascunho</button> <span class="muted small">Abre o formulário preenchido para você revisar antes de salvar.</span></p></form>` : '<div class="flash warn">IA desligada: cadastre os itens manualmente.</div>'}
${kinds.map(section).join('')}`;
}

export function formulaFormPage(f: Partial<Formula> | null, error: string | null, draft = false): string {
  const v = (k: keyof Formula) => attr(f?.[k] ?? '');
  const id = f?.id;
  return `<div class="pagehead"><div><div class="crumbs"><a href="/formulas">Fórmulas e medicamentos</a> / ${id ? h(f?.name ?? '') : 'novo'}</div><h1>${id ? 'Editar item' : draft ? 'Rascunho gerado pela IA' : 'Novo item'}</h1>${draft ? '<div class="sub">Revise cada campo. Nada aqui foi validado; salve como rascunho e ative só depois de conferir.</div>' : ''}</div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${id ? `/formulas/${id}` : '/formulas'}" class="card"><div class="grid">
<div><label>Tipo</label><select name="kind">${['manipulada', 'medicamento', 'suplemento'].map((k) => option(k, FORMULA_KIND_LABEL[k] ?? k, f?.kind ?? 'manipulada')).join('')}</select></div>
<div style="grid-column:span 2"><label>Nome</label><input name="name" required value="${v('name')}"></div>
<div><label>Status</label><select name="status">${['rascunho', 'ativo', 'inativo'].map((x) => option(x, x, f?.status ?? 'rascunho')).join('')}</select></div>
</div>
<label>Composição (um componente por linha, com dose)</label><textarea name="composition" style="min-height:110px">${h(f?.composition ?? '')}</textarea>
<label>Posologia</label><textarea name="posology" style="min-height:60px">${h(f?.posology ?? '')}</textarea>
<label>Indicações (quando usar; achados que motivam)</label><textarea name="indications" style="min-height:70px">${h(f?.indications ?? '')}</textarea>
<label>Exames relacionados (ids canônicos separados por vírgula)</label><input name="exams" value="${attr((f?.exams ?? []).join(', '))}" placeholder="vitamina_d_25oh, pth">
<label>Contraindicações, interações e monitorização</label><textarea name="contraindications" style="min-height:70px">${h(f?.contraindications ?? '')}</textarea>
<label>Observações</label><textarea name="notes">${h(f?.notes ?? '')}</textarea>
<p class="actions"><button class="btn" type="submit">Salvar</button><a class="btn sec" href="/formulas">Cancelar</a>${id ? `<button class="btn danger" type="submit" formaction="/formulas/${id}/excluir" formnovalidate onclick="return confirm('Excluir este item do banco?')">Excluir</button>` : ''}</p></form>`;
}

export function caseFormulasPage(opts: { c: CaseRow; analysis: AnalysisRow; formulas: Formula[]; suggestions: Array<{ formula: Formula; justificativa: string; ajuste: string; conductId: number | null; status: string | null }>; note: string | null; aiOn: boolean; error: string | null }): string {
  const { c, analysis: a } = opts;
  const finalized = !!a.finalized_at;
  const sug = opts.suggestions.map((s) => `<div class="card" style="border-left:4px solid ${s.status === 'aprovada' ? 'var(--ok)' : s.status === 'rejeitada' ? 'var(--neutral)' : 'var(--warn)'}"><div class="actions" style="justify-content:space-between"><div><b>${h(s.formula.name)}</b> <span class="tag inativo">${h(FORMULA_KIND_LABEL[s.formula.kind] ?? s.formula.kind)}</span> ${s.status ? `<span class="tag ${s.status === 'aprovada' ? 'ativo' : s.status === 'rejeitada' ? 'inativo' : 'rascunho'}">${h(s.status)}</span>` : ''}</div>${finalized || !s.conductId ? '' : `<form method="post" action="/casos/${c.id}/analises/${a.id}/conduta/${s.conductId}" class="actions inline"><input type="hidden" name="kind" value="${s.formula.kind === 'suplemento' ? 'suplementacao' : 'medicamentoso'}"><input type="hidden" name="title" value="${attr(s.formula.name)}"><input type="hidden" name="rationale" value="${attr(`${s.justificativa}\n\nComposição: ${s.formula.composition}\nPosologia: ${s.formula.posology}${s.ajuste ? `\nAjuste sugerido: ${s.ajuste}` : ''}`)}"><button class="btn sm" type="submit" name="action" value="aprovar">Aprovar</button><button class="btn sec sm" type="submit" name="action" value="rejeitar">Rejeitar</button></form>`}</div>
<p style="margin:8px 0 4px"><b>Por quê:</b> ${h(s.justificativa)}</p>${s.ajuste ? `<p style="margin:0 0 4px"><b>Ajuste sugerido:</b> ${h(s.ajuste)}</p>` : ''}
<details><summary class="small">Ver composição, posologia e contraindicações</summary><p class="small" style="white-space:pre-line;margin:6px 0 0">${h(s.formula.composition)}\n\n<b>Posologia:</b> ${h(s.formula.posology)}\n<b>Contraindicações:</b> ${h(s.formula.contraindications)}</p></details></div>`).join('');
  const bank = opts.formulas.map((f) => `<tr><td><b>${h(f.name)}</b><div class="muted small">${h(FORMULA_KIND_LABEL[f.kind] ?? f.kind)} · ${h(f.exams.join(', ') || 'sem exames vinculados')}</div></td><td class="small" style="white-space:pre-line">${h(f.composition.slice(0, 140))}</td><td class="small">${h(f.posology.slice(0, 80))}</td><td>${finalized ? '' : `<form method="post" action="/casos/${c.id}/analises/${a.id}/formulas/${f.id}/adicionar" class="inline"><button class="btn sec sm" type="submit">Adicionar à conduta</button></form>`}</td></tr>`).join('');
  return `<div class="pagehead"><div><div class="crumbs"><a href="/casos">Casos</a> / <a href="/casos/${c.id}">${h(c.patient_code)}</a> / <a href="/casos/${c.id}/analises/${a.id}">análise #${a.id}</a> / fórmulas</div><h1>Sugestão de fórmulas e medicamentos</h1><div class="sub">Itens do seu banco que se aplicam a este caso. Aprovar leva o item para a conduta; nada vai ao relatório sem a sua aprovação.</div></div>
<div class="actions"><a class="btn sec" href="/casos/${c.id}/analises/${a.id}/conduta">Ir para a conduta</a>${finalized || !opts.aiOn ? '' : `<form method="post" action="/casos/${c.id}/analises/${a.id}/formulas/sugerir" class="inline"><button class="btn soft" type="submit" onclick="this.disabled=true;this.textContent='Analisando o banco...';this.form.submit()">Sugerir com IA</button></form>`}</div></div>
${opts.error ? `<div class="flash err">${h(opts.error)}</div>` : ''}
${opts.note ? `<div class="card"><b>Observação da IA:</b> ${h(opts.note)}</div>` : ''}
${sug || '<div class="card muted">Nenhuma sugestão ainda. Clique em "Sugerir com IA" (usa só os itens ativos do banco) ou adicione direto do banco abaixo.</div>'}
<h2>Seu banco (itens ativos)</h2><div class="card flush"><div class="tablewrap"><table><thead><tr><th>Item</th><th>Composição</th><th>Posologia</th><th></th></tr></thead><tbody>${bank || `<tr><td colspan="4" class="muted">Nenhum item ativo. Cadastre em <a href="/formulas">Fórmulas e medicamentos</a>.</td></tr>`}</tbody></table></div></div>`;
}

/* ============================== Pacientes ============================== */
export interface PatientCaseRow { id: number; status: string; created_at: string; last_collection: string | null; results_count: number; score: number | null; analysis_id: number | null }

const CONSENT_LABEL: Record<string, string> = { pendente: 'pendente', assinado: 'assinado', recusado: 'recusado', revogado: 'revogado' };
function consentTag(status: string): string {
  const cls = status === 'assinado' ? 'ativo' : status === 'pendente' ? 'rascunho' : 'inativo';
  return `<span class="tag ${cls}">LGPD ${h(CONSENT_LABEL[status] ?? status)}</span>`;
}

export function patientsPage(patients: Patient[], query: string): string {
  const rows = patients.map((p) => `<tr><td><a href="/pacientes/${p.id}" style="font-weight:600;text-decoration:none">${h(p.name)}</a><div class="muted small">${h(p.code)}</div></td><td>${h(p.sex ?? '—')}</td><td>${fmtDate(p.birth_date)}</td><td>${consentTag(p.consent_status)}</td><td class="muted small">${h(p.phone || p.email || '—')}</td><td><a class="btn sec sm" href="/casos/novo?paciente=${p.id}">Novo caso</a></td></tr>`).join('');
  return `<div class="pagehead"><div><div class="crumbs">Pacientes</div><h1>Pacientes</h1><div class="sub">Cadastro único por paciente: questionário, consentimento LGPD, casos e evolução entre coletas.</div></div><a class="btn" href="/pacientes/novo">Novo paciente</a></div>
<form method="get" action="/pacientes" class="actions" style="margin-bottom:12px"><input type="search" name="q" value="${attr(query)}" placeholder="Buscar por nome ou código" style="max-width:360px"><button class="btn sec" type="submit">Buscar</button></form>
<div class="card flush"><div class="tablewrap"><table><thead><tr><th>Paciente</th><th>Sexo</th><th>Nascimento</th><th>Consentimento</th><th>Contato</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">Nenhum paciente.</td></tr>'}</tbody></table></div></div>`;
}

export function patientFormPage(p: Patient | null, error: string | null, suggestedCode: string, lockedCode = false): string {
  const v = (k: keyof Patient) => attr(p?.[k] ?? '');
  return `<div class="pagehead"><div><div class="crumbs"><a href="/pacientes">Pacientes</a> / ${p ? h(p.code) : 'novo'}</div><h1>${p ? 'Editar paciente' : 'Novo paciente'}</h1><div class="sub">Dados que se repetem entre os casos. O questionário de cada caso parte daqui.</div></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${p ? `/pacientes/${p.id}/editar` : '/pacientes'}">
<div class="card"><h2 style="margin-top:0">Identificação</h2><div class="grid">
<div style="grid-column:span 2"><label>Nome completo</label><input name="name" required maxlength="120" value="${v('name')}"></div>
<div><label>Código (nos arquivos e relatórios técnicos)</label><input name="code" maxlength="40" value="${attr(p?.code ?? suggestedCode)}"${lockedCode ? ' readonly aria-readonly="true"' : ''}>${lockedCode ? `<p class="muted small">${h(LN_CODE_LOCKED)}</p>` : ''}</div>
<div><label>Data de nascimento</label><input name="birth_date" type="date" value="${v('birth_date')}"></div>
<div><label>Sexo biológico</label><select name="sex">${option('', 'não informado', p?.sex ?? '')}${option('F', 'Feminino', p?.sex ?? '')}${option('M', 'Masculino', p?.sex ?? '')}</select></div>
<div><label>Telefone / WhatsApp</label><input name="phone" value="${v('phone')}"></div>
<div><label>E-mail</label><input name="email" type="email" value="${v('email')}"></div>
</div></div>
<div class="card"><h2 style="margin-top:0">Histórico de base</h2><div class="grid">
<div><label>Comorbidades / diagnósticos</label><textarea name="comorbidities">${h(p?.comorbidities ?? '')}</textarea></div>
<div><label>Medicamentos em uso</label><textarea name="medications">${h(p?.medications ?? '')}</textarea></div>
<div><label>Suplementos em uso</label><textarea name="supplements">${h(p?.supplements ?? '')}</textarea></div>
<div><label>Objetivo terapêutico</label><textarea name="goal">${h(p?.goal ?? '')}</textarea></div>
</div><label>Observações internas</label><textarea name="notes">${h(p?.notes ?? '')}</textarea></div>
<p class="actions"><button class="btn" type="submit">${p ? 'Salvar' : 'Cadastrar'}</button><a class="btn sec" href="${p ? `/pacientes/${p.id}` : '/pacientes'}">Cancelar</a></p></form>`;
}

export function patientPage(opts: { p: Patient; cases: PatientCaseRow[]; evolution: string; isAdmin: boolean; consentVersion: string; fromLn?: boolean }): string {
  const { p, cases } = opts;
  const caseRows = cases.map((c) => `<tr><td><a href="/casos/${c.id}" style="font-weight:600;text-decoration:none">Caso #${c.id}</a></td><td>${fmtDate(c.last_collection)}</td><td class="num">${c.results_count}</td><td class="num">${c.score ?? '—'}</td><td>${statusTag(c.status)}</td><td>${c.analysis_id ? `<a class="btn sec sm" href="/casos/${c.id}/analises/${c.analysis_id}">Relatório</a>` : ''}</td></tr>`).join('');
  const consentNeeded = p.consent_status !== 'assinado';
  return `<div class="pagehead"><div><div class="crumbs"><a href="/pacientes">Pacientes</a> / ${h(p.code)}</div><h1 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${h(p.name)} ${consentTag(p.consent_status)}</h1><div class="sub">${h(p.sex === 'F' ? 'Feminino' : p.sex === 'M' ? 'Masculino' : 'sexo não informado')} · nascimento ${fmtDate(p.birth_date)}${p.phone ? ` · ${h(p.phone)}` : ''}${p.email ? ` · ${h(p.email)}` : ''}</div></div>
<div class="actions"><a class="btn sec" href="/pacientes/${p.id}/editar">Editar</a><a class="btn" href="/casos/novo?paciente=${p.id}">Novo caso</a>${opts.isAdmin ? `<form method="post" action="/pacientes/${p.id}/excluir" class="inline" onsubmit="return confirm('Excluir o paciente, todos os casos, PDFs e o termo? Não pode ser desfeito.')"><button class="btn danger" type="submit">Excluir</button></form>` : ''}</div></div>
${consentNeeded ? (opts.fromLn ? `<div class="flash warn">Termo de IA deste paciente ainda não aceito no sistema da clínica. ${h(LN_CONSENT_ONLY)}</div>` : '<div class="flash warn">Consentimento LGPD ainda não registrado como assinado. Imprima o termo, colha a assinatura e registre abaixo antes de gerar relatórios.</div>') : ''}
<div class="two">
<div class="card"><h2 style="margin-top:0">Consentimento LGPD</h2>
<div class="facts" style="margin-bottom:10px"><div><div class="k">Situação</div><div class="v">${h(CONSENT_LABEL[p.consent_status] ?? p.consent_status)}</div></div><div><div class="k">Data</div><div class="v">${fmtDate(p.consent_at)}</div></div><div><div class="k">Forma</div><div class="v">${h(p.consent_method || '—')}</div></div><div><div class="k">Versão do termo</div><div class="v">${h(p.consent_version || '—')}</div></div></div>
<div class="actions" style="margin-bottom:10px"><a class="btn sec sm" href="/pacientes/${p.id}/termo" target="_blank" rel="noopener">Imprimir termo (v${h(opts.consentVersion)})</a>${p.consent_file ? `<a class="btn sec sm" href="/pacientes/${p.id}/consentimento/arquivo" target="_blank" rel="noopener">Ver termo assinado</a>` : ''}</div>
${opts.fromLn ? `<p class="muted small" style="margin-bottom:0">${h(LN_CONSENT_ONLY)}</p>` : `<form method="post" action="/pacientes/${p.id}/consentimento" enctype="multipart/form-data"><div class="grid"><div><label>Situação</label><select name="status">${['assinado', 'pendente', 'recusado', 'revogado'].map((x) => option(x, CONSENT_LABEL[x] ?? x, p.consent_status === 'pendente' ? 'assinado' : p.consent_status)).join('')}</select></div><div><label>Forma</label><select name="method">${['papel assinado', 'assinatura digital', 'verbal registrado em prontuário', 'outro'].map((x) => option(x, x, p.consent_method || 'papel assinado')).join('')}</select></div><div><label>Data</label><input name="date" type="date" value="${attr(p.consent_at ?? new Date().toISOString().slice(0, 10))}"></div></div>
<label>Termo assinado (PDF, JPG ou PNG, opcional)</label><input type="file" name="file" accept="application/pdf,image/jpeg,image/png"><p style="margin-bottom:0"><button class="btn" type="submit">Registrar consentimento</button></p></form>`}</div>
<div class="card"><h2 style="margin-top:0">Histórico de base</h2><div class="facts"><div><div class="k">Comorbidades</div><div class="v">${h(p.comorbidities || '—')}</div></div><div><div class="k">Medicamentos</div><div class="v">${h(p.medications || '—')}</div></div><div><div class="k">Suplementos</div><div class="v">${h(p.supplements || '—')}</div></div><div><div class="k">Objetivo</div><div class="v">${h(p.goal || '—')}</div></div></div>${p.notes ? `<p style="margin:12px 0 0"><span class="k muted small">Observações internas</span><br>${h(p.notes)}</p>` : ''}</div>
</div>
<h2>Casos</h2><div class="card flush"><div class="tablewrap"><table><thead><tr><th>Caso</th><th>Última coleta</th><th class="num">Exames</th><th class="num">Score</th><th>Status</th><th></th></tr></thead><tbody>${caseRows || '<tr><td colspan="6" class="muted">Nenhum caso ainda.</td></tr>'}</tbody></table></div></div>
<h2>Evolução entre coletas</h2>${opts.evolution}`;
}

export function consentPrintPage(p: Patient, text: string, version: string, clinic: string, signature: string): string {
  return `<h1 style="font-size:18pt">Termo de consentimento (LGPD)</h1><p class="small" style="color:#555">${h(clinic || '')} · versão ${h(version)}</p>
<p><b>Paciente:</b> ${h(p.name)} · <b>Nascimento:</b> ${fmtDate(p.birth_date)} · <b>Código:</b> ${h(p.code)}</p>
<div style="white-space:pre-line;margin:16px 0">${h(text)}</div>
<p style="margin-top:36px">Local e data: ______________________________, ____/____/______</p>
<p style="margin-top:40px">______________________________________________<br>Assinatura do paciente ou responsável</p>
<p style="margin-top:40px">______________________________________________<br>${h(signature || 'Médico(a) responsável')}</p>`;
}

/* ========================= Modelos de conduta ========================= */
export function templatesPage(templates: ConductTemplate[]): string {
  const rows = templates.map((t) => `<tr><td><a href="/modelos/${t.id}" style="font-weight:600;text-decoration:none">${h(t.name)}</a><div class="muted small">${h(t.profile.slice(0, 120))}</div></td><td class="small">${t.triggers.map((x) => `<code>${h(x)}</code>`).join(' ') || '<span class="muted">manual</span>'}</td><td class="num">${t.items.length}</td><td>${statusTag(t.status)}</td></tr>`).join('');
  return `<div class="pagehead"><div><div class="crumbs">Banco do médico</div><h1>Modelos de conduta</h1><div class="sub">Pacotes de conduta por perfil (ex.: resistência insulínica + vitamina D baixa). Com gatilhos, o sistema sugere o modelo quando o caso combina; a IA também os usa como ponto de partida. Nada entra no relatório sem sua aprovação.</div></div><a class="btn" href="/modelos/novo">Novo modelo</a></div>
<div class="card flush"><div class="tablewrap"><table><thead><tr><th>Modelo / perfil</th><th>Gatilhos (exame:classificação)</th><th class="num">Itens</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">Nenhum modelo. Crie um aqui ou use "Salvar como modelo" na conduta de um caso.</td></tr>'}</tbody></table></div></div>`;
}

export function templateFormPage(t: Partial<ConductTemplate> | null, error: string | null): string {
  const items = (t?.items ?? []).map((i) => `${i.kind} | ${i.title} | ${i.rationale}`).join('\n');
  return `<div class="pagehead"><div><div class="crumbs"><a href="/modelos">Modelos de conduta</a> / ${t?.id ? h(t.name ?? '') : 'novo'}</div><h1>${t?.id ? 'Editar modelo' : 'Novo modelo'}</h1></div></div>
${error ? `<div class="flash err">${h(error)}</div>` : ''}
<form method="post" action="${t?.id ? `/modelos/${t.id}` : '/modelos'}" class="card">
<div class="grid"><div style="grid-column:span 2"><label>Nome</label><input name="name" required value="${attr(t?.name ?? '')}" placeholder="ex.: Resistência insulínica + vitamina D baixa"></div><div><label>Status</label><select name="status">${option('ativo', 'ativo', t?.status ?? 'ativo')}${option('inativo', 'inativo', t?.status ?? 'ativo')}</select></div></div>
<label>Perfil do paciente (texto livre que orienta a IA)</label><textarea name="profile" style="min-height:70px">${h(t?.profile ?? '')}</textarea>
<label>Gatilhos automáticos (um por linha: exame:classificação; todos precisam ocorrer no caso). Classificações: ${CLASSIFICATIONS.join(', ')}, critico</label><textarea name="triggers" style="min-height:70px" placeholder="homa_ir:acima_do_alvo\nvitamina_d_25oh:abaixo_do_alvo">${h((t?.triggers ?? []).join('\n'))}</textarea>
<label>Itens da conduta (um por linha: tipo | título | justificativa). Tipos: ${Object.keys(CONDUCT_KIND_LABEL_UI).join(', ')}</label><textarea name="items" style="min-height:160px" placeholder="suplementacao | Vitamina D3 | 25(OH)D abaixo do alvo\nseguimento | Repetir HOMA-IR em 3 meses | acompanhar resposta">${h(items)}</textarea>
<p class="actions"><button class="btn" type="submit">Salvar</button><a class="btn sec" href="/modelos">Cancelar</a>${t?.id ? `<button class="btn danger" type="submit" formaction="/modelos/${t.id}/excluir" formnovalidate onclick="return confirm('Excluir o modelo?')">Excluir</button>` : ''}</p></form>`;
}
