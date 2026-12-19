// Danh sách ngôn ngữ cho vBook. id là mã ngôn ngữ của Google Translate.
function execute() {
  return Response.success([
    { id: "vi", name: "Tiếng Việt" },
    { id: "zh-CN", name: "Tiếng Trung (giản thể)" },
    { id: "zh-TW", name: "Tiếng Trung (phồn thể)" },
    { id: "en", name: "Tiếng Anh" },
    { id: "ja", name: "Tiếng Nhật" },
    { id: "ko", name: "Tiếng Hàn" },
    { id: "th", name: "Tiếng Thái" },
    { id: "id", name: "Tiếng Indonesia" },
    { id: "ru", name: "Tiếng Nga" },
    { id: "fr", name: "Tiếng Pháp" },
    { id: "de", name: "Tiếng Đức" },
    { id: "es", name: "Tiếng Tây Ban Nha" },
    { id: "pt", name: "Tiếng Bồ Đào Nha" }
  ]);
}
