# 우리가족 기록장 — 코드 지도 (Claude에게)

이 저장소의 `server/` 파일은 배포용이라 크거나 한 줄로 뭉쳐 있어요. **읽을 때는 `code/` 폴더의 조각 파일**(읽기 좋게 편 사본, 45KB 안쪽)을 쓰세요.
조각은 이 주소로 바로 열려요: `https://raw.githubusercontent.com/git-doo/family-log/main/code/<파일>/part-NN.js`

먼저 읽을 것: [HELP.md](https://raw.githubusercontent.com/git-doo/family-log/main/HELP.md) (문제 해결 순서) · [CUSTOMIZE.md](https://raw.githubusercontent.com/git-doo/family-log/main/CUSTOMIZE.md) (내 맞춤 규칙) · [changes.json](https://raw.githubusercontent.com/git-doo/family-log/main/changes.json) (버전별 고친 내용)

## 찾는 법
1. 아래 **파일 표**에서 증상과 관련된 파일을 고르고
2. **서버 주소 표**(서버 오류일 때)나 **이름 목록**에서 함수가 든 조각을 찾아
3. 그 조각 주소를 가져와 읽어요. 한 번에 한두 조각만.

## 파일 표
| 파일 | 하는 일 | 조각 |
|---|---|---|
| `worker.js` | API 서버(Cloudflare Worker): 자료 읽기·저장(/api/...), 로그인(QR·세션), 서버 업데이트·되돌리기, 백업, 내 맞춤, 예약 작업(cron) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) [13](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-13.js) |
| `apps-script-sheet.js` | 구글 시트 연동(선택) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/apps-script-sheet/part-01.js) |
| `backup.js` | 전체 내려받기·복원 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/backup/part-01.js) |
| `bankimport.js` | 은행 내역 가져오기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/bankimport/part-01.js) |
| `bankparse.js` | 은행 내역 읽기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/bankparse/part-01.js) |
| `camera.js` | 사진·영상 찍기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/camera/part-01.js) |
| `cardimport.js` | 카드 내역 가져오기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/cardimport/part-01.js) |
| `carlog.js` | 차량(주유·정비) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/carlog/part-01.js) |
| `config.js` | 집마다 다른 값(범용판은 비어 있음) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/config/part-01.js) |
| `core.js` | 화면 공통: store(가족·설정), api(), 시트(아래 창), toast, 오류 기록 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/core/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/core/part-02.js) |
| `devsetup.js` | 휴대폰 연결 안내 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/devsetup/part-01.js) |
| `emoji.js` | 이모지 고르기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/emoji/part-01.js) |
| `family.js` | 가족 초대 QR·기기·복구 코드 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/family/part-01.js) |
| `gohome.js` | 길찾기 탭 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/gohome/part-01.js) |
| `index.html` | 앱 첫 화면 틀: 탭 전환, 시작 순서, 업데이트 감시(흰 화면 되돌리기), 자동 새로고침 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/index/part-01.html.txt) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/index/part-02.html.txt) |
| `kidsnote.js` | 키즈노트 연결 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/kidsnote/part-01.js) |
| `ledger.js` | 가계부: 목록·입력·카드/계좌·예산 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledger/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledger/part-02.js) |
| `ledgerstats.js` | 가계부 통계 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledgerstats/part-01.js) |
| `map.js` | 지도(오늘 동선·가족 위치·내 위치·무료 지도) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/map/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/map/part-02.js) |
| `med.js` | 의료비/쿠폰 탭(의료비 청구) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-02.js) [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-03.js) |
| `medparse.js` | 영수증 글자 읽기(의료비) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/medparse/part-01.js) |
| `mine.js` | 내 맞춤(custom.js/css·window.FamilyLog)·문제·제안 보내기·개발자에게 바로 보내기·받은 버그 신고 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/mine/part-01.js) |
| `monthsum.js` | 월 요약 계산 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/monthsum/part-01.js) |
| `party.js` | 모임 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/party/part-01.js) |
| `paste.js` | 붙여넣기로 입력 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/paste/part-01.js) |
| `pasteparse.js` | 붙여넣은 글 읽기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/pasteparse/part-01.js) |
| `pay.js` | 급여 명세(세금 계산) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/pay/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/pay/part-02.js) |
| `places.js` | 다녀온 곳(장소 기록·사진) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/places/part-01.js) |
| `popups.js` | 자동 팝업(월 요약 등) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/popups/part-01.js) |
| `qrlib.js` | (외부 라이브러리) QR 그리기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/qrlib/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/qrlib/part-02.js) |
| `reccalc.js` | 근무 시간 계산 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/reccalc/part-01.js) |
| `record.js` | 기록 탭(근무·수면·걸음 등) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/record/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/record/part-02.js) |
| `recstats.js` | 기록 통계 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/recstats/part-01.js) |
| `schedule.js` | 일정/가계부 탭(달력·일정 저장) + ⚙ 설정 화면 전체(설정 단순화·서버 업데이트 UI 포함) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-02.js) [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-03.js) [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-04.js) [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-05.js) |
| `scrap.js` | 스크랩 탭 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/scrap/part-01.js) |
| `shealthparse.js` | 삼성 헬스 자료 읽기 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/shealthparse/part-01.js) |
| `smsformats.js` | ⚙ 카드·은행 문자 형식 화면 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/smsformats/part-01.js) |
| `smsparse.js` | 카드·은행 문자 읽기(카드사·은행 형식 모음) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/smsparse/part-01.js) |
| `track-worker.js` | 위치 서버(Worker): 위치(/pub), 출퇴근(/punch, 볼륨키·위젯), 카드 문자(/sms), 건강(/health), 위젯 자료 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `trip.js` | 여행일정 탭 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/trip/part-01.js) [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/trip/part-02.js) |
| `tripmap.js` | 여행 지도 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/tripmap/part-01.js) |
| `tripplan.js` | 여행 계획·추천 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/tripplan/part-01.js) |
| `weather.js` | 날씨 카드 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/weather/part-01.js) |
| `weekly.js` | 스케줄(주간표) 탭 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/weekly/part-01.js) |
| `widgetfeed.js` | 위젯 자료 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/widgetfeed/part-01.js) |
| `wizard.js` | 처음 설정 도우미(6단계) | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/wizard/part-01.js) |
| `workstats.js` | 근무 통계 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/workstats/part-01.js) |
| `worksum.js` | 근무 요약 | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worksum/part-01.js) |

