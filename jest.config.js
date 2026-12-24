/** 순수 TS 패키지 테스트. 앱(apps/mobile) 테스트는 M5에서 jest-expo로 따로 구성한다. */
/** @type {import('jest').Config} */
module.exports = {
  projects: ['<rootDir>/packages/shared', '<rootDir>/packages/reco', '<rootDir>/supabase/functions/_shared', '<rootDir>/scripts'],
};
