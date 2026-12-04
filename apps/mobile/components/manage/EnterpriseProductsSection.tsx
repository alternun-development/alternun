import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { EnterpriseLocaleTabs } from './EnterpriseLocaleTabs';
import { ManageField } from './ManageField';
import { manageStyles } from './styles';
import type { EnterpriseSectionProps, ProductDraft, ProductRowProps } from './types';
import { FormChoiceGroup } from '../common/FormChoiceGroup';
import HonorAwardEmblem from '../honorAwards/HonorAwardEmblem';
import { recipeAirsText } from '../honorAwards/honorAwardTheme';
import {
  productInput,
  type EnterpriseLocale,
  type ManagedProduct,
  type ProductHonorAwardOption,
  type ProductTextField,
} from '../../utils/enterpriseManage';

const EMPTY: ProductDraft = {
  name: '',
  description: '',
  airsMin: '',
  airsMax: '',
  airsNote: '',
  honorRecipeId: '',
  en: { name: '', description: '', airsNote: '' },
};

export function productDraftFrom(product: ManagedProduct): ProductDraft {
  const en = product.translations?.en;
  return {
    name: product.name,
    description: product.description ?? '',
    airsMin: product.airsMin === null ? '' : String(product.airsMin),
    airsMax: product.airsMax === null ? '' : String(product.airsMax),
    airsNote: product.airsNote ?? '',
    honorRecipeId: product.honorRecipeId ?? '',
    en: { name: en?.name ?? '', description: en?.description ?? '', airsNote: en?.airsNote ?? '' },
  };
}

