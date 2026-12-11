# DeepVerify — Công cụ Kiểm tra Trùng lặp Nội dung Nội bộ

Website kiểm tra trùng lặp nội dung được xây dựng bằng **Next.js (TypeScript) + Tailwind CSS**, giải quyết triệt để 4 khuyết điểm của các công cụ thông thường:

1. **Không giới hạn 1.000 từ**: Kiểm tra bài viết 2.000, 5.000+ từ trong 1 lần bấm.
2. **Tự động tách cụm câu ngầm**: Không bắt kiểm tra thủ công từng câu.
3. **Loại bỏ link chết & kết quả ảo ("bấm vào không thấy")**: Mỗi URL tìm thấy đều được server truy cập trực tiếp (kiểm tra HTTP 200, loại bỏ 404/403/timeout), bóc tách thân bài viết bằng `@mozilla/readability`, rồi đối chiếu Exact Match + N-gram Shingling trên văn bản thật.
4. **Kết hợp Kiểm tra Internet & Kiểm tra Nội bộ / Sitemap**:
   - **Check Nội Bộ / Sitemap / So sánh 1-1**: Miễn phí 100%, không cần API Key, không giới hạn số từ.
   - **Check Internet (Google Search)**: Hỗ trợ các nguồn miễn phí ổn định (không bị CAPTCHA):
     - **Serper.dev**: 2.500 lượt Google Search miễn phí (không cần thẻ tín dụng).
     - **Tavily**: 1.000 lượt miễn phí mỗi tháng (tự động reset, không cần thẻ).
     - **SearXNG**: Miễn phí 100% không giới hạn nếu self-host.

## Cách chạy

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

Nếu muốn chia sẻ 1 API Key chung cho cả team nội bộ, sao chép `.env.example` thành `.env.local` và điền `SERPER_API_KEY` hoặc `TAVILY_API_KEY`.
