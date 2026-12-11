# Hướng dẫn chuyển sang máy tính khác (Dành cho người không chuyên IT)

Bạn không cần gõ bất kỳ dòng lệnh phức tạp nào — chỉ cần làm đúng theo từng bước bấm chuột dưới đây.

---

## Phần A: Làm trên máy tính hiện tại (Trước khi up lên Google Drive)

1. Mở thư mục dự án `duplicate-checker-next`.
2. **Bấm đúp chuột** vào file **`0_DONG_GOI_UP_DRIVE.bat`**.
3. Chờ vài giây cho đến khi màn hình đen báo *"Da tao file thanh cong!"* rồi nhấn phím bất kỳ để đóng.
4. Quay ra ngoài thư mục cha (`scratch`), bạn sẽ thấy 1 file nén tên là **`duplicate-checker-next-up-drive.zip`** (rất nhẹ, chỉ vài trăm KB).
5. Tải file `.zip` này lên **Google Drive** của bạn.

---

## Phần B: Làm trên máy tính ở nhà

### Bước 1: Cài đặt phần mềm nền (chỉ làm 1 lần duy nhất)
1. Mở trình duyệt (Chrome/Edge) vào trang: **https://nodejs.org**
2. Bấm nút màu xanh lá cây có chữ **LTS** (ví dụ *Download Node.js (LTS)*) để tải bộ cài về.
3. Mở file vừa tải, cứ bấm **Next -> Next -> Install -> Finish** giống như cài phần mềm bình thường.

### Bước 2: Tải code từ Google Drive về máy nhà
1. Tải file **`duplicate-checker-next-up-drive.zip`** từ Google Drive về máy.
2. Bấm chuột phải vào file `.zip` -> chọn **Extract All...** (hoặc **Giải nén tại đây**) để giải nén ra một thư mục (ví dụ trong ổ `D:\duplicate-checker-next`).

### Bước 3: Cài đặt cho lần đầu tiên
1. Mở thư mục vừa giải nén ở Bước 2.
2. **Bấm đúp chuột** vào file **`1_CAI_DAT_LAN_DAU.bat`**.
3. Một cửa sổ màu đen hiện ra và tự chạy khoảng 1–2 phút (cần có mạng Internet). Khi thấy chữ **CAI DAT THANH CONG!** là xong, nhấn phím bất kỳ để đóng.

### Bước 4: Mở website để sử dụng hằng ngày
1. Mỗi lần muốn dùng, chỉ cần vào thư mục đó và **bấm đúp chuột** vào file **`2_CHAY_WEB.bat`**.
2. Chờ 2 giây, trình duyệt sẽ **tự động mở** trang web kiểm tra trùng lặp (`http://localhost:3000`).
3. **Lưu ý:** Giữ cửa sổ màu đen đó chạy ngầm (có thể thu nhỏ xuống thanh taskbar). Khi dùng xong không check nữa thì bấm dấu `X` tắt cửa sổ đen đi là xong.

*(Mẹo nếu bạn mở thư mục này bằng Antigravity/VS Code để chỉnh sửa code hoặc giao diện UX/UI: hãy bấm đúp file **`3_CHAY_CHE_DO_DEV.bat`** — mọi thay đổi giao diện sẽ tự động cập nhật ngay lập tức trên trình duyệt mà không cần build lại!)*

---

## Phần C: Cách lấy Key Google Search miễn phí (nếu muốn dùng tab "Check Internet")

- **Check Nội Bộ / Sitemap / So sánh 1-1**: Dùng miễn phí 100% ngay lập tức, **không cần Key**.
- **Check Internet (quét toàn Google)**:
  1. Vào trang **https://serper.dev** -> bấm **Sign Up** (đăng ký bằng Gmail trong 30 giây, không cần thẻ ngân hàng, được tặng **2.500 lượt Google Search miễn phí**).
  2. Copy đoạn mã **API Key** trong trang quản lý của Serper.
  3. Trên giao diện web DeepVerify (`http://localhost:3000`), bấm nút **Cài đặt** ở góc trên bên phải -> dán API Key vào -> bấm **Xong**.
