/** Edge Function 공용 코드(Deno 호환 순수 TS) 테스트. 상대 import에 .ts 확장자를 쓴다. */
/** @type {import('jest').Config} */
module.exports = {
  displayName: 'shared',
  testEnvironment: 'node',
  roots: ['<rootDir>/ingest', '<rootDir>/eligibility', '<rootDir>/push', '<rootDir>/geo', '<rootDir>/account'],
  transform: { '^.+\\.ts$': ['ts-jest', { isolatedModules: true }] },
};
