# 우리가족 기록장 — 맞춤 안내서 (Claude에게)

이 문서는 **각 집의 Claude**가 읽고 따르는 규칙이에요. 사용자가 "우리 집 앱을 이렇게 바꿔 줘"라고 하면 이 규칙 안에서만 바꿔 주세요.

> 본선 코드를 참고해야 하면 코드 지도부터: https://raw.githubusercontent.com/git-doo/family-log/main/CODEMAP.md (원본 `server/`는 크고 뭉쳐 있어 `code/` 조각을 읽어요)

## 한 줄 요약
- 본선(이 저장소의 `server/` 파일들)은 **절대 고치지 않아요.** 모든 집이 같은 본선을 쓰고, 업데이트로 함께 고쳐져요.
- 우리 집만의 변경은 **`custom.js`와 `custom.css` 두 파일**로만 만들어요.
- 사용자는 앱의 **⚙ → 🛠 더 보기 → 🎨 내 맞춤 → 📤 파일 올리기**로 두 파일을 올려요. 서버 업데이트를 해도 지워지지 않아요. 쓰는 법 설명서: https://family-log-dl.sw84-doo.workers.dev/ ("🧭 업데이트 · 피드백 · Claude에게 부탁하기" 장)
- **오류(버그)로 보이면 맞춤으로 덮지 말고**, 앱의 **⚙ → 💬 문제·제안 보내기**로 보낼 글을 써 주세요. 본선에서 고치면 모든 집이 함께 고쳐져요.

## 맞춤으로 할 수 있는 것 / 없는 것
| 할 수 있어요 (화면 쪽) | 맞춤으로는 어려워요 → '문제·제안 보내기'로 |
|---|---|
| 색·글자 크기·간격 바꾸기, 특정 버튼·카드 숨기기 | 서버 계산(급여·세금·통계 등) 바꾸기 |
| ⚙ 아래에 우리 집 전용 칸(메모, 바로가기 버튼) 추가 | 새 표·칸(데이터베이스) 만들기 |
| 탭을 열 때 안내 문구·버튼 끼워 넣기 | 휴대폰 앱(위치·위젯·문자) 동작 바꾸기 |
| 서버 자료를 읽어서 우리 집만의 요약 보여 주기 | 다른 집도 원할 만한 기능 (본선에 넣는 게 좋아요) |

## 연결 고리: `window.FamilyLog`
맞춤 코드는 **아래 연결 고리만** 써 주세요. 본선 내부 함수·클래스 이름·화면 구조(HTML)는 업데이트 때 바뀔 수 있어요. 연결 고리는 바꾸지 않기로 약속한 것이에요(`apiVersion: 1`).

```js
const F = window.FamilyLog;
F.apiVersion          // 1
F.version()           // 서버 버전 문자열 (예: '2026.12.29-a')
F.store               // 읽기 전용: store.me(지금 사용자), store.members(가족), store.settings(설정)
await F.api('/events')                         // 서버 자료 읽기 (JSON)
await F.api('/events', F.send('POST', {...}))  // 저장 (본선 화면과 같은 주소·형식)
F.toast('안내 문구', { ms: 3000 })
const s = F.openSheet({ title: '제목', body: '<p>HTML</p>' }); s.body  // 아래에서 올라오는 창
F.closeSheet(s)
F.esc(text)           // HTML에 넣을 글자 안전하게
F.addCss('...css...') // CSS 추가 (custom.css 대신 써도 돼요)
F.onTab((name, panel) => { ... })   // 탭을 열 때마다. name: schedule·weekly·trip·home·med·scrap·record
F.addSettings('우리 집 메모', (box) => { box.innerHTML = '...' })  // ⚙ → 더 보기 안에 칸 추가
```

## 시작하기 전에
- **설정으로 되는지 먼저 확인**해 주세요. 탭 숨기기(⚙ → 🧩 기능·탭 보이기), 다크 모드(⚙ → 화면 모드), 카드·은행 문자 형식(⚙ → 📩 카드·은행 문자), 여는 그림(⚙ → 🛠 더 보기 → 여는 그림)은 맞춤 없이 돼요. 그러면 사용자에게 그 길을 알려 주고 끝내요.
- 사용자가 **지금 쓰는 custom.js · custom.css**를 붙여 줬다면, 그걸 바탕으로 고쳐서 **두 파일 전체**를 다시 건네주세요(올리면 통째로 바뀌어요). 안 붙여 줬는데 이미 맞춤이 있을 수 있으면 "⚙ → 🛠 더 보기 → 🎨 내 맞춤 → 파일 옆 '복사'로 지금 파일을 붙여 주세요"라고 먼저 물어봐 주세요.
- 화면 캡처를 받으면 어느 탭·어느 요소인지 확인하고 시작해요.

