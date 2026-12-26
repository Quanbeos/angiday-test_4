# Biên bản kiểm thử ANGIDAY 0.4.0

Ngày 26 tháng 12 năm 2026, Linux, Node.js 24.24.0. Dùng npm test để kiểm tra cây thư mục, cú pháp, import và chạy bộ thử tự động. 98 bài đạt, 0 lỗi, 0 bỏ qua. Các bài dùng thư mục tạm hoặc bộ nhớ riêng. Chạy lại trên bản giải nén để kiểm tra tính đầy đủ của gói.

## Phạm vi đã thử

| Phạm vi | Kết quả kiểm tra |
|---|---|
| Dữ liệu | 710 nhóm tên và mã riêng, 804 tên gốc, 150 nhóm ưu tiên, 477 lượt đối chiếu từ 196 URL. Đã kiểm tra sự tương ứng trong dữ liệu, chưa xác minh lại toàn bộ nội dung web |
| Lọc | Kết hợp bữa, khẩu vị, giá sàn và trần, 34 tỉnh thành, tên cũ không dấu, chỉ địa phương, danh sách loại trừ, không có kết quả |
| Hộp và gắp | Tránh lặp, 5 bữa gần nhất, khay 6 nhóm khác nhau, chọn và gắp bằng nút mũi tên, chọn lại và chốt |
| Nhóm | Hai đến mười người, bộ lọc cá nhân, đổi danh sách, vô hiệu xác nhận cũ, chặn trùng chiến binh, chỉ một lựa chọn, phiếu kín, bỏ phiếu lại, giao lượt thích, hiệp phụ và đấu tập |
| HTTP và quyền | Hai phiên phòng riêng, cổng Admin độc lập, phiên hết hạn, yêu cầu khác nguồn, giới hạn kích thước, danh sách loại 709 nhóm, lưu hồ sơ, lịch và thưởng |
| Maps | Tạo URL đúng với toàn bộ tên nhóm, biến thể và từ khóa. Kiểm tra sai địa bàn, sai tên, thiếu bằng chứng, quán bị gỡ, quá hạn và chuyển hướng bằng Place ID trên máy chủ thử |
| Places API | Kiểm tra bằng phản hồi mô phỏng. Thử trường hợp sai tên, địa chỉ, mã địa điểm, quốc gia, đóng cửa và dịch vụ không phản hồi. Không dùng khóa thật hay gọi API tính phí |
| Tài nguyên | Kiểm tra MIME và sự tồn tại của ảnh món, chiến binh, phông chữ và 20 hiệu ứng âm thanh. 30 bộ ảnh và công thức gốc, nhóm mới dùng biểu tượng và chiến binh theo loại |

## Thử thao tác trên Chrome ở bản 0.3.0, chưa chạy lại trên trình duyệt ở 0.4.0

Dùng máy chủ thử trong bộ nhớ. Xem màn hình desktop và các khung mô phỏng chiều rộng 320, 390, 600 px. Thử mức 30k – 50k, ăn trưa, Quảng Nam, bật lọc riêng địa bàn. Ba kết quả là mì Quảng, cơm gà Tam Kỳ và cao lầu. Thử bổ sung điều kiện chay để đưa về danh sách rỗng, sau đó đặt lại đủ 710 nhóm.

Đã mở hộp, chọn lại, gắp cơm gà Tam Kỳ, tạo phòng bỏ phiếu, đổi bộ 12 món của phòng Cặp đôi. Tìm chiến binh phở khô bằng từ khóa “pho hai to” và đấu tập ba hiệp. Thử tìm “bun cua thoi”. Kiểm tra liên kết Maps của cao lầu, cơm gà Hội An và cơm tấm ở Đồng Nai. Kiểm tra hiển thị nguồn danh bạ khi chưa có dữ liệu xác nhận quán.

## Những điểm đã sửa ở bản 0.3.0

- Xóa nhãn bữa sáng lặp ở bánh bao chay. Giữ nguyên mã các món cũ. Thêm tìm tên biến thể và địa bàn cũ.
- Đồng bộ tiêu đề với tên món khi chuyển biến thể tìm quán. Chỉ liệt kê địa bàn gắn với tên cụ thể trên thẻ món.
- Chặn cùng một chiến binh ở máy chủ, giữ bộ món chung ổn định khi tham gia phòng. Thay các giả định 30 món cố định trong bài thử bằng kiểm tra đúng kho mới, giữ riêng kiểm tra 30 bộ ảnh và công thức.
- Kiểm tra lại bản ghi chi nhánh khi bấm chỉ đường. Không dùng dữ liệu danh bạ thay cho địa điểm đã được quản trị viên xác nhận.

## Giới hạn nghiệm thu

Kết quả xác nhận hành vi phần mềm trong các điều kiện đã thử. Chưa kiểm thử điện thoại vật lý, Safari, quét QR bằng camera, nhiều thiết bị qua TLS riêng, tải lớn, an ninh độc lập, độ chính xác GPS hay số liệu bán hàng. Không có dữ liệu kiểm chứng quán cho toàn bộ danh mục. Việc tạo URL đúng không chứng minh quán đang mở hoặc còn món.

## Bản vá 0.3.1

10 bài mới kiểm tra trùng lệnh quản trị qua HTTP, tạo QR từ dữ liệu giao diện và hạn mức QR, tiêu đề lặp, cộng hạn VIP, thu hồi phiên, mật khẩu Unicode lỗi, tệp tạm độc lập, tương thích cấu trúc cũ bằng dữ liệu mẫu và lỗi ghi đĩa giả lập. Các trường hợp này kiểm tra hành vi cụ thể trên máy cục bộ. Chưa thử mất điện, phục hồi sau hỏng ổ đĩa hay ghi từ nhiều tiến trình.

## Nền tảng 0.4.0

13 bài bổ sung ở tests/foundation.test.mjs. Dữ liệu thử gồm tài khoản, hội, món yêu thích, VIP, hỗ trợ và luật. Kiểm tra nhập JSON, ngăn dùng lại dữ liệu lỗi thời, lỗi khóa ngoại, kết nối thứ hai, từ chối cơ sở dữ liệu sai phiên bản, xác thực TOTP và mã hóa, khôi phục sang thư mục mới, vai trò chỉ đọc qua HTTP và địa chỉ mạng riêng.

Thử Terminal giả lập với mật khẩu và khóa một lần chỉ dùng cho bộ thử. Đăng ký vai trò chủ, khởi động lại, xác nhận thiết lập còn lưu, kiểm tra 710 nhóm món, sao lưu và khôi phục qua dòng lệnh. Chưa thử ứng dụng xác thực vật lý, Windows, lỗi mất điện hoặc máy chủ công cộng. Không dùng dữ liệu cá nhân thật.
