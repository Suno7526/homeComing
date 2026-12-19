// 테스트 전용 도우미 (Jest에서만 import). 실제 API 응답 샘플은 저장소 루트 fixtures/에 있다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function loadFixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '..', 'fixtures', `${name}.json`), 'utf8')) as T;
}

export function loadTextFixture(file: string): string {
  return readFileSync(join(__dirname, '..', '..', '..', '..', 'fixtures', file), 'utf8');
}
