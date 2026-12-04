import { useCallback, useEffect, useState } from 'react';
import { requestMarketplace, type Enterprise } from '../../marketplace/api';
import { marketplaceCopy, marketplaceErrorMessage } from '../../marketplace/copy';
import {
  buildHonorDeskBody,
  emptyHonorDesk,
  honorDeskChoices,
  honorDeskGrantsPath,
  honorDeskPath,
  honorDeskSentMessage,
  honorDeskTotal,
  validateHonorDesk,
  type HonorDesk,
  type HonorDeskSendResult,
  type HonorDeskValues,
} from '../../marketplace/honor-desk';
import { LoadingPanel, SectionMessage } from './components';
import type { HonorDeskEnterprisesState, HonorDeskState } from './honor-desk-page.types';

const copy = marketplaceCopy.honorDesk;

/** The ally desk in the panel, for the people who may give an ally's awards (moderators too). */
export function HonorDeskPage(): JSX.Element {
  const [enterprises, setEnterprises] = useState<HonorDeskEnterprisesState>({ kind: 'loading' });
  const [enterpriseId, setEnterpriseId] = useState('');
  const [desk, setDesk] = useState<HonorDeskState>({ kind: 'idle' });
  const [values, setValues] = useState<HonorDeskValues>(emptyHonorDesk);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    requestMarketplace<Enterprise[]>('/v1/admin/enterprises')
      .then((data) => {
        setEnterprises({ kind: 'success', data });
        if (data.length === 1) setEnterpriseId(data[0].id);
      })
      .catch((requestError: unknown) => setEnterprises({ kind: 'error', error: requestError }));
  }, []);

  const loadDesk = useCallback((id: string) => {
    setValues(emptyHonorDesk);
    setFormError(null);
    setError(undefined);
    if (!id) {
      setDesk({ kind: 'idle' });
      return;
    }
    setDesk({ kind: 'loading' });
    requestMarketplace<HonorDesk>(honorDeskPath(id))
      .then((data) => setDesk({ kind: 'success', data }))
      .catch((requestError: unknown) => setDesk({ kind: 'error', error: requestError }));
  }, []);

  useEffect(() => loadDesk(enterpriseId), [enterpriseId, loadDesk]);

  async function send(data: HonorDesk): Promise<void> {
    const problem = validateHonorDesk(data, values);
    setFormError(problem);
    setMessage(undefined);
    if (problem) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await requestMarketplace<HonorDeskSendResult>(
        honorDeskGrantsPath(enterpriseId),
        { method: 'POST', body: buildHonorDeskBody(data, values) }
      );
      setMessage(honorDeskSentMessage(result));
      setValues({ ...emptyHonorDesk, choice: values.choice });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy(false);
    }
  }

  if (enterprises.kind === 'loading') return <LoadingPanel />;

  const deskData = desk.kind === 'success' ? desk.data : null;
  const choices = deskData ? honorDeskChoices(deskData) : [];
  const change = (field: keyof HonorDeskValues) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));

  return (
    <div className='page-grid'>
      <section className='panel hero-panel'>
        <h2>{copy.heading}</h2>
        <p>{copy.intro}</p>
      </section>

      {message ? (
        <p className='marketplace-success' role='status'>
          {message}
        </p>
      ) : null}
      {error ? (
        <p className='error-text' role='alert'>
          {marketplaceErrorMessage(error)}
        </p>
      ) : null}

      <section className='panel'>
        {enterprises.kind === 'error' ? (
          <p className='error-text'>{marketplaceErrorMessage(enterprises.error)}</p>
        ) : enterprises.data.length === 0 ? (
          <SectionMessage>{copy.noEnterprises}</SectionMessage>
        ) : (
          <div className='marketplace-inline-form'>
            <label>
              <span>{copy.enterprise}</span>
              <select
                value={enterpriseId}
                onChange={(event) => setEnterpriseId(event.target.value)}
              >
                <option value=''>{copy.chooseEnterprise}</option>
                {enterprises.data.map((enterprise) => (
                  <option key={enterprise.id} value={enterprise.id}>
                    {enterprise.displayName}
                  </option>
                ))}
              </select>
            </label>
            {desk.kind === 'loading' ? <LoadingPanel /> : null}
            {desk.kind === 'error' ? (
              <p className='error-text'>{marketplaceErrorMessage(desk.error)}</p>
            ) : null}
            {deskData && choices.length === 0 ? (
              <SectionMessage>{copy.empty}</SectionMessage>
            ) : null}
            {deskData && choices.length > 0 ? (
              <>
                <label>
                  <span>
                    {deskData.products.length > 0 ? copy.choiceProduct : copy.choiceAward}
                  </span>
                  <select
                    value={values.choice}
                    onChange={(event) => change('choice')(event.target.value)}
                  >
                    <option value=''>{copy.chooseOne}</option>
                    {choices.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {`${choice.label} · ${copy.perNight(choice.airsPerNight)}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{copy.nights}</span>
                  <input
                    inputMode='numeric'
                    value={values.nights}
                    onChange={(event) => change('nights')(event.target.value)}
                  />
                </label>
                <label>
                  <span>{copy.email}</span>
                  <input
                    inputMode='email'
                    type='email'
                    value={values.email}
                    onChange={(event) => change('email')(event.target.value)}
                  />
                </label>
                <label>
                  <span>{copy.recipientName}</span>
                  <input
                    value={values.recipientName}
                    onChange={(event) => change('recipientName')(event.target.value)}
                  />
                </label>
                <label>
                  <span>{copy.reference}</span>
                  <input
                    value={values.reference}
                    onChange={(event) => change('reference')(event.target.value)}
                  />
                </label>
                {values.choice ? <p>{copy.total(honorDeskTotal(deskData, values))}</p> : null}
                {formError ? <p className='error-text'>{copy.errors[formError]}</p> : null}
                <button
                  className='primary-button'
                  disabled={busy}
                  onClick={() => void send(deskData)}
                  type='button'
                >
                  {busy ? copy.sending : copy.send}
                </button>
              </>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
