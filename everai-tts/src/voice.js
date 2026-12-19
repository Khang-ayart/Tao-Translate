// Danh sách giọng EverAI (theo tài liệu help.everai.vn). id là voice_code.
// Giá theo tài liệu: giọng "mặc định" 100 credit, giọng cao cấp 1000 credit (mỗi 1.000 ký tự).

function readSetting(key) {
  var v = "";
  try {
    if (key === "custom_voice" && typeof custom_voice !== "undefined") v = custom_voice || "";
  } catch (e) {}
  return ("" + v).trim();
}

function execute() {
  var voices = [
    { id: "vi_female_thuytrang_mb", name: "Thùy Trang (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_male_lehoang_mb", name: "Lê Hoàng (nam, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_male_minhtriet_mb", name: "Minh Triết (nam, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_female_hacuc_mb", name: "Hạ Cúc (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_male_ductrong_mb", name: "Đức Trọng (nam, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_female_kieunhi_mn", name: "Kiều Nhi (nữ, miền Nam) 1000cr", language: "vi-VN" },
    { id: "vi_female_huyenanh_mb", name: "Huyền Anh (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_female_halinh_mb", name: "Hà Linh (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_female_hoaian_mb", name: "Hoài An (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_female_khanhhuyentvc_mb", name: "Khánh Huyền (nữ, miền Bắc) 1000cr", language: "vi-VN" },
    { id: "vi_male_echo_default", name: "Echo (nam, giọng US) 100cr", language: "vi-VN" },
    { id: "vi_female_nova_default", name: "Nova (nữ, giọng US) 100cr", language: "vi-VN" },
    { id: "vi_male_onyx_default", name: "Onyx (nam, giọng US) 100cr", language: "vi-VN" },

    { id: "en_male_echo_default", name: "Echo (nam, Mỹ) 100cr", language: "en-US" },
    { id: "en_female_nova_default", name: "Nova (nữ, Mỹ) 100cr", language: "en-US" },
    { id: "en_male_onyx_default", name: "Onyx (nam, Mỹ) 100cr", language: "en-US" },
    { id: "en_female_emily_us", name: "Emily (nữ, Mỹ) 1000cr", language: "en-US" },
    { id: "en_female_alice_default", name: "Alice (nữ, Mỹ) 1000cr", language: "en-US" },
    { id: "en_female_jessica_au", name: "Jessica (nữ, Úc) 1000cr", language: "en-AU" },
    { id: "en_female_elara_br", name: "Elara (nữ, Anh) 1000cr", language: "en-GB" },
    { id: "en_female_meera_indian", name: "Meera (nữ, Ấn Độ) 1000cr", language: "en-IN" },

    { id: "zh_female_liu-ying_default", name: "Liu Ying (nữ) 1000cr", language: "zh-CN" },
    { id: "jp_female_yuki_default", name: "Yuki (nữ) 1000cr", language: "ja-JP" },
    { id: "kr_female_seo-yeon_default", name: "Seo Yeon (nữ) 1000cr", language: "ko-KR" },
    { id: "fr_female_camille_default", name: "Camille (nữ) 1000cr", language: "fr-FR" },
    { id: "es_female_elana_default", name: "Elena (nữ) 1000cr", language: "es-ES" }
  ];

  // Giọng tùy chỉnh (ví dụ giọng clone): đặt lên đầu danh sách.
  var custom = readSetting("custom_voice");
  if (custom) {
    voices.unshift({ id: custom, name: "Giọng tùy chỉnh (" + custom + ")", language: "vi-VN" });
  }
  return Response.success(voices);
}
