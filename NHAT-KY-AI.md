# Nhật ký dùng AI – Ghép Xe

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
| --- | --- | --- | --- |
| Editor thiết kế màn & JSON | Codex | Tạo công cụ xếp màn trực quan (`#editor`) và xuất dữ liệu JSON | Tách editor khỏi màn chơi mặc định sang `#editor`, yêu cầu lưu thẳng vào `public/data/levels.json` để bản build có đủ màn. |
| Giải màn & tìm đường ngắn nhất | Codex | Viết BFS tìm đường ra ngắn nhất và solver kiểm tra tồn tại đường thắng | Yêu cầu tính thêm số ô khay tối thiểu (`minCapacity`) và gắn kiểm tra tự động trước khi build. |
| Tráo màu & thứ tự xe khi chơi lại | Codex, Antigravity | Sinh biến thể đổi màu và đổi vị trí một số xe trên cùng bố cục | Sửa lỗi bộ lọc Màn 2 (0 biến thể), nâng cấp thuật toán multi-swap để biến thể đa dạng hơn mà vẫn giải được. |
| Chấm độ khó & template chung | Codex, Antigravity | Chấm điểm độ khó qua 5 màn (bot thắng, khay tối thiểu) và cung cấp các mẫu cấu trúc/vật cản | Tự chỉnh lại bố cục và nhịp tăng độ khó dựa trên chỉ số chấm được để đảm bảo màn 5 khó nhưng công bằng. |
| Đồ họa & giao diện | Codex, Gemini (Nano Banana), Antigravity | Dựng xe/bãi đỗ bằng Canvas, tạo ảnh nền trường đua 3D (ngang/dọc), thêm màn hình bắt đầu và nhạc nền CC0 | Bỏ ảnh nền nét vẽ tay lệch phong cách để tạo lại nền 3D đồng bộ với xe/nút; bỏ đường nối hình phễu thiếu logic thay bằng đường nhựa nối ngang tỉ lệ 1:1; thêm bong bóng hướng dẫn chỉ vào xe/vòng xoay và khóa chọn màn theo tiến độ đã chơi qua. |
| Rà soát lỗi & kiểm tra tiềm ẩn | Codex | Rà soát mã nguồn trước khi nộp, phát hiện kiểm tra trước build có thể bỏ qua bộ biến thể bị lỗi và tên màn được gán trực tiếp vào `innerHTML` | Chỉnh `examples/solve.mjs` để báo lỗi ngay khi `library` trong JSON bị hỏng/cũ thay vì bị `readBook` bỏ qua, và đổi tên màn ở nút bắt đầu sang `textContent`. |
