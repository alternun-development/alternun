import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import HonorAwardsAllyDesk from '../HonorAwardsAllyDesk';
import { HonorAwardRequestError } from '../../../utils/honorAwards';

jest.mock('../HonorAwardEmblem', () => ({ __esModule: true, default: () => null }));
// The card view is tested on its own: here only what the desk opens matters.
const mockInspect = jest.fn(() => null);
jest.mock('../HonorAwardInspectModal', () => ({
  __esModule: true,
  default: (props) => mockInspect(props),
}));
// The form fields only read colors from the theme.
jest.mock('@alternun/ui', () => ({
  useTheme: () => ({
    theme: new Proxy({}, { get: (_target, key) => (key === 'isDark' ? false : '#000') }),
  }),
}));
jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ locale: 'es', t: (_key, _params, fallback) => fallback }),
}));

const c = { text: '#fff', muted: '#999' };
/** Hotel stay medals: their Airs are per night, and set only on the medal. */
const recipes = [
  {
    id: 'h1',
    tier: 'generic',
    kind: 'medal',
    title: 'Taybo Santa Marta',
    airsAmount: 1,
    badgeImageUrl: null,
    artPreset: 'gaira_taybo_beach',
  },
  {
    id: 'h2',
    tier: 'generic',
    kind: 'medal',
    title: 'Taybo Medellín',
    airsAmount: 2,
    badgeImageUrl: null,
    artPreset: 'gaira_taybo_kai',
  },
];

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

/** Hotel stays linked to their medal; the API copies each medal's Airs per night. */
const products = [
  { id: 'p1', enterpriseId: 'e1', name: 'Estadía Santa Marta', airsPerUnit: 1, recipeId: 'h1' },
  { id: 'p2', enterpriseId: 'e1', name: 'Estadía Medellín', airsPerUnit: 2, recipeId: 'h2' },
];

function makeDesk(overrides = {}) {
  return {
    // Without products every send is a manual one (Admin or Sub admin).
    options: jest.fn(() => Promise.resolve({ products: [], manualAirs: true })),
    updateRecipeAirs: jest.fn((recipeId, airsAmount) =>
      Promise.resolve({ ...recipes.find((recipe) => recipe.id === recipeId), airsAmount })
    ),
    listCodes: jest.fn(() => Promise.resolve([])),
    createCode: jest.fn(() => Promise.resolve({ code: 'ABCD-EFGH-JKMN', record: {} })),
    revokeCode: jest.fn(() => Promise.resolve({})),
    listRecipes: jest.fn(() => Promise.resolve(recipes)),
    grant: jest.fn(() => Promise.resolve()),
    lookupGuest: jest.fn(() =>
      Promise.resolve({
        found: true,
        total: 3,
        byRecipe: [
          { recipeId: 'h1', title: 'Taybo Santa Marta', count: 2 },
          { recipeId: 'h2', title: 'Taybo Medellín', count: 1 },
        ],
      })
    ),
    ...overrides,
  };
}

async function render(desk) {
  let tree;
  await act(async () => {
    tree = renderer.create(<HonorAwardsAllyDesk desk={desk} c={c} />);
  });
  return tree;
}

const texts = (tree) =>
  tree.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));
const press = (tree, label) =>
  tree.root
    .findAll((node) => typeof node.props.onPress === 'function')
    .find(
      (node) =>
        node.props.accessibilityLabel === label ||
        node.findAll(
          (child) => child.type === Text && [].concat(child.props.children).join('') === label
        ).length > 0
    );
const input = (tree, label) =>
  tree.root.findAllByType(TextInput).find((node) => node.props.accessibilityLabel === label);
const byTestID = (tree, testID) =>
  tree.root.findAll((node) => node.props.testID === testID && node.props.onPress)[0];
const airsOnlySwitch = (tree) =>
  tree.root.findAll(
    (node) => node.props.testID === 'honor-desk-airs-only' && node.props.onValueChange
  )[0];

