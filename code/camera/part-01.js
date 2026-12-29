// camera.js — 조각 1 (읽기용으로 편 사본. 원본: server/camera.js)
// 이 조각의 이름들: CSS, stamp, openMultiCamera, preview, fallback

// 나의 기록장 — 여러 장 찍기 카메라 (camera.js)
// 화면 안에서 카메라를 켜고 셔터를 여러 번 눌러 찍은 뒤, 미리보기에서 고른 사진만 넘겨줘요.
// openMultiCamera() → Promise<File[]> (취소하면 [])
import { esc, injectStyle, toast } from "./core.js";

const CSS = `
.mc-cam{position:fixed;inset:0;z-index:1000;background:#000;color:#fff;display:flex;flex-direction:column;touch-action:none}
.mc-cam video{flex:1;min-height:0;width:100%;object-fit:cover;background:#000}
.mc-cam .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .25s}
.mc-cam .flash.on{opacity:.75;transition:none}
.mc-cam .strip{display:flex;gap:6px;overflow-x:auto;padding:8px 10px;min-height:68px;background:rgba(0,0,0,.6)}
.mc-cam .strip img{flex:none;width:52px;height:52px;object-fit:cover;border-radius:8px;border:2px solid rgba(255,255,255,.7)}
.mc-cam .bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;padding:12px 16px calc(16px + env(safe-area-inset-bottom,0px));background:#000}
.mc-cam .bar button{appearance:none;border:0;background:none;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;min-height:44px}
.mc-cam .bar .x{justify-self:start}
.mc-cam .bar .done{justify-self:end;background:#1f7a69;border-radius:999px;padding:0 16px}
.mc-cam .bar .done:disabled{opacity:.4}
.mc-cam .bar .shutter{width:74px;height:74px;border-radius:50%;border:5px solid #fff;background:rgba(255,255,255,.25);padding:0}
.mc-cam .bar .shutter:active{background:#fff}
.mc-cam .top{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;background:linear-gradient(rgba(0,0,0,.55),transparent);font-size:14px;font-weight:700}
.mc-cam .top button{appearance:none;border:1px solid rgba(255,255,255,.6);background:rgba(0,0,0,.35);color:#fff;border-radius:999px;min-height:36px;padding:0 12px;font:inherit;font-size:13px;cursor:pointer}
.mc-pv{position:fixed;inset:0;z-index:1001;background:var(--paper);color:var(--ink);display:flex;flex-direction:column}
.mc-pv header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 10px;border-bottom:1px solid var(--rule)}
.mc-pv header b{font-size:16px}
.mc-pv header button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:999px;min-height:36px;padding:0 12px;font:inherit;font-size:13px;cursor:pointer}
.mc-pv .grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;padding:10px;align-content:start}
.mc-pv .it{position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;border:0;padding:0;cursor:pointer;background:var(--rule)}
.mc-pv .it img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .12s}
.mc-pv .it .ck{position:absolute;right:6px;top:6px;width:26px;height:26px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.3);display:grid;place-items:center;color:#fff;font-size:15px;font-weight:800}
.mc-pv .it[aria-pressed="true"] .ck{background:var(--jade);border-color:var(--jade)}
.mc-pv .it[aria-pressed="false"] img{opacity:.45;transform:scale(.92)}
.mc-pv footer{display:flex;gap:8px;padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--rule)}
.mc-pv footer .btn{flex:1;white-space:nowrap}
.mc-pv footer .btn.primary{flex:2}
.mc-big{position:fixed;inset:0;z-index:1002;background:#000;display:grid;place-items:center}
.mc-big img{max-width:100%;max-height:100%;object-fit:contain}
`;

const stamp = () => {
  const d = new Date(Date.now() + 9 * 3600e3);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "_");
};

