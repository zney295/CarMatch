# Ghép Xe (Car Match)

- **Bản chơi trực tuyến:** https://zney295.id.vn/CarMatch/
- **Chạy & kiểm tra:** `npm ci && npm run dev` · `npm run check:levels` · `npm test` (editor ở `/#editor`)
- **Thêm màn 6 không cần sửa code:** thêm `{ "id": "Màn 6", "rows": [...], "trayCapacity": 7 }` vào [public/data/levels.json](public/data/levels.json).

## 1. Bạn chọn game nào, và vì sao?

Mình chọn **Car Match** vì có chiều sâu tính toán tốt nhất trong 3 game. Block Out chủ yếu xoay quanh việc sắp xếp thứ tự di chuyển, còn Maze Out có nhiều đường đan xen dễ làm người chơi rối mắt. Car Match kết hợp quan sát đường ra lẫn quản lý khay 7 ô: nhiều lúc thấy sẵn xe thứ ba nhưng vẫn phải tính khay có đủ chỗ cho những xe đang chắn đường hay không.

## 2. Bạn làm được gì, chưa làm được gì?

- **Đã làm được:** Cơ chế chọn nhiều xe chạy đồng thời vào khay 7 ô, tự nhóm và xóa bộ 3 (xóa trước khi xét thua ở ô thứ 7), cơ chế vòng xoay 6 xe, thắng/thua/chơi lại (kèm **Thử lại cách xếp này** khi thua). Dữ liệu tách hoàn toàn vào JSON, có trình thiết kế màn (`#editor`) và [solver](src/solver.ts) tự kiểm tra khả năng giải, tính số ô khay tối thiểu và xác suất thắng của bot.
- **Chưa làm được:** Bản này dùng xe 1×1 đi 4 hướng (chưa có xe 2 ô hoặc khóa hướng tiến/lùi như bản gốc); bước nhảy từ Màn 3 lên Màn 4 còn hơi gắt; chưa có nhiều lượt chơi thử thực tế và cần kiểm tra thêm trên điện thoại thật.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào? Bạn tăng độ khó bằng cách nào?

| Màn | Lưới | Xe / Màu | Yếu tố mới | Khay tối thiểu | Bot ngẫu nhiên / Ưu tiên ghép |
| :--- | :---: | :---: | :--- | :---: | :---: |
| **1** | 3×3 | 6 / 2 | Mở đường ra lối `X` và ghép 3 | 3 | 100% / 100% |
| **2** | 5×5 | 9 / 3 | Tường chắn `#` tạo đường vòng | 6 | 100% / 100% |
| **3** | 7×7 | 15 / 4 | Đủ 4 màu — bắt đầu có thể đầy khay | 6 | 36.5% / 100% |
| **4** | 12×10 | 27 / 6 | Vòng xoay 6 xe & mê cung nhiều màu | 5 | 1.2% / 73.4% |
| **5** | 11×11 | 36 / 6 | 3 lối song song, khay sát trần + canh vòng xoay | 7 | 0.05% / 9.5% |

Màn 1 chỉ có 6 xe 2 màu, không vật cản để người mới hiểu luật ngay. Màn 5 tăng lên 36 xe chia 3 lối (cả 3 lối mở đầu đều giải được để đảm bảo công bằng), nhưng buộc người chơi vừa quản lý khay sát trần (7/7) vừa canh nhịp vòng xoay để ghép bộ ba đầu tiên đúng lượt thứ 7 (ví dụ lượt 6 lấy xe tím mở đường vừa kịp đưa xe đỏ thứ ba ra cửa vòng xoay vào ô thứ 7).

## 4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?

1. **Playtest 5 màn** với người chơi thật để làm mượt đoạn chuyển Màn 3 → Màn 4 → Màn 5.
2. **Kiểm thử trên điện thoại thật** (vùng chạm, âm thanh và bố cục dọc trên iOS/Android).
3. **Bổ sung chiều sâu gần bản gốc** (xe 2 ô hoặc gara ẩn) và tinh chỉnh thêm độ đồng đều khi xáo biến thể.

## Nguồn tài nguyên

- Xe, vật cản, bãi đỗ, đường nối, vòng xoay và khay chờ vẽ bằng Canvas ([art.ts](src/art.ts), [boardArt.ts](src/boardArt.ts)); hai ảnh nền trường đua 3D (ngang & dọc) tự tạo bằng Gemini (Nano Banana).
- Hiệu ứng âm thanh tổng hợp bằng Web Audio API ([audio.ts](src/audio.ts)); nhạc nền [Happy Adventure (Loop)](https://opengameart.org/content/happy-adventure-loop) của TinyWorlds trên OpenGameArt (giấy phép **CC0 1.0 Public Domain**, không yêu cầu bản quyền).
- Biểu tượng [Lucide](https://lucide.dev), phông chữ [Nunito](https://github.com/googlefonts/nunito) của The Nunito Project Authors qua [Fontsource](https://fontsource.org/fonts/nunito).

[Nhật ký dùng AI](NHAT-KY-AI.md) · [Hướng dẫn chạy game và thiết kế màn](HUONG-DAN.md)
