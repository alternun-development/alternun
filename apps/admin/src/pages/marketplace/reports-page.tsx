import { useEffect, useState } from 'react';
import { requestMarketplace } from '../../marketplace/api';
import {
  activityReportKpis,
  activityReportMaxRecipients,
  activityReportPeriods,
  activityReportRecipientsPath,
  activityReportScopesPath,
  activityReportSendPath,
  activityReportUrl,
  airsReportStatusLabel,
  airsSourceLabel,
  formatCount,
  parseEmailList,
  parseScopeValue,
  reportRecipients,
  scopeBody,
  scopeOptionLabel,
  scopeValue,
  withRecent,
} from '../../marketplace/activity-reports';
import type {
  ActivityReport,
  ActivityReportPeriod,
  ActivityReportRecipient,
  ActivityReportScopeChoice,
  ActivityReportScopeOption,
  ActivityReportSendResult,
} from '../../marketplace/activity-reports.types';
import { marketplaceCopy, marketplaceErrorMessage } from '../../marketplace/copy';
import { LoadingPanel, SectionMessage } from './components';
import type {
  RecipientsState,
  ReportState,
  ReportViewProps,
  SendState,
  SimpleTableProps,
} from './reports-page.types';

const copy = marketplaceCopy.reports;

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? marketplaceCopy.common.notAvailable
    : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function SimpleTable({ headers, rows }: SimpleTableProps): JSX.Element {
  if (rows.length === 0) return <SectionMessage>{copy.empty}</SectionMessage>;
  return (
    <div className='data-table-wrap'>
      <table className='data-table'>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row[0]}-${index}`}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportView({ report }: ReportViewProps): JSX.Element {
  const columns = copy.columns;
  return (
    <>
      {report.scope.name ? <h3>{report.scope.name}</h3> : null}
      <p>
        {copy.generatedAt(formatDateTime(report.generatedAt))}
        {copy.scopeNotes[report.scope.kind] ? ` · ${copy.scopeNotes[report.scope.kind]}` : ''}
      </p>
      {report.production ? null : <p className='error-text'>{copy.testnet}</p>}
      <div className='metric-row'>
        {activityReportKpis(report).map((kpi) => (
          <article className='metric-card' key={kpi.label}>
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
          </article>
        ))}
      </div>

      {report.scope.kind === 'platform' ? (
        <>
          <h3>{copy.airsBySource}</h3>
          <SimpleTable
            headers={[columns.source, columns.entries, columns.airs]}
            rows={report.totals.airsBySource.map((item) => [
              airsSourceLabel(item.key),
              formatCount(item.count),
              formatCount(item.airs),
            ])}
          />
        </>
      ) : null}

      <h3>{copy.airsReportsByStatus}</h3>
      <SimpleTable
        headers={[columns.status, columns.reports, columns.airs]}
        rows={report.totals.airsReportsByStatus.map((item) => [
          airsReportStatusLabel(item.key),
          formatCount(item.count),
          formatCount(item.airs),
        ])}
      />

      <h3>{copy.projectsTitle(report.projects.length)}</h3>
      <SimpleTable
        headers={[
          columns.project,
          columns.clients,
          columns.airsReleased,
          columns.medals,
          columns.pending,
        ]}
        rows={report.projects.map((project) => [
          project.owner ? `${project.title} · ${project.owner}` : project.title,
          withRecent(project.clients, project.clientsRecent),
          withRecent(project.airsReleased, project.airsReleasedRecent),
          withRecent(project.medalsAwarded, project.medalsAwardedRecent),
          copy.pending(
            project.airsReportsPending,
            project.invitationsPending,
            project.commentsPending
          ),
        ])}
      />

      {report.scope.kind === 'project' ? null : (
        <>
          <h3>{copy.enterprisesTitle(report.enterprises.length)}</h3>
          <SimpleTable
            headers={[
              columns.enterprise,
              columns.clients,
              columns.honorsGiven,
              columns.airsThroughHonors,
              columns.codes,
              columns.team,
            ]}
            rows={report.enterprises.map((enterprise) => [
              enterprise.parent
                ? copy.subBrandOf(enterprise.name, enterprise.parent)
                : enterprise.name,
              withRecent(enterprise.clients, enterprise.clientsRecent),
              withRecent(enterprise.honorsGiven, enterprise.honorsGivenRecent),
              formatCount(enterprise.airsThroughHonors),
              `${formatCount(enterprise.codesRedeemed)} / ${formatCount(enterprise.codesCreated)}`,
              formatCount(enterprise.team),
            ])}
          />
        </>
      )}
    </>
  );
}

export function ReportsPage(): JSX.Element {
  const [days, setDays] = useState<ActivityReportPeriod>(30);
  const [scope, setScope] = useState<ActivityReportScopeChoice>({ kind: 'platform' });
  const [scopeOptions, setScopeOptions] = useState<ActivityReportScopeOption[]>([]);
  const [report, setReport] = useState<ReportState>({ kind: 'loading' });
  const [recipients, setRecipients] = useState<RecipientsState>({ kind: 'loading' });
  const [chosenAdmins, setChosenAdmins] = useState<string[]>([]);
  const [extraText, setExtraText] = useState('');
  const [send, setSend] = useState<SendState>({ kind: 'idle' });

  useEffect(() => {
    // A slower answer for an earlier scope or period must not replace the one chosen now.
    let current = true;
    setReport({ kind: 'loading' });
    requestMarketplace<ActivityReport>(activityReportUrl(days, scope))
      .then((data) => {
        if (current) setReport({ kind: 'success', data });
      })
      .catch((error: unknown) => {
        if (current) setReport({ kind: 'error', error });
      });
    return () => {
      current = false;
    };
  }, [days, scope]);

  useEffect(() => {
    // Without the list the report still works for the whole platform.
    requestMarketplace<ActivityReportScopeOption[]>(activityReportScopesPath)
      .then(setScopeOptions)
      .catch(() => setScopeOptions([]));
  }, []);

  useEffect(() => {
    requestMarketplace<ActivityReportRecipient[]>(activityReportRecipientsPath)
      .then((data) => setRecipients({ kind: 'success', data }))
      .catch((error: unknown) => setRecipients({ kind: 'error', error }));
  }, []);

  const extra = parseEmailList(extraText);
  const everyone = reportRecipients(chosenAdmins, extra.emails);
  const tooMany = everyone.length > activityReportMaxRecipients;
  const sending = send.kind === 'sending';
  // Only once the report on screen is the one for the current scope and period: that is what
  // the email carries.
  const canSend =
    report.kind === 'success' &&
    everyone.length > 0 &&
    extra.invalid.length === 0 &&
    !tooMany &&
    !sending;

  function toggleAdmin(email: string): void {
    setChosenAdmins((current) =>
      current.includes(email) ? current.filter((item) => item !== email) : [...current, email]
    );
  }

  async function sendReport(): Promise<void> {
    setSend({ kind: 'sending' });
    try {
      const result = await requestMarketplace<ActivityReportSendResult>(activityReportSendPath, {
        method: 'POST',
        body: { days, ...scopeBody(scope), adminEmails: chosenAdmins, extraEmails: extra.emails },
      });
      setSend({ kind: 'done', result });
    } catch (error) {
      setSend({ kind: 'error', error });
    }
  }

  return (
    <div className='page-grid'>
      <section className='panel hero-panel'>
        <h2>{copy.heading}</h2>
        <p>{copy.intro}</p>
      </section>

      <section className='panel'>
        <div className='marketplace-form-grid'>
          <label>
            <span>{copy.scope}</span>
            <select
              value={scopeValue(scope)}
              onChange={(event) => setScope(parseScopeValue(event.target.value))}
            >
              <option value='platform'>{copy.scopePlatform}</option>
              {(['enterprise', 'project'] as const).map((kind) => (
                <optgroup
                  key={kind}
                  label={kind === 'enterprise' ? copy.scopeEnterprises : copy.scopeProjects}
                >
                  {scopeOptions
                    .filter((option) => option.kind === kind)
                    .map((option) => (
                      <option key={option.id} value={`${kind}:${option.id}`}>
                        {scopeOptionLabel(option)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            <span>{copy.period}</span>
            <select
              value={days}
              onChange={(event) => setDays(Number(event.target.value) as ActivityReportPeriod)}
            >
              {activityReportPeriods.map((period) => (
                <option key={period} value={period}>
                  {copy.periodOption(period)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {report.kind === 'loading' ? (
          <LoadingPanel />
        ) : report.kind === 'error' ? (
          <p className='error-text'>{marketplaceErrorMessage(report.error)}</p>
        ) : (
          <ReportView report={report.data} />
        )}
      </section>

      <section className='panel'>
        <h3>{copy.send.heading}</h3>
        <p>{copy.send.intro}</p>
        <h4>{copy.send.admins}</h4>
        {recipients.kind === 'loading' ? (
          <LoadingPanel />
        ) : recipients.kind === 'error' ? (
          <p className='error-text'>{marketplaceErrorMessage(recipients.error)}</p>
        ) : recipients.data.length === 0 ? (
          <SectionMessage>{copy.send.noAdmins}</SectionMessage>
        ) : (
          recipients.data.map((admin) => (
            <label className='project-type-toggle' key={admin.email}>
              <input
                checked={chosenAdmins.includes(admin.email)}
                disabled={sending}
                onChange={() => toggleAdmin(admin.email)}
                type='checkbox'
              />
              <span>{admin.email}</span>
            </label>
          ))
        )}
        <div className='marketplace-form-grid'>
          <label>
            <span>{copy.send.extra}</span>
            <textarea
              disabled={sending}
              onChange={(event) => setExtraText(event.target.value)}
              placeholder='ally@company.co'
              rows={3}
              value={extraText}
            />
            <small>{copy.send.extraHint}</small>
            {extra.invalid.length > 0 ? (
              <strong className='error-text'>{copy.send.invalid(extra.invalid.join(', '))}</strong>
            ) : null}
            {tooMany ? (
              <strong className='error-text'>
                {copy.send.tooMany(activityReportMaxRecipients)}
              </strong>
            ) : null}
          </label>
        </div>
        <div className='marketplace-form-actions'>
          <button
            className='primary-button'
            disabled={!canSend}
            onClick={() => void sendReport()}
            type='button'
          >
            {sending ? copy.send.sending : copy.send.button(everyone.length)}
          </button>
        </div>
        {send.kind === 'done' ? (
          <div role='status'>
            {send.result.sent.length > 0 ? <p>{copy.send.sent(send.result.sent.length)}</p> : null}
            {send.result.failed.length > 0 ? (
              <p className='error-text'>{copy.send.failed(send.result.failed.join(', '))}</p>
            ) : null}
          </div>
        ) : null}
        {send.kind === 'error' ? (
          <p className='error-text' role='alert'>
            {marketplaceErrorMessage(send.error)}
          </p>
        ) : null}
      </section>
    </div>
  );
}
