# Mô phỏng thuật toán đồ thị

Ứng dụng chạy trên máy, không cần mạng, mô phỏng từng bước ba bài toán:

| Bài toán | Đồ thị | Thuật toán |
|---|---|---|
| Luồng cực đại từ s đến t | có hướng, khả năng thông qua c(u,v) ≥ 0 | Edmonds-Karp |
| Đường đi ngắn nhất từ s đến t | có hướng, trọng số w(u,v) ≥ 0 | Dijkstra |
| Cây khung nhỏ nhất | vô hướng, liên thông | Kruskal và Prim |

## Chạy ứng dụng

Cần Node.js 22.12 trở lên. Trên Windows phải đặt tên thư mục khi clone, vì tên kho mã kết thúc bằng dấu chấm:

```bash
git clone https://github.com/NguyenTrungHieu60022062/Project-1---202416199..git Project-1-202416199
cd Project-1-202416199
npm install
npm run build     # tạo dist/index.html
```

Mở `dist/index.html` bằng trình duyệt. Tệp này chứa toàn bộ ứng dụng nên có thể chép sang máy khác và mở trực tiếp.

Khi phát triển, dùng `npm run dev`. Chạy kiểm thử bằng `npm test`.

## Nhập số liệu

Ứng dụng mở với khung trống để bạn tự tạo đồ thị. Đồ thị đang làm được giữ lại trong trình duyệt cho lần mở sau.

- **Vẽ:** chọn "Thêm đỉnh" hoặc "Thêm cung" trên khung vẽ. Bấm vào đỉnh hoặc cạnh để sửa và xóa.
- **Bảng:** nhập u, v và trọng số rồi nhấn Enter.
- **Văn bản hoặc tệp:** mỗi cạnh một dòng `u v w`.

```text
6 9        số đỉnh, số cạnh (dòng đầu, có thể bỏ)
1 6        s t (đặt ở đầu hoặc cuối; không dùng cho cây khung)
1 2 16     u v w
...
```

Bỏ dòng `n m` nếu muốn đặt tên đỉnh bằng chữ, ví dụ `s a 10`. Dấu `#` mở đầu chú thích. Giới hạn là 40 đỉnh và 200 cạnh để hình còn nhìn rõ.

## Phím tắt

| Phím | Tác dụng |
|---|---|
| Phím cách | Chạy hoặc dừng |
| ← → | Lùi hoặc tiến một bước |
| Home, End | Về đầu hoặc đến kết quả |
| Ctrl+Z | Hoàn tác thay đổi dữ liệu |

## Cấu trúc mã

- `src/algorithms/`: mỗi thuật toán chạy một lần và trả về danh sách các bước, không phụ thuộc giao diện.
- `src/components/`: khung vẽ, nhập liệu, giải thích và thanh điều khiển, chỉ hiển thị bước đang chọn.
- `src/parse.ts`, `src/validate.ts`: đọc và kiểm tra dữ liệu vào.
- `src/layout.ts`, `src/geometry.ts`: tự xếp đỉnh và tính hình dạng cung.
- `tests/`: so kết quả với cách duyệt hết và Bellman-Ford trên các đồ thị ngẫu nhiên.
