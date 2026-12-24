/** 점검 스크립트의 순수 함수 테스트. 상대 import에 .ts 확장자를 쓴다. */
/** @type {import('jest').Config} */
module.exports = {
  displayName: 'scripts',
  testEnvironment: 'node',
  roots: ['<rootDir>/lib'],
  transform: { '^.+\\.ts$': ['ts-jest', { isolatedModules: true }] },
};
