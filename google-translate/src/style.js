// Văn phong (vBook hiện thành danh sách chọn). id được truyền vào translate() qua tham số style.
function execute() {
  return Response.success([
    {
      id: "default",
      name: "Mặc định",
      description: "Chỉ ép dịch đúng tên trong file Name."
    },
    {
      id: "tienhiep",
      name: "Tiên hiệp / cổ trang",
      description: "Thêm danh xưng (sư huynh, tông chủ...) và xưng hô ta, hắn, nàng."
    }
  ]);
}
