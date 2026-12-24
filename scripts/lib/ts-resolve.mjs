// 확장자 없는 상대 import('./behavior')를 .ts로 찾아 준다. 앱 패키지 소스를 빌드 없이 node로 돌리려고 쓴다: node --import ./scripts/lib/ts-resolve.mjs …
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.{1,2}\//.test(specifier) && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier.replace(/\.config$/, ''))) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
