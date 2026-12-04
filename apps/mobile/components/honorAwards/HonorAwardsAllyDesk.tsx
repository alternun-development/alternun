import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Eye, Lock, LockOpen, Pencil } from 'lucide-react-native';
import {
  HonorAwardRequestError,
  type HonorAward,
  type HonorAwardDeskOptions,
  type HonorAwardGrantInput,
  type HonorAwardGuestSummary,
  type HonorAwardRecipe,
  type HonorAwardSendResult,
} from '../../utils/honorAwards';
import { FormChoiceGroup } from '../common/FormChoiceGroup';
import { FormField } from '../common/FormField';
import { manageStyles } from '../manage/styles';
import { useAppTranslation } from '../i18n/useAppTranslation';
import HonorAwardEmblem from './HonorAwardEmblem';
import HonorAwardCodesPanel from './HonorAwardCodesPanel';
import HonorAwardInspectModal from './HonorAwardInspectModal';
import { honorText, recipeAirsText } from './honorAwardTheme';
import type { HonorAwardsAllyDeskProps } from './honorAwards.types';

const MINT = '#1de9b6';
/** The "no product" choice: the award is chosen, and gives its own Airs per night. */
const MANUAL = 'manual';
/** An API without desk products (older versions): every send is a manual one. */
const NO_DESK: HonorAwardDeskOptions = { products: [], manualAirs: true };

/** Error message key and fallback for each API code the desk can get. */
const ERRORS: Record<string, [string, string]> = {
  HONOR_AWARD_RECIPIENT_NOT_FOUND: [
    'recipientNotFound',
    'No hay una cuenta de Airs con ese correo.',
  ],
  HONOR_AWARD_ALREADY_GRANTED: [
    'alreadyGranted',
    'Esa persona ya tiene este galardón, o esa referencia ya se usó.',
  ],
  HONOR_AWARD_NOT_CLAIMABLE: ['notGrantable', 'Este galardón ya no se puede otorgar.'],
  PERMISSION_DENIED: ['permissionDenied', 'Tu rol no puede otorgar galardones.'],
  HONOR_AWARD_INPUT_INVALID: ['invalid', 'Revisa el correo y la referencia.'],
  PROJECT_SCOPE_DENIED: ['permissionDenied', 'Tu rol no puede otorgar galardones.'],
  AIRS_REPORT_RECIPIENT_NAME_REQUIRED: [
    'nameRequired',
    'Esa persona aún no tiene cuenta en Airs: escribe su nombre para enviarle el galardón.',
  ],
  HONOR_AWARD_AIRS_NOT_CONFIGURED: [
    'airsNotConfigured',
    'Este galardón aún no está listo para entregar Airs. Pídelo al equipo de Airs.',
  ],
};

/** Nights typed at the desk as a whole number from 1 to 30, or null. */
function parseNights(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const nights = Number(trimmed);
  return nights >= 1 && nights <= 30 ? nights : null;
}

/**
 * Another amount of Airs typed by an Admin: undefined when blank (the award's own per night),
 * otherwise a whole number up to a million, or null.
 */
function parseAirs(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d{1,7}$/.test(trimmed)) return null;
  const airs = Number(trimmed);
  return airs <= 1_000_000 ? airs : null;
}

