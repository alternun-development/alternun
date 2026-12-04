/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-floating-promises */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { RoleAccessModal } from '../RoleAccessModal';

jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, _params?: unknown, fallback?: string) => fallback ?? key,
  }),
}));

const colors = { accent: '#1de9b6', muted: '#999', text: '#fff', card: '#000', border: '#333' };

function render(element: React.JSX.Element): ReactTestRenderer {
  let renderer: ReactTestRenderer | undefined;
  act(() => {
    renderer = create(element);
  });
  return renderer!;
}

function texts(renderer: ReactTestRenderer): string[] {
  const collect = (node: unknown): string[] => {
    if (typeof node === 'string') return [node];
    if (Array.isArray(node)) return node.flatMap(collect);
    if (node && typeof node === 'object' && 'children' in node)
      return collect((node as { children: unknown }).children);
    return [];
  };
  return collect(renderer.toJSON());
}

const scope = (overrides: Record<string, unknown>) => ({
  role: 'project_moderator',
  enterpriseId: 'e1',
  enterpriseSlug: 'hoteles-taybo',
  projectId: null,
  projectSlug: null,
  enterpriseName: 'Hoteles Taybo',
  projectName: null,
  ...overrides,
});

describe('RoleAccessModal', () => {
  it('lists the companies and projects of each role, companies first and without repeats', () => {
    const tree = render(
      <RoleAccessModal
        visible
        roles={['project_moderator']}
        scopes={[
          scope({ projectId: 'p1', projectSlug: 'fundacion-rio-gaira', projectName: 'Río Gaira' }),
          scope({}),
          scope({}),
          scope({ projectId: 'p2', projectSlug: 'eco-turismo', projectName: null }),
          scope({ role: 'sub_admin', enterpriseId: 'e2', enterpriseName: 'Otra' }),
        ]}
        colors={colors}
        onClose={() => undefined}
      />
    );
    const shown = texts(tree);
    expect(shown).toEqual([
      'Where you have access',
      'project_moderator',
      'Hoteles Taybo',
      'The whole company and its projects',
      'Río Gaira',
      'Hoteles Taybo',
      'eco-turismo',
      'Hoteles Taybo',
    ]);
    expect(shown).not.toContain('Otra');
  });

  it('shows global access for an Alternun role and an empty note for a role without scopes', () => {
    const tree = render(
      <RoleAccessModal
        visible
        roles={['platform_owner', 'project_moderator']}
        scopes={[]}
        colors={colors}
        onClose={() => undefined}
      />
    );
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'Every project and company',
        'Alternun-wide role',
        'No projects assigned yet',
        'A project or company admin assigns them.',
      ])
    );
  });

  it('falls back to slugs and ids when the API sends no names, and closes', () => {
    const onClose = jest.fn();
    const tree = render(
      <RoleAccessModal
        visible
        roles={['partner_operator']}
        scopes={[
          scope({ role: 'partner_operator', enterpriseName: undefined }),
          scope({
            role: 'partner_operator',
            enterpriseId: 'e9',
            enterpriseSlug: null,
            enterpriseName: null,
            projectId: 'p9',
          }),
        ]}
        colors={colors}
        onClose={onClose}
      />
    );
    expect(texts(tree)).toEqual(expect.arrayContaining(['hoteles-taybo', 'p9', 'e9']));
    act(() => tree.root.findByProps({ testID: 'role-access-close' }).props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
