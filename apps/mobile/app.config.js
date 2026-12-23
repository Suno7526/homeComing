// app.json에 안드로이드 알림(Firebase)·지도(구글 지도) 키를 붙인다. 키가 있을 때만 그 기능을 켠다.
// - google-services.json: 이 폴더에 두거나 EAS 파일 변수 GOOGLE_SERVICES_JSON
// - 구글 지도 키: 환경 변수 GOOGLE_MAPS_ANDROID_KEY (EAS 또는 저장소 루트 .env)
// 두 값은 저장소에 올리지 않는다. 키 없이 지도를 열면 앱이 꺼지므로 extra로 화면에 알려 준다 (map-canvas.tsx, push.ts).
const fs = require('node:fs');
const path = require('node:path');

function mapsKey() {
  if (process.env.GOOGLE_MAPS_ANDROID_KEY) return process.env.GOOGLE_MAPS_ANDROID_KEY;
  const env = path.join(__dirname, '../../.env');
  if (!fs.existsSync(env)) return null;
  const value = /^GOOGLE_MAPS_ANDROID_KEY=(.*)$/m.exec(fs.readFileSync(env, 'utf8'))?.[1];
  return value?.trim().replace(/^["']|["']$/g, '') || null;
}

module.exports = ({ config }) => {
  const services = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : null);
  const maps = mapsKey();
  return {
    ...config,
    android: { ...config.android, ...(services ? { googleServicesFile: services } : {}) },
    plugins: [...(config.plugins ?? []), ...(maps ? [['react-native-maps', { androidGoogleMapsApiKey: maps }]] : [])],
    extra: { ...config.extra, androidPush: Boolean(services), androidMaps: Boolean(maps) },
  };
};