## 서버 주소 → 처리하는 함수 (worker.js · track-worker.js)
| 주소 | 함수 | 조각 |
|---|---|---|
| `/api/accounts` | `listAccounts` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/accounts/order` | `saveOrder` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/activity` | `placeNearby` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/admin/deploy` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/admin/deploy` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/admin/deploy/auto` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/admin/r2file` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/admin/r2file` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/admin/r2file` | `updHook` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/alerts` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/alerts/seen` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/app/` | `authJson` <small>((최상위)에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/app/apk` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/app/apk` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/app/server` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/app/version` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/app/version` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/auth/` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/adopt` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/boot` | `authRoutes` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/boot` | `authJson` <small>(authRoutes에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/devices` | `authApi` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/invite` | `authApi` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/join` | `authRoutes` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/me` | `authJson` <small>(authApi에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/recover` | `authRoutes` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/recovery` | `authJson` <small>(authApi에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/setup` | `authRoutes` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/auth/setup` | `authJson` <small>(authRoutes에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/backup/` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/backup/` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/backup/media` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/backup/media-list` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/backup/table` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/backup/tables` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/bootstrap` | `logActivity` | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/bootstrap` | `serveIndex` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/bootstrap` | `bootstrap` <small>(route에서 부름)</small> | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/bugs` | `authJson` <small>((최상위)에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/bugs` | `bugsApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/car` | `carLogRoute` | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/car/` | `carLogRoute` <small>(route에서 부름)</small> | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/categories` | `listCategories` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/categories/order` | `saveOrder` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/coupons` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/coupons` | `saveCoupon` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/custom` | `authJson` <small>((최상위)에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/custom` | `customApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/custom/file` | `customApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/custom/restore` | `customApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/custom/state` | `customApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/devkey` | `makeDevKey` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/errlog` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/events` | `listEvents` <small>(route에서 부름)</small> | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/events` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/features` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/geo/kr` | `geoOut` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/geo/world` | `geoOut` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/gohome` | `goHome` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/health/fix` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/health/import` | `importHealth` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/health/sample` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/heat` | `heatCells` <small>(route에서 부름)</small> | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/holidays` | `holidays` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/ics` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/ics` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/kakao` | `kakaoRoute` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/callback` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/coupon-test` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/cron` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/kinds` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/secret` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/start` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kakao/test` | `kakaoRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/kidsnote` | `kidsnoteRoute` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/kidsnote/` | `kidsnoteRoute` <small>(route에서 부름)</small> | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/kidsnote/comments` | `kidsnoteRoute` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/kidsnote/setup` | `kidsnoteRoute` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/kidsnote/status` | `kidsnoteRoute` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/kidsnote/sync` | `kidsnoteRoute` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/ledger` | `listLedger` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/ledger/bulk` | `bulkLedger` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/ledger/card-apply` | `cardApply` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/ledger/catmap` | `ledgerCatMap` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/mail` | `mailRoute` <small>(route에서 부름)</small> | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/med` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/med` | `saveMed` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/media` | `uploadSingle` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/media/` | `serveIndex` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/media/` | `scrapFill` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/media/mp/complete` | `mpComplete` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/media/mp/create` | `mpCreate` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/media/mp/part` | `mpPart` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/members` | `listMembers` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/members/` | `authJson` <small>((최상위)에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/pay` | `payRoute` | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/pay/` | `payRoute` <small>(route에서 부름)</small> | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/pay/rates` | `fail2` <small>(payRoute에서 부름)</small> | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/pay/tax` | `payRoute` | [02](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js) |
| `/api/places/food` | `placeFood` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/places/gas` | `gasNear` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/places/nearby` | `placeNearby` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/places/party` | `placeParty` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/places/pickup` | `placePickup` <small>(route에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/places/rating-test` | `ratingTest` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/places/reverse` | `placeReverse` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/places/search` | `placeSearch` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/plans` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/quota` | `quotaStatus` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/quota/odsay` | `quotaOdsay` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/records` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/records` | `listRecords` <small>(route에서 부름)</small> | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/records/` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/records/bulk` | `bulkRecDays` <small>(route에서 부름)</small> | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/records/clear` | `clearRecWork` <small>(route에서 부름)</small> | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/records/config` | `saveRecConfig` <small>(route에서 부름)</small> | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/records/debug` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/records/import` | `importRecWork` <small>(route에서 부름)</small> | [04](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js) |
| `/api/restore/` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/restore/` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/restore/become` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/restore/media` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/restore/table` | `backupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/scraps` | `scrapRoute` | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/search` | `searchAll` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/settings` | `listEvents` <small>(route에서 부름)</small> | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/setup/` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/setup/` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/setup/check` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/setup/done` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/setup/secret` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/setup/status` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/setup/track` | `setupApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/sheets/sync` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/sms` | `listSms` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/sms/clear` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/sms/last` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/sms/new` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/sms/paste` | `pasteSms` <small>(route에서 부름)</small> | [06](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js) |
| `/api/sms/status` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/stats/` | `(최상위)` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/stats/preview` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/stats/summary` | `extraApi` | [11](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js) |
| `/api/track` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/trip/describe` | `tripRoute2` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/trip/pool` | `tripRoute2` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/trip/record` | `tripRecord` <small>(tripRoute2에서 부름)</small> | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/update/` | `authJson` <small>((최상위)에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/api/update/` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/update/auto` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/update/check` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/update/ok` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/update/rollback` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/update/zip` | `updateApi` | [12](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js) |
| `/api/usage` | `quotaOdsay` <small>(route에서 부름)</small> | [03](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js) |
| `/api/v1_2/children/` | `lists` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1_2/children/` | `kidsnoteSync` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/` | `readComments` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/` | `postComment` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/centers/` | `lists` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/children/` | `lists` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/children/` | `kidsnoteSync` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/me/children/` | `children` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/v1/second-factors/` | `login` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/vision` | `visionStatus` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/vision` | `visionRead` <small>(route에서 부름)</small> | [08](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js) |
| `/api/visits` | `listVisits` <small>(route에서 부름)</small> | [07](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js) |
| `/api/watch` | `route` | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/api/watch` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/watch/cert` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/watch/locate` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/watch/map` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/watch/poll` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/watch/setup` | `watchRoute` | [09](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js) |
| `/api/web/login/` | `login` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js) |
| `/api/weekly` | `listWeekly` <small>(route에서 부름)</small> | [05](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js) |
| `/go` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `/health` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `/join` | `authPage` <small>(authRoutes에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/pub` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `/punch` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `/recover` | `welcomePage` | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/recover` | `authPage` <small>(authRoutes에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/setup` | `authPage` <small>(authRoutes에서 부름)</small> | [10](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js) |
| `/sms` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |
| `/version` | track: `track_worker_default` | [01](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js) |

## 이름 목록 (파일 · 조각별 함수·변수)

### worker.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-01.js): PERSONAL, PUBLIC_CFG, breakMin, pad, kstSec, workDay, roundUp1, ceil10, monthCalc, monthLimits, pad2, DAY, monthDates, workSummary, pad22, ymAdd, dim, monthEnd, weekdayOf, hm, won, cardPeriodOf, creditOf, ledgerRange, ledgerMonth, workMonth, healthMonth, pctTxt, fit, kakaoTexts, KN, UA, json, fail, now, kstDate, KN_SQL, knSchema, getSetting, putSetting, loadState, saveState, knConfigured, client, login, getJson, nextUrl, children, lists, toItem, saveItems, readPage, pullImages, kidsnoteSync, knCounts, kidsnoteRoute, PLURAL, cmOf, readComments, postComment, json2, fail2, KINDS, paySchema, SEED, paySeed, parse, rowOut, readRates, contractWages
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-02.js): cleanKey, CAR_SQL, carLogRoute, mailRoute, payRoute, CIPHERS, YQT, YQT_REGIONS, yqtBase, enc, hex, unhex, md5, sha256, hashPassword, signOf, quotePlus, aes, buildEnvelope, openEnvelope, pairs, watchesOf, positionOf, YQT_CERT, YQT_KEY, VERSION, SCHEMA_VERSION, MAX_SINGLE, PAYMENT_METHODS, MEDIA_KINDS, REPEATS, HOLIDAY_TTL_MS, REPEAT_AHEAD_MONTHS, STATIC_TYPES, json3, fail3, isDate, isMonth, isTime, numOrNull, validId, validKey, clip, mediaKey, pad23, addMonths, lastDay, thisMonthKST, whoValue, emailList, loginEmail, resolveUser, deny, worker_default, recDebug, logError, STALE, alertList, notAllowedPage, schemaJob, schemaError, where, ensureSchema, runMigrations, migrate1, migrate2, migrate3, migrate4, migrate5, migrate6, migrate9, WHO_TABLES
- [part-03.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-03.js): ensureWho, ownerWho, HEALTH_DAY_SQL, familyEvents, migrate24, migrate20, migrate19, migrate18, migrate17, migrate16, migrate15, migrate14, migrate13, migrate12, migrate11, migrate10, migrate8, migrate7, NEARBY_CODES, SIDO_SHORT, placeFood, placeFoodKakao, QUOTA, quotaPeriod, quotaTake, quotaMsg, quotaStatus, quotaOdsay, dayCache, withTimeout, kakaoRating, ratingTest, withKakaoRatings, PARTY_CAT, placeParty, withBlogMentions, withBlogCounts, placeFoodTmap, placeReverse, kakaoDocs, pickPlace, placeSearch, placeNearby, GEO_SOURCES, geoOut, tileProxy, STAY_RADIUS_M, STAY_MIN_MS, distanceM, trackDay, REC, REC_DEFAULT, kstSec2, dayAdd, kstToday, cleanPts, daySteps, sleepFor, AREA_MARGIN_M, polyHas, edgeDistM, inArea, recAreas, STAGE_KIND
- [part-04.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-04.js): stageSum, watchSleep, workFor, edgeMin, TO_DEFAULT_SHIFT, edgeTo, edgeFor, recConfig, exitGuess, pushEdge, saveRecCfgRaw, recalibrateEdges, recVer, listRecords, saveRecConfig, saveRecDay, importRecWork, clearRecWork, ACT_TARGETS, logActivity, listActivity, DEPLOY_TARGETS, deployFile, deployStatus, cfToken, cfAccount, cfApi, tokenHint, FREE, cfGraph, cfUsage, deployAutoCheck, deployFromR2, deployScript, heatCells, serveStatic, STATIC_MOD, staticCache
- [part-05.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-05.js): staticIndex, PRELOAD, serveIndex, shortHash, newestUpload, route, deleteRow, accessSession, bootstrap, SETTING_RULES, readSettings, saveSettings, listEvents, saveEvent, eventPhotos, listWeekly, sheetCell, SHEET_PARTS, SH_LBL, SH_PAY, SH_PAYTYPE, shKst, shHm, shFlat, shTab
- [part-06.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-06.js): sheetTabs, syncSheet, cleanLinks, itemOut, hh, placeInfo, syncPlanEvents, listPlans, getPlan, savePlan, deletePlan, deleteItem, updateItem, saveItem, parseCard, parseSms, parseMg, CREATE_SMS_INBOX, pasteSms, listSms, setSmsStatus, toMinutes, saveWeekly, importHealth, kstDateOf, makeDevKey, canSeeTrack, readMembers, listMembers, deleteMember, saveMember, saveOrder, DEFAULT_CATS, listCategories, saveCategory, smsMine, listAccounts, saveAccount
- [part-07.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-07.js): holidays, fetchHolidays, searchAll, listVisits, getVisit, withMedia, safeJson, saveVisit, deleteVisit, listLedger, ledgerInput, LEDGER_COLS, RULE_COLS, newRuleStmt, ledgerSrcSchema, cardExtraSchema, cardExtraStmt, cardSet, cardApply, bulkLedger, ledgerCatMap, createLedger, updateLedger, deleteLedger, materializeRepeats, saveMedia, uploadSingle, mpCreate, mpPart, mpComplete, getMedia, deleteMedia, K_D2R, K_BESSEL, K_WGS, K_SH, K_SEC, kToXYZ, kFromXYZ, K_M, Rx, Ry, Rz, kBesselToWgs, kWgsToBessel, K_TM, kMlen, kTmFwd, kTmInv, wgs84ToKatec, katecToWgs84, FUEL, BRAND, gasNear, cacheGet, cachePut, objJson, toWon, optDate, deleteOwned, pruneMedia, scrapReady, scrapTable, scrapSite, scrapCleanUrl, htmlDecode, scrapFetchText, scrapMeta, scrapBody
- [part-08.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-08.js): scrapGrab, scrapSummarize, scrapFill, scrapAdd, scrapRoute, saveCoupon, MED_DOC_TYPES, MED_MONEY, saveMed, visionStatus, b64, visionRead, HOME_DEFAULT, homePoint, distM, CAR_OPTS, carRoute, goHome, walkRoute, KAKAO_CRON, KAKAO_SQL, KAKAO_KINDS, kakaoKinds, nowSec, kakaoTable, kakaoErr, kakaoSecret, kakaoToken, kakaoSave, kakaoRefresh, kakaoSend, monthSummaryFor, kakaoSendSummary, kakaoMonthly, kakaoKeepAlive, kakaoCron, kakaoRoute, WATCH_CRON, watchState, saveWatchState, getSet, yqtTimeout, yqtCall, okStatus, watchLogin, watchPollOne
- [part-09.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-09.js): watchPoll, watchView, watchRoute, cronStatus, addCron, COUPON_ALERT_DAYS, kakaoCouponAlerts, TRIP_THEMES, TRIP_ACT, inKorea, kmBetween, STAY_RE, tripCandidates, tripScore, tripSlots, tripAnchor, tripFill, tripSuggestSchema, tripInsert, tripRoute, bulkRecDays, tripSchema2, tripRoute2, aiDayTake, tripRecord
- [part-10.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-10.js): tripClean, VOL_WIN, applyVolPunches, PICKUP_RE, TAKEOUT_RE, placePickup, PARK_OK, PARK_NG, parkingOf, pickupOf, couponUsesReady, couponUsesCol, couponUses, AUTH_COOKIE, AUTH_DAYS, INVITE_HOURS, VIEW_DAYS, authReady, authSchema, auNow, auAdd, auRand, auHash, auRecovery, auNorm, auGet, auPut, auMail, auMemberEmail, auCookie, auSetCookie, auClearCookie, auNewSession, auSession, adminMemberId, authInfo, authJson, authPage, POST_JS, welcomePage, authRoutes, authApi, authForgetMember, ownerEmailCache, ownerEmailFromSettings, envWithOwner, _baseFetch, _baseScheduled, FEATURE_KEYS, TAB_KEYS, saveFeatures
- [part-11.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-11.js): __KLC, _klc, lunarToSolar, icsEsc, icsDate, icsDt, icsFold, addDayStr, buildIcs, icsToken, icsPublic, extraApi, statsPayload, statsDaily, statsIngest, statsSummary, remindReady, remindCol, kstDay, kstAt, occursOn, remindAt, remindTick, smsFormatsW, SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks
- [part-12.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-12.js): BACKUP_SKIP, BACKUP_SETTING_SKIP, MEDIA_PREFIXES, backupTables, safeTable, backupApi, SECRET_NAMES, keyCheck, setupApi, FAMILY_DL, ghBase, updateApi, bugsTable, bugsApi, bugNotify, CUSTOM_NAMES, customApi, LAZY_V, lazyRepair, UPD_GAP, UPD_WATCH, UPD_HOLD, updState, updSave, updBad, updPending, updHook, updVerify, updRollback, updPlan
- [part-13.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worker/part-13.js): SCHEMA_DUMP, BOOT_CHUNK, bootState, bootStep

### apps-script-sheet.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/apps-script-sheet/part-01.js): doPost, out

### backup.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/backup/part-01.js): MAGIC, PART_BYTES, ITER, keyOf, seal, open_, gzip, gunzip, mb, deliver, openBackup

### bankimport.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/bankimport/part-01.js): PDFJS_BASE, XLSX_JS, CSS, pdfJob, xlsxJob, loadScript, loadPdf, loadXlsx, readPdf, readXlsx, monthSummary, downloadXlsx, openBankImport

### bankparse.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/bankparse/part-01.js): COLS, HEAD, num, parseBankItems, rowsFromSheet, bankId, normKey, SCOPE_MIN, suggestScope, suggestCategory

### camera.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/camera/part-01.js): CSS, stamp, openMultiCamera, preview, fallback

### cardimport.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/cardimport/part-01.js): num, ymd, hms, payYmd, extraOf, cardTail, LINE, parseCardText, parseCardSheet, groupCardRows, addDay, planCardImport, CSS, openCardImport, addDays, openCardExport

### carlog.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/carlog/part-01.js): CARS, FUELS, CSS, n, f1, f2, carOf, parseFuelReceipt, readReceipt, pickPhoto, mountFuelFields, fuelIntervals, sumBy, ecoOf, maintKind, openCarLog

### config.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/config/part-01.js): PERSONAL, trackBase

### core.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/core/part-01.js): $, $$, esc, uid, pad2, won, compactWon, injectStyle, storageGet, storageSet, loginNoticeShown, showLoginExpired, friendlyError, shownAt, QUIET, UP, appBusyFn, upSay, uploadPlan, upBegin, upEnd, isUpload, api, apiInner, reported, recentErrors, reportError, send, WEEK, ymd, parseYmd, addDays, weekday, todayStr, daysBetween, daysInMonth, isLeapYear, nowHM, fmtMD, fmtDay, fmtShort, fmtMDW, ddayText, addMonthsYm, __KLC, KoreanLunarCalendar, lunarCal, lunarCache, toLunar, toSolar, toSolarLoose, lunarLabel, EXTRA_HOLIDAYS, calcHolidays, holidayName, holidayCache, holidaysForYear, feat, DEFAULT_FEAT, TAB_NAMES, hiddenTabs, APP_VERSION, store, can, loadBootstrap, memberById, whoLabel, parseWho, whoBadges, whoText, whoPicker, changeListeners, onDataChanged, dataChanged, svg, ICON
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/core/part-02.js): toast, sheetStack, RESUME_KEY, RESUME_MS, resumeParts, resumeSnap, clearResume, onResume, takeResumed, isResumed, keepDraft, saveResume, openSheet, removeSheet, closeSheet, confirmSheet, chooseSheet, busy, SINGLE_LIMIT, PART_SIZE, compressImage, videoThumb, uploadSingle, uploadMultipart, uploadVisitMedia, BG, BG_CSS, drawBg, keepAwake, isUploading, uploadInBackground, runBg, saveToDevice, viewerClose, openViewer

### devsetup.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/devsetup/part-01.js): CSS, openDeviceSetup

### emoji.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/emoji/part-01.js): RULES, EMOJI_GROUPS, EMOJI_CHOICES, norm, suggestEmojis, suggestEmoji

### family.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/family/part-01.js): isLocalMail, loginLabel, qrSvg, when, kindText, ME, authMe, showInviteQr, mountFamilyLogin, showRecovery, deviceName

### gohome.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/gohome/part-01.js): HOME_DEFAULT, ODSAY, CSS, won, mins, km, cssVar, colors, TRAFFIC, here, odsayError, odsay, transitOption, savedPlaces, saveSaved, mount

### kidsnote.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/kidsnote/part-01.js): KIND, md, ago, CM_FROM, appLink, hmOf, cmHtml, KIDS, authorFor, img, openKidsnote, statusText, mountKidsnoteSettings, CSS

### ledger.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledger/part-01.js): catmapP, loadCatmap, CATS, cardPeriod, isCredit, isCardSettle, sumOf, signedWon, reloadAccounts, catList, reloadCategories, recommendCategory, isSplitAccount, enableSort, openMoneyForm, openCategoryForm, isCard, cardKey, cardLabel, cardMap, askCards, smsLedger, SMS_CSS, openSmsInbox
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledger/part-02.js): openSmsPicker, fillFromSms, showError, deleteEntry, openAccountForm, renderAccountsSection, openLedgerList, SRC_ICON, SRC_NAME, rowHtml, toggleCompany, CSS, smsRe, scanSmsXml, scanKakao, zipLibJob, loadZipLib

### ledgerstats.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/ledgerstats/part-01.js): CSS, ymAdd, ymLabel, signed, openLedgerStats, insights, openCategory

### map.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/map/part-01.js): STAY_STEPS, stayColor, LEAFLET_CSS, LEAFLET_JS, KOREA, leafletJob, loadLeaflet, tileLng, tileLat, inKorea, vworldDown, tileStat, useOsm, cartoUrl, osmUrl, tileSeen, vworldUrl, tileLayerClass, dayNow, addDay, hm, dur, CSS, tmapUrl, routeButtons, FUELS, whoSelect
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/map/part-02.js): mountMap

### med.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-01.js): CSS, SORTS, addDaysStr, cpQuery, panel, coupons, claims, vision, visionOff, showUsed, medFilter, mediaUrl, fmtD, fmtYD, mount, load, drawQuota, draw, sortKey, sortRev, cpUses, cpSpent, cpLeft, couponDday, cpNorm, cpMatch, cpCodeHtml, sortedCoupons, drawCoupons, patientKind, coState, insState, whoBadge, man, claimDate, claimRows, drawClaims, fitFive, onClick, redateClaims, pickFiles, keepFiles, wait, tesseractJob, loadTesseract, rotateBlob, readText, readBarcode, uploadPhoto, moneyVal, bindMoney, newCoupon, findCoupon, splitCoupons
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-02.js): couponBatch, analyzeCoupon, readMany, reviewQueue, queueBar, saveLabel, openCouponForm, hospKey, mergeParsed, findDupMed, newMed, MONEY_FIELDS, NP_ITEMS, TEXT_FIELDS
- [part-03.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/med/part-03.js): openMedForm, STAT_CSS, C_PAY, C_NON, openMedStats

### medparse.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/medparse/part-01.js): nospace, toNum0, toNum, isMoneyWord, toLines, linesOf, findSpan, valueAfter, colBelow, inpatientFee, DATE_RE, datesIn, DOC_TYPES, docType, isReceipt, DEPTS, HOSP_RE, parseMed, receiptMoney, MONEY_KEYS, mergeMed, medTotals, FAMILY_FLOOR, CO_TAX, companySupport, parseCoupon, hospKey, bigrams, isPharmacy, same, sameHosp, sameName, groupMedDocs

### mine.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/mine/part-01.js): $, settingsHooks, tabHooks, FamilyLog, emitTab, renderCustomSettings, safeMode, failedThisRun, customFailed, loadCustom, CLAUDE_PROMPT, RAW, CLAUDE_HELP, DEV_REPORT, sendToDev, mountBugsSec, BUG_ST, openBugs, mountCustomBox, copyText, deviceLine, openReport

### monthsum.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/monthsum/part-01.js): pad2, ymAdd, dim, monthEnd, weekdayOf, hm, won, md, cardPeriodOf, creditOf, ledgerRange, ledgerMonth, workMonth, healthMonth, pctTxt, fit, kakaoTexts

### party.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/party/part-01.js): MENUS, ROOMS, RADII, CSS, openParty

### paste.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/paste/part-01.js): CSS, FIELDS, fileKind, openPaste, tesseractJob, loadTesseract, prepareImage, cleanOcr

### pasteparse.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/pasteparse/part-01.js): pad, TAG, TAG_ONLY, MONEY_WORD, hasAmount, hasDateIn, splitEntries, stripBalance, findAmount, validMD, ymdOf, shiftDay, findDate, resolveDate, findTimes, CAT_RULES, guessCategory, guessAccount, cleanTitle, parseEntry, parsePaste, parseIcs, icsId

### pay.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/pay/part-01.js): P, floor10, ceilTo, num, pct, sum, RATE_BY_YEAR, RATE_DEFAULT, NP_CAP, npCapAt, rateFor, ceil1000, CONV_RATE, FOT_HOURS, baseFromRaise, fromBase, contractCalc, wageToBase, wageNear, bonusBase, L, TAX, TYPES, CARRY, slipTitle, slipTotals, autoValues, ltc2Of, yearTax, tableTax, kidsAt, kidDeduct, incomeTax, taxCalib, chainValues, docs, contractAt, whtOf, ruleYear, slipYear, slipsOfYear, whtExtra, whtTotal, load, workPay, CSS, md, ymd, openPay, render, slipTab, contractTab, whtTab, onClick, saveDoc, delDoc, negButtons, moneyInput, mv, openContract
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/pay/part-02.js): openWht, NAME2TYPE, parseSlipList, openSlipPaste, openTaxCfg, openRates, PERF_WAYS, annualTax, perfTaxAnnual, perfTaxBy, perfTaxModel, slipContext, payday, defaultDate, addDaysStr, nextRegularDate, openSlip

### places.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/places/part-01.js): openPlaceForm, LOC_DEFAULT, MAX_ZOOM, regionOf, initPlaceMap, setPoint, renderList, refreshNearby, searchPlaces, pickFound, LOC_CSS, locate, showError, deleteVisit, openPlaceList, placeRowHtml, openPlaceDetail, CSS

### popups.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/popups/part-01.js): sleep, sheetOpen, started, startPopups, SEEN, smsBusy, smsLast, waiting, startSmsWatch, smsCheck, showSmsForm, MONTH_KEY, FIRST_YM, monthPopup, hm, signHm, md, wd, pctTxt, row, openMonthSummary, errPart, ledgerPart, recCache, monthRecords, workPart, healthPart, CSS, KK_LABEL, mountKakao

### reccalc.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/reccalc/part-01.js): DAY_MIN, EXCL_MIN, breakMin, pad, kstSec, hhmm, clock, workDay, roundUp1, ceil10, monthCalc, monthLimits, sleepMin, tint, clamp01, sleepColor, workColor, sleepAverage

### record.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/record/part-01.js): STEP_GOAL, stepsOf, stepsAverage, H, hReady, R, CSS, toLocal, fromLocal, parseHM, monthDates, loadHolidays, isHoliday, areaText, mountRecord, weekHtml, fetchRange, loadMonth, loadYear, render, monthWorkStat, prevYm, ymKey, lastDoneYm, avgOf, workAverages, openWorkAvg, periodDates, renderAverages, onClick, setupSwipe, pressed, setupLongPress, toggleSel, showSelBar, endSelect, selAction, addDay, bulkForm, openRaw, openRawSteps
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/record/part-02.js): openFutureLeave, openDay, reloadAll, noteHtml, edgeInfo, openSettings, xlDate, xlMin, parseWorkBook, importWorkBook, openAreaEditor, openShImport, zipJob, loadZip, whoPickHtml, setWho

