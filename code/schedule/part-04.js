// schedule.js — 조각 4 (읽기용으로 편 사본. 원본: server/schedule.js)
// 이 조각의 이름들: CSS, fmtWhen, loadDeployStatus, unzipAll, pickZip, zipUpdate, runDeploy, loadActivity, SEARCH_CSS, openSearch, nfmt, bytesText, usageBar, loadUsage



/* ================= 이 탭 전용 스타일 ================= */
const CSS = `
.feat-list{display:grid;gap:8px;margin:6px 0 12px}.feat-list.tabs{grid-template-columns:1fr 1fr}
.feat-row{align-items:flex-start}.feat-row input{margin-top:3px}
.feat-row span{display:inline-grid}.feat-row small{color:var(--ink-3);font-size:12px;line-height:1.45}
.feat-h{font-size:14px;margin:14px 0 2px}
.stats-pre{font:12px ui-monospace,monospace;background:var(--bg-2,#f3f1ec);padding:10px;border-radius:10px;white-space:pre-wrap;word-break:break-all}
.bud-bar{height:8px;border-radius:99px;background:var(--rule);margin:2px 12px 4px;overflow:hidden}.bud-bar i{display:block;height:100%;background:var(--jade,#2f9e6e);border-radius:99px}.bud-bar.warn i{background:#e0a020}.bud-bar.over i{background:var(--danger,#d4363e)}
.bud-pace{margin:2px 12px 8px;font-size:12px;color:var(--ink-3)}
.ics-url{font:13px ui-monospace,monospace;word-break:break-all;background:var(--bg-2,#f3f1ec);padding:10px;border-radius:10px;margin:8px 0;user-select:all}
.ics-box h4{margin:14px 0 4px;font-size:14px}.ics-box p,.ics-box li{line-height:1.6;font-size:14px}.ics-box ol{padding-left:20px;margin:4px 0}
.gear-btn{position:relative}
.alert-dot{position:absolute;top:2px;right:0;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:#d4363e;color:#fff;font-size:10px;font-weight:800;line-height:16px;text-align:center}
.alert-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.alert-list li{border:1px solid var(--rule);border-radius:10px;padding:8px 10px;font-size:13px;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}
.alert-list li b{min-width:70px}
.alert-list .bad{color:#d4363e;font-weight:700}
.alert-list .ok{color:var(--ink-3)}
.alert-list.errs li{display:block}
.alert-list.errs li.seen{opacity:.55}
.alert-list.errs span{color:var(--ink-2)}
.alert-list.errs small{display:block;margin-top:6px;overflow-wrap:anywhere;color:var(--ink-3);white-space:pre-wrap}
:root[data-theme="dark"] .alert-list .bad{color:#f05a5f}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .alert-list .bad{color:#f05a5f}}
.sch{display:grid;gap:22px}
@media (min-width:1180px){.sch{grid-template-columns:minmax(0,1fr) 330px;align-items:start;gap:32px}.sch-side{position:sticky;top:20px}}

.cal-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;padding:6px 2px 12px;position:relative}
.cal-title{appearance:none;border:0;background:none;padding:0;text-align:left;cursor:pointer;display:flex;flex-direction:column;line-height:1;color:var(--ink)}
.cal-year{font-size:17px;font-weight:600;color:var(--ink-2);letter-spacing:.06em}
.cal-month{display:flex;align-items:baseline;gap:3px;margin-top:2px}
.cal-month-num{font-size:58px;font-weight:700;line-height:.86;letter-spacing:-.01em}
.cal-month-unit{font-size:21px;font-weight:700}
.cal-picker{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0;min-height:0}
.cal-nav{display:flex;align-items:center;gap:2px}
.today-btn{appearance:none;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:999px;height:34px;padding:0 13px;font-weight:600;font-size:14px;cursor:pointer;margin:0 2px}

.cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));font-size:12.5px;font-weight:700;color:var(--ink-2);padding:0 0 6px;border-bottom:2px solid var(--ink)}
.cal-week span{padding-left:6px}
.cal-week .red{color:var(--sun)}
.cal-week .blue{color:var(--sat)}

.cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));touch-action:pan-y;--day-line:color-mix(in srgb,var(--rule) 70%,transparent);border-top:1px solid var(--rule);border-left:1px solid var(--day-line)}
.day{appearance:none;background:none;border:0;border-bottom:1px solid var(--rule);border-right:1px solid var(--day-line);border-radius:0;min-height:88px;padding:5px 2px 4px 5px;text-align:left;display:flex;flex-direction:column;align-items:stretch;gap:1px;cursor:pointer;min-width:0;color:var(--ink);font:inherit;overflow:hidden}
.day:focus-visible{outline-offset:-2px}
.day{position:relative}
.d-top{display:flex;align-items:baseline;gap:0 3px;min-width:0}
.day.has-mark .d-top{padding-right:0}
.d-num{flex:none;white-space:nowrap;font-family:var(--font-num);font-weight:600;font-size:19px;line-height:1.1;font-variant-numeric:tabular-nums}
.day.red .d-num{color:var(--sun)}
.day.blue .d-num{color:var(--sat)}
.day.out > *{opacity:.36}
.day.today .d-num{background:var(--jade);color:var(--jade-ink);border-radius:7px;padding:0 5px;margin-left:-4px}
.day.today{box-shadow:inset 0 0 0 2px var(--jade);border-radius:8px}
.day.sel{background:var(--jade-tint)}
.d-lunar{display:none;min-width:0;font-family:var(--font-num);font-size:10px;color:var(--ink-3);white-space:nowrap;overflow:hidden}
.d-lunar.key{display:inline}
.day.has-mark .d-lunar.key{display:none}
.d-marks{display:inline-flex;gap:3px;align-items:center;font-size:10px;line-height:1;color:var(--jade);margin-left:2px;align-self:center;white-space:nowrap}
.d-cam,.d-pin{display:inline-flex;align-items:center;gap:1px}
.d-cam svg{width:11px;height:11px;stroke-width:2.3}
.d-pin svg{width:10px;height:10px;stroke-width:2.4}
.d-marks b{font-weight:700;font-variant-numeric:tabular-nums}
.d-hol{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;max-width:100%;font-size:10px;line-height:1.25;color:var(--sun);font-weight:500;word-break:keep-all;overflow:hidden}
.d-evs{display:flex;flex-direction:column;align-items:stretch;gap:1px;font-size:10px;line-height:1.25;width:100%;max-width:100%;min-width:0}
.ev{display:flex;align-items:center;gap:1px;min-width:0;width:100%;overflow:hidden}
.ev i{font-style:normal;flex:none;font-size:10px}
.ev b{display:block;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:clip;letter-spacing:-.03em}
.ev-more{font-family:var(--font-num);font-size:10.5px;color:var(--ink-2);margin-left:1px}
.d-money{margin-top:auto;display:flex;justify-content:space-between;gap:2px;font-size:10px;line-height:1.2;font-weight:700;letter-spacing:-.02em;white-space:nowrap;width:100%;overflow:hidden}
.d-money .m-out{color:var(--cal-out)}
.d-money .m-in{color:var(--cal-in);margin-left:auto}
.cal-legend .lg-out{color:var(--cal-out)}.cal-legend .lg-in{color:var(--cal-in)}
.cal-legend .lg-out::before,.cal-legend .lg-in::before{content:"";width:8px;height:8px;border-radius:2px;background:currentColor}
.sch{--cal-out:var(--out);--cal-in:#2652c4}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .sch{--cal-out:#f0a04b;--cal-in:#80a3ff}}
:root[data-theme="dark"] .sch{--cal-out:#f0a04b;--cal-in:#80a3ff}
.d-money .w-long{display:none}
@media (min-width:600px){
  .day{min-height:112px;padding:7px 6px 6px 8px}
  .d-num{font-size:23px}
  .d-lunar,.day.has-mark .d-lunar.key{display:inline;font-size:11px}
  .d-marks{font-size:12px;gap:6px}
  .d-cam svg{width:14px;height:14px}
  .d-pin svg{width:13px;height:13px}
  .d-money .w-long{display:inline}
  .d-money .w-short{display:none}
  .d-hol{font-size:11.5px}
  .d-evs{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:2px;margin-top:2px;width:100%}
  .ev{gap:3px;font-size:12px;border-left:3px solid var(--mc);padding-left:4px;line-height:1.3}
  .ev i{font-size:inherit}
  .ev b{font-weight:500;text-overflow:ellipsis;letter-spacing:0}
  .d-money{font-size:12.5px}
}
.theme-seg{display:flex;gap:6px}
.theme-seg button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:42px;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
.theme-seg button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.cal-nav .icon-btn.emo{font-size:18px;line-height:1}
.cal-title{flex:none}
.cal-month{white-space:nowrap}
/* 화면 높이가 낮으면(가로 폰) 큰 달 글씨·칸 높이를 줄여 달력이 더 보이게 */
@media (max-height:520px) and (orientation:landscape){.cal-month-num{font-size:38px}.cal-month-unit{font-size:16px}.cal-head{padding:2px 2px 6px}.day{min-height:64px}}
.cal-nav{flex-wrap:nowrap;min-width:0}
/* 좁은 폰: 버튼 줄이 화면보다 길면 두 줄로 (화면이 옆으로 밀려 ⚙가 잘리던 문제) */
@media (max-width:470px){.cal-head{align-items:flex-end}.cal-nav{flex:1 1 0;flex-wrap:wrap;justify-content:flex-end;row-gap:4px}}
@media (max-width:430px){.cal-nav .icon-btn{width:34px;min-width:34px}.cal-nav .today-btn{padding:0 10px}}
.cal-nav .today-btn{white-space:nowrap}
.set-quick{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:0 0 14px}
.set-quick .btn{min-height:46px;font-weight:700}
.set-more{margin:18px 0 8px;border-radius:14px;background:var(--rule)}
.set-more>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;min-height:54px;padding:0 14px}
.set-more>summary::-webkit-details-marker{display:none}
.set-more>summary h3{margin:0;font-size:16px;flex:1}
.set-more>summary::after{content:'펼치기 ▾';font-size:12px;font-weight:700;color:var(--ink-2);background:var(--card,var(--paper));border-radius:999px;padding:4px 9px}
.set-more[open]>summary::after{content:'접기 ▴'}
.set-more[open]>summary{border-bottom:1px dashed color-mix(in srgb,var(--ink-3) 40%,transparent)}
.set-more-body{padding:10px 8px 6px 14px}
.set-more-body details.set-sec.fold>summary{min-height:46px}
.set-more-body details.set-sec.fold>summary h3{font-size:14.5px;font-weight:600}
.set-more-body>.set-sec:not(.fold){border:1px solid var(--rule);border-radius:14px;padding:12px 14px;margin:0 0 8px;background:var(--card,var(--paper))}
.rep-sec{margin-top:10px}
.cal-legend{display:flex;justify-content:flex-end;gap:12px;margin:6px 2px 0;font-size:12px;color:var(--ink-3)}
.cal-legend span{display:inline-flex;align-items:center;gap:3px}
.cal-legend .lg-cam{color:var(--jade)}
.cal-legend .lg-cam svg{width:13px;height:13px}
.cal-legend .amt-out::before,.cal-legend .amt-in::before{content:"";width:8px;height:8px;border-radius:2px;background:currentColor}
.cal-status{margin:10px 2px 0;padding:10px 12px;border-radius:12px;background:var(--warn-tint);color:var(--warn);font-size:14px}

/* 요약 3칸 */
.sums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:16px}
.sums.solo{grid-template-columns:minmax(0,1fr)}
.sums.solo .sum-row{flex-direction:row;align-items:baseline;justify-content:space-between;gap:6px}
.sum-card{display:flex;flex-direction:column;min-width:0;padding:10px 9px 6px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet)}
.sum-card header{margin-bottom:4px}
.sum-x{border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:8px;font-size:11px;font-weight:600;padding:1px 6px;margin-left:4px;vertical-align:middle;cursor:pointer;white-space:nowrap}
.sum-tag{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.02em;padding:0 6px;border-radius:5px;background:var(--gold-tint);color:var(--gold)}
.sum-card.place .sum-tag{background:var(--jade-tint);color:var(--jade)}
.sum-card.samsung .sum-tag{background:color-mix(in srgb,var(--sat) 16%,var(--sheet));color:var(--sat)}
.sum-card h3{margin:3px 0 0;font-size:15px;font-weight:700;line-height:1.25}
.sum-period{margin:0;font-size:12.5px;color:var(--ink-3)}
.sum-row{appearance:none;display:flex;flex-direction:column;align-items:stretch;gap:0;width:100%;padding:6px 1px 7px;border:0;border-top:1px solid var(--rule);background:none;cursor:pointer;color:var(--ink);font:inherit;text-align:left;min-height:44px}
.sum-row span{font-size:12.5px;color:var(--ink-2);font-weight:600;line-height:1.3}
.sum-row b{font-size:18px;font-weight:600;text-align:right;white-space:nowrap;line-height:1.2;overflow:hidden;text-overflow:ellipsis}
.sum-row b small{font-family:var(--font-ui);font-size:12px;font-weight:500;color:var(--ink-2);margin-left:1px}
.sum-row.total{border-top:2px solid var(--ink)}
.sum-row .sum-sub{display:block;font-size:10.5px;font-weight:400;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sum-row:active{background:var(--paper)}
.sum-row .pv{font-size:13px;font-weight:600;color:var(--ink-2)}
.sum-row .kn-new{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:#e03131;color:#fff;font-size:10.5px;font-weight:800;font-style:normal;vertical-align:1px;margin-left:2px}
.sum-row .kn-last{display:block;font-size:10.5px;font-weight:400;color:var(--ink-3)}
.sum-row .sum-subs{display:flex;flex-direction:column;align-items:flex-end;margin-top:1px}
@media (min-width:600px){.sum-row{flex-wrap:wrap}.sum-row .sum-subs{flex-direction:row;justify-content:flex-end;column-gap:10px;flex-basis:100%}}
.sum-row .sum-subs span{font-size:11px;font-weight:500;color:var(--ink-3);white-space:nowrap;line-height:1.35}
@media (min-width:600px){
  .sums{gap:12px}
  .sum-card{padding:14px 14px 8px}
  .sum-card h3{font-size:17px}
  .sum-row{flex-direction:row;align-items:baseline;justify-content:space-between;gap:6px;padding:8px 2px}
  .sum-row span{font-size:14.5px}
  .sum-row b{font-size:23px}
}

/* D-DAY */
.side-title{display:flex;align-items:baseline;gap:8px;font-size:17px;font-weight:700;margin:0 0 6px}
.side-title small{font-size:12.5px;font-weight:500;color:var(--ink-3)}
.dd-row{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--rule)}
.dd-open{appearance:none;flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:10px 0;border:0;background:none;text-align:left;cursor:pointer;color:var(--ink);font:inherit}
.dd-emoji{flex:0 0 26px;font-size:20px;text-align:center}
.dd-main{flex:1;min-width:0;display:grid}
.dd-main b{font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dd-main small{font-size:13px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dd-d{flex:0 0 auto;min-width:52px;text-align:right;font-size:19px;font-weight:700;color:var(--ink-2)}
.dd-d.now{color:var(--jade)}
.dd-row.hol b,.dd-row.hol .dd-d{color:var(--sun)}
.dd-btns{display:flex;gap:4px;flex:0 0 auto}
.dd-btns .btn{padding:0 9px;min-height:34px;font-size:13.5px}
.dd-btns.ph{width:96px}
.dd-list .empty{color:var(--ink-3);font-size:14px;padding:8px 0}
.soon-card{margin-top:24px;padding:14px 16px;border:1px dashed var(--rule-strong);border-radius:14px;color:var(--ink-3)}
.soon-card .side-title{color:var(--ink-2);font-size:16px}
.soon-card p{margin:0;font-size:13.5px}
.media-strip{display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;padding:8px 2px 4px;margin:4px 0 2px;scrollbar-width:thin}
.ms-item{appearance:none;flex:0 0 64px;width:64px;height:64px;position:relative;border:0;border-radius:10px;overflow:hidden;padding:0;background:var(--rule);cursor:pointer;scroll-snap-align:start}
.ms-item img{width:100%;height:100%;object-fit:cover;display:block}
.ms-ph{display:grid;place-items:center;height:100%;font-size:22px}
.ms-play{position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-size:16px;text-shadow:0 1px 5px rgba(0,0,0,.6);pointer-events:none}
.ms-d{position:absolute;left:3px;top:3px;font-size:10.5px;font-weight:700;line-height:1;padding:2px 4px;border-radius:5px;background:rgba(0,0,0,.55);color:#fff}
.dday{margin-top:2px}
.dd-more{margin-top:2px}
.dd-more summary{cursor:pointer;list-style:none;text-align:center;font-size:13px;font-weight:600;color:var(--ink-2);padding:8px;border:1px dashed var(--rule-strong);border-radius:10px;margin-top:4px}
.dd-more summary::-webkit-details-marker{display:none}
.dd-more[open] summary{margin-bottom:4px}

/* 날짜 시트 */
.day-hero{display:flex;align-items:center;gap:14px;padding:2px 0 16px}
.day-hero-num{font-size:68px;font-weight:700;line-height:.82}
.day-hero.red .day-hero-num{color:var(--sun)}
.day-hero.blue .day-hero-num{color:var(--sat)}
.day-hero-text{display:flex;flex-direction:column;gap:1px}
.day-hero-w{font-size:18px;font-weight:700}
.day-hero-l{font-size:13.5px;color:var(--ink-2)}
.day-hero-h{font-size:13.5px;color:var(--sun);font-weight:600}
.choice{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.choice.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.choice.three .choice-btn{padding:12px 10px 11px;min-height:92px}
.choice.three .choice-btn b{font-size:15.5px;white-space:nowrap}
.c-event{background:var(--violet-tint)}
.c-event svg{color:var(--violet)}
.ev-view-head{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.ev-view-head .row-emoji{font-size:30px}
.ev-view-title{margin:0;font-size:22px;font-weight:700}
.ev-view-when{margin:0 0 10px;font-size:15px;color:var(--ink-2)}
.ev-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:6px;margin:4px 0 8px}
.ev-ph{appearance:none;position:relative;aspect-ratio:1;padding:0;border:1px solid var(--rule);border-radius:10px;overflow:hidden;background:var(--paper);cursor:pointer}
.ev-ph img{width:100%;height:100%;object-fit:cover;display:block}
.ev-ph .x{position:absolute;top:3px;right:3px;width:24px;height:24px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font-size:13px;display:grid;place-items:center}
.ev-ph .busy{position:absolute;inset:auto 0 0 0;background:rgba(0,0,0,.55);color:#fff;font-size:11px;padding:2px 0;text-align:center}
.ev-view-memo{white-space:pre-line;margin:14px 0;padding:12px 14px;border-radius:12px;background:var(--paper);font-size:15.5px;line-height:1.6}
.ev-view .hint{margin-top:14px}
.choice-btn{appearance:none;border:0;border-radius:16px;padding:14px 14px 13px;text-align:left;cursor:pointer;display:grid;gap:1px;min-height:98px;align-content:start;color:var(--ink);font:inherit}
.choice-btn svg{width:26px;height:26px;margin-bottom:8px}
.choice-btn b{font-size:17px}
.choice-btn small{font-size:12.5px;color:var(--ink-2)}
.c-place{background:var(--jade-tint)}
.c-place svg{color:var(--jade)}
.c-money{background:var(--gold-tint)}
.c-money svg{color:var(--gold)}
.add-event{appearance:none;width:100%;min-height:46px;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:6px;border:1px dashed var(--rule-strong);border-radius:12px;background:transparent;color:var(--ink-2);font:inherit;font-weight:600;cursor:pointer}
.add-event svg{width:18px;height:18px}
.day-empty{color:var(--ink-3);font-size:14px;margin:18px 0 4px}
.day-sec{margin-top:22px}
.day-sec h3{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 0 2px;font-size:14px;font-weight:700}
.sec-sum{font-size:13px;font-weight:500;color:var(--ink-2)}
.row-side{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}

/* 일정 입력 */
.emoji-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
.act-sec{margin-top:18px;padding-top:12px;border-top:1px solid var(--rule)}
.act-sec h3{margin:0 0 6px;font-size:15px}
.act-list{max-height:320px;overflow:auto}
.act-day{margin-bottom:8px}
.act-day b{font-size:13px}
.act-day ul{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:3px;font-size:13.5px}
.act-day li small{color:var(--ink-3)}
.act-day .num{color:var(--ink-2);margin-right:4px}
.emoji-pick{appearance:none;display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:6px 12px;border:1px solid var(--rule-strong);border-radius:12px;background:var(--sheet);color:var(--ink);font:inherit;cursor:pointer;text-align:left}
.emoji-now{font-size:28px;line-height:1;min-width:36px;text-align:center}
.emoji-now.none{font-size:14px;color:var(--ink-3);font-weight:600}
.emoji-note{color:var(--ink-3);font-size:12.5px}
.emoji-panel{margin-top:8px}
.emoji-btn.none{font-size:12px;font-weight:600;color:var(--ink-2)}
.day.rsel{outline:2.5px solid var(--jade);outline-offset:-2px;background:color-mix(in srgb,var(--jade) 14%,var(--paper))}
.range-bar{position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:6px;padding:10px 12px;border-radius:14px;background:var(--ink);color:var(--paper);box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:14px}
.range-bar span{flex:1;font-weight:700}
.rg-list{list-style:none;margin:8px 0;padding:0;display:grid;gap:6px}
.rg-list label{display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--rule);border-radius:10px}
.emoji-gh{margin:10px 2px 4px;font-size:12px;font-weight:700;color:var(--ink-3)}
.emoji-panel{max-height:52vh;overflow:auto}
.emoji-grid.small{grid-template-columns:repeat(7,minmax(0,1fr))}
.emoji-btn{appearance:none;aspect-ratio:1;border:1px solid transparent;border-radius:10px;background:var(--paper);font-size:21px;cursor:pointer;padding:0}
.emoji-btn[aria-pressed="true"]{border-color:var(--jade);background:var(--jade-tint)}
.emoji-custom{display:flex;align-items:center;gap:10px;margin-top:6px;font-size:13px;color:var(--ink-2)}
.emoji-custom input{width:84px;min-height:40px;text-align:center;font-size:18px}
.lunar-row{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px}
.lunar-preview{margin:6px 0 0;font-size:14px;color:var(--jade);font-weight:500}
.lunar-preview.warn{color:var(--warn)}
.time-row{display:flex;align-items:center;gap:8px}
.time-row input{flex:1}

/* 설정 */
.swatches{display:flex;flex-wrap:wrap;gap:8px}
.swatch{appearance:none;width:36px;height:36px;border-radius:50%;border:3px solid var(--sheet);background:var(--c);box-shadow:0 0 0 1px var(--rule-strong);cursor:pointer}
.swatch[aria-pressed="true"]{box-shadow:0 0 0 2px var(--ink)}
.mem-badge{flex:0 0 38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:20px;background:color-mix(in srgb,var(--c) 18%,transparent);box-shadow:inset 0 0 0 2px var(--c)}
.row-chev{color:var(--ink-3)}
.set-sec{margin:0 0 10px}
.set-sec h3{font-size:15px;margin:0 0 6px}
/* 칸마다 카드. 펼치면 제목줄에 색, 내용은 왼쪽 선과 함께 들여쓰기, 끝에 '▲ 접기' */
details.set-sec.fold{margin:0 0 8px;border:1px solid var(--rule);border-radius:14px;background:var(--card,var(--paper));overflow:hidden}
details.set-sec.fold>summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:52px;padding:0 14px;cursor:pointer;-webkit-tap-highlight-color:transparent}
details.set-sec.fold>summary::-webkit-details-marker{display:none}
details.set-sec.fold>summary h3{margin:0;flex:1;font-size:15.5px;font-weight:700}
details.set-sec.fold>summary::after{content:'펼치기 ▾';flex:none;font-size:12px;font-weight:700;color:var(--ink-3);border:1px solid var(--rule);border-radius:999px;padding:4px 9px;white-space:nowrap}
details.set-sec.fold[open]>summary{background:color-mix(in srgb,var(--jade,#1f7a63) 10%,transparent);border-bottom:1px solid var(--rule)}
details.set-sec.fold[open]>summary h3{color:var(--jade,#1f7a63)}
details.set-sec.fold[open]>summary::after{content:'접기 ▴';color:var(--jade,#1f7a63);border-color:currentColor}
details.set-sec.fold[open]{box-shadow:0 2px 10px rgba(0,0,0,.06)}
details.set-sec.fold .fold-body{border-left:3px solid color-mix(in srgb,var(--jade,#1f7a63) 35%,transparent);padding:2px 0 2px 12px;margin:12px 14px 0}
details.set-sec.fold .fold-close{display:block;margin:12px auto 12px;border:0;background:none;color:var(--ink-3);font-size:13px;font-weight:700;padding:8px 16px;cursor:pointer}
details.set-sec.fold .fold-note{font-size:12.5px;color:var(--ink-3);font-variant-numeric:tabular-nums;font-weight:600}
details.set-sec.fold .fold-note.warn{color:var(--danger-ink);font-weight:700}
.sheet-body>.set-sec:not(.fold):not(.set-more):not(.rep-sec){border:1px solid var(--rule);border-radius:14px;padding:12px 14px;margin:0 0 8px}
.set-sec p{margin:0;font-size:14px;color:var(--ink-2)}
.set-sec .hint{margin-top:6px;font-size:13px;color:var(--ink-3)}
.cycle-row{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600}
.cycle-row select{width:auto;min-height:42px;padding:6px 10px}
.btn.wide{width:100%;margin-top:10px}
`;