it('gives the medal and the Airs of the chosen product for the nights of a stay', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: true })),
  });
  const tree = await render(desk);
  expect(texts(tree)).toEqual(
    expect.arrayContaining(['Estadía Santa Marta', '+1 Airs por noche', '+2 Airs por noche'])
  );
  await act(async () => byTestID(tree, 'honor-desk-product-p2').props.onPress());
  await act(async () => input(tree, 'Noches de la estadía (o cantidad)').props.onChangeText('3'));
  // What the person gets, before sending: the product's medal and nights × Airs per night.
  expect(texts(tree)).toEqual(
    expect.arrayContaining(['La persona recibe', 'Taybo Medellín', '6 Airs y una sola medalla.'])
  );
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () =>
    input(tree, 'Referencia (opcional): reserva, factura o compra').props.onChangeText('RES-9')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith({
    productId: 'p2',
    nights: 3,
    email: 'guest@example.com',
    recipientName: '',
    reference: 'RES-9',
  });
  expect(texts(tree)).toContain('Galardón otorgado. La persona lo verá por reclamar en su perfil.');

  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => input(tree, 'Noches de la estadía (o cantidad)').props.onChangeText('45'));
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledTimes(1);
  expect(texts(tree)).toContain('Las noches deben ser un número entre 1 y 30.');
});

it('a product whose medal has no Airs gives only the medal and asks no nights', async () => {
  const desk = makeDesk({
    listRecipes: jest.fn(() => Promise.resolve([{ ...recipes[0], airsAmount: 0 }, recipes[1]])),
    options: jest.fn(() =>
      Promise.resolve({ products: [{ ...products[0], airsPerUnit: 0 }], manualAirs: false })
    ),
  });
  const tree = await render(desk);
  expect(input(tree, 'Noches de la estadía (o cantidad)')).toBeUndefined();
  expect(texts(tree)).toEqual(
    expect.arrayContaining(['Solo el galardón', 'Solo el galardón, sin Airs.'])
  );
});

it('moderators give only by product: no typed Airs and no claim codes', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: false })),
  });
  const tree = await render(desk);
  expect(byTestID(tree, 'honor-desk-product-manual')).toBeUndefined();
  expect(input(tree, 'Otra cantidad de Airs (opcional)')).toBeUndefined();
  expect(texts(tree)).not.toContain('Códigos para reclamar');
  expect(desk.listCodes).not.toHaveBeenCalled();
});

it('without a product, admins may type another amount than the medal per night', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: true })),
  });
  const tree = await render(desk);
  await act(async () => byTestID(tree, 'honor-desk-product-manual').props.onPress());
  await act(async () => byTestID(tree, 'honor-desk-recipe-h2').props.onPress());
  expect(texts(tree)).toContain('2 Airs y una sola medalla.');
  await act(async () =>
    input(tree, 'Otra cantidad de Airs (opcional)').props.onChangeText('12 Airs')
  );
  expect(texts(tree)).toContain('12 Airs y el galardón.');
  // Another amount replaces the nights.
  expect(input(tree, 'Noches de la estadía (o cantidad)')).toBeUndefined();
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith({
    recipeId: 'h2',
    airsAmount: 12,
    email: 'guest@example.com',
    recipientName: '',
    reference: '',
  });

  await act(async () =>
    input(tree, 'Otra cantidad de Airs (opcional)').props.onChangeText('2000000')
  );
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledTimes(1);
  expect(texts(tree)).toContain('Los Airs deben ser un número entero.');
});