### recstats.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/recstats/part-01.js): CSS, kstHM, fromSix, sixLabel, mean, sd, md, movingAvg, injectStatsCss, openStats, chart, insights

### schedule.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-01.js): isBankRow, bankKind, EMOJIS, emojiRecHtml, loginLabel, MEMBER_EMOJIS, MEMBER_COLORS, REPEAT_LABEL, DDAY_DAYS, CAL_ICON, S, loginSpan, mount, onPanelClick, moveMonth, gotoDate, refresh, normalizeEvent, indexData, expandEvent, openMonthEvents, buildOcc, nthLabel, eventColor, renderHead, cellWon, renderGrid, CELL_NAMES, cellHoliday, markSel, rangeStart, rangeBar, fmtMD, rangeLo, rangeHi, rangeDays, rangePick, rangeEnd, rangeMenu, rangeDelete, renderStrip, FOLD, MORE, simplifySettings, foldSettings, settleWindow, isSettleRow, renderSums
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-02.js): renderDday, rangeText, openDay, renderDay, onDayClick, deleteEvent, openEventView, mediaUrl, evPhotos, photoStrip, pickImages, uploadEventPhoto, REMIND_OPTS, openEventForm, showFormError
- [part-03.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-03.js): openSettings, openBudget, openIcs, FEATURES, famTabs, cycleEndText, holidayStatus, openMemberForm, afterMemberChange
- [part-04.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-04.js): CSS, fmtWhen, loadDeployStatus, unzipAll, pickZip, zipUpdate, runDeploy, loadActivity, SEARCH_CSS, openSearch, nfmt, bytesText, usageBar, loadUsage
- [part-05.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/schedule/part-05.js): agoText, loadAlerts, updDay, changesHtml, runServerUpdate, serverUpdateBanner

