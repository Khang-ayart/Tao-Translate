// EverAI TTS: gửi yêu cầu -> hỏi lại đến khi xong -> tải mp3 -> trả về base64.
// Tài liệu: https://help.everai.vn/api-docs/text-to-speech

var BASE = "https://www.everai.vn/api/v1/tts";
var MAX_WAIT_MS = 90000;

function readSetting(key) {
  var v = "";
  try {
    if (key === "api_key" && typeof api_key !== "undefined") v = api_key || "";
    if (key === "model_id" && typeof model_id !== "undefined") v = model_id || "";
  } catch (e) {}
  return ("" + v).trim();
}

function parseJson(res) {
  try {
    return res.json();
  } catch (e) {
    return null;
  }
}

function describeError(j, res) {
  if (j && (j.error_message || j.error_code)) {
    return "EverAI: " + (j.error_message || "") + (j.error_code ? " (mã " + j.error_code + ")" : "");
  }
  return "EverAI trả về HTTP " + (res ? res.status : "?");
}

function execute(text, voiceId) {
  var key = readSetting("api_key");
  if (!key) return Response.error("Chưa nhập API key EverAI trong cài đặt extension.");
  text = ("" + (text || "")).trim();
  if (!text) return Response.success("");
  if (!voiceId) return Response.error("Chưa chọn giọng đọc.");

  var auth = { Authorization: "Bearer " + key };
  var headers = { Authorization: "Bearer " + key, "Content-Type": "application/json" };

  var body = {
    response_type: "indirect",
    input_text: text,
    voice_code: voiceId,
    audio_type: "mp3"
  };
  var model = readSetting("model_id");
  if (model) body.model_id = model;

  // 1) Gửi yêu cầu
  var res = fetch(BASE, { method: "POST", headers: headers, body: JSON.stringify(body) });
  var j = parseJson(res);
  if (!res.ok || !j || j.status !== 1 || !j.result || !j.result.request_id) {
    return Response.error(describeError(j, res));
  }
  var id = j.result.request_id;

  // 2) Hỏi lại đến khi xong
  var waited = 0;
  var delay = 500;
  var link = "";
  while (waited < MAX_WAIT_MS) {
    sleep(delay);
    waited += delay;
    if (delay < 1500) delay += 250;

    var pr = fetch(BASE + "/" + id, { method: "GET", headers: auth });
    var pj = parseJson(pr);
    if (!pr.ok || !pj) {
      // Lỗi mạng thoáng qua: thử lại, quá lâu thì dừng ở vòng lặp
      if (pr.status === 401 || pr.status === 403) return Response.error(describeError(pj, pr));
      continue;
    }
    if (pj.status === 0) return Response.error(describeError(pj, pr));

    var r = pj.result || {};
    var st = ("" + (r.status || "")).toLowerCase();
    if (st === "failed" || st === "failure" || st === "error") {
      return Response.error("EverAI tạo audio thất bại.");
    }
    if (r.audio_expired === true) return Response.error("Audio EverAI đã hết hạn lưu.");
    if ((st === "done" || st === "success" || st === "completed") && r.audio_link) {
      link = r.audio_link;
      break;
    }
  }
  if (!link) return Response.error("Hết thời gian chờ EverAI (" + MAX_WAIT_MS / 1000 + " giây).");

  // 3) Tải mp3
  var audio = fetch(link, { method: "GET" });
  if (!audio.ok && (audio.status === 401 || audio.status === 403)) {
    audio = fetch(link, { method: "GET", headers: auth });
  }
  if (!audio.ok) return Response.error("Không tải được file audio (HTTP " + audio.status + ").");
  var b64 = audio.base64();
  if (!b64) return Response.error("File audio rỗng.");
  return Response.success(b64);
}