it('admins may send only the Airs, without the medal, to someone who holds it', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: true })),
    grant: jest.fn(() =>
      Promise.resolve({
        kind: 'airs_report',
        reportId: 'r',
        reportStatus: 'released',
        airsAmount: 3,
      })
    ),
  });
  const tree = await render(desk);
  await act(async () => byTestID(tree, 'honor-desk-product-manual').props.onPress());
  await act(async () => airsOnlySwitch(tree).props.onValueChange(true));
  await act(async () => input(tree, 'Noches de la estadía (o cantidad)').props.onChangeText('3'));
  expect(texts(tree)).toContain('3 Airs, sin galardón.');
  // No medal to preview.
  expect(byTestID(tree, 'honor-desk-see-card')).toBeUndefined();
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith({
    recipeId: 'h1',
    nights: 3,
    withoutAward: true,
    email: 'guest@example.com',
    recipientName: '',
    reference: '',
  });
  expect(texts(tree)).toContain('Se enviaron +3 Airs, sin galardón. La persona recibió un correo.');
  // The next person gets the medal again by default.
  expect(texts(tree)).toContain('1 Airs y una sola medalla.');

  await act(async () => airsOnlySwitch(tree).props.onValueChange(true));
  await act(async () => input(tree, 'Otra cantidad de Airs (opcional)').props.onChangeText('0'));
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledTimes(1);
  expect(texts(tree)).toContain('Para enviar solo Airs, la cantidad debe ser mayor que 0.');
});

it('without products anyone picks the medal, and each night gives its Airs', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products: [], manualAirs: false })),
  });
  const tree = await render(desk);
  expect(texts(tree)).toEqual(
    expect.arrayContaining([
      'Elige el galardón y las noches: cada noche da los Airs del galardón.',
      '+1 Airs por noche',
      '+2 Airs por noche',
    ])
  );
  // A moderator cannot type another amount nor leave the medal out.
  expect(input(tree, 'Otra cantidad de Airs (opcional)')).toBeUndefined();
  expect(airsOnlySwitch(tree)).toBeUndefined();
  await act(async () => byTestID(tree, 'honor-desk-recipe-h2').props.onPress());
  await act(async () => input(tree, 'Noches de la estadía (o cantidad)').props.onChangeText('3'));
  expect(texts(tree)).toContain('6 Airs y una sola medalla.');
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith({
    recipeId: 'h2',
    nights: 3,
    email: 'guest@example.com',
    recipientName: '',
    reference: '',
  });
});

it("shows the medal's Airs per night locked; only Alternun's admins unlock it", async () => {
  const team = await render(
    makeDesk({ options: jest.fn(() => Promise.resolve({ products, manualAirs: true })) })
  );
  const shown = input(team, 'Airs por noche del galardón');
  expect(shown.props.value).toBe('1');
  expect(shown.props.editable).toBe(false);
  expect(texts(team)).toContain(
    'Lo define Alternun en el galardón: es el mismo número de su tarjeta.'
  );
  expect(byTestID(team, 'honor-desk-per-night-unlock')).toBeUndefined();

  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: true, canEditAirs: true })),
  });
  const tree = await render(desk);
  await act(async () => byTestID(tree, 'honor-desk-product-p2').props.onPress());
  // Locked by default, even for an admin.
  expect(input(tree, 'Airs por noche del galardón').props.editable).toBe(false);
  expect(texts(tree)).toContain(
    'Bloqueado para evitar cambios por error. Desbloquéalo para cambiar la recompensa.'
  );
  await act(async () => byTestID(tree, 'honor-desk-per-night-unlock').props.onPress());
  expect(input(tree, 'Airs por noche del galardón').props.editable).toBe(true);
  expect(byTestID(tree, 'honor-desk-per-night-save')).toBeUndefined();
  await act(async () => input(tree, 'Airs por noche del galardón').props.onChangeText('3'));

  // Two confirmations before anything is saved.
  await act(async () => byTestID(tree, 'honor-desk-per-night-save').props.onPress());
  expect(texts(tree)).toContain(
    '¿Seguro que quieres cambiar las recompensas? El galardón pasa de 2 a 3 Airs por noche.'
  );
  expect(desk.updateRecipeAirs).not.toHaveBeenCalled();
  await act(async () => byTestID(tree, 'honor-desk-per-night-confirm').props.onPress());
  expect(texts(tree)).toContain(
    'Confírmalo otra vez: 2 → 3 Airs por noche en su tarjeta, sus productos y cada mostrador.'
  );
  expect(desk.updateRecipeAirs).not.toHaveBeenCalled();
  await act(async () => byTestID(tree, 'honor-desk-per-night-confirm-again').props.onPress());
  expect(desk.updateRecipeAirs).toHaveBeenCalledWith('h2', 3);
  // The medal, its product card and what the person gets follow the new number.
  expect(texts(tree)).toEqual(
    expect.arrayContaining([
      'Listo: el galardón da 3 Airs por noche en su tarjeta, sus productos y cada mostrador.',
      '+3 Airs por noche',
      '3 Airs y una sola medalla.',
    ])
  );
  // Saved: locked again.
  expect(input(tree, 'Airs por noche del galardón').props.editable).toBe(false);
  expect(byTestID(tree, 'honor-desk-per-night-save')).toBeUndefined();

  // An empty number never reaches the API.
  await act(async () => byTestID(tree, 'honor-desk-per-night-unlock').props.onPress());
  await act(async () => input(tree, 'Airs por noche del galardón').props.onChangeText(''));
  await act(async () => byTestID(tree, 'honor-desk-per-night-save').props.onPress());
  await act(async () => byTestID(tree, 'honor-desk-per-night-confirm').props.onPress());
  await act(async () => byTestID(tree, 'honor-desk-per-night-confirm-again').props.onPress());
  expect(desk.updateRecipeAirs).toHaveBeenCalledTimes(1);
  expect(texts(tree)).toContain('Los Airs deben ser un número entero.');
});

