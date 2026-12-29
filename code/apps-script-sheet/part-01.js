// apps-script-sheet.js — 조각 1 (읽기용으로 편 사본. 원본: server/apps-script-sheet.js)
// 이 조각의 이름들: doPost, out

// 우리가족 기록장 — 구글 시트 저장 + 메일 보내기용 Apps Script (apps-script-sheet.js)
// 이 코드는 구글 시트의 "확장 프로그램 → Apps Script"에 붙여 넣습니다.
// 나의 기록장(life-log-api)이 매일 새벽 4시와 '지금 저장' 버튼을 누를 때 보내 준 내용으로
// 시트의 탭(가계부, 장소기록, 일정, 스케쥴)을 새로 씁니다.
// 앱에서 '메일로 보내기'를 누르면 이 구글 계정(Gmail)으로 첨부 파일과 함께 메일을 보냅니다.

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty("TOKEN");
    if (!expected || body.token !== expected) return out({ ok: false, error: "unauthorized" });

    // 메일 보내기 (카드 내역 엑셀 등)
    if (body.action === "mail") {
      const att = body.b64
        ? [
            Utilities.newBlob(
              Utilities.base64Decode(body.b64),
              body.mime || "application/octet-stream",
              body.filename || "file",
            ),
          ]
        : [];
      MailApp.sendEmail({
        to: body.to,
        subject: body.subject || "우리가족 기록장",
        body: body.body || "",
        attachments: att,
        name: "우리가족 기록장",
      });
      return out({ ok: true });
    }
    if (!body.tabs) return out({ ok: false, error: "unknown action" });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    Object.keys(body.tabs).forEach((name) => {
      const rows = body.tabs[name];
      const sh = ss.getSheetByName(name) || ss.insertSheet(name);
      sh.clearContents();
      if (rows.length && rows[0].length) {
        sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
      }
      sh.setFrozenRows(1);
    });

    // 마지막 저장 시각을 '동기화' 탭에 남깁니다.
    const log = ss.getSheetByName("동기화") || ss.insertSheet("동기화");
    log.getRange(1, 1, 1, 2).setValues([["마지막 저장", body.syncedAt || new Date().toISOString()]]);

    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
