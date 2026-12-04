/* eslint-disable */
import 'reflect-metadata';
import assert = require('node:assert/strict');
import { test } from 'node:test';
import { MarketplaceAdminRepository } from '../src/modules/marketplace/marketplace.repository';
import {
  addMembershipGroups,
  membershipRolesForEmail,
} from '../src/modules/authentik/membership-groups';
import { AuthentikService } from '../src/modules/authentik/authentik.service';

type Call = { table: string; ops: Array<[string, ...unknown[]]> };

/** Chainable fake: each `from(table)` query resolves to the next queued result for that table. */
function fakeClient(results: Record<string, Array<{ data: unknown; error?: unknown }>>) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      const call: Call = { table, ops: [] };
      calls.push(call);
      const builder: Record<string, unknown> = {};
      for (const op of ['select', 'eq', 'ilike', 'in', 'order', 'limit']) {
        builder[op] = (...args: unknown[]) => {
          call.ops.push([op, ...args]);
          return builder;
        };
      }
      builder.then = (
        resolve: (value: unknown) => unknown,
        reject: (error: unknown) => unknown
      ) => {
        const next = results[table]?.shift();
        if (!next)
          return Promise.reject(new Error(`no result queued for ${table}`)).then(resolve, reject);
        return Promise.resolve({ data: next.data, error: next.error ?? null }).then(
          resolve,
          reject
        );
      };
      return builder;
    },
  };
  return { client, calls };
}

test('the panel login keeps its id when it holds memberships of its own', async () => {
  const { client, calls } = fakeClient({ project_memberships: [{ data: [{ id: 'm1' }] }] });
  const repository = new MarketplaceAdminRepository(client as never);
  assert.equal(await repository.linkedMemberSubject('iss', 'authentik-uuid', 'a@b.co'), null);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].ops.slice(1, 4), [
    ['eq', 'member_issuer', 'iss'],
    ['eq', 'member_subject', 'authentik-uuid'],
    ['eq', 'status', 'active'],
  ]);
});

test('the panel login finds the memberships of the verified app account with its email', async () => {
  const { client, calls } = fakeClient({
    project_memberships: [{ data: [] }, { data: [{ member_subject: 'app-user-1' }] }],
    users: [{ data: [{ id: 'app-user-1' }] }],
  });
  const repository = new MarketplaceAdminRepository(client as never);
  assert.equal(
    await repository.linkedMemberSubject('iss', 'authentik-uuid', 'mod_1@b.co'),
    'app-user-1'
  );
  const users = calls[1];
  assert.equal(users.table, 'users');
  assert.deepEqual(users.ops.slice(1, 3), [
    ['eq', 'email_verified', true],
    ['ilike', 'email', 'mod\\_1@b.co'],
  ]);
  const linked = calls[2];
  assert.deepEqual(linked.ops.slice(1, 4), [
    ['eq', 'member_issuer', 'iss'],
    ['eq', 'status', 'active'],
    ['in', 'member_user_id', ['app-user-1']],
  ]);
});

test('the panel login stays unchanged when no verified app account has its email', async () => {
  const { client, calls } = fakeClient({
    project_memberships: [{ data: [] }],
    users: [{ data: [] }],
  });
  const repository = new MarketplaceAdminRepository(client as never);
  assert.equal(await repository.linkedMemberSubject('iss', 'authentik-uuid', 'a@b.co'), null);
  assert.equal(calls.length, 2);
});

test('membership roles of an email keep only the roles that have an Authentik group', async () => {
  const { client, calls } = fakeClient({
    users: [{ data: [{ id: 'u1' }, { id: 'u2' }] }],
    project_memberships: [
      {
        data: [
          { role: 'project_moderator' },
          { role: 'project_moderator' },
          { role: 'sub_admin' },
          { role: 'platform_owner' },
        ],
      },
    ],
  });
  assert.deepEqual(await membershipRolesForEmail(client as never, 'a@b.co'), [
    'project_moderator',
    'sub_admin',
  ]);
  assert.deepEqual(calls[1].ops.at(-1), ['in', 'member_user_id', ['u1', 'u2']]);
});

