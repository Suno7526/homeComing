// 목록 카드의 당첨 가능성. 카드를 받을 때 경쟁률 묶음을 함께 받아 두고(나중에 끼어들어 화면이 밀리지 않게),
// 사용자 조건에 맞는 유형 고르기는 기기에서 한다 (@homecoming/reco).
import { chanceTag, estimateChance, type ChanceRow } from '@homecoming/reco';
import type { ProfileAnswers } from '@homecoming/shared';

import type { ListItem } from './notices';
import { supabase } from './supabase';

/** 서버 함수 notice_chances가 한 번에 받는 공고 수 */
const CHUNK = 100;
/** 경쟁률은 덤이라 이보다 오래 걸리면 기다리지 않고 카드부터 보여 준다 */
const WAIT_MS = 1500;

/** bigint·numeric은 문자열로 올 수 있다 */
export function toChanceRow(r: ChanceRow): ChanceRow {
  return {
    ...r,
    median_rate: r.median_rate === null ? null : Number(r.median_rate),
    min_rate: r.min_rate === null ? null : Number(r.min_rate),
    max_rate: r.max_rate === null ? null : Number(r.max_rate),
  };
}

export async function fetchChances(ids: readonly string[]): Promise<Map<string, ChanceRow[]>> {
  const out = new Map<string, ChanceRow[]>();
  if (!ids.length) return out;
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
  const all = Promise.all(chunks.map((c) => supabase.rpc('notice_chances', { p_notice_ids: c })));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS);
  });
  try {
    // 실패하거나 늦어도 카드는 보인다
    for (const res of (await Promise.race([all, late])) ?? []) {
      for (const { notice_id, ...row } of (res.data ?? []) as (ChanceRow & { notice_id: string })[]) {
        out.set(notice_id, [...(out.get(notice_id) ?? []), toChanceRow(row)]);
      }
    }
  } catch {
    out.clear();
  } finally {
    clearTimeout(timer);
  }
  return out;
}

export async function withChances(items: ListItem[]): Promise<ListItem[]> {
  const chances = await fetchChances(items.map((n) => n.id));
  return items.map((n) => ({ ...n, chance: chances.get(n.id) }));
}

export type CardTag = { label: string; kind: 'status' | 'fit' };

/** 카드에 붙일 당첨 가능성 한 마디. 자료가 없거나 접수가 끝난 공고는 빈 배열 */
export function chanceTags(n: ListItem, profile: ProfileAnswers | null, now: Date): CardTag[] {
  if (!n.chance?.length || (n.endsAt && new Date(n.endsAt) < now)) return [];
  const r = estimateChance(
    n.chance,
    profile && { birth_year: profile.birth_year ?? null, marital_status: profile.marital_status ?? null, marriage_years: profile.marriage_years ?? null },
    now,
  );
  return r ? [chanceTag(r)] : [];
}