/* ================= 서버 업데이트 (관리자) ================= */
const fmtWhen = (iso) =>
  iso
    ? new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

async function loadDeployStatus(box) {
  if (!box) return;
  try {
    const st = await api("/admin/deploy");
    const line = (k, label) => {
      const t = st.targets[k];
      return t.file
        ? `${label}: ${esc(t.file)} · ${Math.round(t.size / 1024)}KB · 올린 시각 ${esc(fmtWhen(t.uploaded))}`
        : `${label}: R2에 파일이 없어요`;
    };
    box.innerHTML = `${line("api", "서버(api)")}<br>${line("track", "수신(track)")}${
      st.ready ? "" : "<br><b>먼저 Worker 설정에 CF_ACCOUNT_ID와 CF_API_TOKEN(Secret)을 넣어 주세요.</b>"
    }`;
  } catch (err) {
    box.textContent = err.message;
  }
}

// Claude가 준 update-XXXX.zip을 골라 주면: 폰에서 압축을 풀고 → 파일마다 R2에 올리고 → 서버 배포 → 새로고침
async function unzipAll(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("zip 파일을 읽지 못했어요.");
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder()
      .decode(buf.subarray(p + 46, p + 46 + nlen))
      .split("/")
      .pop();
    p += 46 + nlen + elen + clen;
    if (!name) continue;
    const lnl = dv.getUint16(off + 26, true);
    const lel = dv.getUint16(off + 28, true);
    const data = buf.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
    let raw;
    if (method === 0) raw = data;
    else if (method === 8)
      raw = new Uint8Array(
        await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
      );
    else continue;
    out.push({ name, data: raw });
  }
  if (!out.length) throw new Error("zip 안에 파일이 없어요.");
  return out;
}