function ProductRow({
  initial,
  locale,
  palette,
  t,
  busy,
  submitLabel,
  onSubmit,
  onDelete,
  testID,
  honorOptions,
}: ProductRowProps): React.JSX.Element {
  const [draft, setDraft] = useState(initial);
  // Text follows the selected language; Spanish is the base text.
  const textField = (key: ProductTextField) => (
    <ManageField
      testID={`${testID}-${key}`}
      label={t(`manage.enterprise.products.${key}`)}
      value={locale === 'es' ? draft[key] : draft.en[key]}
      onChange={(value) =>
        setDraft(
          locale === 'es'
            ? { ...draft, [key]: value }
            : { ...draft, en: { ...draft.en, [key]: value } }
        )
      }
      palette={palette}
    />
  );
  const airsField = (key: 'airsMin' | 'airsMax') => (
    <ManageField
      testID={`${testID}-${key}`}
      label={t(`manage.enterprise.products.${key}`)}
      value={draft[key]}
      onChange={(value) => setDraft({ ...draft, [key]: value.replace(/[^\d]/g, '') })}
      palette={palette}
    />
  );
  return (
    <View
      testID={testID}
      style={[manageStyles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}
    >
      {textField('name')}
      {textField('description')}
      <View style={manageStyles.row}>
        <View style={{ flex: 1, minWidth: 120 }}>{airsField('airsMin')}</View>
        <View style={{ flex: 1, minWidth: 120 }}>{airsField('airsMax')}</View>
      </View>
      {textField('airsNote')}
      {/* The medal the honor award desk gives with this product; each night gives its Airs. */}
      {honorOptions.length > 0 ? (
        <FormChoiceGroup
          testID={`${testID}-honor`}
          label={t('manage.enterprise.products.honorRecipe')}
          hint={t('manage.enterprise.products.honorRecipeHint')}
          selected={draft.honorRecipeId}
          onSelect={(honorRecipeId) => setDraft({ ...draft, honorRecipeId })}
          options={[
            { id: '', title: t('manage.enterprise.products.noHonorRecipe') },
            ...honorOptions.map((option) => ({
              id: option.id,
              title: option.title,
              subtitle: option.eventName,
              note: option.airsAmount > 0 ? recipeAirsText(t, option) : null,
              icon: (
                <HonorAwardEmblem
                  tier={option.tier}
                  kind={option.kind}
                  title={option.title}
                  imageUrl={option.badgeImageUrl}
                  artPreset={option.artPreset}
                  size={40}
                />
              ),
            })),
          ]}
        />
      ) : null}
      <View style={manageStyles.row}>
        <Pressable
          testID={`${testID}-submit`}
          accessibilityRole='button'
          disabled={busy}
          onPress={() => {
            void onSubmit(draft).then((done) => {
              if (done && !onDelete) setDraft(EMPTY);
            });
          }}
          style={[
            manageStyles.primaryButton,
            { backgroundColor: palette.fill, opacity: busy ? 0.6 : 1 },
          ]}
        >
          <Text style={manageStyles.primaryButtonText}>{submitLabel}</Text>
        </Pressable>
        {onDelete ? (
          <Pressable
            testID={`${testID}-delete`}
            accessibilityRole='button'
            disabled={busy}
            onPress={onDelete}
            style={[manageStyles.secondaryButton, { borderColor: palette.border }]}
          >
            <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>
              {t('manage.enterprise.products.delete')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function EnterpriseProductsSection({
  client,
  palette,
  t,
}: EnterpriseSectionProps): React.JSX.Element {
  const [products, setProducts] = useState<ManagedProduct[] | null>(null);
  const [honorOptions, setHonorOptions] = useState<ProductHonorAwardOption[]>([]);
  const [locale, setLocale] = useState<EnterpriseLocale>('es');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void client
      .listProducts()
      .then(setProducts)
      .catch(() => setError(t('manage.error')));
  }, [client, t]);

  useEffect(load, [load]);

  // The medals a product can give; none (or an older API) leaves the desk fields out.
  useEffect(() => {
    let active = true;
    client
      .listProductHonorAwards()
      .then((options) => {
        if (active) setHonorOptions(options);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client]);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      load();
      return true;
    } catch {
      setError(t('manage.error'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function submitWith(
    save: (input: NonNullable<ReturnType<typeof productInput>>) => Promise<unknown>,
    stored?: ManagedProduct['translations']
  ) {
    return async (draft: ProductDraft): Promise<boolean> => {
      // The medal goes only to an API that offers medals.
      const input = productInput(
        { ...draft, honorRecipeId: honorOptions.length ? draft.honorRecipeId : undefined },
        stored
      );
      if (!input) {
        setError(t('manage.enterprise.products.invalid'));
        return false;
      }
      return run(() => save(input));
    };
  }

  return (
    <View testID='enterprise-manage-products' style={{ gap: 14 }}>
      <Text style={[manageStyles.muted, { color: palette.muted }]}>
        {t('manage.enterprise.products.intro')}
      </Text>
      <EnterpriseLocaleTabs
        testID='enterprise-products-locale'
        selected={locale}
        onSelect={setLocale}
        palette={palette}
        t={t}
      />
      {error ? <Text style={manageStyles.error}>{error}</Text> : null}
      {products?.length === 0 ? (
        <Text style={[manageStyles.muted, { color: palette.muted }]}>
          {t('manage.enterprise.products.empty')}
        </Text>
      ) : null}
      {(products ?? []).map((product) => (
        <ProductRow
          key={`${product.id}-${product.name}-${product.airsMin}-${product.airsMax}-${
            product.honorRecipeId ?? ''
          }`}
          testID={`enterprise-product-${product.id}`}
          initial={productDraftFrom(product)}
          locale={locale}
          palette={palette}
          t={t}
          busy={busy}
          honorOptions={honorOptions}
          submitLabel={t('manage.enterprise.products.save')}
          onSubmit={submitWith(
            (input) => client.updateProduct(product.id, input),
            product.translations
          )}
          onDelete={() => void run(() => client.deleteProduct(product.id))}
        />
      ))}
      {/* New products start in Spanish, the base text; English is added once they exist. */}
      {locale === 'es' ? (
        <ProductRow
          testID='enterprise-product-new'
          initial={EMPTY}
          locale={locale}
          palette={palette}
          t={t}
          busy={busy}
          honorOptions={honorOptions}
          submitLabel={t('manage.enterprise.products.add')}
          onSubmit={submitWith((input) => client.createProduct(input))}
        />
      ) : null}
    </View>
  );
}
