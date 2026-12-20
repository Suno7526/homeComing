import { buildMessages, kstTime, pushText, runSendPushes, type DuePush, type ExpoClient, type PushStore, type Ticket } from './send.ts';

const due = (over: Partial<DuePush> = {}): DuePush => ({
  id: 'p1',
  notice_id: 'n1',
  kind: 'd1',
  title: '부천시 행복주택 예비입주자 모집',
  agency_name: 'LH',
  starts_at: '2027-03-10T01:00:00Z', // 10:00 KST
  ends_at: '2027-03-12T09:00:00Z', // 18:00 KST
  tokens: ['ExponentPushToken[a]'],
  ...over,
});

describe('문구', () => {
  it('시각은 KST 오전·오후, 날짜만 있는 일정은 시각 생략', () => {
    expect(kstTime('2027-03-10T01:00:00Z')).toBe('오전 10시');
    expect(kstTime('2027-03-12T09:30:00Z')).toBe('오후 6시 30분');
    expect(kstTime('2027-03-09T15:00:00Z')).toBeNull(); // 00:00 KST
    expect(kstTime('2027-03-12T14:59:00Z')).toBeNull(); // 23:59 KST
  });
  it.each([
    ['d3', '3일 뒤 접수가 시작돼요'],
    ['d1', '내일 오전 10시 접수가 시작돼요'],
    ['d0', '오늘 오전 10시부터 접수해요'],
    ['close_d1', '내일 오후 6시 접수 마감이에요'],
    ['schedule_changed', '접수 일정이 바뀌었어요'],
  ] as const)('%s → %s', (kind, title) => {
    expect(pushText(due({ kind })).title).toBe(title);
  });
  it('일정 변경은 새 접수 기간을 본문에', () => {
    expect(pushText(due({ kind: 'schedule_changed' })).body).toMatch(/3월 10일~3월 12일$/);
  });
  it('긴 공고명은 자른다', () => {
    expect(pushText(due({ title: '가'.repeat(80) })).body.length).toBeLessThanOrEqual(60);
  });
  it('딥링크와 안드로이드 채널', () => {
    const m = buildMessages(due())[0]!;
    expect(m.data.url).toBe('jibalim://notice/n1');
    expect(m.channelId).toBe('notices');
  });
});

function fakes(opts: { send?: ExpoClient['send']; receipts?: ExpoClient['receipts']; claim?: DuePush[]; unreceipted?: { id: string; tickets: Ticket[] }[] }) {
  const log: string[] = [];
  const store: PushStore = {
    claim: async () => opts.claim ?? [],
    markSent: async (id, t) => void log.push(`sent:${id}:${t.map((x) => x.ticket ?? x.error).join('|')}`),
    markFailed: async (id, e) => void log.push(`failed:${id}:${e}`),
    unreceipted: async () => opts.unreceipted ?? [],
    saveReceipt: async (id, s) => void log.push(`receipt:${id}:${s}`),
    disableTokens: async (t) => void log.push(`disable:${t.join('|')}`),
  };
  const expo: ExpoClient = {
    send: opts.send ?? (async (ms) => ms.map((_, i) => ({ status: 'ok' as const, id: `t${i}` }))),
    receipts: opts.receipts ?? (async () => ({})),
  };
  return { store, expo, log };
}

describe('runSendPushes', () => {
  it('토큰마다 보내고 티켓을 저장한다', async () => {
    const { store, expo, log } = fakes({ claim: [due({ tokens: ['ExponentPushToken[a]', 'ExponentPushToken[b]'] })] });
    const s = await runSendPushes(store, expo);
    expect(log).toEqual(['sent:p1:t0|t1']);
    expect(s).toMatchObject({ claimed: 1, sent: 1, failed: 0 });
  });

  it('토큰이 없으면 실패로 닫는다', async () => {
    const { store, expo, log } = fakes({ claim: [due({ tokens: [] })] });
    await runSendPushes(store, expo);
    expect(log).toEqual(['failed:p1:no_token']);
  });

  it('DeviceNotRegistered 티켓: 그 토큰을 끄고, 다른 토큰이 성공하면 보낸 것으로', async () => {
    const { store, expo, log } = fakes({
      claim: [due({ tokens: ['ExponentPushToken[dead]', 'ExponentPushToken[ok]'] })],
      send: async () => [
        { status: 'error', details: { error: 'DeviceNotRegistered' } },
        { status: 'ok', id: 't1' },
      ],
    });
    const s = await runSendPushes(store, expo);
    expect(log).toEqual(['sent:p1:DeviceNotRegistered|t1', 'disable:ExponentPushToken[dead]']);
    expect(s.tokens_disabled).toBe(1);
  });

  it('Expo 호출이 실패하면 상태를 바꾸지 않는다 (다음 회차가 다시 보낸다)', async () => {
    const { store, expo, log } = fakes({ claim: [due()], send: async () => Promise.reject(new Error('503')) });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const s = await runSendPushes(store, expo);
    expect(log).toEqual([]);
    expect(s.sent + s.failed).toBe(0);
  });

  it('영수증: 다 오면 기록, 아직 없으면 다음 회차, 무효 토큰은 끈다', async () => {
    const { store, expo, log } = fakes({
      unreceipted: [
        { id: 'a', tickets: [{ token: 'ExponentPushToken[a]', ticket: 'ta' }] },
        { id: 'b', tickets: [{ token: 'ExponentPushToken[b]', ticket: 'tb' }] },
        { id: 'c', tickets: [{ token: 'ExponentPushToken[c]', ticket: 'tc' }] },
      ],
      receipts: async () => ({ ta: { status: 'ok' }, tb: { status: 'error', details: { error: 'DeviceNotRegistered' } } }),
    });
    const s = await runSendPushes(store, expo);
    expect(log).toEqual(['receipt:a:ok', 'receipt:b:error:DeviceNotRegistered', 'disable:ExponentPushToken[b]']);
    expect(s.receipts_checked).toBe(2);
  });
});