function pickZip() {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".zip,application/zip,application/x-zip-compressed,application/octet-stream";
    inp.onchange = () => resolve((inp.files || [])[0] || null);
    inp.click();
  });
}

async function zipUpdate(btn, box, given) {
  const file = given || (await pickZip());
  if (!file) return;
  // 휴대폰 앱이면: 앱이 뒤에서 풀기·올리기·배포까지 해요 (창을 닫거나 다른 앱으로 가도 계속, 끝나면 알림)
  const app = window.LifeLogApp;
  if (app && typeof app.zipUpdate === "function") {
    try {
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1] || "");
        r.onerror = () => rej(new Error("파일을 읽지 못했어요."));
        r.readAsDataURL(file);
      });
      if (!app.zipUpdate(b64, location.origin))
        return toast("이미 서버 업데이트를 하는 중이에요. 알림줄에서 진행을 볼 수 있어요.");
      const msg =
        "📦 휴대폰 앱이 뒤에서 올리고 배포해요. 이 창을 닫거나 다른 앱으로 가도 괜찮아요. 진행과 결과는 알림줄에 떠요.";
      if (box) box.innerHTML = esc(msg);
      toast(msg, { sticky: true });
      // 화면을 열어 두면: 새 서버로 바뀌는 순간 저절로 새로고침
      const was = store.version;
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        if (document.visibilityState !== "visible") continue;
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          if (b && b.version && b.version !== was) {
            try {
              sessionStorage.setItem("splash", "1");
            } catch {}
            location.reload();
            return;
          }
        } catch {}
      }
    } catch (err) {
      toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
    }
    return;
  }
  const label = btn.textContent;
  btn.disabled = true;
  const say = (s) => {
    btn.textContent = s;
    if (box) box.innerHTML = esc(s);
  };
  try {
    say("압축 푸는 중…");
    const files = await unzipAll(file);
    const ver = (name) => {
      const f = files.find((x) => x.name === name);
      if (!f) return "";
      const head = new TextDecoder().decode(f.data.subarray(0, 120000));
      // 실제 코드의 VERSION 값을 먼저 봐요 (맨 윗줄 설명은 가끔 안 바뀌어 있어요)
      return (
        (head.match(/VERSION\s*=\s*["'](20\d\d\.\d\d\.\d\d-[a-z]+)["']/) ||
          head.match(/\((20\d\d\.\d\d\.\d\d-[a-z]+), 한 줄 배포용\)/) ||
          [])[1] || "?"
      );
    };
    const apiVer = ver("worker.js");
    const trackVer = ver("track-worker.js");
    uploadPlan(files.length, "업데이트 파일 올리는 중");
    for (let i = 0; i < files.length; i++) {
      say(`R2에 올리는 중 ${i + 1}/${files.length} · ${files[i].name}`);
      await api(`/admin/r2file?name=${encodeURIComponent(files[i].name)}`, {
        method: "PUT",
        headers: { "content-type": "application/octet-stream" },
        body: files[i].data,
      });
    }
    // 위치 수신 Worker는 버전이 바뀌었을 때만 배포해요
    if (trackVer) {
      const tb = trackBase();
      const now = await fetch(`${tb}/version`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
      if (now.version !== trackVer) {
        say(`수신(track) ${trackVer} 배포 중…`);
        await api("/admin/deploy", send("POST", { target: "track" }));
      }
    }
    if (apiVer && apiVer !== store.version) {
      say(`서버(api) ${apiVer} 배포 중…`);
      storageSet("autoDeploy", { v: apiVer, at: Date.now() });
      await api("/admin/deploy", send("POST", { target: "api" }));
      say("새 서버로 바꾸는 중이에요. 잠시 후 저절로 새로고침해요…");
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, i ? 1500 : 1000));
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          if (b && b.version && b.version !== store.version) break;
        } catch {}
      }
    } else say(`파일 ${files.length}개를 올렸어요. 화면을 새로 불러와요…`);
    try {
      sessionStorage.setItem("splash", "1");
    } catch {}
    setTimeout(() => location.reload(), 600);
  } catch (err) {
    toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
    btn.textContent = label;
    btn.disabled = false;
  }
}