### scrap.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/scrap/part-01.js): CSS, SITES, siteOf, siteLabel, siteCls, URL_RE, trimUrl, normUrl, lowValue, box, list, query, siteFilter, filling, showN, mount, mountScrap, load, matches, draw, card, onClick, fromShots, openPaste, openEdit, fillPending, parseKakao, textsFromZip, pickText, openKakao

### shealthparse.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/shealthparse/part-01.js): kindOfFile, splitLine, readTable, utcSec, dayOf, stepCount, num, parseSamsungHealth

### smsformats.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/smsformats/part-01.js): current, reEsc, mountSmsFormats, SF_CSS

### smsparse.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/smsparse/part-01.js): SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks

### track-worker.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/track-worker/part-01.js): PERSONAL, TRACK_VERSION, OWNER_USER, CREATE_TABLE, CREATE_SMS, CREATE_SIGNALS, WHO_TABLES, ensureWho, ready, ensureTable, json, dayKey, sameText, ownerOf, memberByKey, checkAuth, whoBearer, checkBearer, parseCard, parseSms, parseMg, seenNow, lastPt, THIN, distM, shouldSkip, chunk, STAGE_NAME, parseHealth, track_worker_default, volNearNow, volCandidate, smsFormats, SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks

### trip.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/trip/part-01.js): DAYS, ROW, pad, hm, hourLabel, S, MAP, CSS, mount, reloadPlans, loadPlans, dayList, dayLabel, placeText, hourRange, hourOpts, clockOpts, placeSub, toPlaceInfo, renderList, cardHtml, openPlan, renderDetail, destroyMap, renderOverview, focusOverview, ovSearch, findPlaces, placeCard, showPlace, showCity, onClick, loadPlansAndList, openPlanForm, openItemForm, openItem, naverHref, mapLinks, SUG_THEMES, familyCount
- [part-02.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/trip/part-02.js): openSuggest, sugAll, planCtx

