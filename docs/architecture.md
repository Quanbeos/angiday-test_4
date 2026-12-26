# Kiến trúc ANGIDAY 0.4.0

## Phân chia trách nhiệm

| Đường dẫn | Vai trò |
|---|---|
| server/main.mjs | Khởi động một tiến trình Node, chọn cổng cho người chơi và Admin |
| server/http.mjs và server/security.mjs | Danh sách tài nguyên công khai, API, kiểm tra nguồn, giới hạn tải, cookie và phiên Admin |
| server/database.mjs | SQLite, kiểm tra dữ liệu nhập, giao dịch và khóa ghi |
| server/access.mjs | Danh sách quyền theo vai trò và dữ liệu trả về cho giám sát |
| server/vault.mjs | Xác thực trong Terminal và mã hóa có xác thực |
| scripts/archive.mjs | Sao lưu và khôi phục vào thư mục mới |
| server/legacy.mjs | Bộ ghi JSON tương thích dành cho kiểm thử hồi quy cũ |
| server/store.mjs | Tài khoản, xu, hội, lịch, duyệt nội dung, nhật ký và lưu trạng thái |
| server/settings.mjs | Nạp dữ liệu gốc, kiểm tra cấu hình, phiên bản và hoàn tác |
| server/rooms | Phòng chờ, loại trừ, thời gian, đấu, bình chọn, ghép đôi |
| shared | Quy tắc kiểm tra, bộ lọc, dữ liệu địa phương và sắp xếp gợi ý |
| web/player | Điều hướng, biểu mẫu, hoạt ảnh, hiệu ứng âm thanh, món và trò chơi |
| web/admin | Công cụ quản trị trên cổng riêng |
| web/common | Dựng DOM, gửi yêu cầu và bố cục thích ứng |
| web/assets | 30 ảnh món, 30 chiến binh, Cáo, ảnh chính, bốn thẻ trò chơi, 20 tệp âm thanh và ba tệp phông chữ |
| data | Món và luật khởi tạo |
| scripts, tests | Soát cấu trúc, cú pháp, quan hệ import và kiểm thử |
| vendor/qr | Bộ tạo QR tại chỗ. Không chuyển mã phòng tới dịch vụ ảnh bên ngoài |

## Trò chơi và kết quả

Máy chủ tạo mã phòng riêng, trả cookie cho từng thành viên, chụp lại luật và danh sách món ở thời điểm tạo. Mỗi người có danh sách loại trừ riêng. Khi tập món chung thay đổi, phiên bản tăng và mọi người cần xác nhận lại. Chủ rời sảnh sẽ chuyển quyền cho người tiếp theo. Rời giữa trận sẽ kết thúc trận và thông báo cho nhóm. Nếu người chơi chỉ đóng tab, phiên tồn tại đến khi hết hạn. Bình chọn và ghép đôi có thể chờ người quay lại trong khoảng này.

Đại chiến mặc định gồm 3 hiệp, 5 giây mỗi hiệp. Mỗi người khóa tối đa một chiêu mỗi hiệp. Đánh thắng Phá, Phá thắng Đỡ, Đỡ thắng Đánh. Máy chủ cộng 1 điểm với từng đối thủ bị thắng và nhân đôi ở hiệp chính cuối. Người bỏ lượt không tham gia so sánh. Nếu không có hiệp nào đủ đôi để so sánh, trận không có kết quả. Nếu nhiều người dẫn đầu, những người này đấu thêm tối đa hai hiệp. Hòa tiếp thì máy chủ chọn ngẫu nhiên trong nhóm dẫn đầu. Mỗi chiến binh chỉ thuộc một người. Khi chỉ còn một lựa chọn, phòng chốt món sau bước xác nhận. Chỉ đưa chiêu của hiệp đã đóng vào phản hồi.

Phòng tập chọn chiêu ngẫu nhiên cho Cáo trước khi người chơi ra chiêu. Phòng nhiều người có thể đề xuất thử thách đặt biệt danh cho món thắng. Thử thách chỉ hiện khi tất cả đồng ý. Không có hình phạt tiền.

Mỗi phòng có thời gian sống 2 giờ. Phòng hẹn được tạo khi thành viên đầu tiên bấm vào sau giờ hẹn, những người còn lại dùng chung mã. Khoảng vào từ lịch kéo dài 2 giờ, độc lập thời gian sống của phòng tính từ lúc tạo. Hội tối đa 50 thành viên nhưng một phòng chỉ nhận số người theo luật. Đến lượt hai người, dùng chế độ cặp đôi. Bảng hội xếp theo tổng số trận thắng của tài khoản rồi theo XP.

Máy chủ lưu toàn bộ món đồng hạng hoặc cùng thích. Món đã chốt và món đã ăn là những sự kiện người dùng ghi riêng. Lịch sử giữ tối đa 100 mục. Đánh dấu đã ăn lần đầu trong ngày theo giờ Việt Nam nhận 10 XP và 10 xu. Một trận nhóm có kết quả nhận 5 XP và 1 xu, người thắng Đại chiến được tổng cộng 20 XP và 5 xu. Cấp tăng mỗi 50 XP. Đổi phụ kiện chỉ trừ xu lần đầu. Xu không có giá trị quy đổi.