async function runDeploy(btn, box) {
  const target = btn.dataset.deploy;
  const name = target === "api" ? "서버(api)" : "수신(track)";
  const ok = await confirmSheet(`R2에 올린 최신 파일로 ${name}을(를) 배포할까요?`, {
    ok: "배포",
    title: "서버 업데이트",
  });
  if (!ok) return;
  try {
    await busy(btn, async () => {
      btn.textContent = "배포 중...";
      const r = await api("/admin/deploy", send("POST", { target }));
      toast(`${r.script} 배포했어요 (${r.file})`, { sticky: true });
      if (box)
        box.innerHTML += `<br>✓ ${esc(r.script)} 배포 완료 · 연결 유지: ${esc(r.keptBindings.join(", ") || "없음")}`;
    });
    if (target === "api") {
      // 새 서버가 뜰 때까지 잠깐 기다렸다가 저절로 새로고침해요
      const before = (store.bootstrap && store.bootstrap.version) || store.version || "";
      toast("새 서버로 바꾸는 중이에요. 잠시 후 저절로 새로고침해요…", { ms: 15000 });
      let ver = "";
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, i ? 1500 : 1000));
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          ver = (b && b.version) || "";
          if (ver && ver !== before) break;
        } catch {}
      }
      try {
        sessionStorage.setItem("splash", "1");
      } catch {}
      location.reload();
    }
  } catch (err) {
    toast(err.message, { sticky: true });
  }
}