### tripmap.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/tripmap/part-01.js): KOREA, LIGHT, DEEP, KO_REGION, CSS, inKorea, bboxOf, ringHas, geomHas, boxHas, PALETTE, cssVar, hull, shade, mountRecordMap, $$mode

### tripplan.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/tripplan/part-01.js): pad, hm, DAYS, dLabel, dayList, toMin, up30, up10, KINDS, STAY_RE, km, travel, travelText, posOf, planOpts, familyCount, staysOf, stayFor, POOL, pool, limitAll, score, variantDefs, buildDay, titleOf, memoOf, placeOf, naverHref, mapButtons, stars, CSS, openPlanner, makeVariants, variantStats, showVariants, openAlts, openManual, dtSplit, addDay, openRecord

### weather.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/weather/part-01.js): SEOUL, WEEK, PLACE_KEY, WX, wx, gradePm10, gradePm25, pad, rnd, nowHourKey, weekday, dayLabel, CSS, mountWeather, cityDetail, cityLabel, PERM_HELP, readSaved, writeSaved, getGps

### weekly.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/weekly/part-01.js): DAYS, DEFAULT_MEMBERS, DEFAULT_DAYS, BASE_LO, BASE_HI, PX, LANE_W, TIME_W, EMOJIS, S, pad, fmt, members, memberById, selectedPeople, visible, CSS, mount, load, range, conflictPairs, render, dayColumn, onClick, toggle, defaultMember, memberName, openDetail, timeOptions, openForm

### widgetfeed.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/widgetfeed/part-01.js): lastFeedRun, bridge, pad, hm, monthDays, prevYm, running, sendDevice, records, holidays, calendarData, workData, healthData, feed, lastFeed, feedSoon, inApp

### wizard.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/wizard/part-01.js): STEPS, OPT, openWizard

### workstats.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/workstats/part-01.js): sign, summaryRows, CSS_ID, CSS, openWorkStats, insights

### worksum.js
- [part-01.js](https://raw.githubusercontent.com/git-doo/family-log/main/code/worksum/part-01.js): pad2, DAY, monthDates, workSummary