## Lưu trữ và giới hạn

Điểm khởi động dùng persistentSettings. Mỗi lần cập nhật, store tạo bản sao đối tượng và chạy quy tắc nghiệp vụ. Bộ lưu chỉ ghi các hàng thay đổi, kiểm tra số phiên bản rồi COMMIT trước khi công bố trạng thái mới. Nếu lỗi thì ROLLBACK. Cập nhật luật và hoàn tác được ghi vào nhật ký tối đa 200 dòng.

SQLite phiên bản lược đồ 1 dùng bảng config và tám bảng users, clubs, entries, inbox, extras, hidden, ledger, audit. Mỗi hàng chứa khóa, vị trí và nội dung JSON. Bảng members ràng buộc người và hội bằng khóa ngoại. Toàn bộ trạng thái còn nằm trong RAM, so sánh và ghi đồng bộ. Đây là lựa chọn cho nhóm nhỏ, chưa đo tải lớn. Danh mục gốc nằm trong data. Phòng, bộ đếm giới hạn và phiên chỉ có trong bộ nhớ.

Máy chủ dùng khóa độc quyền. Một tiến trình xử lý yêu cầu người chơi và một vai trò Admin. Giao dịch đảm bảo nhất quán trong mô hình này. Script sao lưu cũng cần khóa nên phải dừng ứng dụng. Khi mở lại, chương trình kiểm tra phiên bản, tính toàn vẹn, liên kết hội, cấu hình và danh mục trước khi chạy.

Khách dùng localStorage cho tùy chọn và lịch sử. sessionStorage chỉ giữ mã phòng để nối lại trong tab. Quán, ưu đãi và đặt món phụ thuộc nội dung Admin nhập. Trang tìm quán cho nhập khu vực, gọi Google Maps qua liên kết. Không lấy GPS và không tự suy đoán quán nào đang mở. Hệ thống gợi ý chạy bằng quy tắc trong shared/explore.mjs, không gửi hồ sơ cho AI bên ngoài.

## Tài nguyên

- Tên địa phương và các bí danh tra cứu dựa trên [danh sách 34 đơn vị hành chính cấp tỉnh của Cổng Thông tin điện tử Chính phủ](https://xaydungchinhsach.chinhphu.vn/chi-tiet-34-don-vi-hanh-chinh-cap-tinh-tu-12-6-2025-119250612141845533.htm). Gợi ý món vùng miền mang tính biên tập.
- Ảnh, linh vật và hiệu ứng âm thanh được tạo cho dự án. Ảnh món là minh họa. Các tệp dish0 đến dish29, warrior0 đến warrior29 và công thức hiện ghép theo thứ tự trong data/menu.json. Khi thay đổi thứ tự phải cập nhật cả ba.
- Inter và Nunito kèm bản quyền trong docs/Inter-OFL.txt và docs/Nunito-OFL.txt.
- Bộ QR JavaScript của Kazuhiko Arase lấy từ mã đóng gói qrcode-terminal 0.12.0. Xem vendor/qr/MIT.txt và vendor/qr/LICENSE. Đã thêm package.json nhỏ để tách CommonJS khỏi mã ES module.

## Danh mục và bộ lọc

data/menu.json chứa 710 bản ghi. Mã món là khóa lưu trong hồ sơ, lịch sử và phòng. 30 mã cũ được giữ. Mã mới từ ag031 đến ag710. Mỗi nhóm có các tên gốc trong variants, tên tra cứu thêm trong aliases, danh sách địa bàn và tên tương ứng trong places. priority lưu tên đề xuất của đợt đầu, không thêm lượt quay. Giá là dự toán phục vụ thử nghiệm.

data/sources.json lưu 196 URL và 477 quan hệ gồm mã nhóm, tên món, địa bàn, số thứ tự nguồn bắt đầu từ 1. Trong đó có 456 lượt ghi nhận theo vùng và 21 lượt đối chiếu bổ sung với danh bạ. Đây là tài liệu tham khảo cho biên tập, không phải nguồn chỉ đường đã xác minh.

shared/catalog.mjs xử lý điều kiện cứng trước khi lấy mẫu. shared/explore.mjs hỗ trợ tìm không dấu và xếp hạng. Phòng hẹn lấy bộ lọc của người tạo phòng đầu tiên. Thành viên vào từ lịch áp dụng thêm bộ lọc của họ. Khi vào bằng mã có tùy chọn áp dụng thêm bộ lọc riêng. Mỗi phòng chỉ dùng một tên hiển thị theo địa bàn chủ phòng. Danh sách rút được giữ cố định khi đang chơi. Khi đổi ở sảnh, các món vừa rút được đưa xuống cuối.

shared/maps.mjs xây URL tìm kiếm theo tên cụ thể. server/places.mjs kiểm tra thêm chi nhánh khi bật khóa phía máy chủ. Đường dẫn /go/place/ chỉ nhận mã nội bộ, tra lại bản ghi, kiểm tra thời hạn và chuyển hướng tới đích Google cố định. URL thực đơn của bên bán là liên kết độc lập do quản trị viên kiểm tra.
