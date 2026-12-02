import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Mail, MailX, Sparkles, UserCheck, Users, type LucideProps } from 'lucide-react-native';
import SearchFilterBar from '../common/SearchFilterBar';
import { SectionHeading } from '../common/PageHeader';
import { DirectoryPagination } from '../marketplace/DirectoryControls';
import { ClientListItem } from './ClientListItem';
import { ClientPageSummary, pageOf } from './ClientPager';
import { ClientAirsFields, ClientAssignForm, clientFieldMessage } from './ClientAssignForm';
import type { AssignFailure } from './ClientAssignForm.types';
import { ProofViewer } from './ProofViewer';
import { ManageField } from './ManageField';
import { manageStyles } from './styles';
import type {
  ClientDraft,
  ClientFilter,
  ManageClientsSectionProps,
  ProofViewerState,
} from './types';
import { ManageRequestError, pickImageFile } from '../../utils/projectManage';
import {
  airsAmount,
  clientFormProblems,
  PROOF_TYPES,
  serverFieldProblems,
  type AddClientResult,
  type ClientField,
  type ClientLookup,
  type ClientsListing,
  type ProjectClient,
  type ProofFile,
} from '../../utils/projectClients';

const EMPTY_DRAFT: ClientDraft = {
  email: '',
  name: '',
  assign: false,
  amount: '',
  concept: '',
  documentNumber: '',
};

const ERROR_KEYS: Readonly<Record<string, string>> = {
  CLIENT_NAME_REQUIRED: 'manage.clients.errors.nameRequired',
  AIRS_REPORT_RECIPIENT_NAME_REQUIRED: 'manage.clients.errors.nameRequired',
  AIRS_REPORT_DOCUMENT_NUMBER_REQUIRED: 'manage.clients.errors.documentRequired',
  CLIENT_PROOF_INVALID: 'manage.clients.errors.proof',
  UPLOAD_TYPE: 'manage.clients.errors.proof',
  UPLOAD_SIZE: 'manage.clients.errors.proof',
  CLIENT_INVITE_RATE_LIMITED: 'manage.clients.errors.rateLimited',
  CLIENT_RESEND_TOO_SOON: 'manage.clients.errors.resendTooSoon',
  CLIENT_RESEND_NOT_APPLICABLE: 'manage.clients.errors.resendNotApplicable',
  AIRS_REPORT_LOOKUP_RATE_LIMITED: 'manage.clients.errors.rateLimited',
};

const CLIENTS_PAGE_SIZE = 10;

const CLIENT_FILTERS: readonly ClientFilter[] = [
  'all',
  'member',
  'invitation',
  'cancelled',
  'withAirs',
];
const FILTER_ICONS: Record<ClientFilter, React.FC<LucideProps>> = {
  all: Users as React.FC<LucideProps>,
  member: UserCheck as React.FC<LucideProps>,
  invitation: Mail as React.FC<LucideProps>,
  cancelled: MailX as React.FC<LucideProps>,
  withAirs: Sparkles as React.FC<LucideProps>,
};

/** Whether a client belongs to the list filter. */
export function matchesClientFilter(item: ProjectClient, filter: ClientFilter): boolean {
  if (filter === 'withAirs') return item.reports.length > 0;
  return filter === 'all' || item.kind === filter;
}

/** blob: URL on web; a data: URL where object URLs are not available (native). */
export function defaultLocalUrl(file: Blob): Promise<string> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
    return Promise.resolve(URL.createObjectURL(file));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

export function releaseLocalUrl(uri: string | undefined): void {
  if (uri?.startsWith('blob:') && typeof URL.revokeObjectURL === 'function')
    URL.revokeObjectURL(uri);
}

const defaultPickProof = (): Promise<ProofFile | null> =>
  pickImageFile(globalThis.document, PROOF_TYPES.join(','));

