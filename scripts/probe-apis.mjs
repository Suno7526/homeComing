// 공식 API 응답 샘플을 fixtures/로 저장하는 일회성 점검 스크립트.
// 실행: node --env-file=.env scripts/probe-apis.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const raw = process.env.DATA_GO_KR_KEY ?? process.env.DATA_GO_KR_SERVICE_KEY;
if (!raw) throw new Error('DATA_GO_KR_KEY가 .env에 없습니다');
const key = raw.includes('%') ? decodeURIComponent(raw) : raw;

const now = new Date();
const ym = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
const ymd = (d) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
const shift = (days) => new Date(now.getTime() + days * 86400000);

const probes = [
  {
    name: 'myhome-rent',
    url: 'https://apis.data.go.kr/1613000/HWSPR02/rsdtRcritNtcList',
    params: { serviceKey: key, numOfRows: '100', pageNo: '1', yearMtBegin: ym(shift(-31)), yearMtEnd: ym(now) },
  },
  {
    name: 'myhome-sale',
    url: 'https://apis.data.go.kr/1613000/HWSPR02/ltRsdtRcritNtcList',
    params: { serviceKey: key, numOfRows: '100', pageNo: '1', yearMtBegin: ym(shift(-31)), yearMtEnd: ym(now) },
  },
  {
    name: 'lh-list',
    url: 'https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1',
    params: { ServiceKey: key, PG_SZ: '50', PAGE: '1', PAN_NT_ST_DT: ymd(shift(-30)), CLSG_DT: ymd(shift(60)), UPP_AIS_TP_CD: '06' },
  },
];

await mkdir('fixtures', { recursive: true });
const results = {};
for (const p of probes) {
  const qs = new URLSearchParams(p.params).toString();
  const res = await fetch(`${p.url}?${qs}`);
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { nonJson: text.slice(0, 500) }; }
  results[p.name] = { status: res.status, body };
  await writeFile(`fixtures/${p.name}.json`, JSON.stringify(body, null, 2));
  console.log(p.name, res.status, text.slice(0, 160).replace(/\s+/g, ' '));
}

// LH 상세: 목록 첫 공고의 식별자를 써서 호출
const lhBody = results['lh-list']?.body;
const lhItems = Array.isArray(lhBody) ? lhBody.flatMap((b) => b.dsList ?? []) : [];
const first = lhItems[0];
if (first) {
  console.log('lh-list item keys:', Object.keys(first).join(','));
  const params = {
    serviceKey: key,
    SPL_INF_TP_CD: first.SPL_INF_TP_CD ?? '',
    CCR_CNNT_SYS_DS_CD: first.CCR_CNNT_SYS_DS_CD ?? '',
    PAN_ID: first.PAN_ID ?? '',
    UPP_AIS_TP_CD: first.UPP_AIS_TP_CD ?? '06',
    AIS_TP_CD: first.AIS_TP_CD ?? '',
  };
  for (const [name, url] of [
    ['lh-detail', 'https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1'],
    ['lh-supply', 'https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1'],
  ]) {
    const res = await fetch(`${url}?${new URLSearchParams(params)}`);
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { nonJson: text.slice(0, 500) }; }
    await writeFile(`fixtures/${name}.json`, JSON.stringify(body, null, 2));
    console.log(name, res.status, text.slice(0, 160).replace(/\s+/g, ' '));
  }
}
