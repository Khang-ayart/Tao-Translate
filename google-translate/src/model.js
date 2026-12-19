// Công cụ dịch (vBook hiện thành danh sách chọn). id được truyền vào translate() qua tham số model.
function execute() {
  return Response.success([
    {
      id: "auto",
      name: "Tự động (Google, bị chặn thì Edge)",
      description: "Khuyên dùng."
    },
    {
      id: "google",
      name: "Chỉ Google Translate",
      description: "Báo lỗi nếu Google chặn."
    },
    {
      id: "edge",
      name: "Chỉ Microsoft Edge Translate",
      description: "Không dùng Google."
    }
  ]);
}
