// 예약 푸시 발송 (M7). Edge Function send-due-pushes가 5분마다 부른다 (migrations/20261220000300_push.sql).
// 1) claim_due_pushes로 보낼 것을 점유 → 토큰마다 Expo 메시지 → 티켓 저장
// 2) 15분 지난 티켓의 영수증을 확인 → DeviceNotRegistered 토큰은 끈다
// DB·Expo 호출은 PushStore·ExpoClient로 주입한다 (테스트는 가짜로).

export type PushKind = 'd3' | 'd1' | 'd0' | 'close_d1' | 'schedule_changed' | 'cancelled' | 'digest';

export interface DuePush {
  id: string;
  notice_id: string;
  kind: PushKind;
  title: string;
  agency_name: string;
  starts_at: string | null;
  ends_at: string | null;
  tokens: string[];
}

export interface Ticket {
  token: string;
  ticket: string | null;
  error?: string;
}

export interface SentPush {
  id: string;
  tickets: Ticket[];
}

export interface PushStore {
  claim(limit: number): Promise<DuePush[]>;
  markSent(id: string, tickets: Ticket[]): Promise<void>;
  markFailed(id: string, error: string, tickets?: Ticket[]): Promise<void>;
  /** 보낸 지 15분이 지났고 영수증을 아직 확인하지 않은 것 */
  unreceipted(limit: number): Promise<SentPush[]>;
  saveReceipt(id: string, status: string): Promise<void>;
  disableTokens(tokens: string[]): Promise<void>;
}

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  channelId: string;
  data: { url: string; notice_id: string; kind: PushKind; push_id: string };
}

export type ExpoTicket = { status: 'ok'; id: string } | { status: 'error'; message?: string; details?: { error?: string } };
export type ExpoReceipt = { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } };

export interface ExpoClient {
  send(messages: ExpoMessage[]): Promise<ExpoTicket[]>;
  receipts(ids: string[]): Promise<Record<string, ExpoReceipt>>;
}

/** 앱이 만든 안드로이드 알림 채널 (apps/mobile/src/data/push.ts) */
export const ANDROID_CHANNEL = 'notices';
const SEND_CHUNK = 100;
const RECEIPT_CHUNK = 300;

// ───────── 문구 ─────────

const KST = 9 * 60 * 60 * 1000;

function kstParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + KST);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

/** "오전 10시", "오후 6시 30분". 자정·23:59(날짜만 있는 일정)는 null */
export function kstTime(iso: string | null): string | null {
  if (!iso) return null;
  const { hour, minute } = kstParts(iso);
  if (hour === 0 && minute === 0) return null;
  if (hour === 23 && minute === 59) return null;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour < 12 ? '오전' : '오후'} ${h12}시${minute ? ` ${minute}분` : ''}`;
}

export function kstDate(iso: string): string {
  const { month, day } = kstParts(iso);
  return `${month}월 ${day}일`;
}

const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** 알림 제목·본문. 제목은 할 일, 본문은 어떤 공고인지 */
export function pushText(p: Pick<DuePush, 'kind' | 'title' | 'starts_at' | 'ends_at'>): { title: string; body: string } {
  const name = clip(p.title);
  const startTime = kstTime(p.starts_at);
  const endTime = kstTime(p.ends_at);
  switch (p.kind) {
    case 'd3':
      return { title: '3일 뒤 접수가 시작돼요', body: `${name} · 서류를 미리 챙겨 두세요` };
    case 'd1':
      return { title: `내일${startTime ? ` ${startTime}` : ''} 접수가 시작돼요`, body: name };
    case 'd0':
      return { title: `오늘${startTime ? ` ${startTime}부터` : ''} 접수해요`, body: name };
    case 'close_d1':
      return { title: `내일${endTime ? ` ${endTime}` : ''} 접수 마감이에요`, body: `${name} · 아직 신청 전이라면 서둘러 주세요` };
    case 'schedule_changed': {
      const range = p.starts_at && p.ends_at ? ` · ${kstDate(p.starts_at)}~${kstDate(p.ends_at)}` : '';
      return { title: '접수 일정이 바뀌었어요', body: `${name}${range}` };
    }
    default:
      return { title: '알림 받는 공고 소식이 있어요', body: name };
  }
}

export function buildMessages(p: DuePush): ExpoMessage[] {
  const { title, body } = pushText(p);
  return p.tokens.map((to) => ({
    to,
    title,
    body,
    sound: 'default',
    channelId: ANDROID_CHANNEL,
    data: { url: `jibalim://notice/${p.notice_id}`, notice_id: p.notice_id, kind: p.kind, push_id: p.id },
  }));
}

