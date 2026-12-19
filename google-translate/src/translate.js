// Gọi API Worker của bạn: POST {URL}/translate  { text, from, to }  ->  { text }

function readSetting(key) {
  // Ưu tiên localConfig (giá trị người dùng nhập), sau đó tới hằng số do vBook tiêm vào.
  var v = "";
  try {
    if (typeof localConfig !== "undefined" && localConfig.getItem) {
      v = localConfig.getItem(key, "") || "";
    }
  } catch (e) {}
  if (!v) {
    try {
      if (key === "api_url" && typeof api_url !== "undefined") v = api_url || "";
      if (key === "api_token" && typeof api_token !== "undefined") v = api_token || "";
      if (key === "dict_base" && typeof dict_base !== "undefined") v = dict_base || "";
      if (key === "names_file" && typeof names_file !== "undefined") v = names_file || "";
    } catch (e) {}
  }
  return ("" + v).trim();
}

function execute(text, from, to, source, model, style) {
  var base = readSetting("api_url").replace(/\/+$/, "");
  if (!base) {
    return Response.error("Chưa nhập URL API. Vào cài đặt extension, điền ô URL API.");
  }
  base = base.replace(/\/translate$/, "");

  from = from || "auto";
  to = to || "vi";

  var headers = { "Content-Type": "application/json" };
  var token = readSetting("api_token");
  if (token) headers["Authorization"] = "Bearer " + token;

  var res = fetch(base + "/translate", {
    method: "POST",
    headers: headers,
    body: JSON.stringify({
      text: text,
      from: from,
      to: to,
      style: style || "default",
      model: model || "auto",
      dict_base: readSetting("dict_base"),
      names: readSetting("names_file") || "Names.txt"
    })
  });

  if (!res.ok) {
    var detail = "";
    try {
      var err = res.json();
      if (err && err.error) detail = ": " + err.error;
    } catch (e) {}
    return Response.error("API lỗi HTTP " + res.status + detail);
  }

  var data = res.json();
  if (!data || typeof data.text !== "string") {
    return Response.error("API trả về dữ liệu không đúng định dạng");
  }
  return Response.success(data.text);
}