it('cancelling or locking the Airs per night drops the change', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.resolve({ products, manualAirs: true, canEditAirs: true })),
  });
  const tree = await render(desk);
  await act(async () => byTestID(tree, 'honor-desk-product-p2').props.onPress());
  await act(async () => byTestID(tree, 'honor-desk-per-night-unlock').props.onPress());
  await act(async () => input(tree, 'Airs por noche del galardón').props.onChangeText('4'));
  await act(async () => byTestID(tree, 'honor-desk-per-night-save').props.onPress());
  await act(async () => byTestID(tree, 'honor-desk-per-night-cancel').props.onPress());
  expect(input(tree, 'Airs por noche del galardón').props.value).toBe('2');
  expect(input(tree, 'Airs por noche del galardón').props.editable).toBe(false);

  await act(async () => byTestID(tree, 'honor-desk-per-night-unlock').props.onPress());
  await act(async () => input(tree, 'Airs por noche del galardón').props.onChangeText('5'));
  await act(async () => byTestID(tree, 'honor-desk-per-night-save').props.onPress());
  // Typing again asks for both confirmations again.
  await act(async () => input(tree, 'Airs por noche del galardón').props.onChangeText('6'));
  expect(byTestID(tree, 'honor-desk-per-night-confirm')).toBeUndefined();
  expect(byTestID(tree, 'honor-desk-per-night-save')).toBeDefined();
  await act(async () => byTestID(tree, 'honor-desk-per-night-lock').props.onPress());
  expect(input(tree, 'Airs por noche del galardón').props.value).toBe('2');
  expect(byTestID(tree, 'honor-desk-per-night-unlock')).toBeDefined();
  expect(desk.updateRecipeAirs).not.toHaveBeenCalled();
});

