// config.js — 조각 1 (읽기용으로 편 사본. 원본: server/config.js)
// 이 조각의 이름들: PERSONAL, trackBase

// 가족별 기본값 (범용판은 비어 있어요). 빌드할 때 /*@PERSONAL@*/ 자리에 우리 집 값이 들어가요.
export const PERSONAL = {};
// 위치 수신 서버 주소: 화면 주소의 '-api'를 '-track'으로 바꿔요 (예: family-log-api → family-log-track)
export const trackBase = () => {
  const o = location.origin;
  return /-api(?=[.-])/.test(o) ? o.replace(/-api(?=[.-])/, "-track") : PERSONAL.trackUrl || o;
};
