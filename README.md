# Mô phỏng bài thi Đánh giá tư duy (TSA) – ĐHBK Hà Nội

**Vào thi thử:** https://myn4ki.github.io/tsa-simulator/

Trang web tĩnh mô phỏng giao diện phần mềm thi TSA để tự luyện:

- Mỗi lần vào, hệ thống **ghép một đề ngẫu nhiên** từ ngân hàng 10,628 câu (230 tài liệu) theo cấu trúc trong *Cẩm nang*:
  - Tư duy Toán học: 40 câu / 60 phút (Dễ 4 · Trung bình 21 · Khó 15, chia theo 10 chuyên đề)
  - Tư duy Đọc hiểu: 20 câu / 30 phút (2 bài đọc × 10 câu)
  - Tư duy Khoa học / Giải quyết vấn đề: 40 câu / 60 phút (8 bài × 5 câu, Lý/Hóa/Sinh 3/3/2)
- Mỗi đề có **mã đề**: nhập lại cùng mã sẽ ra đúng đề đó (link dạng `…/#de=MÃĐỀ`).
- Đủ 5 dạng câu hỏi: trắc nghiệm 1 đáp án, nhiều đáp án, đúng/sai, điền đáp án, kéo thả.
- Chấm điểm, xem lại đáp án và hướng dẫn giải sau khi nộp bài. Không có dữ liệu nào được gửi đi.

Nguồn tài liệu: [NGUON.md](NGUON.md) — tổng hợp từ [tailieuonthi.org](https://tailieuonthi.org).

> Bản mô phỏng không chính thức, không liên quan tới Đại học Bách khoa Hà Nội. Đáp án và độ khó có thể còn sai sót.

## Chạy trên máy

```
python -m http.server 8000
```

rồi mở http://localhost:8000.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `index.html`, `css/`, `js/app.js` | giao diện phòng thi |
| `js/generator.js` | thuật toán ghép đề ngẫu nhiên theo cấu trúc Cẩm nang |
| `js/md.js` | hiển thị Markdown + công thức (KaTeX) |
| `data/bank/*.json` | ngân hàng câu hỏi (Toán, Khoa học có độ khó; Đọc hiểu theo bài đọc) |
| `assets/` | hình vẽ của câu hỏi |
