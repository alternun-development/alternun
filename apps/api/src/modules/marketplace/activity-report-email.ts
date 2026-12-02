import type { ActivityReport, ActivityReportEmail } from './activity-report.types';

// Spanish, for the Alternun team and its allies. Counts only: no names or emails of people.

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  referral_bonus: 'Referidos',
  profile_completion_bonus: 'Perfil completo',
  compensation: 'Compensación ambiental',
  validated_regenerative_action: 'Acciones de impacto positivo',
  admin_airs_report: 'Reportes de Airs de aliados',
  allied_commerce: 'Comercios aliados',
  correction: 'Ajustes',
};

const REPORT_STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: 'Borrador',
  pending_approval: 'Por aprobar',
  approved: 'Aprobado',
  awaiting_claim: 'Esperando que la persona lo reclame',
  released: 'Entregado',
  rejected: 'Rechazado',
  cancelled: 'Cancelado',
};

const PROJECT_STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: 'Borrador',
  published: 'Publicado',
  paused: 'Pausado',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function num(value: number): string {
  return value.toLocaleString('es-CO');
}

/** "120 (+8)": the total, and what the period added when it added something. */
/** "1 reporte", "3 reportes". */
function counted(value: number, one: string, other: string): string {
  return `${num(value)} ${value === 1 ? one : other}`;
}

function withRecent(total: number, recent: number): string {
  return recent > 0 ? `${num(total)} (+${num(recent)})` : num(total);
}

function longDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(
        date
      );
}

function label(labels: Readonly<Record<string, string>>, key: string): string {
  return labels[key] ?? key;
}