/* ================= 가족 활동 기록 (관리자) ================= */
async function loadActivity(box, email) {
  try {
    const rows = await api(`/activity?email=${encodeURIComponent(email)}&limit=120`);
    if (!rows.length) {
      box.innerHTML = '<p class="hint">아직 기록이 없어요. 오늘 이후 앱을 열거나 기록하면 여기에 쌓여요.</p>';
      return;
    }
    // 서버 시각(UTC) → 한국 시각, 날짜별로 묶기
    const kst = (at) => new Date(`${at.replace(" ", "T")}Z`).getTime() + 9 * 3600e3;
    const groups = new Map();
    for (const r of rows) {
      const t = new Date(kst(r.at));
      const day = t.toISOString().slice(0, 10);
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push({ ...r, hm: t.toISOString().slice(11, 16) });
    }
    box.innerHTML = [...groups.entries()]
      .map(
        ([day, list]) =>
          `<div class="act-day"><b>${esc(fmtMDW(day))}</b><ul>${list
            .map(
              (r) =>
                `<li><span class="num">${r.hm}</span> ${r.action === "앱 열기" ? "앱 열기" : `${esc(r.target)} ${esc(r.action)}`}${r.detail ? ` <small>· ${esc(r.detail)}</small>` : ""}</li>`,
            )
            .join("")}</ul></div>`,
      )
      .join("");
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
  }
}

