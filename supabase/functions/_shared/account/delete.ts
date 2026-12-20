// 계정 삭제 (M6 후속). 앱 사용자가 자기 익명 auth 사용자를 지운다.
// 사용자 테이블은 모두 auth.users(id) on delete cascade라 계정을 지우면 남은 데이터도 같이 지워진다.
// Deno·Node 양쪽에서 돌도록 순수 TS로 두고, Supabase 호출은 deps로 받는다.

export interface AccountDeps {
  /** 사용자 JWT를 검증해 사용자 id를 돌려준다. 유효하지 않으면 null */
  userIdFromJwt(jwt: string): Promise<string | null>;
  /** service_role로 auth 사용자를 지운다. 실패하면 throw */
  deleteUser(userId: string): Promise<void>;
}

export interface AccountResult {
  status: number;
  body: { deleted: true } | { error: string };
}

const BEARER = /^Bearer\s+(\S+)$/i;

export async function runDeleteAccount(authHeader: string | null, deps: AccountDeps): Promise<AccountResult> {
  const jwt = BEARER.exec(authHeader ?? '')?.[1];
  if (!jwt) return { status: 401, body: { error: 'unauthorized' } };

  let userId: string | null;
  try {
    userId = await deps.userIdFromJwt(jwt);
  } catch {
    userId = null;
  }
  // anon 키·service_role 키는 사용자 토큰이 아니라 여기서 걸러진다
  if (!userId) return { status: 401, body: { error: 'unauthorized' } };

  try {
    await deps.deleteUser(userId);
  } catch (e) {
    return { status: 500, body: { error: e instanceof Error ? e.message : 'delete failed' } };
  }
  return { status: 200, body: { deleted: true } };
}
