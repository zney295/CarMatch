# Ghép Xe

Dùng Node.js 24. Sau khi tải mã nguồn, chạy `npm ci` rồi `npm run dev`. Địa chỉ Vite in ra mở thẳng game. Thêm `?level=3` để mở màn thứ ba.

Để thiết kế, thêm `#editor` vào cuối địa chỉ game. Khi Vite chạy ở cổng 5173, mở [game](http://localhost:5173/) hoặc [trình thiết kế](http://localhost:5173/#editor). Game mặc định không có nút vào trình thiết kế. Khi chơi thử từ editor, chọn **Về thiết kế** để tiếp tục sửa bản nháp.

## Điều khiển trong màn chơi

- Chạm hoặc nhấp vào xe có đường tới mũi tên. Khay tự ghép 3 xe cùng màu.
- Dùng phím mũi tên để chọn xe và nhấn Enter hoặc phím cách để đưa xe vào khay. Dùng Tab hoặc Shift + Tab để chuyển giữa các nút và bàn chơi.
- Với tay cầm chuẩn, dùng cần trái hoặc phím hướng để chọn xe và nút A để xác nhận. LB và RB chuyển giữa các mục. Ở ô chọn màn, dùng trái hoặc phải để đổi màn. Nút B đưa tiêu điểm về bàn chơi khi đang chơi.

## Chơi bộ màn của bạn

Để chơi đúng bố cục trong tệp và tắt xáo xe, mở [màn 3 đã chỉnh](http://localhost:5173/?mode=published&level=3). [Hard Mode](http://localhost:5173/?mode=hard) giữ bố cục màn 3 gốc trong [tệp riêng](public/data/hard-mode.json), ngoài chuỗi màn chính. Hai đường dẫn này giữ nguyên vị trí xe khi chơi lại và không ghi đè bản nháp.

Lượt đầu của mỗi màn trong một thẻ trình duyệt dùng bản thiết kế. Khi bấm **Chơi lại**, chọn lại màn hoặc tải lại trang, game áp dụng cấp xáo đã lưu. Chơi thử trong Editor luôn dùng chính xác bố cục bạn chọn.

- **Cấp 1** đổi màu đồng loạt cho các xe cùng màu, hai nhóm màu khác nhau vẫn khác nhau. Lời giải cũ còn hiệu lực.
- **Cấp 2** cho phép bạn tự chọn bộ lọc. Game chọn trong các bố cục đã duyệt, tránh lặp bố cục vừa chơi rồi đổi bảng màu. Bãi và vòng xoay xáo riêng. Ô trống, tường, lối ra và hình dạng vòng giữ nguyên. Khi không có biến thể phù hợp, game dùng cấp 1 trên bản gốc.
- **Tự động · Bám sát mẫu** là mặc định cho màn mới. Bạn chỉ cần thiết kế một bố cục và bấm **Lưu và áp dụng**. Mỗi lần chơi lại dùng một biến thể đã kiểm tra nếu có. Các biến thể thuộc cùng một màn.

Các bộ mặc định nằm trong [approved.json](src/approved.json). Khi sửa lưới của một màn có sẵn, bộ lọc đi kèm mẫu cũ được thay bằng chế độ tự động. Cấu hình tự chỉnh vẫn giữ nguyên. Bạn có thể chọn lại chế độ trong mục **Biến thể**.

Trong **Thiết kế → Bộ màn**, chọn **Chơi toàn bộ** để thử từ màn đầu tiên theo thứ tự danh sách. Chọn **Màn sau** mỗi khi thắng. Bản nháp và bộ màn đang dùng trong game vẫn giữ nguyên.

## Lưu bộ màn để phát hành

1. Chạy `npm run dev`, mở [editor trên máy phát triển](http://localhost:5173/#editor) và chọn **Lưu và áp dụng**. Editor kiểm tra toàn bộ màn có nội dung và các biến thể, ghi vào [public/data/levels.json](public/data/levels.json), rồi đọc lại để đối chiếu trước khi mở màn đầu. Lưới hoàn toàn trống chỉ được giữ trong bản nháp. Màn có nội dung nhưng thiếu lối ra, vô nghiệm, bộ biến thể lỗi hoặc thao tác lưu từ tab đang giữ phiên bản cũ sẽ bị từ chối.
2. Chạy `npm run build` sau khi lưu. Vite sao chép thư mục `public/data` vào `dist/data`. Triển khai cả thư mục `dist` để mọi người nhận bộ màn mới khi mở hoặc tải lại game. Nếu dịch vụ tự build từ Git, đưa cả tệp JSON mới vào lần cập nhật mã nguồn.
3. Game đọc `./data/levels.json` mỗi lần mở. Khi bạn mở hoặc sửa bản nháp trên localhost, editor lưu thêm toàn bộ bản nháp vào `data/draft.json` ở thư mục gốc của dự án. Tệp này giữ cả màn dở dang và nằm ngoài bản build. Dùng **Nhập JSON** để khôi phục bản nháp từ tệp.

Nút ghi tệp chỉ có khi truy cập máy chủ phát triển qua localhost. Bản preview và trang tĩnh đã triển khai vẫn cho phép thiết kế, chơi thử và xuất JSON. Để đưa bản nháp đó vào dự án, nhập JSON trong editor trên máy phát triển rồi lưu.

## Đo độ khó và tạo biến thể

### Tạo tự động từ một mẫu

1. Trong **Thiết kế**, thêm màn, vẽ bố cục và bấm **Kiểm tra**. Mỗi lượt đưa đúng một xe vào khay. Vì vậy số lượt ngắn nhất bằng tổng số xe, kể cả xe trong vòng xoay. Khay tối thiểu là số ô ít nhất để có ít nhất một lời giải. Khay khi chơi vẫn có 7 ô.
2. Mở **Biến thể → Tự động · Bám sát mẫu → Tạo theo mẫu** nếu muốn xem trước. Khi bấm **Lưu và áp dụng** hoặc **Xuất JSON**, editor tự tạo nếu chưa có bộ biến thể. **Tạo lại theo mẫu** thử một seed khác. Các biến thể đã bỏ sẽ không tự thêm lại khi áp dụng.
3. Engine thử tối đa 200 cách đổi vị trí xe trong cùng khu vực, giữ tối đa 10 bản có lời giải phát lại được với khay tối thiểu. Mỗi bản phải có cùng số lượt thắng, khay tối thiểu và số nước đầu an toàn với mẫu. Tỷ lệ thắng của từng bot được lệch tối đa 5 điểm phần trăm và lượt ghép đầu trung bình lệch tối đa 1 lượt. Các ngưỡng này áp dụng cho chế độ tự động.
4. Nếu chưa đo đủ độ khó hoặc không có biến thể đạt yêu cầu, game giữ cách xếp và chỉ đổi bảng màu khi có thể. Mẫu vô nghiệm hoặc chưa xác nhận được lời giải không được áp dụng. Với JSON chưa có sẵn bộ biến thể, game có thể tạo nhanh khi chơi lại.

### Cài đặt thủ công

1. Chọn màn → **Biến thể** → **Đo độ khó**. Bảng cho biết số ô khay ít nhất để thắng, số nước đầu còn đường thắng trên tổng số nước đầu, tỷ lệ thắng của hai bot và lượt ghép đầu trung bình. Bot ngẫu nhiên chọn đều mọi xe đi được. Bot ưu tiên ghép chọn màu có nhiều xe nhất trong khay, chọn đều khi hòa. Đây là xác suất theo luật chọn xe của bot. Kết quả chơi của người thật có thể khác.
2. Chọn cấp 1 để **Thử đổi màu** hoặc cấp 2 để chỉnh bộ lọc và bấm **Tạo biến thể**. Nhập tọa độ như `A5, E3` để khóa màu xe khi xáo. Khi đổi bảng màu, cả nhóm màu chứa xe khóa được giữ nguyên. Đổi seed để thử một chuỗi ứng viên khác.
3. Mỗi lần tạo thử tối đa 200 ứng viên trong khoảng 15 giây, giữ tối đa 10 bố cục khác nhau. Nếu mẫu đạt bộ lọc, engine ưu tiên bản có độ khó gần mẫu. Các bản khác đạt bộ lọc được dùng khi chưa đủ số lượng. Solver phải xác nhận lời giải và phát lại được với khay tối thiểu. Phần tính xác suất dùng tối đa 500.000 trạng thái và 2 giây cho mỗi bố cục. Ứng viên chưa đo xong sẽ bị bỏ qua.
4. Khi lưu hoặc xuất JSON, editor tự tạo bộ biến thể còn thiếu ở cả chế độ **Bám sát mẫu** và **Cấp 2**. Nếu bạn chủ động bỏ hết biến thể, bộ trống sẽ được giữ đến khi bạn tạo lại.
5. Dùng **Chơi**, **Tự phát** hoặc **Bỏ** trên từng dòng. Sửa lưới hoặc bộ lọc làm mất hiệu lực bộ cũ. Có thể **Hoàn tác** hoặc tạo lại. **Lưu và áp dụng** và **Xuất JSON** kiểm tra lại lời giải và chỉ số các bản đã lưu. JSON giữ cả cấu hình lẫn bộ biến thể.

## Từ bản nháp đến bản chơi

1. Mở link `#editor`. Dùng **Thêm** để tạo màn mới hoặc nhân bản một màn có sẵn. Tên từng màn phải khác nhau. Thứ tự trong danh sách cũng là thứ tự chơi.
2. Chọn số cột, hàng (1–16). Khay chơi luôn có 7 ô. Bản nháp cũ được đưa về 7 ô khi mở. Thu nhỏ lưới sẽ cắt phần bên phải và phía dưới. Dùng **Hoàn tác** để khôi phục.
3. Chọn xe, tường hoặc lối ra rồi chạm hay kéo trên lưới. Dùng chuột phải hoặc công cụ **Tẩy** để xóa. Số xe mỗi màu phải chia hết cho ba.
4. Chọn **Kiểm tra** để xem thứ tự chọn xe và khay tối thiểu. Trên lưới, ✓ xanh còn đường thắng, × đỏ dẫn tới vô nghiệm, ? vàng chưa kết luận. **Tự phát lời giải** chạy trên khay thật 7 ô. Bật **Đánh dấu nước đi khi chơi thử** để xem viền màu cập nhật sau từng lượt thủ công. **Game** trở về bộ màn phát hành.
5. **Xuất JSON** kiểm tra toàn bộ các màn bằng khay 7 ô. Chỉ khi mọi màn có lời giải mới xuất `levels.json`. Nếu có lỗi, vô nghiệm hoặc chưa xác nhận được lời giải, chỉ có thể lưu `draft.json`. Trình duyệt tự lưu bản nháp trên máy theo địa chỉ trang. Dùng **Nhập JSON** để thay bộ nháp bằng tệp đã lưu.
6. Chọn **Lưu và áp dụng** để cập nhật bộ màn của dự án. Có thể chạy `npm run check:levels` để giải và phát lại từng màn đã lưu.

## Luật của bản này

Mỗi ký tự tương ứng với một ô. `R G B Y P O` là đỏ, xanh lá, xanh dương, vàng, tím, cam. `#` là tường, `.` là đường và `X` là lối ra. Xe đi qua ô trống theo bốn hướng, được rẽ và có thể đến bất kỳ lối ra nào. Tọa độ A1 ở góc trên trái.

Chọn xe để đưa vào khay. Xe cùng màu được xếp cạnh nhau. Xóa bộ ba trước khi kiểm tra đầy khay. Thắng khi dọn hết xe. Thua khi khay đầy hoặc không còn xe nào có đường ra. Nếu vẫn có nước đi nhưng đã hết cách thắng, game cho người chơi tiếp tục.

## Vòng xoay

Chọn **Vòng xoay** và chạm vào tâm vùng trống 3×3. Chừa ít nhất một hàng bên dưới. Tô xe vào sáu vị trí trên và dưới tâm. Dùng **Tẩy** lên xe để làm trống một vị trí, hoặc lên tâm để xóa cả vòng. Mỗi màn có tối đa một vòng. Xe trong vòng cũng được tính vào tổng từng màu.

Chỉ xe ở cửa dưới có thể đi ra, nếu có đường đến X. Một lượt lấy xe thành công ở bất kỳ đâu xoay vòng theo chiều kim đồng hồ tới xe tiếp theo, kể cả khi cửa bị chặn. Vòng bỏ qua ô trống, không xoay thêm khi ghép ba. Nếu lúc bắt đầu cửa trống, vòng tự căn đến xe đầu tiên. Một xe còn lại luôn đứng ở cửa. Khi chơi thường, game không đánh dấu xe đi được hoặc xe sắp tới.

Trong JSON, thêm trường tùy chọn `"rotary": { "center": [2, 1], "slots": ["R", "G", ".", "B", "G", "R"] }`. Tâm dùng cột, hàng đếm từ 0 (ở ví dụ là C2). Sáu vị trí bắt đầu ở 12 giờ và đi theo chiều kim đồng hồ, vị trí số 4 là cửa. Giữ cả 9 ô tương ứng trong `rows` là dấu chấm. Phần mềm tự chặn chúng khi tính đường.

## Kiểm tra và đóng gói

- `npm test` kiểm tra luật, dữ liệu và solver. `npm run check:levels -- examples/levels.json` kiểm tra tệp mẫu.
- `npm run build` kiểm tra lời giải từng màn chính thức trước khi đóng gói (hoặc màn mẫu khi bộ màn trống). Lệnh dừng nếu một màn không thể xác nhận thắng với 7 ô. Sau đó lệnh kiểm tra TypeScript và tạo thư mục `dist/`. `npm run preview` chạy bản build tại máy.
- [Bộ luật](src/rules.ts) dùng BFS tìm đường ngắn nhất cho từng xe. [Solver](src/solver.ts) dùng DFS, ghi nhớ trạng thái và tìm nhị phân sức chứa khay. Mỗi lượt lấy đúng một xe nên mọi cách thắng cùng số lượt. Các nước mở đầu được phân tích từ trạng thái ban đầu. Sau 3 giây hoặc 120.000 trạng thái, phần chưa chứng minh được để trống hoặc báo chưa kết luận.
- Game dùng Phaser 3, TypeScript, Vite. Xe, vật cản và bãi đỗ được vẽ bằng Canvas trong [art.ts](src/art.ts) và [boardArt.ts](src/boardArt.ts); hai ảnh nền trường đua 3D (ngang & dọc) và nhạc nền CC0 (`Happy Adventure (Loop)` của TinyWorlds trên OpenGameArt) nằm trong `src/assets/`. Hiệu ứng âm thanh được tạo bằng Web Audio. Biểu tượng dùng Lucide và chữ dùng Nunito qua Fontsource.