test('membership roles of an email without a verified app account are empty', async () => {
  const { client, calls } = fakeClient({ users: [{ data: [] }] });
  assert.deepEqual(await membershipRolesForEmail(client as never, 'a@b.co'), []);
  assert.equal(calls.length, 1);
});

test('membership roles fail loudly when the database fails', async () => {
  const { client } = fakeClient({ users: [{ data: null, error: { message: 'down' } }] });
  await assert.rejects(membershipRolesForEmail(client as never, 'a@b.co'), /down/);
});

test('a new Authentik account joins the group of each membership role', async () => {
  const added: string[] = [];
  const results = await addMembershipGroups(
    {
      rolesForEmail: async () => ['project_moderator', 'sub_admin'],
      groupSync: {
        add: async (email, role) => {
          added.push(`${email}:${role}`);
          return 'added';
        },
        remove: async () => 'skipped',
      },
    },
    'mod@b.co'
  );
  assert.deepEqual(added, ['mod@b.co:project_moderator', 'mod@b.co:sub_admin']);
  assert.deepEqual(results, ['added', 'added']);
});

function webhookService(roles: () => Promise<string[]>) {
  const service = new AuthentikService();
  const added: string[] = [];
  service.rolesForEmail = roles as never;
  service.groupSync = {
    add: async (email, role) => {
      added.push(`${email}:${role}`);
      return 'added';
    },
    remove: async () => 'skipped',
  };
  return { service, added };
}

test('the Authentik webhook adds membership groups only when an account is created', async () => {
  const { service, added } = webhookService(async () => ['project_moderator']);
  const user = { uuid: 'u1', email: 'mod@b.co', type: 'internal' };
  await service.handleWebhookEvent({
    action: 'model_updated',
    model: 'authentik_core.user',
    body: user,
  } as never);
  assert.deepEqual(added, []);
  await service.handleWebhookEvent({
    action: 'model_created',
    model: 'authentik_core.user',
    body: user,
  } as never);
  assert.deepEqual(added, ['mod@b.co:project_moderator']);
  await service.handleWebhookEvent({
    action: 'model_created',
    model: 'authentik_core.user',
    body: { ...user, type: 'service_account' },
  } as never);
  assert.equal(added.length, 1);
});

test('the Authentik webhook survives a failed membership lookup', async () => {
  const { service, added } = webhookService(async () => {
    throw new Error('database down');
  });
  await service.handleWebhookEvent({
    action: 'model_created',
    model: 'authentik_core.user',
    body: { uuid: 'u1', email: 'mod@b.co', type: 'internal' },
  } as never);
  assert.deepEqual(added, []);
});

test('the panel desk needs the grant right on the enterprise and follows the app desk rules', async () => {
  const {
    HonorAwardAdminDeskController,
  } = require('../src/modules/marketplace/honor-award.controller');
  const calls: unknown[][] = [];
  const controller = new HonorAwardAdminDeskController({
    deskForEnterprise: async (...args: unknown[]) => {
      calls.push(['desk', ...args]);
      return 'desk';
    },
    grantFromEnterprise: async (...args: unknown[]) => {
      calls.push(['grant', ...args]);
      return 'granted';
    },
  });
  const principal = { sub: 'moderator' };
  const request = { adminPrincipal: principal, id: 'request-1', headers: {} };
  assert.equal(await controller.desk(request, 'e1'), 'desk');
  assert.equal(
    await controller.grant(request, 'e1', { email: 'guest@b.co', nights: 2 }),
    'granted'
  );
  assert.deepEqual(calls[0].slice(0, 2), ['desk', principal]);
  assert.equal(calls[0][3], 'e1');
  assert.deepEqual(calls[1].slice(3), ['e1', { email: 'guest@b.co', nights: 2 }]);
  for (const handler of [controller.desk, controller.grant]) {
    assert.deepEqual(Reflect.getMetadata('marketplace:authorization', handler), {
      permission: 'honor_awards:grant',
      scope: 'enterprise',
    });
  }
});