/** The confirmation after a send: what happened with the award and its Airs. */
function sentMessage(
  result: HonorAwardSendResult | undefined,
  text: (name: string, fallback: string, params?: Record<string, string | number>) => string,
  airsOnly = false
): string {
  if (airsOnly && result?.kind === 'airs_report') {
    const params = { amount: result.airsAmount };
    if (result.reportStatus === 'pending_approval') {
      return text(
        'airsOnlyPending',
        'Quedó en revisión: los +{{amount}} Airs se entregan cuando un aprobador lo confirme.',
        params
      );
    }
    if (result.reportStatus === 'awaiting_claim') {
      return text(
        'airsOnlyAwaitingAccount',
        'La persona aún no tiene cuenta: le enviamos un correo para crearla y recibir los +{{amount}} Airs.',
        params
      );
    }
    return text(
      'airsOnlyReleased',
      'Se enviaron +{{amount}} Airs, sin galardón. La persona recibió un correo.',
      params
    );
  }
  if (!result || result.kind === 'grant') {
    return text('granted', 'Galardón otorgado. La persona lo verá por reclamar en su perfil.');
  }
  const params = { amount: result.airsAmount };
  if (result.reportStatus === 'pending_approval') {
    return text(
      'sentPending',
      'Quedó en revisión: el galardón y los +{{amount}} Airs se entregan cuando un aprobador lo confirme.',
      params
    );
  }
  if (result.reportStatus === 'awaiting_claim') {
    return text(
      'sentAwaitingAccount',
      'La persona aún no tiene cuenta: le enviamos un correo para crearla y recibir el galardón y los +{{amount}} Airs.',
      params
    );
  }
  return text(
    'sentReleased',
    'Galardón enviado con +{{amount}} Airs. La persona recibió un correo y lo verá por reclamar en su perfil.',
    params
  );
}

/**
 * The ally's honor award desk (for example a hotel front desk). Reception picks the product (or,
 * without products, the award) and the nights, and sees what the person will get: each night
 * gives the award's own Airs, the number on its card. Admins and Sub admins may type another
 * amount. It also looks up how many of the ally's awards a person holds.
 */
