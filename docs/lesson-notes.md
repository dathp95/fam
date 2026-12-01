# Bài học rút ra khi chuẩn bị bài nghe

Ghi ngắn, mới nhất ở trên cùng. Mỗi mục: chuyện gì xảy ra, vì sao, lần sau làm gì.

## A2-5 đến A2-10: căn Whisper ngay từ lần nạp đầu (326 câu)

- **Kết quả:** Whisper khớp chữ 98 đến 100% ở cả 6 bài. Sau khi nghe và sửa tay, 208 trên 326 câu (64%) giữ nguyên mốc Whisper. Với 118 câu bạn sửa, lệch trung bình còn 0,11 giây ở đầu câu và 0,06 giây ở cuối câu; chỉ 15 trong 236 mốc lệch hơn 0,3 giây.
- **Khoảng lùi:** thử lại lưới `LEAD_PAD` / `TAIL_PAD` trên 118 câu đã sửa (0,1 đến 0,4 giây): 0,3 / 0,3 vẫn tốt nhất, nên giữ nguyên.
- **Chỗ sửa tay còn lại không theo quy luật:** A2-8 câu 19, 20, 23, 25, 26 đầu câu sớm hơn Whisper 0,7 đến 1,2 giây (người nghe thấy hơi thở hoặc chữ nhỏ trước câu); A2-5 câu cuối kéo dài thêm 2,6 giây. Chỉ vài câu, không đáng chỉnh tham số theo.
- **Cuối file:** mỗi audio có 12 đến 18 giây nhạc hoặc lời kết sau câu cuối; mốc câu cuối nên giữ theo Whisper, không kéo đến hết file.
- **Lần sau:** `process_lesson.py --id <mã> --whisper` rồi chỉ nghe lại các câu có cảnh báo và câu khớp dưới 70% là đủ. Whisper không cho kết quả giống hệt nhau mỗi lần (A2-8 câu 1 khớp 100% khi chạy thử, 50% khi nạp thật).

## Mikey's Town (A2-4): hở 4,6 giây giữa câu 21 và 22

- **Chuyện gì:** sau khi sửa tay câu 1 đến 21, câu 21 kết thúc ở 56,5 giây nhưng câu 22 bắt đầu ở 61,14 giây.
- **Vì sao:** bài chưa được căn bằng Whisper. Mốc ban đầu là ước lượng theo độ dài chữ, nên càng về cuối càng trôi (câu 64 lệch tới 16 giây so với audio). Sửa tay một đoạn đầu làm đoạn đó đúng, còn phần sau vẫn là mốc ước lượng, nên ở chỗ nối giữa hai phần xuất hiện lỗ hổng.
- **Đã làm:** căn lại câu 22 đến 67 bằng Whisper, giữ nguyên câu 1 đến 21 bạn đã sửa, nối câu 22 sát câu 21 (56,5 / 56,56 giây). Còn ba chỗ hở 0,6 đến 1,0 giây (câu 42/43, 65/66, 66/67) là quãng nghỉ thật.
- **Lần sau:** căn bằng Whisper (`--whisper`) ngay từ lần nạp đầu, rồi mới sửa tay. Sửa tay bài còn mốc ước lượng thì phải căn nốt phần sau, không để dở. `lesson_warnings()` nay báo hở trên 1,5 giây và chồng trên 0,3 giây giữa hai câu liền nhau.

## Khoảng lùi đầu và cuối câu của Whisper

- Đo trên 21 câu Mikey's Town đã sửa tay: người sửa đặt đầu câu sớm hơn Whisper trung bình 0,28 giây và cuối câu muộn hơn 0,22 giây.
- `LEAD_PAD` và `TAIL_PAD` đổi từ 0,08 / 0,15 thành 0,3 / 0,3. Lệch trung bình 0,29 xuống 0,19 giây; mốc lệch hơn 0,5 giây từ 7 xuống 1 trên 42.
- Mốc sửa tay thường tròn nửa giây, nên sai số khoảng 0,25 giây là bình thường. Không chỉnh thêm theo thói quen đặt mốc. Mới đo trên một bài: đo lại khi có thêm bài sửa tay.

## Cảnh báo tốc độ nói

- Câu từ 3 từ trở lên nhanh hơn 5,5 từ/giây thì báo "mốc có thể sai" (câu dưới 3 từ vẫn dùng ngưỡng dưới 0,6 giây). Bắt đúng hai câu sai của Mikey's Town (9,1 và 7,3 từ/giây), không bắt nhầm câu nào của ba bài A2 khác.
- Bỏ qua VOA khi đo: nhiều cảm xúc, câu ngắn, quãng nghỉ thật, tốc độ khác hẳn bài YouTube.
- Mốc quá đều (mọi chỗ nối đúng 0,00 hoặc đúng −0,15 giây) là dấu hiệu mốc do script sinh ra, không phải do nghe.

## Câu Whisper nghe không ra

- Becky câu 31 và Mikey câu 36 khớp thấp (12% và 50%): câu nói rất nhanh hoặc nối liền câu sau. Mốc những câu này phải nghe lại bằng tai trong `?admin=<khóa>`.
- Whisper đọc "7:00 am" thành "7 a.m.": khác cách đọc số, không phải sai chữ. Không sửa chữ trong `.txt` chỉ vì Whisper nghe khác; nêu rõ câu đó để người nghe quyết định.
