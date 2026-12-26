# Hướng dẫn bảo vệ dữ liệu

## Mặc định

- Máy chủ nghe tại 127.0.0.1. Trang chơi dùng cổng 4380, Admin dùng 4381 khi chủ máy chọn khởi động. Cờ NODE_ENV=production bị từ chối nhằm tránh triển khai nhầm bản nhóm nhỏ.
- Phần phục vụ tệp chỉ dùng danh sách đã nạp. HTML, CSS, JS, hình, âm thanh và phông chữ nằm cùng nguồn. CSP cấm nhúng khung, mã nội tuyến và gửi biểu mẫu trực tiếp. Dữ liệu người chơi được gắn vào DOM bằng văn bản.
- Máy chủ kiểm tra Host và Origin cho yêu cầu ghi, Sec-Fetch-Site khi có, kiểu JSON và kích thước tối đa 4 KiB. Riêng phòng có thể gửi tới 32 KiB để chứa danh sách mã món. Phần khác ngoài danh sách vẫn bị giới hạn 4 KiB. Giới hạn áp dụng theo địa chỉ kết nối và tổng số yêu cầu. Tránh chạy sau proxy khi chưa có thiết kế nhận dạng máy khách tin cậy.
- Tài khoản dùng scrypt với salt ngẫu nhiên và so sánh cố định thời gian. Tối đa ba tác vụ dẫn xuất đồng thời. Cookie tài khoản sống 24 giờ. Cookie phòng có phạm vi đường dẫn riêng, sống tối đa 2 giờ. Cả hai dùng HttpOnly, SameSite=Strict và Secure trong chế độ HTTPS. Đăng xuất hoặc khóa tài khoản thu hồi phiên liên quan.
- Admin dùng mã ngẫu nhiên một lần có hạn 5 phút và phiên Bearer 15 phút chỉ trong bộ nhớ trang. Cổng người chơi không nhận lệnh Admin. Chủ hệ thống và giám sát dùng tệp xác thực riêng. Mật khẩu và TOTP được kiểm tra trong Terminal trước khi sinh mã mở trang. Vai trò được gắn tại máy chủ, không đọc từ trình duyệt.
- Không gửi lượt thích riêng hoặc phiếu của người khác đến trình duyệt. Kết quả chung có thể cho phép suy đoán sở thích trong một nhóm nhỏ. Chỉ chia sẻ mã phòng, liên kết và QR trong nhóm tin cậy.
- Không dùng mật khẩu hay dữ liệu thật quan trọng trong thử nghiệm. Máy chủ lưu văn bản rõ cho tên, lịch sử và nội dung đóng góp. Dù mật khẩu đã băm, tệp lưu vẫn nhạy cảm.

## Chế độ HTTPS tùy chọn cho nhóm riêng

Cần địa chỉ IPv4 của máy chủ trên mạng riêng, chứng chỉ TLS có tên hoặc IP khớp và được máy khách tin cậy, kèm khóa tương ứng. Để chứng chỉ và khóa riêng ngoài kho mã nguồn. Dùng địa chỉ mà máy chủ có thể lắng nghe và tất cả máy khách trong nhóm đều có thể truy cập. Ví dụ minh họa trong PowerShell sau khi thay các giá trị bằng thông tin thực của bạn.

~~~powershell
$env:ANGIDAY_ORIGIN = "https://192.168.1.20:4380"
$env:ANGIDAY_CERT = "C:\certs\angiday.pem"
$env:ANGIDAY_KEY = "C:\certs\angiday.key"
npm start
~~~

Không thêm dấu gạch chéo cuối origin. Không dùng địa chỉ lắng nghe đại diện cho mọi giao diện, không mở cổng ra Internet và không bỏ qua cảnh báo chứng chỉ. Admin vẫn chỉ nghe cục bộ. Muốn quay lại mặc định, tắt tiến trình và mở cửa sổ dòng lệnh mới không đặt ba biến. Chế độ LAN cần được kiểm tra với chứng chỉ và thiết bị thật của nơi triển khai.