export default function HonorAwardsAllyDesk({
  desk,
  c,
}: HonorAwardsAllyDeskProps): React.JSX.Element {
  const { t } = useAppTranslation('mobile');
  const text = (name: string, fallback: string, params?: Record<string, string | number>) =>
    honorText(t, `profile.honorAwards.desk.${name}`, fallback, params);
  const [recipes, setRecipes] = useState<HonorAwardRecipe[] | null>(null);
  const [options, setOptions] = useState<HonorAwardDeskOptions>(NO_DESK);
  /** Why the medals could not be listed, e.g. a role that cannot give them. */
  const [loadError, setLoadError] = useState<unknown>(null);
  /** The product chosen, or MANUAL to choose the award. */
  const [choice, setChoice] = useState<string | null>(null);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  /** Without a product, an Admin may send only the Airs (the person already holds the award). */
  const [withAward, setWithAward] = useState(true);
  const [airs, setAirs] = useState('');
  const [nights, setNights] = useState('1');
  const [email, setEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [lookupEmail, setLookupEmail] = useState('');
  const [summary, setSummary] = useState<HonorAwardGuestSummary | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  /** An Airs per night typed by an Alternun admin for one award, until saved. */
  const [perNightDraft, setPerNightDraft] = useState<{ recipeId: string; value: string } | null>(
    null
  );
  const [savingPerNight, setSavingPerNight] = useState(false);
  /** The award whose Airs per night an admin unlocked; every other one stays locked. */
  const [unlockedPerNight, setUnlockedPerNight] = useState<string | null>(null);
  /** Confirmations given for the change: it is saved only after the second one. */
  const [perNightConfirmations, setPerNightConfirmations] = useState(0);
  /** The card the person will get, open as a preview before sending. */
  const [cardPreview, setCardPreview] = useState<HonorAward | null>(null);

  useEffect(() => {
    let active = true;
    // An API without desk products answers 404: every send is then a manual one.
    Promise.all([desk.listRecipes(), desk.options().catch(() => NO_DESK)])
      .then(([items, offered]) => {
        if (!active) return;
        setRecipes(items);
        setOptions(offered);
        setRecipeId(items[0]?.id ?? null);
        // Without products the award is chosen, whatever the role.
        setChoice(offered.products[0]?.id ?? MANUAL);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRecipes([]);
        setLoadError(error);
      });
    return () => {
      active = false;
    };
  }, [desk]);

  function errorText(error: unknown): string {
    const code = error instanceof HonorAwardRequestError ? error.code ?? '' : '';
    const [name, fallback] = ERRORS[code] ?? [
      'genericError',
      'No pudimos completar la acción. Inténtalo de nuevo.',
    ];
    return text(name, fallback);
  }

  const product = options.products.find((item) => item.id === choice) ?? null;
  const manual = !product && choice === MANUAL;
  /** Whether there is something to send: a product, or an award chosen without one. */
  const choosing = product !== null || manual;
  const stay = parseNights(nights);
  const typedAirs = parseAirs(airs);
  /** The award the person will get: the product's, or the one chosen without product. */
  const recipe =
    recipes?.find((item) => item.id === (product ? product.recipeId : recipeId)) ?? null;
  /** Each night gives the award's own Airs: the number on its card. */
  const perNight = recipe?.airsAmount ?? product?.airsPerUnit ?? 0;
  /** Another amount typed by an Admin replaces the nights. */
  const otherAirs = manual && options.manualAirs ? typedAirs : undefined;
  const byNights = perNight > 0 && otherAirs === undefined;
  /** Only the Airs: the award says the mission and its Airs per night, but is not given. */
  const airsOnly = manual && options.manualAirs && !withAward;
  const total = byNights ? perNight * (stay ?? 1) : otherAirs ?? 0;
  /** The event (a hotel) tells apart awards of one mission; alone, the title says enough. */
  const eventOf = (item: HonorAwardRecipe): string | null =>
    item.eventName && recipes?.some((other) => other.id !== item.id && other.title === item.title)
      ? item.eventName
      : null;
  const emblem = (item: HonorAwardRecipe, size: number) => (
    <HonorAwardEmblem
      tier={item.tier}
      kind={item.kind}
      title={item.title}
      imageUrl={item.badgeImageUrl}
      artPreset={item.artPreset}
      size={size}
    />
  );

  /** The award as the person will see it in their legacy, with its project and ally. */
  function showCard(item: HonorAwardRecipe): void {
    const linked = options.awards?.find((entry) => entry.recipe.id === item.id);
    setCardPreview({
      recipe: item,
      project: null,
      partner: null,
      ...linked,
      id: `preview-${item.id}`,
      status: 'pending',
      awardedAt: new Date().toISOString(),
      claimedAt: null,
    });
  }

  /** Saves an award's Airs per night: the award, its products and its card use it from now on. */
  async function savePerNight(item: HonorAwardRecipe, value: string): Promise<void> {
    const amount = parseAirs(value);
    if (amount === undefined || amount === null) {
      fail(text('invalidAirs', 'Los Airs deben ser un número entero.'));
      return;
    }
    setSavingPerNight(true);
    setMessage(null);
    try {
      const saved = await desk.updateRecipeAirs(item.id, amount);
      const airsAmount = saved?.airsAmount ?? amount;
      setRecipes((list) =>
        (list ?? []).map((entry) => (entry.id === item.id ? { ...entry, airsAmount } : entry))
      );
      setOptions((current) => ({
        ...current,
        products: current.products.map((entry) =>
          entry.recipeId === item.id ? { ...entry, airsPerUnit: airsAmount } : entry
        ),
        awards: current.awards?.map((entry) =>
          entry.recipe.id === item.id
            ? { ...entry, recipe: { ...entry.recipe, airsAmount } }
            : entry
        ),
      }));
      relockPerNight();
      setMessage({
        tone: 'ok',
        text: text(
          'perNightSaved',
          'Listo: el galardón da {{amount}} Airs por noche en su tarjeta, sus productos y cada mostrador.',
          { amount: airsAmount }
        ),
      });
    } catch (error) {
      fail(errorText(error));
    } finally {
      setSavingPerNight(false);
    }
  }

  /** Locks the Airs per night again and drops the typed number and its confirmations. */
  function relockPerNight(): void {
    setUnlockedPerNight(null);
    setPerNightConfirmations(0);
    setPerNightDraft(null);
  }

  function fail(textValue: string): void {
    setMessage({ tone: 'error', text: textValue });
  }

  async function grant(): Promise<void> {
    if (!product && !manual) {
      fail(text('chooseProduct', 'Elige un producto.'));
      return;
    }
    if (manual && !recipeId) {
      fail(text('chooseRecipe', 'Elige el galardón.'));
      return;
    }
    if (!email.trim()) {
      fail(text('missingEmail', 'Escribe el correo de la persona.'));
      return;
    }
    const nightsToSend = byNights ? stay : 1;
    if (nightsToSend === null) {
      fail(text('invalidNights', 'Las noches deben ser un número entre 1 y 30.'));
      return;
    }
    if (otherAirs === null) {
      fail(text('invalidAirs', 'Los Airs deben ser un número entero.'));
      return;
    }
    if (airsOnly && total <= 0) {
      fail(text('airsOnlyEmpty', 'Para enviar solo Airs, la cantidad debe ser mayor que 0.'));
      return;
    }
    const person = { email, recipientName, reference };
    const input: HonorAwardGrantInput = product
      ? { ...person, productId: product.id, nights: nightsToSend }
      : {
          ...person,
          recipeId: recipeId ?? undefined,
          ...(otherAirs !== undefined ? { airsAmount: otherAirs } : { nights: nightsToSend }),
          ...(airsOnly ? { withoutAward: true } : {}),
        };
    setBusy(true);
    setMessage(null);
    try {
      const result = await desk.grant(input);
      setMessage({ tone: 'ok', text: sentMessage(result, text, airsOnly) });
      setEmail('');
      setRecipientName('');
      setReference('');
      setNights('1');
      setAirs('');
      // The next person gets the award unless an Admin says otherwise again.
      setWithAward(true);
    } catch (error) {
      fail(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function lookup(): Promise<void> {
    if (!lookupEmail.trim()) return;
    setLookupError(null);
    setSummary(null);
    try {
      setSummary(await desk.lookupGuest(lookupEmail));
    } catch (error) {
      setLookupError(errorText(error));
    }
  }

  if (recipes === null) return <ActivityIndicator style={styles.loader} />;

  const card = [
    manageStyles.card,
    {
      borderColor: c.border ?? 'rgba(255,255,255,0.2)',
      ...(c.surface ? { backgroundColor: c.surface } : {}),
    },
  ];
  const title = (value: string) => (
    <Text accessibilityRole='header' style={[manageStyles.sectionTitle, { color: c.text }]}>
      {value}
    </Text>
  );
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        manageStyles.primaryButton,
        { backgroundColor: c.fill ?? MINT, opacity: disabled ? 0.6 : 1 },
      ]}
    >
      <Text style={[manageStyles.primaryButtonText, !c.fill && { color: '#04231c' }]}>{label}</Text>
    </Pressable>
  );

  // Without access the lookup fails too: only say why, instead of "nothing to give".
  if (loadError) {
    return (
      <View style={[card, styles.desk]}>
        {title(text('grantTitle', 'Otorgar un galardón'))}
        <Text style={[manageStyles.muted, { color: c.muted }]}>{errorText(loadError)}</Text>
      </View>
    );
  }

  const airsLine = airsOnly
    ? text('previewAirsOnly', '{{total}} Airs, sin galardón.', { total })
    : byNights
    ? text('nightsHint', '{{total}} Airs y una sola medalla.', {
        nights: stay ?? 1,
        perNight,
        total: perNight * (stay ?? 1),
      })
    : otherAirs
    ? text('previewManual', '{{total}} Airs y el galardón.', { total: otherAirs })
    : text('previewNoAirs', 'Solo el galardón, sin Airs.');

  return (
    <View style={styles.desk}>
      <View style={card}>
        {title(text('grantTitle', 'Otorgar un galardón'))}
        {recipes.length === 0 ? (
          <Text style={[manageStyles.muted, { color: c.muted }]}>
            {text(
              'noRecipes',
              'Tu organización aún no tiene galardones para otorgar. Pídelos al equipo de Airs.'
            )}
          </Text>
        ) : (
          <>
            <Text style={[manageStyles.muted, { color: c.muted }]}>
              {options.products.length > 0
                ? text(
                    'intro',
                    'Elige el producto y las noches: el producto dice el galardón, y cada noche da sus Airs.'
                  )
                : text(
                    'awardIntro',
                    'Elige el galardón y las noches: cada noche da los Airs del galardón.'
                  )}
            </Text>
            {options.products.length > 0 ? (
              <FormChoiceGroup
                testID='honor-desk-product'
                label={text('product', 'Producto')}
                selected={choice}
                onSelect={setChoice}
                options={[
                  // Each product shows the award it gives, as the medals did at the desk.
                  ...options.products.map((item) => {
                    const given = recipes.find((entry) => entry.id === item.recipeId);
                    return {
                      id: item.id,
                      title: item.name,
                      subtitle: given
                        ? [given.title, eventOf(given)].filter(Boolean).join(' · ')
                        : null,
                      // The award's own Airs: the same text its card shows.
                      note:
                        given && given.airsAmount > 0
                          ? recipeAirsText(t, given)
                          : text('productNoAirs', 'Solo el galardón'),
                      icon: given ? emblem(given, 40) : undefined,
                    };
                  }),
                  ...(options.manualAirs
                    ? [
                        {
                          id: MANUAL,
                          title: text('manualOption', 'Sin producto'),
                          icon: <Pencil size={28} color={c.muted} />,
                        },
                      ]
                    : []),
                ]}
              />
            ) : null}
            {manual ? (
              <>
                <FormChoiceGroup
                  testID='honor-desk-recipe'
                  label={text('recipe', 'Galardones disponibles')}
                  selected={recipeId}
                  onSelect={setRecipeId}
                  options={recipes.map((item) => ({
                    id: item.id,
                    title: item.title,
                    subtitle: eventOf(item),
                    note: item.airsAmount > 0 ? recipeAirsText(t, item) : null,
                    icon: emblem(item, 40),
                  }))}
                />
                {/* Admins and Sub admins only: the award may stay out (the person holds it). */}
                {options.manualAirs ? (
                  <View style={styles.switchRow}>
                    <Switch
                      testID='honor-desk-airs-only'
                      accessibilityLabel={text(
                        'airsOnlySwitch',
                        'Solo los Airs: la persona ya tiene el galardón'
                      )}
                      value={!withAward}
                      onValueChange={(on) => setWithAward(!on)}
                      trackColor={{ true: MINT }}
                    />
                    <Text style={[styles.switchText, { color: c.text }]}>
                      {text('airsOnlySwitch', 'Solo los Airs: la persona ya tiene el galardón')}
                    </Text>
                  </View>
                ) : null}
                {/* Admins and Sub admins only: another amount than the award's per night. */}
                {options.manualAirs ? (
                  <FormField
                    testID='honor-desk-airs'
                    label={text('airs', 'Otra cantidad de Airs (opcional)')}
                    value={airs}
                    onChangeText={(value) => setAirs(value.replace(/[^\d]/g, ''))}
                    keyboardType='number-pad'
                    maxLength={7}
                    hint={text(
                      'airsHint',
                      'Vacío: los Airs del galardón por cada noche. Escribe otra cantidad solo si hace falta; 0 entrega solo el galardón.'
                    )}
                  />
                ) : null}
              </>
            ) : null}
            {/* The award's Airs per night: locked; only Alternun's admins unlock and change it. */}
            {recipe && choosing
              ? (() => {
                  const unlocked = options.canEditAirs === true && unlockedPerNight === recipe.id;
                  const draft =
                    perNightDraft?.recipeId === recipe.id ? perNightDraft.value : undefined;
                  const changed = draft !== undefined && draft !== String(recipe.airsAmount);
                  const LockIcon = unlocked ? LockOpen : Lock;
                  const pill = (
                    testID: string,
                    label: string,
                    onPress: () => void,
                    color = MINT
                  ): React.JSX.Element => (
                    <Pressable
                      testID={testID}
                      accessibilityRole='button'
                      disabled={savingPerNight}
                      onPress={onPress}
                      style={[styles.seeCard, { borderColor: color }]}
                    >
                      <Text style={[styles.seeCardText, { color: c.text }]}>{label}</Text>
                    </Pressable>
                  );
                  const change = { from: recipe.airsAmount, to: draft ?? '' };
                  return (
                    <View style={styles.perNight}>
                      <FormField
                        testID='honor-desk-per-night'
                        label={text('perNight', 'Airs por noche del galardón')}
                        value={draft ?? String(recipe.airsAmount)}
                        onChangeText={(value) => {
                          setPerNightConfirmations(0);
                          setPerNightDraft({
                            recipeId: recipe.id,
                            value: value.replace(/[^\d]/g, ''),
                          });
                        }}
                        editable={unlocked && !savingPerNight}
                        keyboardType='number-pad'
                        maxLength={7}
                        hint={
                          !options.canEditAirs
                            ? text(
                                'perNightHint',
                                'Lo define Alternun en el galardón: es el mismo número de su tarjeta.'
                              )
                            : unlocked
                            ? text(
                                'perNightEditHint',
                                'Cambia los Airs por noche del galardón para todos: su tarjeta, sus productos y cada mostrador.'
                              )
                            : text(
                                'perNightLockedHint',
                                'Bloqueado para evitar cambios por error. Desbloquéalo para cambiar la recompensa.'
                              )
                        }
                      />
                      <View style={styles.lockRow}>
                        <LockIcon
                          size={14}
                          color={unlocked ? MINT : c.muted}
                          accessibilityLabel={
                            unlocked
                              ? text('perNightUnlocked', 'Desbloqueado')
                              : text('perNightLocked', 'Bloqueado')
                          }
                        />
                        {options.canEditAirs && !unlocked
                          ? pill(
                              'honor-desk-per-night-unlock',
                              text('unlockPerNight', 'Desbloquear'),
                              () => setUnlockedPerNight(recipe.id)
                            )
                          : null}
                        {unlocked
                          ? pill(
                              'honor-desk-per-night-lock',
                              text('lockPerNight', 'Bloquear'),
                              relockPerNight,
                              c.border ?? 'rgba(255,255,255,0.3)'
                            )
                          : null}
                      </View>
                      {unlocked && changed && perNightConfirmations === 0
                        ? pill(
                            'honor-desk-per-night-save',
                            text('savePerNight', 'Guardar Airs por noche'),
                            () => setPerNightConfirmations(1)
                          )
                        : null}
                      {unlocked && changed && perNightConfirmations > 0 ? (
                        <View style={styles.confirmBox}>
                          <Text style={[styles.confirmText, { color: c.text }]}>
                            {perNightConfirmations === 1
                              ? text(
                                  'confirmPerNight',
                                  '¿Seguro que quieres cambiar las recompensas? El galardón pasa de {{from}} a {{to}} Airs por noche.',
                                  change
                                )
                              : text(
                                  'confirmPerNightAgain',
                                  'Confírmalo otra vez: {{from}} → {{to}} Airs por noche en su tarjeta, sus productos y cada mostrador.',
                                  change
                                )}
                          </Text>
                          <View style={styles.lockRow}>
                            {perNightConfirmations === 1
                              ? pill(
                                  'honor-desk-per-night-confirm',
                                  text('confirmPerNightAction', 'Sí, cambiar'),
                                  () => setPerNightConfirmations(2)
                                )
                              : pill(
                                  'honor-desk-per-night-confirm-again',
                                  text('confirmPerNightAgainAction', 'Confirmar el cambio'),
                                  () => void savePerNight(recipe, draft ?? '')
                                )}
                            {pill(
                              'honor-desk-per-night-cancel',
                              text('cancelPerNight', 'Cancelar'),
                              relockPerNight,
                              c.border ?? 'rgba(255,255,255,0.3)'
                            )}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })()
              : null}
            {choosing && byNights ? (
              <FormField
                testID='honor-desk-nights'
                label={text('nights', 'Noches de la estadía (o cantidad)')}
                value={nights}
                onChangeText={(value) => setNights(value.replace(/[^\d]/g, ''))}
                keyboardType='number-pad'
                maxLength={2}
              />
            ) : null}
            {choosing ? (
              <View testID='honor-desk-preview' style={[styles.preview, { borderColor: MINT }]}>
                {recipe && !airsOnly ? emblem(recipe, 52) : null}
                <View style={styles.previewText}>
                  <Text style={[styles.previewLabel, { color: c.muted }]}>
                    {text('previewTitle', 'La persona recibe')}
                  </Text>
                  <Text style={[styles.previewTitle, { color: c.text }]}>
                    {recipe
                      ? [recipe.title, recipe.eventName].filter(Boolean).join(' · ')
                      : product?.name ?? ''}
                  </Text>
                  <Text style={[styles.previewAirs, { color: MINT }]}>{airsLine}</Text>
                  {recipe && !airsOnly ? (
                    <Pressable
                      testID='honor-desk-see-card'
                      accessibilityRole='button'
                      onPress={() => showCard(recipe)}
                      style={[styles.seeCard, { borderColor: c.border ?? 'rgba(255,255,255,0.3)' }]}
                    >
                      <Eye size={14} color={c.text} />
                      <Text style={[styles.seeCardText, { color: c.text }]}>
                        {text('seeCard', 'Ver cómo lo verá la persona')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
            <FormField
              label={text('email', 'Correo de la cuenta de Airs')}
              value={email}
              onChangeText={setEmail}
              keyboardType='email-address'
            />
            <FormField
              label={text('recipientName', 'Nombre (si aún no tiene cuenta en Airs)')}
              value={recipientName}
              onChangeText={setRecipientName}
            />
            <FormField
              label={text('reference', 'Referencia (opcional): reserva, factura o compra')}
              value={reference}
              onChangeText={setReference}
              autoCapitalize='characters'
              hint={text(
                'referenceHint',
                'Con referencia se otorga uno por cada una, por ejemplo por estadía o por compra; cada referencia se usa una sola vez.'
              )}
            />
            {button(text('grant', 'Otorgar galardón'), () => void grant(), busy)}
            {message ? (
              <Text style={[styles.message, { color: message.tone === 'ok' ? MINT : '#ff8a8a' }]}>
                {message.text}
              </Text>
            ) : null}
          </>
        )}
      </View>

      {/* Codes give Airs without a product: only those who can type Airs manage them. */}
      {recipes.length > 0 && options.manualAirs ? (
        <View style={card}>
          <HonorAwardCodesPanel desk={desk} recipes={recipes} c={c} />
        </View>
      ) : null}

      <View style={card}>
        {title(text('lookupTitle', 'Consultar a una persona'))}
        <FormField
          label={text('lookupEmail', 'Correo de la persona')}
          value={lookupEmail}
          onChangeText={setLookupEmail}
          keyboardType='email-address'
        />
        {button(text('lookup', 'Consultar'), () => void lookup())}
        {lookupError ? (
          <Text style={[styles.message, { color: '#ff8a8a' }]}>{lookupError}</Text>
        ) : null}
        {summary && !summary.found ? (
          <Text style={[styles.message, { color: c.muted }]}>
            {text('recipientNotFound', 'No hay una cuenta de Airs con ese correo.')}
          </Text>
        ) : null}
        {summary?.found ? (
          <View style={styles.summary}>
            <Text style={[styles.summaryTotal, { color: c.text }]}>
              {text('total', 'Galardones de tu organización: {{count}}', {
                count: summary.total,
              })}
            </Text>
            {summary.byRecipe.map((item) => (
              <Text key={item.recipeId} style={[manageStyles.muted, { color: c.muted }]}>
                {`${item.title} × ${item.count}`}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      {/* Mounted only while open: the card view needs the router and the app settings. */}
      {cardPreview ? (
        <HonorAwardInspectModal award={cardPreview} demo onClose={() => setCardPreview(null)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { marginVertical: 16 },
  desk: { gap: 16, marginBottom: 16 },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
    backgroundColor: 'rgba(29,233,182,0.06)',
  },
  previewText: { flex: 1, minWidth: 0, gap: 2 },
  previewLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  previewTitle: { fontSize: 15, fontWeight: '800' },
  previewAirs: { fontSize: 13, fontWeight: '800' },
  seeCard: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  seeCardText: { fontSize: 12, fontWeight: '700' },
  perNight: { gap: 2 },
  lockRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  confirmBox: {
    gap: 6,
    marginTop: 6,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,183,77,0.6)',
    backgroundColor: 'rgba(255,183,77,0.08)',
  },
  confirmText: { fontSize: 13, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchText: { flex: 1, fontSize: 13, fontWeight: '600' },
  message: { fontSize: 13, fontWeight: '600' },
  summary: { gap: 2 },
  summaryTotal: { fontSize: 14, fontWeight: '800' },
});