it('shows the card the person will get before sending it', async () => {
  mockInspect.mockClear();
  const partner = { id: 'e1', slug: 'taybo', displayName: 'Hotel Taybo', logoUrl: null };
  const desk = makeDesk({
    options: jest.fn(() =>
      Promise.resolve({
        products,
        manualAirs: false,
        awards: [{ recipe: recipes[1], project: null, partner }],
      })
    ),
  });
  const tree = await render(desk);
  // Each product shows the medal it gives.
  expect(texts(tree)).toEqual(expect.arrayContaining(['Taybo Santa Marta', 'Taybo Medellín']));
  await act(async () => byTestID(tree, 'honor-desk-product-p2').props.onPress());
  expect(mockInspect).not.toHaveBeenCalled();
  await act(async () => byTestID(tree, 'honor-desk-see-card').props.onPress());
  const shown = mockInspect.mock.calls.at(-1)[0];
  expect(shown.demo).toBe(true);
  expect(shown.award).toEqual(
    expect.objectContaining({ recipe: recipes[1], partner, status: 'pending', claimedAt: null })
  );
  // A product whose award the API did not describe still shows its card, without the ally.
  await act(async () => shown.onClose());
  await act(async () => byTestID(tree, 'honor-desk-product-p1').props.onPress());
  mockInspect.mockClear();
  await act(async () => byTestID(tree, 'honor-desk-see-card').props.onPress());
  expect(mockInspect.mock.calls.at(-1)[0].award).toEqual(
    expect.objectContaining({ recipe: recipes[0], partner: null, project: null })
  );
  expect(desk.grant).not.toHaveBeenCalled();
});

it('an older API without desk products still sends by hand', async () => {
  const desk = makeDesk({
    options: jest.fn(() => Promise.reject(new HonorAwardRequestError(404))),
  });
  const tree = await render(desk);
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith(expect.objectContaining({ recipeId: 'h1' }));
});

it('asks for an email and explains a reservation that was already used', async () => {
  const desk = makeDesk({
    grant: jest.fn(() =>
      Promise.reject(new HonorAwardRequestError(409, 'HONOR_AWARD_ALREADY_GRANTED'))
    ),
  });
  const tree = await render(desk);
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(texts(tree)).toContain('Escribe el correo de la persona.');
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(texts(tree)).toContain('Esa persona ya tiene este galardón, o esa referencia ya se usó.');
});

it('shows how many of the ally medals a guest holds', async () => {
  const desk = makeDesk();
  const tree = await render(desk);
  await act(async () =>
    input(tree, 'Correo de la persona').props.onChangeText('guest@example.com')
  );
  await act(async () => press(tree, 'Consultar').props.onPress());
  expect(desk.lookupGuest).toHaveBeenCalledWith('guest@example.com');
  expect(texts(tree)).toEqual(
    expect.arrayContaining([
      'Galardones de tu organización: 3',
      'Taybo Santa Marta × 2',
      'Taybo Medellín × 1',
    ])
  );
});

it('says when the guest has no account and when there is nothing to give', async () => {
  const desk = makeDesk({
    listRecipes: jest.fn(() => Promise.resolve([])),
    lookupGuest: jest.fn(() => Promise.resolve({ found: false, total: 0, byRecipe: [] })),
  });
  const tree = await render(desk);
  expect(texts(tree)).toContain(
    'Tu organización aún no tiene galardones para otorgar. Pídelos al equipo de Airs.'
  );
  await act(async () =>
    input(tree, 'Correo de la persona').props.onChangeText('nobody@example.com')
  );
  await act(async () => press(tree, 'Consultar').props.onPress());
  expect(texts(tree)).toContain('No hay una cuenta de Airs con ese correo.');
});

it('tells apart the medals of one mission by their event (Swing Golf torneo and comunidad)', async () => {
  const golf = [
    {
      id: 't',
      tier: 'generic',
      kind: 'medal',
      title: 'Manglar Verde',
      eventName: 'Tour Callaway Colombia',
      badgeImageUrl: null,
      artPreset: 'golf_mangrove',
    },
    {
      id: 'c',
      tier: 'generic',
      kind: 'medal',
      title: 'Manglar Verde',
      eventName: 'Comunidad Swing Golf',
      badgeImageUrl: null,
      artPreset: 'golf_mangrove_community',
    },
  ];
  const desk = makeDesk({ listRecipes: jest.fn(() => Promise.resolve(golf)) });
  const tree = await render(desk);
  expect(texts(tree)).toEqual(
    expect.arrayContaining(['Tour Callaway Colombia', 'Comunidad Swing Golf'])
  );
  await act(async () => byTestID(tree, 'honor-desk-recipe-c').props.onPress());
  await act(async () =>
    input(tree, 'Correo de la cuenta de Airs').props.onChangeText('player@example.com')
  );
  await act(async () => press(tree, 'Otorgar galardón').props.onPress());
  expect(desk.grant).toHaveBeenCalledWith({
    recipeId: 'c',
    nights: 1,
    email: 'player@example.com',
    recipientName: '',
    reference: '',
  });
});

