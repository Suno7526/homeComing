// 카드·목록·상세 아래 바가 함께 쓰는 접수 상태 한 마디. 급한 것만 urgent 색, 나머지는 조용하게.
import { shortDate, type ColorToken, type DdayInfo } from '@homecoming/shared';

export function statusText(info: DdayInfo, startsAt: string | null): { text: string; tone: ColorToken } {
  if (info.phase === 'urgent') return { text: info.days === 0 ? '오늘 마감' : info.days === 1 ? '내일 마감' : `${info.days}일 뒤 마감`, tone: 'urgent' };
  if (info.phase === 'open') return { text: info.days === null ? '접수 중' : `${info.days}일 뒤 마감`, tone: 'textSecondary' };
  if (info.phase === 'upcoming' && startsAt) return { text: info.days === 0 ? '오늘 접수 시작' : `${shortDate(startsAt)} 접수 시작`, tone: 'textSecondary' };
  return { text: info.label, tone: 'textSecondary' };
}
