import { runDeleteAccount, type AccountDeps } from './delete.ts';

function deps(over: Partial<AccountDeps> = {}) {
  const deleted: string[] = [];
  const d: AccountDeps = {
    userIdFromJwt: async (jwt) => (jwt === 'user-jwt' ? 'u1' : null),
    deleteUser: async (id) => {
      deleted.push(id);
    },
    ...over,
  };
  return { d, deleted };
}

describe('계정 삭제', () => {
  it('사용자 토큰이면 그 사용자만 지운다', async () => {
    const { d, deleted } = deps();
    const r = await runDeleteAccount('Bearer user-jwt', d);
    expect(r).toEqual({ status: 200, body: { deleted: true } });
    expect(deleted).toEqual(['u1']);
  });

  it('Authorization이 없거나 Bearer가 아니면 401', async () => {
    const { d, deleted } = deps();
    expect((await runDeleteAccount(null, d)).status).toBe(401);
    expect((await runDeleteAccount('user-jwt', d)).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it('사용자를 찾지 못하는 토큰(anon 키 등)은 401', async () => {
    const { d, deleted } = deps();
    expect((await runDeleteAccount('Bearer anon-key', d)).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it('토큰 검증이 throw해도 401', async () => {
    const { d, deleted } = deps({
      userIdFromJwt: async () => {
        throw new Error('network');
      },
    });
    expect((await runDeleteAccount('Bearer user-jwt', d)).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it('삭제가 실패하면 500과 이유', async () => {
    const { d } = deps({
      deleteUser: async () => {
        throw new Error('boom');
      },
    });
    expect(await runDeleteAccount('Bearer user-jwt', d)).toEqual({ status: 500, body: { error: 'boom' } });
  });
});