it('says when the role cannot give medals instead of saying there are none', async () => {
  const desk = makeDesk({
    listRecipes: jest.fn(() =>
      Promise.reject(new HonorAwardRequestError(403, 'PERMISSION_DENIED'))
    ),
  });
  const tree = await render(desk);
  expect(texts(tree)).toContain('Tu rol no puede otorgar galardones.');
  expect(texts(tree)).not.toContain(
    'Tu organización aún no tiene galardones para otorgar. Pídelos al equipo de Airs.'
  );
  expect(input(tree, 'Correo de la persona')).toBeUndefined();
});

describe('sending a medal with Airs', () => {
  const golf = [
    {
      id: 't',
      tier: 'generic',
      kind: 'medal',
      title: 'Manglar Verde',
      eventName: 'Tour Callaway Colombia',
      airsAmount: 5,
      badgeImageUrl: null,
      artPreset: 'golf_mangrove',
    },
  ];
  async function send(result, name = '') {
    const desk = makeDesk({
      listRecipes: jest.fn(() => Promise.resolve(golf)),
      grant: jest.fn(() => Promise.resolve(result)),
    });
    const tree = await render(desk);
    await act(async () =>
      input(tree, 'Correo de la cuenta de Airs').props.onChangeText('new@example.com')
    );
    await act(async () =>
      input(tree, 'Nombre (si aún no tiene cuenta en Airs)').props.onChangeText(name)
    );
    await act(async () => press(tree, 'Otorgar galardón').props.onPress());
    return { tree, desk };
  }

  it('shows the Airs of each medal and says what happened with them', async () => {
    const released = await send({
      kind: 'airs_report',
      reportId: 'r',
      reportStatus: 'released',
      airsAmount: 5,
    });
    expect(texts(released.tree)).toContain(
      'Galardón enviado con +5 Airs. La persona recibió un correo y lo verá por reclamar en su perfil.'
    );
    const pending = await send({
      kind: 'airs_report',
      reportId: 'r',
      reportStatus: 'pending_approval',
      airsAmount: 5,
    });
    expect(texts(pending.tree)).toContain(
      'Quedó en revisión: el galardón y los +5 Airs se entregan cuando un aprobador lo confirme.'
    );
    const newcomer = await send(
      { kind: 'airs_report', reportId: 'r', reportStatus: 'awaiting_claim', airsAmount: 5 },
      'Ana Pérez'
    );
    expect(newcomer.desk.grant).toHaveBeenCalledWith(
      expect.objectContaining({ recipientName: 'Ana Pérez' })
    );
    expect(texts(newcomer.tree)).toContain(
      'La persona aún no tiene cuenta: le enviamos un correo para crearla y recibir el galardón y los +5 Airs.'
    );
  });

  it('asks for the name of someone without an account', async () => {
    const desk = makeDesk({
      listRecipes: jest.fn(() => Promise.resolve(golf)),
      grant: jest.fn(() =>
        Promise.reject(new HonorAwardRequestError(422, 'AIRS_REPORT_RECIPIENT_NAME_REQUIRED'))
      ),
    });
    const tree = await render(desk);
    await act(async () =>
      input(tree, 'Correo de la cuenta de Airs').props.onChangeText('new@example.com')
    );
    await act(async () => press(tree, 'Otorgar galardón').props.onPress());
    expect(texts(tree)).toContain(
      'Esa persona aún no tiene cuenta en Airs: escribe su nombre para enviarle el galardón.'
    );
  });
});