const CELL = 'padding:6px 8px;border-bottom:1px solid #e3ece7;text-align:left;vertical-align:top';
const HEAD = `${CELL};background:#f2f7f4;font-size:12px;color:#456356`;

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) return '<p style="color:#6b8278">Sin datos todavía.</p>';
  const head = headers.map((h) => `<th style="${HEAD}">${escapeHtml(h)}</th>`).join('');
  const body = rows
    .map(
      (row) => `<tr>${row.map((c) => `<td style="${CELL}">${escapeHtml(c)}</td>`).join('')}</tr>`
    )
    .join('');
  return `<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function heading(text: string): string {
  return `<h2 style="font-size:17px;margin:28px 0 8px;color:#0b3d2c">${escapeHtml(text)}</h2>`;
}

function kpiRows(report: ActivityReport): Array<[string, string]> {
  const t = report.totals;
  return [
    ['Personas registradas', withRecent(t.people, t.peopleRecent)],
    ['Airs otorgados', withRecent(t.airsIssued, t.airsIssuedRecent)],
    ['Medallas otorgadas', withRecent(t.medalsAwarded, t.medalsAwardedRecent)],
    ['Clientes de empresas (personas únicas)', num(t.enterpriseClients)],
    ['Clientes en proyectos', num(t.projectClients)],
    ['Invitaciones de clientes pendientes', num(t.invitationsPending)],
    ['Códigos canjeados / creados', `${num(t.codesRedeemed)} / ${num(t.codesCreated)}`],
    ['Honores por reclamar', num(t.honorsPending)],
    ['Comentarios publicados', num(t.comments)],
    ['Proyectos publicados / total', `${num(t.projectsPublished)} / ${num(t.projects)}`],
    ['Empresas (más sub-marcas)', `${num(t.enterprises)} (+${num(t.subBrands)})`],
  ];
}

function projectRows(report: ActivityReport): string[][] {
  return report.projects.map((p) => [
    `${p.title} · ${label(PROJECT_STATUS_LABELS, p.status)}${p.owner ? ` · ${p.owner}` : ''}`,
    withRecent(p.clients, p.clientsRecent),
    withRecent(p.airsReleased, p.airsReleasedRecent),
    withRecent(p.medalsAwarded, p.medalsAwardedRecent),
    [
      counted(p.airsReportsPending, 'reporte', 'reportes'),
      counted(p.invitationsPending, 'invitación', 'invitaciones'),
      counted(p.commentsPending, 'comentario', 'comentarios'),
    ].join(' · '),
  ]);
}

function enterpriseRows(report: ActivityReport): string[][] {
  return report.enterprises.map((e) => [
    e.parent ? `${e.name} (${e.parent})` : e.name,
    withRecent(e.clients, e.clientsRecent),
    withRecent(e.honorsGiven, e.honorsGivenRecent),
    num(e.airsThroughHonors),
    `${num(e.codesRedeemed)} / ${num(e.codesCreated)}`,
    num(e.team),
  ]);
}

const PROJECT_HEADERS = ['Proyecto', 'Clientes', 'Airs entregados', 'Medallas', 'Pendientes'];
const ENTERPRISE_HEADERS = [
  'Empresa',
  'Clientes',
  'Honores dados',
  'Airs por honores',
  'Códigos canjeados / creados',
  'Equipo',
];

export function renderActivityReportEmail(report: ActivityReport): ActivityReportEmail {
  const date = longDate(report.generatedAt);
  const stage = report.production ? '' : '[Testnet] ';
  const subject = `${stage}Reporte de actividad de Airs · ${date}`;
  const intro = `Corte al ${date}. Entre paréntesis, lo que sumaron los últimos ${report.periodDays} días.`;
  const testnetNote = report.production
    ? ''
    : 'Este reporte sale del ambiente de pruebas (testnet): las cifras no son las de producción.';
  const sources = report.totals.airsBySource.map((s) => [
    label(SOURCE_LABELS, s.key),
    num(s.count),
    num(s.airs),
  ]);
  const statuses = report.totals.airsReportsByStatus.map((s) => [
    label(REPORT_STATUS_LABELS, s.key),
    num(s.count),
    num(s.airs),
  ]);

  const kpis = kpiRows(report)
    .map(
      ([name, value]) =>
        `<tr><td style="${CELL}">${escapeHtml(
          name
        )}</td><td style="${CELL};font-weight:bold;text-align:right">${escapeHtml(value)}</td></tr>`
    )
    .join('');

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#10231c;line-height:1.5;max-width:720px;margin:0 auto">${[
    '<h1 style="font-size:22px;margin:0 0 4px;color:#0b3d2c">Reporte de actividad de Airs</h1>',
    `<p style="margin:0 0 12px;color:#456356">${escapeHtml(intro)}</p>`,
    testnetNote
      ? `<p style="margin:0 0 12px;padding:8px 10px;background:#fff6e0;border-radius:6px">${escapeHtml(
          testnetNote
        )}</p>`
      : '',
    heading('Resumen'),
    `<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:14px"><tbody>${kpis}</tbody></table>`,
    heading('Airs otorgados por origen'),
    table(['Origen', 'Registros', 'Airs'], sources),
    heading('Reportes de Airs por estado'),
    table(['Estado', 'Reportes', 'Airs'], statuses),
    heading(`Proyectos (${report.projects.length})`),
    table(PROJECT_HEADERS, projectRows(report)),
    heading(`Empresas (${report.enterprises.length})`),
    table(ENTERPRISE_HEADERS, enterpriseRows(report)),
    '<p style="margin:28px 0 0;font-size:12px;color:#6b8278">Generado desde el panel de administración de Alternun. Solo incluye cifras agregadas, sin datos personales.</p>',
  ].join('')}</div>`;

  const lines = [
    'Reporte de actividad de Airs',
    intro,
    ...(testnetNote ? [testnetNote] : []),
    '',
    'Resumen',
    ...kpiRows(report).map(([name, value]) => `- ${name}: ${value}`),
    '',
    'Airs otorgados por origen',
    ...report.totals.airsBySource.map(
      (s) =>
        `- ${label(SOURCE_LABELS, s.key)}: ${num(s.airs)} Airs en ${counted(
          s.count,
          'registro',
          'registros'
        )}`
    ),
    '',
    'Reportes de Airs por estado',
    ...statuses.map(([name, count, airs]) => `- ${name}: ${count} (${airs} Airs)`),
    '',
    `Proyectos (${report.projects.length})`,
    ...projectRows(report).map(
      ([name, clients, airs, medals, pending]) =>
        `- ${name}: clientes ${clients}; Airs entregados ${airs}; medallas ${medals}; pendientes: ${pending}`
    ),
    '',
    `Empresas (${report.enterprises.length})`,
    ...enterpriseRows(report).map(
      ([name, clients, honors, airs, codes, team]) =>
        `- ${name}: clientes ${clients}; honores ${honors}; Airs por honores ${airs}; códigos ${codes}; equipo ${team}`
    ),
    '',
    'Generado desde el panel de administración de Alternun. Solo incluye cifras agregadas, sin datos personales.',
  ];

  return { subject, text: lines.join('\n'), html };
}