## Sao lưu và khôi phục

1. Dừng ứng dụng. Chạy hai lệnh backup và restore trong README. Mỗi bản sao dùng scrypt với salt ngẫu nhiên và AES-256-GCM. Khôi phục xác thực dữ liệu trước khi tạo thư mục đích, sau đó mở lại SQLite và so sánh. Không ghi đè tệp hoặc thư mục đã tồn tại.
2. Khi cần chuyển sang bản khôi phục, sao lưu toàn bộ .local hiện tại trước. Giữ nguyên thư mục này ở nơi an toàn. Dùng thư mục đã phục hồi làm .local của một bản giải nén mới. Sao chép riêng owner.vault và monitor.vault từ máy tin cậy nếu đã thiết lập. Đối chiếu dữ liệu rồi mới cho phép dùng tiếp.
3. Nếu không có tệp vai trò, lần chạy đầu của vai trò đó sẽ cho phép thiết lập mới. Chỉ chủ máy được truy cập Terminal, tệp chương trình và thư mục dữ liệu. Không giao quyền hệ điều hành cho người chỉ giám sát. Ai có quyền ghi tệp máy chủ có thể thay đổi mã hoặc dữ liệu. Khóa màn hình, phân quyền thư mục và bật mã hóa ổ đĩa. SQLite và JSON cũ không được mã hóa ở cấp ứng dụng. Không đưa tệp xác thực, mật khẩu, dữ liệu, log hay ảnh Terminal vào gói chia sẻ.
4. Không xóa sqlite.initialized. Khi dấu này còn nhưng thiếu angiday.sqlite, hệ thống từ chối nhập lại JSON cũ. Không khôi phục bằng cách chỉ chép đè JSON. Giữ tệp gốc và bản sao cũ khi có lỗi.

## Trước khi mở công khai

Cần đánh giá bảo mật độc lập, kiểm thử tải và mất kết nối, cơ sở dữ liệu có sao lưu phục hồi, kiểm soát lạm dụng theo tài khoản, luồng thu hồi và xóa dữ liệu cá nhân, quy trình xử lý nội dung và xét duyệt tên miền đối tác. Tính điểm, chống tạo tài khoản hàng loạt và nhật ký hiện chỉ phù hợp các nhóm nhỏ tin cậy. Không dùng để phân phối phần thưởng tài chính. Chưa kết nối cổng thanh toán. Không có kiểm thử nào bảo đảm hệ thống hết mọi lỗi hoặc tuyệt đối an toàn.

## Thay đổi trong 0.3.1

- Phiên người chơi tối đa 5 trên mỗi tài khoản, loại phiên cũ nhất khi cấp phiên mới. Mỗi phút giới hạn 12 lần đăng nhập hoặc đăng ký theo địa chỉ và 120 lần toàn tiến trình, tạo QR tối đa 60 lần theo địa chỉ. Nhiều người chung địa chỉ có thể gặp giới hạn chung.
- Khi ghi nội dung từ Admin, gửi adminRevision lấy từ dashboard. Thiếu hoặc lệch phiên bản trả 409. Tải lại rồi kiểm tra nội dung trước khi thực hiện lại. Luật chơi giữ revision riêng. Kiểm tra quyền và phiên bản lần nữa sau khi chờ Google Places.

## Giới hạn 0.4.0

Không có tài khoản riêng cho từng nhân viên. Mỗi lần khởi động chỉ mở một vai trò. Mật khẩu dùng để giải mã khóa TOTP của vai trò đó. Bảo vệ tệp và mật khẩu độc lập. Mã TOTP đã sử dụng bị chặn theo bước thời gian trong tệp hiện tại. Việc đưa một tệp cũ trở lại có thể làm lùi mốc này. Nhật ký nội bộ chưa chống sửa bởi người kiểm soát máy chủ. Không dùng máy công cộng.