describe('claim codes', () => {
  const golf = [
    {
      id: 't',
      tier: 'generic',
      kind: 'medal',
      title: 'Manglar Verde',
      eventName: 'Tour Callaway Colombia',
      airsAmount: 5,
      badgeImageUrl: null,
      artPreset: 'golf_mangrove',
    },
    {
      id: 'c',
      tier: 'generic',
      kind: 'medal',
      title: 'Manglar Verde',
      eventName: 'Comunidad Swing Golf',
      airsAmount: 14,
      badgeImageUrl: null,
      artPreset: 'golf_mangrove_community',
    },
  ];
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const past = new Date(Date.now() - 86_400_000).toISOString();
  const listed = [
    {
      id: 'k1',
      recipeId: 't',
      recipeTitle: 'Manglar Verde',
      recipeEventName: 'Tour Callaway Colombia',
      hint: '4HVT',
      label: 'Torneo',
      maxRedemptions: 120,
      redemptionCount: 3,
      startsAt: past,
      expiresAt: future,
      createdAt: past,
      revokedAt: null,
    },
    {
      id: 'k2',
      recipeId: 'c',
      recipeTitle: 'Manglar Verde',
      recipeEventName: 'Comunidad Swing Golf',
      hint: 'Q9XZ',
      label: null,
      maxRedemptions: 1,
      redemptionCount: 0,
      startsAt: past,
      expiresAt: past,
      createdAt: past,
      revokedAt: null,
    },
  ];

  it('creates a code for the chosen medal and shows it once to copy', async () => {
    const Clipboard = require('expo-clipboard');
    const desk = makeDesk({
      listRecipes: jest.fn(() => Promise.resolve(golf)),
      listCodes: jest.fn(() => Promise.resolve(listed)),
    });
    const tree = await render(desk);
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['Torneo · ••••-••••-4HVT', 'Activo', 'Vencido'])
    );
    expect(texts(tree).some((line) => /^3 de 120 usos · vence /.test(line))).toBe(true);
    await act(async () => byTestID(tree, 'honor-codes-recipe-c').props.onPress());
    await act(async () =>
      input(tree, 'Nombre del código (opcional)').props.onChangeText('Clientes')
    );
    await act(async () => input(tree, 'Personas que pueden usarlo').props.onChangeText('500'));
    await act(async () => input(tree, 'Días de vigencia').props.onChangeText('30'));
    await act(async () => press(tree, 'Crear código').props.onPress());
    expect(desk.createCode).toHaveBeenCalledWith({
      recipeId: 'c',
      label: 'Clientes',
      maxRedemptions: 500,
      validDays: 30,
    });
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'ABCD-EFGH-JKMN',
        'Guárdalo ahora: por seguridad no lo volveremos a mostrar.',
      ])
    );
    await act(async () => press(tree, 'Copiar').props.onPress());
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ABCD-EFGH-JKMN');
    expect(texts(tree)).toContain('Copiado');
    expect(desk.listCodes).toHaveBeenCalledTimes(2);
  });

  it('refuses limits out of range and revokes only active codes', async () => {
    const desk = makeDesk({
      listRecipes: jest.fn(() => Promise.resolve(golf)),
      listCodes: jest.fn(() => Promise.resolve(listed)),
    });
    const tree = await render(desk);
    await act(async () => input(tree, 'Días de vigencia').props.onChangeText('400'));
    await act(async () => press(tree, 'Crear código').props.onPress());
    expect(desk.createCode).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Usos: de 1 a 10.000. Vigencia: de 1 a 365 días.');
    expect(press(tree, 'Revocar Q9XZ')).toBeUndefined();
    await act(async () => press(tree, 'Revocar 4HVT').props.onPress());
    expect(desk.revokeCode).toHaveBeenCalledWith('k1');
  });
});
