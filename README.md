# Ghép Xe (Car Match)

- **Bản chơi trực tuyến:** https://zney295.id.vn/CarMatch/
- **Chạy & kiểm tra:** `npm ci && npm run dev` · `npm run check:levels` · `npm test` (editor ở `/#editor`)
- **Thêm màn 6 không cần sửa code:** thêm `{ "id": "Màn 6", "rows": [...], "trayCapacity": 7 }` vào [public/data/levels.json](public/data/levels.json).

## 1. Bạn chọn game nào, và vì sao?

Mình chọn **Car Match** vì có chiều sâu tính toán tốt nhất trong 3 game. Block Out chủ yếu xoay quanh việc sắp xếp thứ tự di chuyển, còn Maze Out có nhiều đường đan xen mục tiêu làm người chơi rối mắt. Car Match kết hợp quan sát đường ra lẫn quản lý khay 7 ô: nhiều lúc thấy sẵn xe thứ ba nhưng vẫn phải tính khay có đủ chỗ cho những xe đang chắn đường hay không.

## 2. Bạn làm được gì, chưa làm được gì?

- **Đã làm được:** Đã hoàn thiện được các cốt lõi chính của game gốc: ghép 3 chiếc xe cùng màu, chặn các xe không có đường ra, có thắng khi đã ghép được hết xe, thua khi khay đầy. Dữ liệu được lưu qua JSON, tách biệt với code. Có mục thiết kế màn và trình kiểm tra khả năng giải, số bước giải ngắn nhất, số khay tối thiểu để thắng dùng làm thang đo độ khó.
- **Chưa làm được:** chưa có trải nghiệm game mượt mà như game gốc, hệ thống từ thiết kế đến gameplay thật chưa được đầy đủ, Việc xáo vị trí xe khi chơi lại đã hoạt động, nhưng với một số bố cục phức tạp, việc tạo ra nhiều biến thể vừa đa dạng vừa giữ được độ khó gần với màn gốc vẫn còn hạn chế.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào? Bạn tăng độ khó bằng cách nào?

| Màn | Lưới | Xe / Màu | Yếu tố mới | Khay tối thiểu | Bot ngẫu nhiên / Ưu tiên ghép |
| :--- | :---: | :---: | :--- | :---: | :---: |
| **1** | 3×3 | 6 / 2 | Mở đường ra lối `X` và ghép 3 | 3 | 100% / 100% |
| **2** | 5×5 | 9 / 3 | Tường chắn `#` tạo đường vòng | 6 | 100% / 100% |
| **3** | 7×7 | 15 / 4 | Đủ 4 màu — bắt đầu có thể đầy khay | 6 | 36.5% / 100% |
| **4** | 12×10 | 27 / 6 | Vòng xoay 6 xe & mê cung nhiều màu | 5 | 1.2% / 73.4% |
| **5** | 11×11 | 36 / 6 | 3 lối song song, khay sát trần + canh vòng xoay | 7 | 0.05% / 9.5% |

Màn 1 chỉ có 6 xe 2 màu, không vật cản để người mới hiểu luật ngay, có thể thắng ngay khi không biết chơi. Màn 5 tăng số lượng xe, có thêm vật cản, phải tính toán trước các nước và có thêm cơ chế vòng xoay để tính toán các bước tiếp theo.

## 4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?

Cải thiện hình ảnh của game từ hình chiếc xe, hình nền, và hoạt ảnh di chuyển của game, chăm chút nhiều chi tiết nhỏ hơn.

## Nguồn tài nguyên

- **Engine & công cụ:** [Phaser 3](https://phaser.io) (MIT), [TypeScript](https://www.typescriptlang.org) (Apache-2.0), [Vite](https://vite.dev) (MIT).
- **Đồ họa:** Xe, vật cản, bãi đỗ, đường nối, vòng xoay, khay chờ và biểu tượng cờ ([flag.svg](public/flag.svg)) tự vẽ bằng Canvas/SVG ([art.ts](src/art.ts), [boardArt.ts](src/boardArt.ts)); hai ảnh nền trường đua 3D ngang & dọc ([paddock.jpg](src/assets/paddock.jpg), [paddock-portrait.jpg](src/assets/paddock-portrait.jpg)) tự tạo bằng Gemini (Nano Banana).
- **Âm thanh:** Hiệu ứng âm thanh (SFX) tự tổng hợp bằng Web Audio API ([audio.ts](src/audio.ts)); nhạc nền ([bgm.mp3](src/assets/bgm.mp3)) dùng bài [Happy Adventure (Loop)](https://opengameart.org/content/happy-adventure-loop) của TinyWorlds trên OpenGameArt (giấy phép **CC0 1.0 Public Domain**).
- **Biểu tượng & phông chữ:** [Lucide](https://lucide.dev) (ISC); phông [Nunito](https://github.com/googlefonts/nunito) của The Nunito Project Authors qua [Fontsource](https://fontsource.org/fonts/nunito) (SIL OFL 1.1).

[Nhật ký dùng AI](NHAT-KY-AI.md) · [Hướng dẫn chạy game và thiết kế màn](HUONG-DAN.md)