export function openMultiCamera(opts = {}) {
  injectStyle("multicam-css", CSS);
  return new Promise((resolve) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fallback(resolve);
    const shots = []; // { file, url }
    let stream = null;
    let facing = "environment";
    const root = document.createElement("div");
    root.className = "mc-cam";
    root.innerHTML = `
      <video playsinline muted autoplay></video>
      <div class="flash"></div>
      <div class="top"><span class="n">0장</span><button type="button" data-act="flip">↺ 앞·뒤 바꾸기</button></div>
      <div class="strip"></div>
      <div class="bar"><button type="button" class="x" data-act="cancel">취소</button><button type="button" class="shutter" data-act="shot" aria-label="찍기"></button><button type="button" class="done" data-act="done" disabled>다 찍었어요</button></div>`;
    document.body.appendChild(root);
    document.body.classList.add("sheet-open");
    const video = root.querySelector("video");
    const stop = () => stream && stream.getTracks().forEach((t) => t.stop());
    const close = () => {
      stop();
      root.remove();
      document.body.classList.remove("sheet-open");
    };
    const start = async () => {
      stop();
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 2560 }, height: { ideal: 1440 } },
          audio: false,
        });
        video.srcObject = stream;
        await video.play().catch(() => {});
      } catch (err) {
        close();
        // 앱 안 카메라가 안 되면 폰 기본 카메라로 찍기
        toast(
          `카메라를 켜지 못했어요(${err.name === "NotAllowedError" ? "카메라 권한을 허용해 주세요" : err.message})`,
          {
            sticky: true,
            action: { label: "폰 카메라로 찍기", onClick: () => fallback(resolve) },
          },
        );
      }
    };
    const update = () => {
      root.querySelector(".n").textContent = `${shots.length}장`;
      root.querySelector(".done").disabled = !shots.length;
      root.querySelector(".done").textContent = shots.length ? `다 찍었어요 (${shots.length})` : "다 찍었어요";
      root.querySelector(".strip").innerHTML = shots.map((s) => `<img src="${s.url}" alt="">`).join("");
      const st = root.querySelector(".strip");
      st.scrollLeft = st.scrollWidth;
    };
    const shoot = () => {
      if (!video.videoWidth) return;
      const c = document.createElement("canvas");
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      const fl = root.querySelector(".flash");
      fl.classList.add("on");
      setTimeout(() => fl.classList.remove("on"), 60);
      if (navigator.vibrate) navigator.vibrate(20);
      c.toBlob(
        (b) => {
          if (!b) return;
          const file = new File([b], `photo_${stamp()}_${shots.length + 1}.jpg`, {
            type: "image/jpeg",
            lastModified: Date.now(),
          });
          shots.push({ file, url: URL.createObjectURL(b) });
          update();
        },
        "image/jpeg",
        0.9,
      );
    };
    root.addEventListener("click", (e) => {
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const act = a.dataset.act;
      if (act === "shot") return shoot();
      if (act === "flip") {
        facing = facing === "environment" ? "user" : "environment";
        return start();
      }
      if (act === "cancel") {
        if (shots.length && !confirm(`찍은 ${shots.length}장을 버릴까요?`)) return;
        close();
        shots.forEach((s) => URL.revokeObjectURL(s.url));
        return resolve([]);
      }
      if (act === "done") {
        stop();
        root.remove();
        preview(shots, resolve, opts, () => {
          document.body.appendChild(root);
          start();
        });
      }
    });
    start();
  });
}

// 미리보기: 누르면 선택/빼기, 길게 누르면 크게 보기
function preview(shots, resolve, opts, again) {
  const pick = shots.map(() => true);
  const pv = document.createElement("div");
  pv.className = "mc-pv";
  const draw = () => {
    const n = pick.filter(Boolean).length;
    pv.innerHTML = `
      <header><b>${n}/${shots.length}장 고름</b><span><button type="button" data-act="all">${n === shots.length ? "모두 빼기" : "모두 고르기"}</button> <button type="button" data-act="more">더 찍기</button></span></header>
      <div class="grid">${shots
        .map(
          (s, i) =>
            `<button type="button" class="it" data-i="${i}" aria-pressed="${pick[i]}"><img src="${esc(s.url)}" alt=""><span class="ck">${pick[i] ? "✓" : ""}</span></button>`,
        )
        .join("")}</div>
      <p class="hint" style="margin:0 14px">사진을 누르면 고르거나 뺄 수 있어요. 길게 누르면 크게 봐요.</p>
      <footer><button type="button" class="btn" data-act="cancel">취소</button><button type="button" class="btn primary" data-act="ok" ${n ? "" : "disabled"}>${esc(opts.okText ? opts.okText(n) : `고른 ${n}장으로 장소 기록`)}</button></footer>`;
  };
  draw();
  document.body.appendChild(pv);
  let timer = null;
  pv.addEventListener("pointerdown", (e) => {
    const it = e.target.closest("[data-i]");
    if (!it) return;
    timer = setTimeout(() => {
      timer = "big";
      const big = document.createElement("div");
      big.className = "mc-big";
      big.innerHTML = `<img src="${esc(shots[Number(it.dataset.i)].url)}" alt="">`;
      big.addEventListener("click", () => big.remove());
      document.body.appendChild(big);
    }, 450);
  });
  pv.addEventListener("pointerup", () => timer && timer !== "big" && clearTimeout(timer));
  pv.addEventListener("click", (e) => {
    if (timer === "big") {
      timer = null;
      return;
    }
    const it = e.target.closest("[data-i]");
    if (it) {
      pick[Number(it.dataset.i)] = !pick[Number(it.dataset.i)];
      return draw();
    }
    const a = e.target.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "all") {
      const allOn = pick.every(Boolean);
      pick.fill(!allOn);
      return draw();
    }
    if (a.dataset.act === "more") {
      pv.remove();
      return again();
    }
    pv.remove();
    document.body.classList.remove("sheet-open");
    if (a.dataset.act === "cancel") {
      shots.forEach((s) => URL.revokeObjectURL(s.url));
      return resolve([]);
    }
    resolve(shots.filter((_, i) => pick[i]).map((s) => s.file));
  });
}

function fallback(resolve) {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "image/*";
  inp.capture = "environment";
  inp.multiple = true;
  inp.onchange = () => resolve(Array.from(inp.files || []));
  inp.click();
}
