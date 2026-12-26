# ANGIDAY 0.4.0

**Nếu có dữ liệu cũ, đọc mục Nâng cấp trước khi chạy lần đầu.** Dừng máy chủ cũ và sao lưu .local trước khi chuyển. Dùng giao diện và máy chủ cùng phiên bản. Tối đa 5 phiên mỗi tài khoản. Gia hạn VIP cộng tiếp từ hạn còn lại. Khi có xung đột hãy tải lại trang quản trị bằng nút làm mới trong ứng dụng, không tải lại cả trình duyệt.

Chơi để chọn bữa ăn cùng bạn bè, lưu món muốn thử và xem lại món đã ăn. Phiên bản này dành cho một máy hoặc nhóm nhỏ trong mạng riêng. Chưa triển khai Internet.

## Chạy trong vài bước

1. Dùng Node.js 24.14 trở lên kèm npm. Phiên bản đã kiểm thử là 24.24.0.
2. Giải nén gói, mở thư mục angiday chứa package.json. Tài nguyên đồ họa, phông chữ, âm thanh và thư viện QR đã có sẵn. Không cần cài thêm gói npm.
3. Trên Windows nhấp đúp start.cmd. Hoặc mở Terminal trong thư mục angiday và chạy lệnh bên dưới.
4. Giữ cửa sổ lệnh mở, vào [trang người chơi](http://127.0.0.1:4380/). Nhấn Ctrl+C trong Terminal để dừng.

~~~sh
npm start
~~~

## Dùng danh mục mới

- Trang chủ có bốn ô chọn giữa màn hình theo thứ tự bữa ăn, ngân sách dự toán mỗi người, khẩu vị và tỉnh thành. Chọn **Bộ lọc** để nhập khoảng giá tùy ý hoặc đặt lại. Mức tối đa 0 nghĩa là không giới hạn. Khi hết kết quả, ứng dụng không tự nới bộ lọc.
- Mặc định **Tất cả món** cho phép cả đồ uống, món ăn kèm và quà. Chọn **Ăn trưa** hoặc **Ăn tối** để lấy suất riêng. **Ăn chung** dành cho món dùng chung. Giá do dự án đặt để thử bộ lọc. Giá của lẩu và món chung là ước tính một người, chưa được quán báo giá.
- Chọn tỉnh thành để ưu tiên món đã ghi nhận ở đó. Bấm **Chỉ món tại…** để chỉ lấy nhóm có liên hệ với địa bàn. Bấm **Mở rộng ra cả nước** để giữ địa điểm tìm quán và cho phép các món vùng khác. Các địa danh trước sắp xếp nằm ở cuối danh sách.
- Có 710 nhóm, 804 tên trong danh sách gốc cùng các tên nhóm và bí danh. Ô tìm thực đơn hỗ trợ tiếng Việt không dấu. Tên nhóm chỉ chiếm một vị trí trong lượt chơi. Tìm kiếm thực đơn không thay đổi bộ lọc phòng. Nút **Xem thêm** tải từng đợt 24 thẻ, mọi món hợp lệ đều có thể được chọn.
- 30 món gốc tiếp tục sử dụng ảnh và công thức tương ứng. Các nhóm mới có biểu tượng, ảnh chiến binh đại diện theo loại và tên vũ khí. Ảnh chỉ minh họa. Món chay và khẩu vị là nhãn biên tập. Nếu cần kiêng, hãy hỏi quán cả nước dùng, nước chấm và nguyên liệu. Có thể loại cả nhóm món ở trang chi tiết.
- Chọn biểu tượng loa để bật âm thanh, thay âm lượng hoặc giảm chuyển động. Nút dấu hỏi giải thích luật chơi.

## Google Maps và xác nhận quán

1. Chọn một món rồi bấm **Tìm quán gần bạn**. Kiểm tra đúng tên biến thể. Thêm đường, phường hoặc xã nếu cần. Không chọn tỉnh sẽ tìm gần đây theo cài đặt của Maps. ANGIDAY không yêu cầu quyền GPS.
2. Đường tìm kiếm dùng tên món, địa bàn và phần địa chỉ do người dùng nhập. 21 cặp món và địa bàn có thêm nguồn danh bạ tham khảo từ 12 trang đã khảo sát. Người dùng cần kiểm tra thông tin thực đơn trước khi đi.
3. Để bật **Chỉ đường**, quản trị viên vào **Quán ăn**. Điền tên chi nhánh, tỉnh, thông tin, nhóm món, URL HTTPS dẫn tới thực đơn và hạn đăng. Mở phần xác nhận, chọn đúng tên món, nhập địa chỉ, Google Place ID và xác nhận đã đối chiếu. Mỗi bản ghi ánh xạ một món cụ thể đến một chi nhánh. Dùng [công cụ tra mã của Google](https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder).
4. Chỉ hiển thị chỉ đường khi tên món, nhóm và khu vực khớp với bản ghi còn hạn. Hạn tối đa bảy ngày tính từ lúc quản trị viên xác nhận. Khi thay đổi, gỡ bản ghi cũ và đăng lại sau khi kiểm tra. Khi bấm, máy chủ kiểm tra lại và chuyển sang [Google Maps](https://developers.google.com/maps/documentation/urls/get-started) với tên, địa chỉ và mã đích.
5. Tùy chọn, đặt biến môi trường ANGIDAY_PLACES_KEY cho tiến trình quản trị trước khi chạy npm run admin. Chỉ bật khi đã cấu hình [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details), hạn mức, giới hạn khóa và thanh toán Google. Có thể phát sinh phí khi đăng chi nhánh. Máy chủ gửi mã địa điểm để kiểm tra thêm tên, địa chỉ, quốc gia và trạng thái. Nếu kiểm tra không thành công, bản ghi bị từ chối. Giữ kín khóa, không viết vào mã hoặc nội dung đăng.
6. Khi không cấu hình khóa, xác nhận chi nhánh do quản trị viên thực hiện thủ công. Google Places không xác nhận món còn hàng. Gói phát hành không cài sẵn quán đã được xác nhận. Tên quán, giá, giờ mở cửa và thực đơn có thể đổi.

## Thử ngay

- Đại chiến cả hội. Chọn Tạo phòng, nhập tên, chọn một chiến binh chưa bị người khác chọn. Nếu chỉ có một mình, giữ ít nhất hai món hợp lệ rồi chọn Đấu tập với Cáo. Trận tập không cộng XP hay xu.
- Chơi hai người trên một máy. Mở một cửa sổ thường và một cửa sổ ẩn danh hoặc hai hồ sơ riêng. Vào phòng bằng liên kết hoặc mã 12 ký tự. Hai tab cùng hồ sơ thường dùng chung cookie. Mỗi khách cần xác nhận sẵn sàng sau khi xem danh sách món. Chủ phòng bấm Bắt đầu.
- Chơi trên nhiều thiết bị cần cấu hình HTTPS mạng riêng như hướng dẫn trong docs/security.md. Quét QR của địa chỉ 127.0.0.1 trên điện thoại sẽ trỏ đến chính điện thoại đó.
- Bấm Mở hộp ngay để chơi Hộp bí mật. Món vừa xuất hiện và 5 bữa gần đây được giảm ưu tiên nếu còn lựa chọn khác. Gắp món có tối đa 6 nhóm khác nhau mỗi khay. Dùng các nút mũi tên hoặc phím mũi tên khi một ô có tiêu điểm.
- Cặp đôi ăn ý đưa ra tối đa 12 món chung để vuốt hoặc dùng nút chọn. Có thể gửi ngay danh sách đã thích, các món chưa xem sẽ bị bỏ qua. Cả hội chọn món lấy tối đa 8 nhóm, chờ đủ phiếu kín và cho bỏ phiếu lại khi hòa. Nếu còn nhiều món, mỗi người tự chốt trong danh sách đồng hạng.
- Sau khi chọn món, thử chốt, đánh dấu đã ăn, lưu yêu thích, xem cách làm, tải ảnh, tìm quán hoặc mở liên kết đặt món do Admin nhập. Các món loại trừ được bỏ khỏi trò chơi mới. Hãy kiểm tra lại nguyên liệu với quán khi có dị ứng.
- Khách lưu lịch sử trên trình duyệt. Tài khoản có lịch sử riêng trên máy chủ. Tạo tài khoản bằng tên và mật khẩu riêng từ 12 ký tự. Hiện chưa có khôi phục mật khẩu qua email. Thử mục Ăn cùng hội để lập hội, mời bằng mã riêng 16 ký tự, hẹn giờ và xem bảng xếp hạng. Bấm Làm mới khi tới giờ hẹn.

Khi vào phòng, người chơi có thể áp dụng thêm bộ lọc cá nhân. Món bị loại khỏi hồ sơ được loại khỏi gợi ý chung. Ở bình chọn và cặp đôi, chủ phòng có thể đổi danh sách khi còn món khác. Khi tập món thay đổi, khách phải xác nhận lại. Nếu chỉ có một món, Đại chiến và Bình chọn chốt trực tiếp sau khi khách sẵn sàng. Cặp đôi vẫn cần cả hai cùng thích.

## Nâng cấp từ 0.3.1

1. Dừng tiến trình cũ. Giữ một bản sao riêng của toàn bộ thư mục cũ. Giải nén 0.4.0 vào nơi mới. Không chép đè.
2. Trước lần chạy đầu, tạo thư mục .local cạnh package.json và chép bản sao angiday.json cũ vào đó. Nếu không có hồ sơ cũ, bỏ qua bước này.
3. Chạy npm start. Máy chủ kiểm tra rồi nhập dữ liệu vào .local/angiday.sqlite trong giao dịch, đọc lại và đối chiếu. JSON gốc được giữ nguyên. Nếu SQLite đã tồn tại, hệ thống chỉ dùng SQLite. Nếu vô tình đã chạy bản mới trước khi sao chép, làm lại trong thư mục mới. Không xóa cơ sở dữ liệu đang dùng.
4. Đối chiếu hồ sơ, lịch sử, hội và cài đặt. Phiên đăng nhập và phòng đang chơi không di chuyển. Nếu cần quay lại, dừng bản mới và chạy bản cũ với bản sao cũ. Các thay đổi sau chuyển đổi không tự đồng bộ ngược.

## Quản trị cục bộ

Dừng bản đang chạy rồi chọn một trong hai lệnh tại Terminal riêng. Cả hai đều chạy kèm trang người chơi. Không chạy đồng thời.

| Lệnh | Phạm vi |
|---|---|
| npm run admin | Chủ hệ thống, toàn quyền quản trị hiện có |
| npm run monitor | Giám sát, chỉ đọc tổng hợp, cấu hình luật và trạng thái phòng |

Lần đầu với mỗi vai trò, người quản lý máy đặt mật khẩu riêng 14–256 ký tự. Khi nhập, Terminal không hiện ký tự. Thêm khóa bí mật hiển thị một lần vào ứng dụng xác thực trên điện thoại, chọn TOTP SHA1, 6 số, 30 giây. Lưu khóa phục hồi ở nơi bảo mật tách khỏi mật khẩu. Nhập mã điện thoại trong Terminal. Các lần sau dùng mật khẩu và mã mới. Nếu vừa đăng nhập lại trong cùng 30 giây, hãy chờ mã tiếp theo. Giữ đồng hồ hai thiết bị đồng bộ. Dùng Terminal riêng không ghi hình hay lưu lịch sử màn hình.

Mở [trang quản trị](http://127.0.0.1:4381/) trên máy chủ. Nhập mã riêng in trong Terminal trong vòng 5 phút. Mã dùng một lần, phiên kéo dài 15 phút. Tránh gửi ảnh chụp Terminal cho người khác. Cần khởi động lại để nhận mã mới.

- Luật chơi áp dụng cho phòng mới. Có thể hoàn tác một lần. Các mục quản lý hiển thị số liệu và trạng thái thực của máy chủ.
- Thêm quán, ưu đãi, liên kết đặt món, thông báo hoặc nội dung cần hiển thị. Kiểm tra địa chỉ, hạn dùng và tên miền đích trước khi đăng. Người chơi tải lại trang để lấy dữ liệu mới.
- Để thử duyệt món, dùng tài khoản người chơi gửi đề xuất trong Của tôi. Vào Góp món, nhập vũ khí rồi duyệt. Món đã duyệt có biểu tượng thay thế và tên riêng. Muốn có ảnh vẽ cùng công thức như kho gốc cần bổ sung các tài nguyên tương ứng.
- Admin có thể khóa tài khoản, cấp hoặc thu hồi VIP thủ công, xem lịch sử đổi xu và trả lời hỗ trợ. VIP có viền hồ sơ, ẩn quảng cáo và tài trợ, không ảnh hưởng sức mạnh. Chưa có quy trình thanh toán, đối soát hay chia doanh thu.

## Kiểm tra lại

~~~sh
npm run check
npm test
~~~

Đọc docs/architecture.md về luồng dữ liệu, docs/security.md về giới hạn vận hành, docs/verification.md về kết quả và những trường hợp chưa kiểm chứng. Dữ liệu phát sinh ở .local/ không được đóng gói. Giữ bản sao an toàn trước khi đổi phiên bản.

## Sao lưu ngoại tuyến

Dừng ứng dụng, mở Terminal trong thư mục angiday. Ví dụ dưới đây tạo bản sao bên ngoài thư mục mã rồi thử phục hồi vào một thư mục mới. Đổi tên đích cho mỗi lần chạy.

~~~sh
npm run backup -- ../angiday-01.agd
npm run restore -- ../angiday-01.agd ../kiem-tra-01
~~~

Đặt mật khẩu sao lưu riêng và giữ an toàn. Thiếu mật khẩu sẽ không giải mã được. Đọc docs/security.md trước khi thay dữ liệu. Bản sao chứa trạng thái ứng dụng, không gồm khóa xác thực Admin, mã nguồn, phòng đang mở hay dữ liệu trình duyệt.
