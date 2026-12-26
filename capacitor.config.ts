import type { CapacitorConfig } from '@capacitor/cli';

// 화면은 묶어 둔 dist에서, API만 같은 HTTPS 출처의 서버에서 불러옵니다.
// 임의의 URL에서 네이티브 브리지를 포함한 원격 페이지를 실행하지 않습니다.
const origin = new URL(process.env.VITE_SERVER_URL || 'https://tteoksang-game.onrender.com');
if (origin.protocol !== 'https:' || origin.port || origin.pathname !== '/' || origin.search ||
    origin.hash || origin.username || origin.password) {
  throw new Error('앱 서버는 별도 경로나 포트가 없는 HTTPS 주소로 지정해 주세요.');
}
const config: CapacitorConfig = {
  appId: 'io.github.tkcjsrn1.tteoksang',
  appName: '떡상개론',
  webDir: 'dist',
  server: { hostname: origin.hostname, androidScheme: 'https' },
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: 'auto' }
};
export default config;
