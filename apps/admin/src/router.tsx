import { Authenticated, CanAccess } from '@refinedev/core';
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  getActiveAdminSession,
  getAdminRolesFromSession,
  resolveAdminLandingPath,
} from './auth/oidc-client';
import { AppShell } from './components/app-shell';
import { ForbiddenPage } from './components/forbidden-page';
import { AuthCallbackPage } from './pages/auth/callback-page';
import { AuthRelayPage } from './pages/auth/relay-page';
import { DashboardPage } from './pages/dashboard/page';
import { LoginPage } from './pages/login/page';
import { AirsReportQueuePage } from './pages/marketplace/airs-report-queue-page';
import { NotificationsPage } from './pages/marketplace/notifications-page';
import { ProjectAccessPage } from './pages/marketplace/project-access-page';
import { ProjectTypesPage } from './pages/marketplace/project-types-page';
import { ReportsPage } from './pages/marketplace/reports-page';
import { HonorAwardsPage } from './pages/marketplace/honor-awards-page';
import { HonorDeskPage } from './pages/marketplace/honor-desk-page';
import { MarketplaceEnterpriseDetailPage } from './pages/marketplace/enterprise-detail-page';
import { MarketplaceEnterprisesPage } from './pages/marketplace/enterprises-page';
import { MarketplaceProjectDetailPage } from './pages/marketplace/project-detail-page';
import { MarketplaceProjectsPage } from './pages/marketplace/projects-page';
import { ResourceListPage } from './pages/resources/resource-list-page';
import { ResourceShowPage } from './pages/resources/resource-show-page';
import { adminResources } from './resources/catalog';

function AdminLandingRedirect(): React.ReactElement | null {
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    void getActiveAdminSession().then((session) => {
      setPath(resolveAdminLandingPath(getAdminRolesFromSession(session)));
    });
  }, []);

  return path ? <Navigate to={path} replace /> : null;
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function AdminRouter() {
  const dataResources = adminResources.filter(
    (resource) => resource.name !== 'dashboard' && !resource.name.startsWith('marketplace-')
  );

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path='/login'
          element={
            <Authenticated key='login-route' fallback={<LoginPage />}>
              <AdminLandingRedirect />
            </Authenticated>
          }
        />
        <Route path='/auth/callback' element={<AuthCallbackPage />} />
        <Route path='/auth/relay' element={<AuthRelayPage />} />

        <Route
          element={
            <Authenticated key='protected-shell' fallback={<Navigate to='/login' replace />}>
              <AppShell />
            </Authenticated>
          }
        >
          <Route index element={<AdminLandingRedirect />} />
          <Route
            path='/dashboard'
            element={
              <CanAccess resource='dashboard' action='list' fallback={<ForbiddenPage />}>
                <DashboardPage />
              </CanAccess>
            }
          />

          <Route
            path='/marketplace'
            element={
              <CanAccess resource='marketplace-projects' action='list' fallback={<ForbiddenPage />}>
                <MarketplaceProjectsPage />
              </CanAccess>
            }
          />
          <Route
            path='/marketplace/projects/:id'
            element={
              <CanAccess resource='marketplace-projects' action='show' fallback={<ForbiddenPage />}>
                <MarketplaceProjectDetailPage />
              </CanAccess>
            }
          />
          <Route
            path='/marketplace/enterprises/:id'
            element={
              <CanAccess
                resource='marketplace-enterprises'
                action='show'
                fallback={<ForbiddenPage />}
              >
                <MarketplaceEnterpriseDetailPage />
              </CanAccess>
            }
          />
          <Route
            path='/marketplace/enterprises'
            element={
              <CanAccess
                resource='marketplace-enterprises'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <MarketplaceEnterprisesPage />
              </CanAccess>
            }
          />

          <Route
            path='/project-access'
            element={
              <CanAccess
                resource='marketplace-project-access'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <ProjectAccessPage />
              </CanAccess>
            }
          />

          <Route
            path='/notifications'
            element={
              <CanAccess
                resource='marketplace-notifications'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <NotificationsPage />
              </CanAccess>
            }
          />

          <Route
            path='/project-types'
            element={
              <CanAccess
                resource='marketplace-project-types'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <ProjectTypesPage />
              </CanAccess>
            }
          />

          <Route
            path='/honor-awards'
            element={
              <CanAccess
                resource='marketplace-honor-awards'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <HonorAwardsPage />
              </CanAccess>
            }
          />

          <Route
            path='/honor-desk'
            element={
              <CanAccess
                resource='marketplace-honor-desk'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <HonorDeskPage />
              </CanAccess>
            }
          />

          <Route
            path='/airs-reports'
            element={
              <CanAccess
                resource='marketplace-airs-reports'
                action='list'
                fallback={<ForbiddenPage />}
              >
                <AirsReportQueuePage />
              </CanAccess>
            }
          />

          <Route
            path='/reports'
            element={
              <CanAccess resource='marketplace-reports' action='list' fallback={<ForbiddenPage />}>
                <ReportsPage />
              </CanAccess>
            }
          />

          {dataResources.map((resource) => (
            <Route
              key={`${resource.name}-list`}
              path={resource.list}
              element={
                <CanAccess resource={resource.name} action='list' fallback={<ForbiddenPage />}>
                  <ResourceListPage resourceName={resource.name} />
                </CanAccess>
              }
            />
          ))}

          {dataResources
            .filter((resource) => resource.show)
            .map((resource) => (
              <Route
                key={`${resource.name}-show`}
                path={resource.show}
                element={
                  <CanAccess resource={resource.name} action='show' fallback={<ForbiddenPage />}>
                    <ResourceShowPage resourceName={resource.name} />
                  </CanAccess>
                }
              />
            ))}
        </Route>

        <Route path='*' element={<AdminLandingRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