## 규칙
1. **파일 두 개만**: `custom.js`(일반 자바스크립트 모듈, 512KB 이하), `custom.css`. 다른 이름·다른 파일은 올라가지 않아요.
2. **바깥 주소를 부르지 마세요**(광고·추적·다른 서버). 가족 기록이 밖으로 나가면 안 돼요. 서버 자료는 `F.api`로만.
3. **기록을 지우거나 한꺼번에 바꾸는 코드는 만들지 마세요.** 저장은 사용자가 버튼을 눌렀을 때만, 한 건씩.
4. **본선 화면 구조에 기대지 마세요.** 꼭 필요하면 `document.querySelector`로 찾되, 못 찾으면 조용히 넘어가게(`if (!el) return`) 써 주세요.
5. 오류가 나도 앱이 멈추지 않게 `try { ... } catch {}`로 감싸 주세요. (앱도 맞춤 오류를 건너뛰고, **세 번 연달아 오류면 맞춤을 저절로 꺼요.**)
6. CSS로 **아래 탭 줄(`.tabbar`)을 가리면** 앱이 맞춤 CSS를 바로 빼요.
7. 다 만들면 두 파일을 사용자에게 **파일로** 건네고, 올리는 방법(위 한 줄 요약)과 **되돌리는 방법**을 함께 알려 주세요:
   - ⚙ → 더 보기 → 내 맞춤 → '내 맞춤 켜기' 끄기, 또는 '바로 전 맞춤으로'
   - 화면이 아예 이상하면 앱 주소 끝에 `?safe=1`을 붙이면 맞춤 없이 열려요(브라우저).

## 예시 (custom.js)
```js
// 우리 집 맞춤: 일정 탭 위에 '오늘 할 일' 메모 한 줄 + ⚙에 메모 고치는 칸
const F = window.FamilyLog;
const KEY = 'custom_memo';
const memo = () => (F.store.settings || {})[KEY] || '';

F.onTab((name, panel) => {
  try {
    if (name !== 'schedule') return;
    let bar = panel.querySelector('.my-memo');
    if (!memo()) return bar && bar.remove();
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'my-memo';
      panel.prepend(bar);
    }
    bar.textContent = '📝 ' + memo();
  } catch {}
});

F.addSettings('우리 집 메모', (box) => {
  box.innerHTML = `<textarea rows="2" style="width:100%">${F.esc(memo())}</textarea><button class="btn" type="button">저장</button>`;
  box.querySelector('button').onclick = async () => {
    try {
      await F.api('/settings', F.send('PUT', { [KEY]: box.querySelector('textarea').value }));
      F.toast('저장했어요. 새로고침하면 보여요.');
    } catch (e) { F.toast(e.message); }
  };
});
```
`custom.css` 예시:
```css
.my-memo { margin: 6px 2px 10px; padding: 10px 12px; border-radius: 12px; background: #fff7e6; color: #7a4b00; font-weight: 600; }
```
> 우리 집 맞춤 설정 값은 `F.api('/settings', F.send('PUT', { custom_이름: 값 }))`으로 저장하고 `F.store.settings.custom_이름`으로 읽어요. 이름은 꼭 `custom_`로 시작(영문 소문자·숫자·밑줄), 값은 4000자까지예요. 가계부 권한이 있는 사람만 저장할 수 있어요.

## 버그로 보일 때 (고치지 말고 보내기)
사용자에게 이렇게 안내해 주세요: **⚙ → 💬 문제·제안 보내기**를 눌러 내용을 적고 '글 복사하기' → 앱을 알려 준 분에게 카톡으로 보내기.
맞춤으로 이미 고쳐 본 게 있으면 그 코드도 함께 붙여 주세요. 모두에게 좋은 변경이면 본선에 넣어 다음 업데이트로 모든 집이 받아요(그때 맞춤에서는 빼면 돼요).
