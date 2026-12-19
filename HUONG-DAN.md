# Google Dịch cho vBook (API riêng)

Gồm 3 phần:
- `worker/index.js`  : API dịch, chạy miễn phí trên Cloudflare Workers (đã có lớp từ điển ép dịch đúng tên).
- `repo/google-translate/` : extension vBook (loại dịch), đã kèm `plugin.zip`.
- `repo/plugin.json` : file kho (registry) để vBook cài extension.
- `repo/dict/` : từ điển (Names.txt mẫu, Titles.txt, PhienAm.txt). Đưa lên GitHub cùng repo.

Làm theo 3 bước, không cần cài phần mềm nào.

## Bước 1. Tạo API trên Cloudflare (khoảng 5 phút)

1. Vào https://dash.cloudflare.com, đăng nhập (đăng ký miễn phí nếu chưa có).
2. Menu **Workers & Pages** -> **Create** -> **Create Worker** -> đặt tên, ví dụ `vbook-dich` -> **Deploy**.
3. Bấm **Edit code**. Xóa hết code mẫu, dán toàn bộ nội dung file `worker/index.js`, bấm **Deploy**.
4. Copy địa chỉ Worker, dạng `https://vbook-dich.TEN-BAN.workers.dev`.
5. Mở địa chỉ đó trên trình duyệt. Thấy `{"ok":true,...}` là xong.

Tùy chọn đặt mật khẩu cho API: Worker -> **Settings** -> **Variables and Secrets** -> **Add** -> loại *Secret*, tên `TOKEN`, giá trị tự đặt. Sau đó nhập đúng giá trị đó vào ô Token trong extension.

## Bước 2. Đưa extension lên GitHub

1. Tạo repo **public** mới trên https://github.com (ví dụ `vbook-ext`).
2. **Add file -> Upload files**: tải lên toàn bộ nội dung thư mục `repo/` (file `plugin.json` và thư mục `google-translate`). Commit.
3. Mở file `plugin.json` ở gốc repo, bấm biểu tượng bút chì, thay mọi chữ `USERNAME/REPO` bằng tên tài khoản và tên repo của bạn (ví dụ `nguyenvan/vbook-ext`). Commit.
4. Link kho của bạn là:
   `https://raw.githubusercontent.com/USERNAME/REPO/refs/heads/main/plugin.json`

## Bước 3. Cài vào vBook

1. Trong vBook: thêm link kho ở trên vào danh sách repository/kho extension.
2. Cài **Google Dịch (API riêng)** (mục loại DỊCH).
3. Mở cài đặt extension, dán địa chỉ Worker vào ô **URL API** (và Token nếu có).
4. Chọn extension này làm trình dịch.

## Bước 4. Dịch đúng tên (từ điển)

Google không biết tên riêng trong truyện, nên extension thay tên bằng bản Việt **trước khi** gửi cho Google, rồi kiểm tra lại sau khi dịch. Nếu Google làm hỏng tên, nó tự dịch lại mảnh đó bằng cách an toàn hơn.

1. Thư mục `repo/dict/` đã được tải lên GitHub ở Bước 2. Link thư mục là:
   `https://raw.githubusercontent.com/USERNAME/REPO/refs/heads/main/dict/`
   Dán link này vào ô **Link thư mục từ điển** trong cài đặt extension (nhớ có dấu `/` ở cuối).
2. Mở `dict/Names.txt` trên GitHub, bấm bút chì để sửa. Mỗi dòng một tên:
   - `林动=Lâm Động` ép dịch đúng như bạn viết.
   - `青阳镇=` để trống vế phải thì tự đổi sang Hán Việt bằng `PhienAm.txt` (ra "Thanh Dương Trấn").
   - Tên dài được ưu tiên hơn tên ngắn. Tên 1 chữ bị bỏ qua vì dễ khớp nhầm.
3. Mỗi truyện nên có file riêng (ví dụ `TienNghich.txt`). Gõ tên file đó vào ô **Tên file Name của truyện này**.
4. Trong vBook, ở mục chọn văn phong, chọn **Tiên hiệp / cổ trang** nếu muốn thêm:
   - danh xưng (sư huynh, tông chủ, thiếu gia...) lấy từ `Titles.txt`;
   - đổi xưng hô của Google: tôi thành ta, anh ấy thành hắn, cô ấy thành nàng.
   Chọn **Mặc định** nếu chỉ cần đúng tên.

Sửa file trên GitHub xong, tối đa khoảng 5 phút sau Worker mới đọc bản mới.

Không dùng được: `VietPhrase` (43MB), `Rule_new.txt`, bộ rule số `v22`. Chúng viết cho engine QT của vBook, còn ở đây Google lo phần dịch câu và số.

## Công cụ dịch và lỗi 429

Google hay chặn Worker (lỗi "HTTP 429") vì IP của Cloudflare dùng chung. Vì vậy extension có mục chọn **công cụ dịch** trong vBook:

- **Tự động** (khuyên dùng): dùng Google, nếu Google chặn thì tự chuyển sang Microsoft Edge Translate.
- **Chỉ Google** hoặc **Chỉ Edge**.

## Khi gặp lỗi

- "Chưa nhập URL API": chưa điền ô URL API.
- "API lỗi HTTP 502 ... giới hạn": Google đang chặn tạm vì dịch quá nhanh. Đợi một lúc, giảm số luồng dịch trong vBook.
- "HTTP 401": sai Token.
- Tên vẫn sai: kiểm tra đúng dấu `/` cuối link thư mục, đúng tên file, và tên đã có trong file Name. Worker trả kèm `warnings` nêu rõ file nào không tải được.
- Gói miễn phí của Cloudflare Workers cho 100.000 request mỗi ngày, thừa cho đọc truyện.

## Lưu ý

- API dùng điểm cuối web miễn phí của Google Translate, không phải Cloud Translation chính thức. Không có cam kết ổn định và có thể bị giới hạn nếu dùng rất nhiều. Muốn ổn định hơn thì chuyển sang API chính thức có key.
- Google Translate dịch máy móc, không từ chối nội dung. Ô `nsfw` trong `plugin.json` chỉ là nhãn phân loại extension, không ảnh hưởng việc dịch.

## Đọc truyện bằng giọng EverAI (extension TTS)

1. Tạo API key tại https://everai.vn/api (đăng nhập, mục API). Key này của riêng bạn, mỗi ký tự đọc sẽ tốn credit.
2. Trong vBook, cài **EverAI TTS** từ cùng kho extension ở trên (loại TTS).
3. Mở cài đặt extension, dán **API key**. Có thể dán thêm **mã giọng tùy chỉnh** (voice_code của giọng clone). Mã giọng lấy ở everai.vn/voice-cloning, nút "ID" cạnh tên giọng.
4. Chọn giọng đọc trong vBook.

Lưu ý:
- Giọng Echo, Nova, Onyx tốn ít credit hơn giọng cao cấp (theo tài liệu EverAI: 100 so với 1.000 credit mỗi 1.000 ký tự). Bạn nên xem bảng giá trên everai.vn trước khi đọc cả bộ truyện.
- EverAI tạo âm thanh theo kiểu "gửi yêu cầu rồi chờ", nên mỗi câu mất vài giây. Extension đã đặt tải trước 3 câu chạy song song. Nếu bị chặn do gửi quá nhanh, hạ `preload_size` xuống 1 hoặc 2.