// ---------- 글자로 찾기: 가계부·장소·일정 ----------
const SEARCH_CSS = `
.sr-box{position:sticky;top:0;z-index:2;background:var(--sheet);padding-bottom:8px;display:grid;gap:8px}
.sr-kinds{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.sr-kinds button{appearance:none;flex:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 12px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.sr-kinds button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.sr-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.sr-item{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);padding:8px 10px;font:inherit;cursor:pointer;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 10px;align-items:center}
.sr-item .ic{font-size:18px}
.sr-item .t{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item .s{grid-column:2/4;font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item .r{font-size:12.5px;color:var(--ink-2);white-space:nowrap;font-variant-numeric:tabular-nums}
.sr-item mark{background:color-mix(in srgb,#f5c542 55%,transparent);color:inherit;border-radius:3px;padding:0 1px}
.sr-n{font-size:13px;color:var(--ink-3);margin:2px 0 6px}`;
function openSearch() {
  injectStyle("search-css", SEARCH_CSS);
  const showMoney = can("ledger");
  const kinds = [
    ["all", "전체"],
    ...(showMoney ? [["ledger", "💰 가계부"]] : []),
    ["visits", "📍 장소"],
    ["events", "📅 일정"],
  ];
  let kind = "all";
  let data = null;
  let timer = null;
  let seq = 0;
  const sheet = openSheet({
    title: "글자로 찾기",
    body: `<div class="sr-box"><input type="search" class="sr-q" placeholder="예: 스타벅스, 병원, 생일 (이름·메모·분류·카드)" autocomplete="off" enterkeyhint="search">
      <div class="sr-kinds" role="group" aria-label="찾을 곳">${kinds.map(([k, t]) => `<button type="button" data-sk="${k}" aria-pressed="${k === kind}">${t}</button>`).join("")}</div></div>
      <p class="sr-n"></p><ul class="sr-list"></ul>`,
  });
  const box = sheet.body;
  const qEl = $(".sr-q", box);
  setTimeout(() => qEl.focus(), 250);
  const mark = (text, w) => {
    const t = String(text || "");
    if (!w) return esc(t);
    const i = t.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0) return esc(t);
    return `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + w.length))}</mark>${esc(t.slice(i + w.length))}`;
  };
  // 메모에서 찾은 글자 둘레만 짧게
  const around = (text, w) => {
    const t = String(text || "").replace(/\s+/g, " ");
    const i = t.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0) return "";
    const a = Math.max(0, i - 18);
    return (a ? "…" : "") + mark(t.slice(a, i + w.length + 30), w) + (i + w.length + 30 < t.length ? "…" : "");
  };
  const md = (d) => (d ? `${d.slice(2, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}` : "");
  const draw = () => {
    const list = $(".sr-list", box);
    const n = $(".sr-n", box);
    if (!data) {
      list.innerHTML = "";
      n.textContent = "찾을 글자를 넣어 주세요.";
      return;
    }
    const w = data.q;
    const rows = [];
    if (kind === "all" || kind === "ledger")
      for (const x of data.ledger || [])
        rows.push({
          d: x.date,
          html: `<button type="button" class="sr-item" data-sl="${esc(x.id)}"><span class="ic">${x.type === "income" ? "💰" : "💸"}</span><span class="t">${mark(x.title || x.category, w)}</span><span class="r ${x.type === "income" ? "amt-in" : "amt-out"}">${x.type === "income" ? "+" : ""}${won(x.amount)}</span><span class="s">${md(x.date)} · ${mark(x.category, w)}${x.account ? ` · ${mark(x.account, w)}` : ""}${x.memo && x.memo.toLowerCase().includes(w.toLowerCase()) ? ` · ${around(x.memo, w)}` : ""}</span></button>`,
        });
    if (kind === "all" || kind === "visits")
      for (const x of data.visits || [])
        rows.push({
          d: String(x.dt).slice(0, 10),
          html: `<button type="button" class="sr-item" data-sv="${esc(x.id)}"><span class="ic">${x.scope === "company" ? "🏢" : "📍"}</span><span class="t">${mark(x.name, w)}</span><span class="r">${esc(md(String(x.dt).slice(0, 10)))}</span><span class="s">${mark(x.region || x.address, w)}${x.memo && x.memo.toLowerCase().includes(w.toLowerCase()) ? ` · ${around(x.memo, w)}` : ""}</span></button>`,
        });
    if (kind === "all" || kind === "events")
      for (const x of data.events || [])
        rows.push({
          d: x.date,
          html: `<button type="button" class="sr-item" data-se="${esc(x.id)}"><span class="ic">${esc(x.emoji || "📅")}</span><span class="t">${mark(x.title, w)}</span><span class="r">${esc(md(x.date))}${x.repeat_rule && x.repeat_rule !== "none" ? " 🔁" : ""}</span><span class="s">${x.memo ? around(x.memo, w) || esc(x.memo.slice(0, 40)) : ""}</span></button>`,
        });
    rows.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)); // 최근 것부터
    const cnt = (k) => (data[k] || []).length;
    n.textContent = rows.length
      ? `'${w}' ${rows.length}건${kind === "all" ? ` (${[showMoney ? `가계부 ${cnt("ledger")}` : "", `장소 ${cnt("visits")}`, `일정 ${cnt("events")}`].filter(Boolean).join(" · ")})` : ""}${rows.length >= 200 ? " · 많아서 최근 것만 보여요" : ""}`
      : `'${w}'이(가) 들어간 기록이 없어요.`;
    list.innerHTML = rows.map((r) => `<li>${r.html}</li>`).join("");
  };
  const run = async () => {
    const w = qEl.value.trim();
    const my = ++seq;
    if (!w) {
      data = null;
      return draw();
    }
    try {
      const r = await api(`/search?q=${encodeURIComponent(w)}`);
      if (my === seq) {
        data = r;
        draw();
      }
    } catch (err) {
      if (my === seq) $(".sr-n", box).textContent = err.message;
    }
  };
  draw();
  qEl.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(run, 350);
  });
  qEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      run();
      qEl.blur();
    }
  });
  box.addEventListener("click", async (e) => {
    const kb = e.target.closest("[data-sk]");
    if (kb) {
      kind = kb.dataset.sk;
      $$("[data-sk]", box).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.sk === kind)));
      return draw();
    }
    const l = e.target.closest("[data-sl]");
    if (l) {
      const x = data.ledger.find((y) => y.id === l.dataset.sl);
      if (x) openMoneyForm({ date: x.date, entry: x });
      return;
    }
    const v = e.target.closest("[data-sv]");
    if (v) {
      try {
        openPlaceDetail(await api(`/visits/${encodeURIComponent(v.dataset.sv)}`));
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const ev = e.target.closest("[data-se]");
    if (ev) {
      const x = data.events.find((y) => y.id === ev.dataset.se);
      if (x) openEventForm(x.date, x);
    }
  });
  // 고치고 돌아오면 다시 찾아요
  const off = onDataChanged(() => data && run());
  sheet.onClose = () => off();
}