// ───────── 실행 ─────────

export interface SendStats {
  claimed: number;
  sent: number;
  failed: number;
  receipts_checked: number;
  tokens_disabled: number;
}

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const deadToken = (e: { details?: { error?: string } }) => e.details?.error === 'DeviceNotRegistered';

export async function runSendPushes(store: PushStore, expo: ExpoClient, opts: { limit?: number } = {}): Promise<SendStats> {
  const stats: SendStats = { claimed: 0, sent: 0, failed: 0, receipts_checked: 0, tokens_disabled: 0 };
  const dead = new Set<string>();

  const due = await store.claim(opts.limit ?? 200);
  stats.claimed = due.length;

  const queue: { push: DuePush; message: ExpoMessage }[] = [];
  for (const p of due) {
    if (p.tokens.length === 0) {
      await store.markFailed(p.id, 'no_token');
      stats.failed += 1;
      continue;
    }
    for (const message of buildMessages(p)) queue.push({ push: p, message });
  }

  const tickets = new Map<string, Ticket[]>();
  const unsent = new Set<string>();
  for (const part of chunks(queue, SEND_CHUNK)) {
    let res: ExpoTicket[];
    try {
      res = await expo.send(part.map((q) => q.message));
    } catch (e) {
      // 이 묶음은 보내지 못했다 → 상태는 pending 그대로, 점유가 풀리면(10분) 다음 회차가 다시 보낸다
      console.error(JSON.stringify({ fn: 'send-due-pushes', event: 'expo_send_failed', error: String(e) }));
      for (const q of part) unsent.add(q.push.id);
      continue;
    }
    part.forEach((q, i) => {
      const t = res[i];
      const list = tickets.get(q.push.id) ?? [];
      if (t?.status === 'ok') list.push({ token: q.message.to, ticket: t.id });
      else {
        list.push({ token: q.message.to, ticket: null, error: t?.details?.error ?? t?.message ?? 'unknown' });
        if (t && deadToken(t)) dead.add(q.message.to);
      }
      tickets.set(q.push.id, list);
    });
  }

  for (const [id, list] of tickets) {
    if (list.some((t) => t.ticket)) {
      await store.markSent(id, list);
      stats.sent += 1;
    } else if (!unsent.has(id)) {
      await store.markFailed(id, list[0]?.error ?? 'unknown', list);
      stats.failed += 1;
    }
  }

  // 영수증 (토큰이 여럿인 알림도 있어 알림 100개씩 = 티켓 약 300개)
  const sent = await store.unreceipted(1000);
  for (const part of chunks(sent, RECEIPT_CHUNK / 3)) {
    const ids = part.flatMap((s) => s.tickets.map((t) => t.ticket).filter((x): x is string => !!x));
    let receipts: Record<string, ExpoReceipt> = {};
    if (ids.length) {
      try {
        receipts = await expo.receipts(ids);
      } catch (e) {
        console.error(JSON.stringify({ fn: 'send-due-pushes', event: 'expo_receipts_failed', error: String(e) }));
        break;
      }
    }
    for (const s of part) {
      const errors: string[] = [];
      let pending = false;
      for (const t of s.tickets) {
        if (!t.ticket) continue;
        const r = receipts[t.ticket];
        if (!r) pending = true;
        else if (r.status === 'error') {
          errors.push(r.details?.error ?? r.message ?? 'unknown');
          if (deadToken(r)) dead.add(t.token);
        }
      }
      if (pending) continue; // Expo가 아직 영수증을 만들지 않았다 → 다음 회차
      await store.saveReceipt(s.id, errors.length ? `error:${[...new Set(errors)].join(',')}` : 'ok');
      stats.receipts_checked += 1;
    }
  }

  if (dead.size) {
    await store.disableTokens([...dead]);
    stats.tokens_disabled = dead.size;
  }
  return stats;
}
