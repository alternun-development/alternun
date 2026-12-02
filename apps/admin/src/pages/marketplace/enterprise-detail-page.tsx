import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  localizedProjectContent,
  requestMarketplace,
  type Enterprise,
  type Project,
} from '../../marketplace/api';
import { marketplaceCopy } from '../../marketplace/copy';
import { useMarketplaceRoles } from '../../marketplace/permissions';
import { ErrorPanel, LoadingPanel, SectionMessage, StatusPill } from './components';
import { AuditHistory } from './editors/audit-history';
import { EnterpriseEditor, parentEnterpriseName } from './editors/enterprise-editor';
import { EnterpriseProductsEditor } from './editors/enterprise-products-editor';
import { EnterpriseProfileEditor } from './editors/enterprise-profile-editor';
import { EnterpriseStatusActions } from './editors/enterprise-status-actions';
import type { EnterpriseDetail } from './enterprise-detail-page.types';

async function loadEnterprise(id: string): Promise<EnterpriseDetail> {
  const [enterprise, projects, enterprises] = await Promise.all([
    requestMarketplace<Enterprise>(`/v1/admin/enterprises/${encodeURIComponent(id)}`),
    requestMarketplace<Project[]>('/v1/admin/projects'),
    // The main enterprises a sub-brand can belong to.
    requestMarketplace<Enterprise[]>('/v1/admin/enterprises'),
  ]);
  // Projects it owns, plus those it supports as an allied enterprise.
  return {
    enterprise,
    enterprises,
    projects: projects.filter(
      (project) =>
        project.enterpriseId === id || project.enterprises?.some((link) => link.enterpriseId === id)
    ),
  };
}

export function MarketplaceEnterpriseDetailPage(): JSX.Element {
  const { id = '' } = useParams();
  const [data, setData] = useState<EnterpriseDetail | null>(null);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState<string>();
  const [historyKey, setHistoryKey] = useState(0);
  const roles = useMarketplaceRoles();

  const load = useCallback(() => {
    setData(null);
    setError(undefined);
    void loadEnterprise(id).then(setData).catch(setError);
  }, [id]);

  useEffect(load, [load]);

  if (error) return <ErrorPanel error={error} onRetry={load} />;
  if (!data) return <LoadingPanel />;

  function changed(enterprise: Enterprise, message: string): void {
    setData((current) => (current ? { ...current, enterprise } : current));
    setSuccess(message);
    setHistoryKey((current) => current + 1);
  }
  const parentName = parentEnterpriseName(data.enterprises, data.enterprise);

  return (
    <div className='page-grid'>
      <section className='panel hero-panel marketplace-detail-heading'>
        <div>
          <span className='panel-label'>{marketplaceCopy.enterpriseDetail.eyebrow}</span>
          <h2>{data.enterprise.displayName}</h2>
        </div>
        <StatusPill status={data.enterprise.status} />
        {parentName ? (
          <span className='endpoint-chip'>
            {marketplaceCopy.enterpriseList.subBrandOf(parentName)}
          </span>
        ) : null}
        <Link className='inline-link' to='/marketplace'>
          {marketplaceCopy.common.backToProjects}
        </Link>
        {success ? (
          <p className='marketplace-success' role='status'>
            {success}
          </p>
        ) : null}
      </section>

      <section className='panel'>
        <h3>{marketplaceCopy.enterpriseDetail.heading}</h3>
        <dl className='record-grid marketplace-facts'>
          <div>
            <dt>{marketplaceCopy.enterpriseDetail.status}</dt>
            <dd>
              <StatusPill status={data.enterprise.status} />
            </dd>
          </div>
          <div>
            <dt>{marketplaceCopy.enterpriseDetail.country}</dt>
            <dd>{data.enterprise.countryCode ?? marketplaceCopy.common.notAvailable}</dd>
          </div>
          <div>
            <dt>{marketplaceCopy.enterpriseDetail.website}</dt>
            <dd>
              {data.enterprise.websiteUrl ? (
                <a
                  className='inline-link'
                  href={data.enterprise.websiteUrl}
                  rel='noreferrer'
                  target='_blank'
                >
                  {marketplaceCopy.enterpriseDetail.openWebsite}
                </a>
              ) : (
                marketplaceCopy.common.notAvailable
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section className='panel'>
        <h3>{marketplaceCopy.enterpriseDetail.projectsHeading}</h3>
        {data.projects.length === 0 ? (
          <SectionMessage>{marketplaceCopy.enterpriseDetail.projectsEmpty}</SectionMessage>
        ) : (
          <div className='marketplace-card-grid'>
            {data.projects.map((project) => (
              <article className='metric-card' key={project.id}>
                <StatusPill status={project.status} />
                <h4>
                  {localizedProjectContent(project)?.title ?? marketplaceCopy.common.notAvailable}
                </h4>
                <Link className='inline-link' to={`/marketplace/projects/${project.id}`}>
                  {marketplaceCopy.common.openProject}
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      {roles ? (
        <>
          <EnterpriseEditor
            enterprise={data.enterprise}
            enterprises={data.enterprises}
            roles={roles}
            onSaved={(enterprise) => changed(enterprise, marketplaceCopy.edit.success)}
          />
          <EnterpriseProfileEditor
            enterprise={data.enterprise}
            key={`profile-${data.enterprise.id}`}
            roles={roles}
            onSaved={(enterprise) => changed(enterprise, marketplaceCopy.edit.success)}
          />
          <EnterpriseProductsEditor
            enterprise={data.enterprise}
            roles={roles}
            onChanged={(message) => {
              setSuccess(message);
              setHistoryKey((current) => current + 1);
            }}
          />
          <EnterpriseStatusActions
            enterprise={data.enterprise}
            roles={roles}
            onChanged={(enterprise) =>
              changed(enterprise, marketplaceCopy.enterpriseActions.success)
            }
          />
          <AuditHistory enterpriseId={data.enterprise.id} key={historyKey} roles={roles} />
        </>
      ) : null}
    </div>
  );
}