// ---------- 관리자: Cloudflare·바깥 API 무료 사용량 ----------
const nfmt = (n) =>
  n >= 1e6
    ? `${Math.round(n / 1e5) / 10}백만`
    : n >= 1e4
      ? `${Math.round(n / 1e3) / 10}만`
      : Math.round(n).toLocaleString("ko-KR");
const bytesText = (b) =>
  b >= 1e9 ? `${Math.round(b / 1e8) / 10}GB` : b >= 1e6 ? `${Math.round(b / 1e5) / 10}MB` : `${Math.round(b / 1e3)}KB`;
function usageBar(label, used, limit, text, note = "") {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const cls = pct >= 90 ? "bad" : pct >= 70 ? "warn" : "ok";
  return `<div class="u-row"><div class="u-top"><span>${esc(label)}</span><b class="${cls}">${Math.round(pct)}%</b></div>
    <div class="u-bar" role="img" aria-label="${esc(label)} ${Math.round(pct)}%"><i class="${cls}" style="width:${pct.toFixed(1)}%"></i></div>
    <small>${esc(text)}${note ? ` · ${esc(note)}` : ""}</small></div>`;
}
async function loadUsage(box) {
  if (!box) return;
  injectStyle(
    "usage-css",
    `
.u-row{display:grid;gap:3px;margin:8px 0 10px}
.u-top{display:flex;justify-content:space-between;font-size:13.5px}
.u-top b{font-variant-numeric:tabular-nums}
.u-top b.ok{color:var(--jade)}.u-top b.warn{color:var(--warn)}.u-top b.bad{color:var(--danger-ink)}
.u-bar{height:8px;border-radius:4px;background:var(--rule);overflow:hidden}
.u-bar i{display:block;height:100%;border-radius:4px}
.u-bar i.ok{background:var(--jade)}.u-bar i.warn{background:var(--warn)}.u-bar i.bad{background:var(--danger-ink)}
.u-row small{font-size:12px;color:var(--ink-3)}
.u-days{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px;font-variant-numeric:tabular-nums}
.u-days th,.u-days td{padding:3px 4px;text-align:right;border-bottom:1px solid var(--rule)}
.u-days th:first-child,.u-days td:first-child{text-align:left}
.u-days td.bad{color:var(--danger-ink);font-weight:700}`,
  );
  let u;
  try {
    u = await api("/usage");
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const F = u.free;
  const d1 = (u.d1 || []).find((x) => x.date === u.day) || { read: 0, write: 0 };
  const wk = (u.workers || []).find((x) => x.date === u.day) || { requests: 0, scripts: {} };
  const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  let html = '<h4 style="margin:4px 0">오늘 (한국 오전 9시부터, 매일 9시에 다시 0)</h4>';
  if (u.d1) {
    html += usageBar(
      "D1 쓰기",
      d1.write,
      F.d1Write,
      `${nfmt(d1.write)} / ${nfmt(F.d1Write)}줄`,
      "넘으면 저장이 멈춰요",
    );
    html += usageBar("D1 읽기", d1.read, F.d1Read, `${nfmt(d1.read)} / ${nfmt(F.d1Read)}줄`, "넘으면 앱이 안 열려요");
  }
  if (u.workers)
    html += usageBar(
      "Worker 요청",
      wk.requests,
      F.workerReq,
      `${nfmt(wk.requests)} / ${nfmt(F.workerReq)}번`,
      Object.entries(wk.scripts || {})
        .map(([k, v]) => `${k.replace(/^(life|family)-log-/, "")} ${nfmt(v)}`)
        .join(", "),
    );
  html += '<h4 style="margin:12px 0 4px">이번 달·전체</h4>';
  if (u.r2) {
    html += usageBar(
      "R2 쓰기 작업 (Class A)",
      u.r2.classA,
      F.r2A,
      `${nfmt(u.r2.classA)} / ${nfmt(F.r2A)}번 (${u.r2.month})`,
    );
    html += usageBar(
      "R2 읽기 작업 (Class B)",
      u.r2.classB,
      F.r2B,
      `${nfmt(u.r2.classB)} / ${nfmt(F.r2B)}번 (${u.r2.month})`,
    );
  }
  if (u.r2Bytes != null)
    html += usageBar("R2 저장 용량 (사진·화면 파일)", u.r2Bytes, F.r2GB * 1e9, `${bytesText(u.r2Bytes)} / ${F.r2GB}GB`);
  if (u.d1SizeBytes != null)
    html += usageBar(
      "D1 데이터베이스 크기",
      u.d1SizeBytes,
      F.d1SizeMB * 1e6,
      `${bytesText(u.d1SizeBytes)} / ${F.d1SizeMB}MB`,
    );
  if (u.apis && u.apis.apis) {
    html += '<h4 style="margin:12px 0 4px">바깥 API (우리 앱이 스스로 멈추는 한도)</h4>';
    for (const [k, a] of Object.entries(u.apis.apis))
      html += usageBar(
        a.name,
        a.used,
        a.limit,
        `${nfmt(a.used)} / ${nfmt(a.limit)}번 (${k === "vision" ? "이번 달" : "오늘"})`,
      );
  }
  if (u.d1 && u.d1.length) {
    html += `<h4 style="margin:12px 0 4px">최근 7일 D1</h4><table class="u-days"><thead><tr><th>날짜</th><th>쓰기</th><th>읽기</th>${u.workers ? "<th>요청</th>" : ""}</tr></thead><tbody>${u.d1
      .map((x) => {
        const w = (u.workers || []).find((y) => y.date === x.date);
        return `<tr><td>${md(x.date)}</td><td class="${x.write >= F.d1Write ? "bad" : ""}">${nfmt(x.write)}</td><td class="${x.read >= F.d1Read ? "bad" : ""}">${nfmt(x.read)}</td>${u.workers ? `<td>${w ? nfmt(w.requests) : "-"}</td>` : ""}</tr>`;
      })
      .join("")}</tbody></table>`;
  }
  if (u.errors && u.errors.length) {
    const perm = u.errors.some((e) => /auth|permission|not authorized|access/i.test(e));
    html += `<p class="hint" style="color:var(--warn)">${perm ? "Cloudflare 토큰(CF_API_TOKEN)에 <b>Account Analytics 읽기</b> 권한을 더해 주세요. " : ""}일부를 못 읽었어요: ${esc(u.errors.join(" · "))}</p>`;
  }
  html += '<p class="hint">Cloudflare 집계는 몇 분 늦게 반영돼요. 날짜는 UTC 기준이에요.</p>';
  box.innerHTML = html;
}