/** Clients of a project (or of every project of an enterprise) and the form to add them. */
export function ManageClientsSection({
  client,
  can,
  palette,
  t,
  canPickFiles,
  pickFile = defaultPickProof,
  toLocalUrl = defaultLocalUrl,
  multiProject = false,
  onToast,
}: ManageClientsSectionProps): React.JSX.Element {
  const [listing, setListing] = useState<ClientsListing | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [draft, setDraft] = useState<ClientDraft>(EMPTY_DRAFT);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [lookup, setLookup] = useState<ClientLookup | null>(null);
  const [proof, setProof] = useState<ProofFile | null>(null);
  // What is running ('lookup', 'add', 'remove-<id>', 'proof-<id>'), shown on its own button.
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const busy = busyAction !== null;
  const [error, setError] = useState<string | null>(null);
  // Errors of the add form (lookup, validation, add) show next to its button.
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The supporting file being shown; its local URL is released when the viewer closes.
  const [viewer, setViewer] = useState<ProofViewerState | null>(null);
  const viewerUri = useRef<string | undefined>(undefined);
  useEffect(() => () => releaseLocalUrl(viewerUri.current), []);
  // Field messages show once the person tries to send; the API's own ones until edited.
  const [attempted, setAttempted] = useState(false);
  const [serverProblems, setServerProblems] = useState<Partial<Record<ClientField, string>>>({});
  // The listed client (`<kind>-<id>`) whose row shows the form to assign Airs.
  const [assigning, setAssigning] = useState<string | null>(null);

  const load = useCallback(() => {
    void client
      .list()
      .then((next) => {
        setListing(next);
        setProjectId((current) => current ?? next.projects[0]?.id ?? null);
      })
      .catch(() => setError(t('manage.error')));
  }, [client, t]);

  useEffect(load, [load]);

  // Shows a client the API just returned right away; the refetch that follows only confirms it.
  const showClient = (saved: ProjectClient): void =>
    setListing((current) => {
      if (!current) return current;
      const same = (other: ProjectClient): boolean =>
        other.projectId === saved.projectId &&
        other.email.toLowerCase() === saved.email.toLowerCase();
      return {
        ...current,
        clients: current.clients.some(same)
          ? current.clients.map((other) => (same(other) ? saved : other))
          : [saved, ...current.clients],
      };
    });

  const projectTitles = useMemo(
    () => new Map((listing?.projects ?? []).map((item) => [item.id, item.title])),
    [listing]
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (listing?.clients ?? []).filter(
      (item) =>
        matchesClientFilter(item, filter) &&
        (!needle ||
          item.email.toLowerCase().includes(needle) ||
          item.name.toLowerCase().includes(needle))
    );
  }, [listing, query, filter]);
  // Pages of clients; back to the first page whenever the search, filter or page size changes.
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(CLIENTS_PAGE_SIZE);
  useEffect(() => setPage(1), [query, filter, pageSize]);
  const { pageItems, pageCount, currentPage } = pageOf(visible, page, pageSize);
  const filters = useMemo(
    () =>
      CLIENT_FILTERS.map((key) => ({
        key,
        label: t(`manage.clients.filters.${key}`),
        icon: FILTER_ICONS[key],
      })),
    [t]
  );

  const update = (patch: Partial<ClientDraft>): void => {
    setDraft((current) => ({ ...current, ...patch }));
    setServerProblems((current) => {
      const next = { ...current };
      for (const field of Object.keys(patch)) delete next[field as ClientField];
      return next;
    });
  };
  const problem = (failure: unknown): string =>
    t(
      (failure instanceof ManageRequestError && failure.code
        ? ERROR_KEYS[failure.code]
        : undefined) ?? 'manage.error'
    );

  async function run(
    key: string,
    action: () => Promise<void>,
    errorTitle = 'manage.clients.toasts.errorTitle'
  ): Promise<void> {
    const inForm = key === 'add' || key === 'lookup';
    setBusyAction(key);
    setError(null);
    setFormError(null);
    setNotice(null);
    try {
      await action();
    } catch (failure) {
      const message = problem(failure);
      if (failure instanceof ManageRequestError && failure.fieldErrors.length > 0) {
        setServerProblems(serverFieldProblems(failure.fieldErrors));
        setAttempted(true);
      }
      if (inForm) setFormError(message);
      else setError(message);
      onToast?.({ type: 'error', title: t(errorTitle), message });
    } finally {
      setBusyAction(null);
    }
  }

  const email = draft.email.trim();
  const amount = draft.assign ? airsAmount(draft.amount) : null;
  const needsName = lookup ? !lookup.hasAccount : true;
  const looked = !!projectId && !!lookup && lookup.email === email.toLowerCase();
  const problems = clientFormProblems(draft, { needsName, assign: draft.assign });
  const fieldError = (field: ClientField): string | null => {
    const key = serverProblems[field] ?? (attempted ? problems[field] : undefined);
    return key ? clientFieldMessage(t, field, key) : null;
  };
  const renderFieldError = (field: ClientField): React.JSX.Element | null => {
    const message = fieldError(field);
    return message ? (
      <Text testID={`manage-clients-${field}-error`} style={manageStyles.error}>
        {message}
      </Text>
    ) : null;
  };

  const search = (): Promise<void> => {
    if (problems.email) {
      setAttempted(true);
      return Promise.resolve();
    }
    return run(
      'lookup',
      async () => {
        if (!projectId) return;
        setLookup(await client.lookup(projectId, email));
        // A fresh lookup starts the rest of the form without earlier messages.
        setAttempted(false);
      },
      'manage.clients.toasts.lookupErrorTitle'
    );
  };

  function resultMessage(result: AddClientResult): string {
    const base = result.alreadyClient
      ? t(
          result.reportStatus
            ? 'manage.clients.notices.airsAdded'
            : 'manage.clients.notices.alreadyClient'
        )
      : result.client.kind === 'member'
      ? t('manage.clients.notices.added')
      : !result.invitationSent
      ? t('manage.clients.notices.invitedNoEmail')
      : result.reportStatus === 'awaiting_claim'
      ? t('manage.clients.notices.invitedWithAirs')
      : t('manage.clients.notices.invited');
    return result.reportStatus === 'pending_approval'
      ? `${base} ${t('manage.clients.notices.pendingApproval')}`
      : base;
  }

  const add = (): Promise<void> => {
    if (!projectId || !looked) return Promise.resolve();
    if (Object.keys(problems).length > 0) {
      setAttempted(true);
      setFormError(t('manage.clients.errors.review'));
      return Promise.resolve();
    }
    return run('add', async () => {
      const result = await client.add(
        projectId,
        {
          email,
          ...(needsName ? { name: draft.name } : {}),
          ...(draft.assign && amount !== null
            ? {
                airs: {
                  amount,
                  concept: draft.concept,
                  documentNumber: draft.documentNumber,
                },
              }
            : {}),
        },
        draft.assign ? proof : null
      );
      const message = resultMessage(result);
      setDraft(EMPTY_DRAFT);
      setLookup(null);
      setProof(null);
      setAttempted(false);
      setNotice(message);
      onToast?.({
        type: 'success',
        title: t(
          result.alreadyClient || result.client.kind === 'member'
            ? 'manage.clients.toasts.addedTitle'
            : 'manage.clients.toasts.invitedTitle'
        ),
        message,
      });
      showClient(result.client);
      load();
    });
  };

  // Airs for a client already listed: sent from the client's own row.
  async function assignAirs(
    item: ProjectClient,
    airs: { amount: number; concept: string; documentNumber: string },
    file: ProofFile | null
  ): Promise<AssignFailure | null> {
    setBusyAction(`assign-${item.id}`);
    setError(null);
    setNotice(null);
    try {
      const result = await client.add(
        item.projectId,
        { email: item.email, ...(item.kind === 'member' ? {} : { name: item.name }), airs },
        file
      );
      setAssigning(null);
      onToast?.({
        type: 'success',
        title: t('manage.clients.toasts.airsAssignedTitle'),
        message: resultMessage(result),
      });
      showClient(result.client);
      load();
      return null;
    } catch (failure) {
      const message = problem(failure);
      onToast?.({ type: 'error', title: t('manage.clients.toasts.errorTitle'), message });
      return {
        message,
        fields:
          failure instanceof ManageRequestError ? serverFieldProblems(failure.fieldErrors) : {},
      };
    } finally {
      setBusyAction(null);
    }
  }

  const remove = (item: ProjectClient): Promise<void> =>
    run(`remove-${item.id}`, async () => {
      let cancelledAirs = 0;
      if (item.kind === 'member')
        await client.remove(item.projectId, item.id, t('manage.clients.removeReason'));
      else ({ cancelledAirs } = await client.cancelInvitation(item.projectId, item.id));
      onToast?.({
        type: 'success',
        title: t(
          item.kind === 'member'
            ? 'manage.clients.toasts.removedTitle'
            : 'manage.clients.toasts.cancelledTitle'
        ),
        message:
          cancelledAirs > 0
            ? t('manage.clients.toasts.cancelledAirs', { count: cancelledAirs, email: item.email })
            : item.email,
      });
      load();
    });

  const showProof = (item: ProjectClient, reportId: string): Promise<void> => {
    setViewer({ status: 'loading' });
    return run(`proof-${reportId}`, async () => {
      try {
        const file = await client.proofFile(item.projectId, reportId);
        const uri = await toLocalUrl(file);
        releaseLocalUrl(viewerUri.current);
        viewerUri.current = uri;
        setViewer({ status: 'ready', uri, type: file.type });
      } catch (failure) {
        setViewer({ status: 'error' });
        throw failure;
      }
    });
  };

  const resendReport = (item: ProjectClient, reportId: string): Promise<void> =>
    run(`resend-${reportId}`, async () => {
      const { sentTo } = await client.resendReport(item.projectId, reportId);
      onToast?.({
        type: 'success',
        title: t(
          sentTo === 'admins'
            ? 'manage.clients.toasts.remindedTitle'
            : 'manage.clients.toasts.resentTitle'
        ),
        message: sentTo === 'admins' ? t('manage.clients.toasts.remindedBody') : item.email,
      });
    });

  const resendInvitation = (item: ProjectClient): Promise<void> =>
    run(`resend-${item.id}`, async () => {
      await client.resendInvitation(item.projectId, item.id);
      onToast?.({
        type: 'success',
        title: t('manage.clients.toasts.resentTitle'),
        message: item.email,
      });
    });

  const closeViewer = (): void => {
    releaseLocalUrl(viewerUri.current);
    viewerUri.current = undefined;
    setViewer(null);
  };

  // A cancelled invitation is sent again from the form, with its email and name filled in.
  function reinvite(item: ProjectClient): void {
    setProjectId(item.projectId);
    setDraft({ ...EMPTY_DRAFT, email: item.email, name: item.name });
    setLookup({ email: item.email.toLowerCase(), hasAccount: false, displayName: null });
    setProof(null);
    setAttempted(false);
    setServerProblems({});
  }

  const spinner = (label: string, color: string): React.JSX.Element => (
    <View style={styles.busyRow}>
      <ActivityIndicator size='small' color={color} />
      <Text style={[manageStyles.primaryButtonText, { color }]}>{label}</Text>
    </View>
  );

  async function attach(): Promise<void> {
    const file = await pickFile();
    if (file) setProof(file);
  }

  const card = [
    manageStyles.card,
    { borderColor: palette.border, backgroundColor: palette.surface },
  ];
  const chip = (selected: boolean) => [
    manageStyles.secondaryButton,
    { borderColor: selected ? palette.primary : palette.border },
    selected && { backgroundColor: palette.mist },
  ];

  return (
    <View testID='manage-clients' style={{ gap: 14 }}>
      <Text style={[manageStyles.muted, { color: palette.muted }]}>
        {t('manage.clients.intro')}
      </Text>
      {notice ? (
        <Text
          testID='manage-clients-notice'
          style={[manageStyles.muted, { color: palette.primaryDeep }]}
        >
          {notice}
        </Text>
      ) : null}
      {error ? (
        <Text testID='manage-clients-error' style={manageStyles.error}>
          {error}
        </Text>
      ) : null}

      <View style={card}>
        <SearchFilterBar
          testID='manage-clients-search'
          value={query}
          onChangeText={setQuery}
          placeholder={t('manage.clients.search')}
          clearLabel={t('manage.clients.clear')}
          filterLabel={t('manage.clients.filterLabel')}
          filters={filters}
          activeFilter={filter}
          onChangeFilter={(key) => setFilter(key as ClientFilter)}
          style={styles.bar}
        />
        <ClientPageSummary
          idPrefix='manage-clients'
          total={visible.length}
          page={currentPage}
          pageSize={pageSize}
          onPageSize={setPageSize}
          palette={palette}
          t={t}
        />
        {listing && visible.length === 0 ? (
          <Text style={[manageStyles.muted, { color: palette.muted }]}>
            {t(listing.clients.length === 0 ? 'manage.clients.empty' : 'manage.clients.noMatch')}
          </Text>
        ) : null}
        {pageItems.map((item) => (
          <ClientListItem
            key={`${item.kind}-${item.id}`}
            item={item}
            assignForm={
              can.assignAirs && assigning === `${item.kind}-${item.id}` ? (
                <ClientAssignForm
                  item={item}
                  palette={palette}
                  t={t}
                  canPickFiles={canPickFiles}
                  pickFile={pickFile}
                  busy={busy && busyAction !== `assign-${item.id}`}
                  submitting={busyAction === `assign-${item.id}`}
                  onSubmit={(airs, file) => assignAirs(item, airs, file)}
                  onCancel={() => setAssigning(null)}
                />
              ) : null
            }
            palette={palette}
            t={t}
            projectTitle={multiProject ? projectTitles.get(item.projectId) : undefined}
            canEdit={!!can.editClients}
            canAssign={!!can.assignAirs}
            busyAction={busyAction}
            onAssign={() =>
              setAssigning((current) =>
                current === `${item.kind}-${item.id}` ? null : `${item.kind}-${item.id}`
              )
            }
            onReinvite={() => reinvite(item)}
            onRemove={() => void remove(item)}
            onShowProof={(reportId) => void showProof(item, reportId)}
            onResendReport={(reportId) => void resendReport(item, reportId)}
            onResendInvitation={() => void resendInvitation(item)}
          />
        ))}
        <DirectoryPagination
          idPrefix='manage-clients'
          label={t('manage.clients.pagination')}
          page={currentPage}
          pageCount={pageCount}
          palette={palette}
          t={t}
          onChange={setPage}
        />
      </View>

      {can.editClients && listing && listing.projects.length === 0 ? (
        // Clients always belong to a project: without one there is nothing to search or add to.
        <Text
          testID='manage-clients-no-projects'
          style={[manageStyles.muted, { color: palette.muted }]}
        >
          {t('manage.clients.noProjects')}
        </Text>
      ) : can.editClients ? (
        <View testID='manage-clients-form' style={card}>
          <SectionHeading title={t('manage.clients.addTitle')} color={palette.text} />
          {multiProject && (listing?.projects.length ?? 0) > 1 ? (
            <>
              <Text style={[manageStyles.label, { color: palette.muted }]}>
                {t('manage.clients.project')}
              </Text>
              <View style={manageStyles.row}>
                {(listing?.projects ?? []).map((item) => (
                  <Pressable
                    key={item.id}
                    testID={`manage-clients-project-${item.id}`}
                    accessibilityRole='radio'
                    accessibilityState={{
                      selected: item.id === projectId,
                      checked: item.id === projectId,
                    }}
                    onPress={() => {
                      setProjectId(item.id);
                      setLookup(null);
                    }}
                    style={chip(item.id === projectId)}
                  >
                    <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          <SearchFilterBar
            testID='manage-clients-email'
            value={draft.email}
            onChangeText={(value) => {
              update({ email: value });
              setLookup(null);
            }}
            placeholder={t('manage.clients.email')}
            searchLabel={t('manage.clients.email')}
            keyboardType='email-address'
            onSubmitEditing={() => void search()}
            filters={[]}
            activeFilter=''
            onChangeFilter={() => undefined}
            style={styles.bar}
            trailing={
              <Pressable
                testID='manage-clients-lookup'
                accessibilityRole='button'
                disabled={busy || !email || !projectId}
                onPress={() => void search()}
                style={[
                  styles.lookup,
                  {
                    backgroundColor: palette.fill,
                    opacity: busy || !email || !projectId ? 0.6 : 1,
                  },
                ]}
              >
                {busyAction === 'lookup' ? (
                  spinner(t('manage.clients.busy.lookup'), '#effff7')
                ) : (
                  <Text style={manageStyles.primaryButtonText}>{t('manage.clients.lookup')}</Text>
                )}
              </Pressable>
            }
          />
          {renderFieldError('email')}
          {lookup ? (
            <Text
              testID='manage-clients-lookup-result'
              style={[manageStyles.muted, { color: palette.primaryDeep }]}
            >
              {lookup.hasAccount
                ? t('manage.clients.hasAccount', { name: lookup.displayName ?? lookup.email })
                : t('manage.clients.newPerson')}
            </Text>
          ) : null}
          {lookup && needsName ? (
            <ManageField
              testID='manage-clients-name'
              label={t('manage.clients.name')}
              value={draft.name}
              onChange={(value) => update({ name: value })}
              palette={palette}
            />
          ) : null}
          {lookup && needsName ? renderFieldError('name') : null}

          {lookup && can.assignAirs ? (
            <Pressable
              testID='manage-clients-assign'
              accessibilityRole='checkbox'
              accessibilityState={{ checked: draft.assign }}
              onPress={() => update({ assign: !draft.assign })}
              style={[chip(draft.assign), { alignSelf: 'flex-start' }]}
            >
              <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>
                {t('manage.clients.assignToggle')}
              </Text>
            </Pressable>
          ) : null}
          {lookup && draft.assign ? (
            <ClientAirsFields
              idPrefix='manage-clients'
              values={draft}
              onChange={update}
              fieldError={fieldError}
              palette={palette}
              t={t}
              canPickFiles={canPickFiles}
              busy={busy}
              proof={proof}
              onAttach={() => void attach()}
            />
          ) : null}

          {formError ? (
            <Text testID='manage-clients-form-error' style={manageStyles.error}>
              {formError}
            </Text>
          ) : null}
          <Pressable
            testID='manage-clients-add'
            accessibilityRole='button'
            accessibilityState={{ disabled: busy || !looked, busy: busyAction === 'add' }}
            disabled={busy || !looked}
            onPress={() => void add()}
            style={[
              manageStyles.primaryButton,
              { backgroundColor: palette.fill, opacity: busy || !looked ? 0.6 : 1 },
            ]}
          >
            {busyAction === 'add' ? (
              spinner(t('manage.clients.busy.add'), '#effff7')
            ) : (
              <Text style={manageStyles.primaryButtonText}>{t('manage.clients.add')}</Text>
            )}
          </Pressable>
          {!looked && email ? (
            <Text style={[manageStyles.muted, { color: palette.muted }]}>
              {t('manage.clients.lookupFirst')}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[manageStyles.muted, { color: palette.muted }]}>
          {t('manage.clients.readOnly')}
        </Text>
      )}
      <ProofViewer viewer={viewer} palette={palette} t={t} onClose={closeViewer} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { marginBottom: 0 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lookup: {
    borderRadius: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
