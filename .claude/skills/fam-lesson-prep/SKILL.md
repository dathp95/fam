---
name: fam-lesson-prep
description: Chuẩn bị bài nghe mới cho FAM (trình độ A2): nghiên cứu bài cũ và audio, soạn file .txt, căn mốc bằng Whisper, kiểm tra chất lượng và rút kinh nghiệm cho lần sau. Dùng khi có audio mới trong inbox/lessons hoặc Đạt gửi sub tiếng Anh.
---

# Chuẩn bị bài nghe mới cho FAM

Dùng khi Đạt có audio mới trong `inbox/lessons/` (hoặc gửi sub tiếng Anh) và muốn thêm thành bài nghe. Làm việc trong thư mục dự án FAM (`C:\REDO\FAM`). Dự án hiện thống nhất trình độ A2. Trả lời bằng tiếng Việt, ngắn gọn.

## Giới hạn cần nói thật
Claude không nghe được âm thanh. "Nghiên cứu audio" nghĩa là dùng số liệu: độ dài (ffprobe), quãng im lặng, và các từ kèm mốc thời gian do Whisper trả về. Mọi kết luận về audio phải dựa trên các số liệu này, không đoán.

## Quy trình

### 1. Học từ các bài đã có (làm trước tiên)
- Đọc `public/lessons/index.json`: thống kê số câu mỗi bài, độ dài câu (số từ), cách title được đặt ("Lesson A2-9 : Tên bài"), level, order, số từ vựng và cách viết Example.
- Đọc 2-3 file `.txt` gần nhất trong `inbox/lessons/done/` làm khuôn mẫu về cách tách mệnh đề, dịch tiếng Việt và chọn từ vựng.
- Đọc `docs/lesson-notes.md` (nếu có) để nhớ các lỗi và quy tắc đã rút ra ở lần trước.

### 2. Khảo sát đầu vào
- `ffprobe` độ dài từng audio. Chỉ làm bài dưới 4 phút (240 giây); bài dài hơn thì báo lại, không tự cắt.
- Mã bài chỉ gồm a-z, 0-9, dấu gạch ngang (dùng `python rename_inbox.py` nếu tên chưa hợp lệ).
- Cho Whisper nghe thử (`whisper_align.transcribe_words`) và so với sub Đạt cung cấp. Báo rõ nếu sub khác audio (thiếu đoạn, đọc khác, có nhạc nền, tên nhân vật lạ). Sửa lỗi chính tả rõ ràng của sub nhưng không đổi lời trong audio.

### 3. Soạn file `.txt` (cùng tên audio, trong `inbox/lessons/`)
Khuôn bắt buộc:

```
title: Lesson A2-9 : <Tên bài>
level: A2
source: YouTube
---
<mỗi câu/mệnh đề một dòng tiếng Anh, bỏ tên nhân vật>
=== VI ===
<mỗi dòng tiếng Anh đúng một dòng tiếng Việt, cùng thứ tự>
=== VOCAB ===
| EN | Phiên âm | VN | Example |
```

- Câu dài tách theo mệnh đề (trước because, and, that, but, so). Không dòng trống giữa các dòng.
- Vocab: khoảng 20 từ rồi các cụm từ trong MỘT bảng, mọi mục có IPA, Example 4-6 từ ưu tiên lấy từ bài, bỏ từ quá dễ.
- Số dòng VI phải bằng số dòng tiếng Anh.

### 4. Nạp và căn mốc
1. `python process_lesson.py --id <mã> --whisper --dry-run` xem trước.
2. Chạy thật (bỏ `--dry-run`). Đọc dòng "Whisper nghe được … khớp …%" và mục "Cần kiểm tra".
3. Dòng cảnh báo "Cuối file im lặng … câu cuối kéo dài đến hết file" là dòng cũ, bỏ qua khi câu cuối kết thúc trước hết file.
4. Với câu khớp thấp: xem các từ Whisper nghe được quanh mốc đó. Nếu chữ trong `.txt` sai so với audio thì sửa chữ; nếu chữ đúng mà mốc lệch thì sửa `start`/`end` trong `index.json` (sao lưu trước, giữ `.bak`).

### 5. Kiểm tra tự động (bắt buộc trước khi báo xong)
- Số câu EN bằng số câu có `subs.vi`.
- Mốc `start` tăng dần, không câu nào ngắn hơn 0,6 giây (trừ câu 1-2 từ có chủ đích), câu cuối nằm trong `duration`.
- Mọi từ vựng có `word`, `meaning`, `ipa`; Example thật sự xuất hiện hoặc sát với câu trong bài.
- Chạy `npm run test:py`, `npm run build`, `npm test`. Báo kết quả thật, không bỏ qua test lỗi.

### 6. Tự học và điều chỉnh
- Ghi vào `docs/lesson-notes.md` (thêm cuối file, mỗi bài vài dòng): mã bài, độ khớp Whisper, các câu phải sửa tay, nguyên nhân (ví dụ: dòng kết thúc bằng dấu phẩy, nhạc nền, người nói nhanh), và quy tắc rút ra.
- Khi Đạt đã chỉnh tay trong `?admin`, so `index.json` với `index.json.bak`: tính độ lệch trung bình của `start`/`end` giữa bản máy căn và bản Đạt chỉnh. Nếu độ lệch có xu hướng (luôn sớm hoặc luôn trễ cùng một mức), ĐỀ XUẤT điều chỉnh `LEAD_PAD`/`TAIL_PAD` trong `whisper_align.py` hoặc đổi mô hình Whisper (`--whisper medium.en`). Chỉ đề xuất kèm số liệu, không tự sửa code lõi khi chưa được đồng ý.
- Nếu một lỗi lặp lại từ 2 bài trở lên, đề xuất cách sửa ở khâu đầu (prompt soạn `.txt`, hoặc script) thay vì sửa tay từng bài.

## Quy tắc an toàn
- Không tự `git push` hay chạy `publish_lessons.py`: dừng lại, tóm tắt, hỏi Đạt xác nhận.
- Không xóa file; việc dọn dẹp để Đạt tự làm.
- Nguồn bài YouTube ghi license "chưa rõ"; nhắc Đạt xem lại quyền dùng audio trước khi đăng công khai.
- Khi xong, báo tối đa 5 dòng: bài đã nạp, độ khớp, các câu cần Đạt nghe lại, kết quả kiểm tra, bước tiếp theo.
