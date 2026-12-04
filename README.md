# FAM

FAM là ứng dụng luyện nghe tiếng Anh cho người mới học: danh sách bài nghe theo trình độ, phát cả bài với câu đang đọc được tô sáng, phụ đề English và phụ đề dịch (nhiều ngôn ngữ), tốc độ, lặp, ngẫu nhiên, hẹn giờ tắt, nghe tiếp từ chỗ dừng, XP và chuỗi ngày. Dữ liệu bài có sẵn là file tĩnh (`public/lessons/index.json`), không cần máy chủ. Chế độ chép chính tả kiểu game (tải audio/video, dán transcript, tách câu, luyện từng câu lấy điểm) vẫn còn trong mã nhưng đang ẩn; bài của riêng bạn (tải file) lưu trong IndexedDB của trình duyệt.

## Nguyên tắc giao diện: ưu tiên biểu tượng

Để tối giản, giao diện dùng **biểu tượng thay cho chữ** ở mọi nút điều khiển lặp lại. Chữ đầy đủ (tiếng Việt) vẫn có trong `aria-label` và tooltip để trình đọc màn hình và người đưa chuột vào đọc được. Khi thêm nút mới, hãy làm theo cách này; chỉ dùng chữ cho nhãn dài hoặc hành động hiếm (ví dụ "Về danh sách", công cụ admin).

| Chỗ | Biểu tượng | Ý nghĩa |
| --- | --- | --- |
| Trình phát, hàng dưới | ⏮ ↺5 ▶/⏸ ↻5 ⏭ | bài (hoặc câu) trước, lùi 5 giây, phát/dừng, tiến 5 giây, bài (hoặc câu) sau |
| Hàng thanh tua | `1x` · thanh tua · 🔁/⇄ | tốc độ (0.25x–2x) bên trái; vị trí (thanh rộng, nằm giữa, không hiện số thời gian, chỉ để xem: không kéo được); một nút micro (**shadow**) và một nút chế độ phát bên phải: không lặp → lặp cả danh sách → lặp một bài → ngẫu nhiên (nghe một bài chỉ có không lặp ↔ lặp một bài) |
| Hàng phụ đề | `EN` `VN` `CH`… | bật/tắt chữ English và phụ đề dịch (mã hai chữ cái của ngôn ngữ, khai báo ở `SUB_LANGUAGES` trong `src/lib/subtitles.ts`) |
| Hàng phụ đề, bên phải | đồng hồ | hẹn giờ tắt: 5, 10, 15, 30, 45, 60 phút, hiện số phút còn lại |
| Khi tự cuộn đang tạm dừng | ◎ | về câu đang phát |
| Mỗi câu | ↺ và con mắt | nghe lại câu; hiện phụ đề riêng câu đó khi phụ đề đang tắt |
| Home, hai tab | tai nghe · đồng hồ có mũi tên lùi | Nghe · Gần đây |
| Home, mỗi bài | tai nghe / ▶ · ✓ (kèm số lần) · ⏸ 0:12 | nghe · nghe tiếp từ chỗ dừng · đã nghe · đang dừng ở |
| Home, nghe liền | danh sách có dấu tick · ✓✓ · tai nghe + số | chọn nhiều bài · chọn tất cả / bỏ chọn · nghe danh sách |
| Trình phát, đầu trang | mũi tên trái | về danh sách |
| Sau mỗi bài nghe xong | ngôi sao, +XP, thanh XP chạy, pháo giấy | chúc mừng (tự tắt sau vài giây, không chặn việc nghe) |
| Thanh trên cùng | ngọn lửa có số | chuỗi ngày liên tiếp; bấm để mở lịch chuỗi (tuần này và từng tháng, ngày đã nghe là ngọn lửa có số ngày) |

**Chế độ nghe (Task L):** hiện FAM là ứng dụng luyện nghe. Chép chính tả (Practice, điểm) được ẩn sau cờ `DICTATION_ENABLED = false` trong `src/lib/features.ts`; mã và test vẫn còn, đặt `true` để bật lại giao diện cũ. Home có hai tab "Nghe" (danh sách bài theo trình độ, kèm số câu, độ dài, dấu ✓ và số lần đã nghe) và "Gần đây" (bài nghe gần nhất lên đầu). Home có ba tab ngang hàng: **Thư mục** (biểu tượng ba gạch), **Nghe** và **Gần đây**. Tab Thư mục liệt kê các thư mục kèm số bài: mỗi bài nằm trong đúng một thư mục, là trường `folder` của bài (admin gõ ở màn Review, tối đa 30 ký tự) hoặc, khi không có, là trình độ của bài (A1, A2…). Bấm một thư mục thì tab Nghe chỉ hiện bài của thư mục đó (có nút ✕ để xem lại tất cả); mặc định tab Nghe hiện mọi bài ở các thư mục đang mở. Thư mục có thể có mật khẩu: mục `folders` ở gốc `public/lessons/index.json` dạng `{"name": "Lubi", "lock": {"salt": "...", "hash": "<sha256 của salt + mật khẩu>"}}`; thư mục khóa hiện biểu tượng ổ khóa, nhập đúng mật khẩu mới thấy bài và máy đó nhớ đã mở (`fam.folders.unlocked`). **Đây chỉ là khóa mềm**: `index.json` và file audio vẫn công khai, ai biết đường dẫn vẫn tải được. Admin đặt hoặc bỏ mật khẩu ở màn Review (ô "Thư mục" và "Mật khẩu thư mục", chỉ ở `npm run dev` với `?admin=<khóa>`) hoặc bằng `python process_lesson.py --set-folder -` (JSON `{"name", "password"}` trên stdin, `password: null` để bỏ). Bài có từ vựng (trường `vocab`: `[{"word": "welcome", "meaning": "chào mừng", "ipa": "/ˈwelkəm/", "example": "Welcome home."}]`, `ipa` và `example` không bắt buộc, tối đa 300 từ) có thêm biểu tượng cuốn sách cạnh nút tai nghe; bấm vào thì mở màn hình Từ vựng riêng (nút mũi tên về danh sách, nút tai nghe để bắt đầu nghe bài) để xem trước khi nghe. Admin nhập từ vựng ở màn Review (`/?admin=<khóa>`, `npm run dev`), mục "Từ vựng": mỗi dòng một từ dạng `từ - nghĩa`, hoặc dán từ bảng tính các cột `từ, phiên âm, nghĩa, câu ví dụ` cách nhau bằng Tab (phiên âm cũng có thể nằm ngay sau từ, ví dụ `routine /ruːˈtiːn/`); bấm "Lưu bài" chỉ lưu vào trình duyệt (từ vựng được giữ lại), còn lên danh mục chung phải bấm "Đưa vào danh mục", rồi bấm "Đưa vào danh mục" (bài đã có thì "Chỉnh sửa" rồi "Thay bài cũ"). Có thể chọn nhiều bài để nghe liền (nút "Chọn nhiều bài để nghe liền"), kèm một nút chế độ phát (không lặp / lặp cả danh sách / lặp một bài / ngẫu nhiên). Trên thẻ bài, nút cây bút đổi nền xanh khi đã chép xong cả bài ít nhất một lần (đang chép dở thì nền vàng), và nút cuốn sách đổi nền xanh khi người học đã kéo màn Từ vựng tới cuối danh sách (lưu trong `localStorage` khóa `fam.vocab.read`, có trong file sao lưu). Nghe trọn một bài được cộng XP (`LISTEN_XP`) và giữ chuỗi ngày; tiến độ nghe và vị trí đang nghe dở lưu trong `fam.prog` (trường `listens`, file cũ vẫn đọc được). Mỗi câu của bài có thể có thêm `subs`: phụ đề dịch theo mã ngôn ngữ, ví dụ `"subs": {"vi": "Xin chào.", "zh": "你好。"}` (tùy chọn; khóa `vi` cũ vẫn được đọc như `subs.vi`). Người học chọn hiển thị ngôn ngữ nào ở các nút `EN` / `VN` / `CH`… trong trình phát (chỉ hiện các ngôn ngữ mà bài có). Admin sửa phụ đề ở màn Review (`/?admin=<khóa>`, `npm run dev`): mục "Phụ đề dịch" chọn ngôn ngữ, gõ vào ô phụ đề của từng câu hoặc dán cả bản dịch (mỗi câu một dòng) rồi "Điền theo dòng"; xong bấm "Đưa vào danh mục" / "Thay bài cũ". Thêm ngôn ngữ mới: thêm một dòng vào `SUB_LANGUAGES` trong `src/lib/subtitles.ts`. Trong hướng dẫn admin bên dưới, tab "Bài tập" nay là tab "Nghe".

**Chép chính tả từ danh sách nghe:** mỗi thẻ bài có thêm nút cây bút, theo thứ tự Từ vựng, Chép chính tả, Nghe. Bấm vào mở màn Practice cũ (nghe từng câu, gõ lại, chấm điểm, gợi ý) cho bài đó, không qua cờ `DICTATION_ENABLED`. XP chỉ cộng khi hoàn thành bài: `DICTATION_XP` (= 5 × `LISTEN_XP` = 100) nhân điểm trung bình chia 100 (`dictationXp` trong `src/lib/dictate.ts`); điểm trung bình vẫn vào lịch sử luyện và chuỗi ngày. Chép dở rồi thoát màn hoặc thoát app thì vị trí (câu kế tiếp và điểm các câu trước) được lưu mỗi khi sang câu mới, trong `localStorage` khóa `fam.dictate` (tối đa 100 bài); thẻ bài hiện biểu tượng bút và `đã chép/tổng câu`, nút bút thành "Chép tiếp", còn menu "⋯" của màn chép có "Chép lại từ đầu". Chữ tiêu đề thẻ bài cỡ 13,5 px để đủ chỗ cho ba nút.

**Chế độ shadow (nói theo):** nút micro ở bên phải hàng thanh tua của màn nghe (bật hay tắt không được nhớ giữa các lần mở); nút chế độ phát (lặp) nằm bên trái cạnh nút tốc độ. Bên trái micro luôn có danh sách chọn hệ số (mờ và không bấm được khi shadow tắt, dùng được khi bật) 1x, 1,3x (mặc định), 1,5x, 2x, 2,5x, 3x (`shadowFactor` trong `fam.listen.prefs`, `SHADOW_FACTORS` trong `src/lib/listen.ts`). Mỗi câu phát xong thì âm thanh tự dừng đúng hệ số đó nhân độ dài câu (tính theo tốc độ phát, tối thiểu 0,8 giây, tối đa 15 giây) để người học nói lại, có dải đếm ngược "Nói theo" và câu vừa phát vẫn được tô sáng suốt lúc dừng (không nhảy sang câu kế), rồi tự sang câu kế; bấm nút phát trong lúc dừng là sang câu kế ngay, chạm câu hoặc nút tua thì thôi khoảng dừng đó. Hết câu cuối thì làm theo chế độ phát (dừng, lặp...). Lượt nghe và XP chỉ được tính sau khi khoảng dừng của câu cuối hết (không phải lúc câu cuối phát xong). Nghe trọn một bài khi đang bật shadow được `SHADOW_XP` = 2 × `LISTEN_XP` = 40 XP (và vẫn tính là một lần nghe). Phần tính toán nằm trong `src/lib/shadow.ts` (`shadowPauseMs`, `shadowStep`), bộ hẹn giờ trong `Listen.tsx`; chưa có ghi âm hay chấm điểm phát âm.

## Cách chạy

```bash
npm install
npm run dev      # chạy thử, mở địa chỉ Vite in ra
npm run build    # kiểm tra kiểu và đóng gói
npm test         # chạy test (Vitest)
```

## Nạp bài bằng Python

`process_lesson.py` biến một file audio và một file chữ thành bài có sẵn, không cần thao tác nào trong app: tách câu, chuyển audio (mono, 48 kbps), tìm quãng im lặng, căn thời điểm, kiểm tra và thêm vào `public/lessons/index.json`. Cần Python 3.10+ (chỉ dùng thư viện chuẩn) và ffmpeg (`winget install --id Gyan.FFmpeg -e`; script tự tìm cả khi chưa nằm trong PATH).

```text
inbox/lessons/voa-l02-at-home.mp3   audio gốc (.mp3, .m4a hoặc .wav)
inbox/lessons/voa-l02-at-home.txt   transcript, cùng tên file
```

Tên file là mã bài: chỉ chữ thường a-z, số 0-9 và dấu gạch ngang. File `.txt` có thể bắt đầu bằng phần đầu (tùy chọn), kết thúc bằng một dòng chỉ có `---`:

```text
title: Lesson 2: At home
url: https://learningenglish.voanews.com/a/...
level: A1
order: 2
---
Anna: This is my home.
It has two rooms.
```

Khi thiếu: `title` lấy theo mã bài, `level` A1, nguồn "Voice of America · public domain", `url` là trang chung (script in CẢNH BÁO, hãy điền url của trang bài học).

```bash
python process_lesson.py --id voa-l02-at-home --dry-run   # xem trước bảng câu, chưa ghi gì
python process_lesson.py --id voa-l02-at-home             # nạp thật
python process_lesson.py                                  # nạp mọi cặp audio + txt trong inbox/lessons
```

Tùy chọn: `--force` (thay bài đã có cùng mã), `--dry-run`, `--keep-inbox` (giữ file gốc, mặc định chuyển vào `inbox/lessons/done/`). Script luôn sao lưu `index.json.bak` trước khi ghi và không bao giờ xóa file. Sau khi chạy: nghe thử từng câu, sửa mốc thời gian trong `public/lessons/index.json` nếu lệch, rồi `npm run build` và `npm test`.

Kiểm thử script: `npm run test:py` (hoặc `python -m unittest discover -s tests`). Phần tách câu, tìm im lặng và căn thời điểm được đối chiếu với chính code TypeScript qua `tests/segment_vectors.json`; sau khi sửa `src/lib/segment.ts`, chạy `node tests/gen_segment_vectors.mjs` để sinh lại.

## Bài có sẵn và xuất bài (admin)

Trên Home, bài có sẵn được nhóm theo trình độ (A1, A2, B1, B2, C1, C2), rồi `order` (tăng dần; thiếu `order` thì xuống cuối). `seriesId` không còn (khóa cũ trong JSON bị bỏ qua) và Home không hiện dòng nguồn của bài; dữ liệu `source` vẫn nằm trong JSON.

Để tạo bài bằng giao diện, mở app với `?admin=<khóa>`, tải file và dán chữ, rồi ở màn "Xem lại các câu" chọn "Trình độ" trong khối "Phân loại" (không còn chủ đề) và bấm "Xuất bài (JSON)". Mã bài là tên file audio (chữ thường, gạch ngang), `audioUrl` là `lessons/voa/<id>.mp3`, `order` tự lấy số kế tiếp trong cùng trình độ, nguồn lấy mặc định ở `DEFAULT_LESSON_SOURCE` (`src/lib/sources.ts`). Đặt audio vào `public/<audioUrl>` và dán JSON vào mảng `lessons` của `public/lessons/index.json`. Khi chạy `npm run dev` còn có nút "Đưa vào danh mục" làm tất cả các bước đặt audio và thêm vào `index.json` tự động (xem mục ngay dưới).

## Đưa bài vào danh mục tự động (chỉ khi chạy npm run dev)

Cần Python 3.10+ và ffmpeg như ở mục "Nạp bài bằng Python". Khi dùng script riêng, đặt file audio gốc vào `inbox/lessons/<mã bài>.mp3` trước (tên file = mã bài, chữ thường, số và dấu gạch ngang; cũng nhận `.m4a`, `.wav`). Với nút "Đưa vào danh mục" thì không cần: nút tự gửi audio từ trình duyệt lên máy chủ dev (`POST /__admin/upload-audio?id=<mã>`, tối đa 200 MB, lưu thành `inbox/lessons/<mã>.mp3`) rồi mới đăng; admin đặt mã bài ở ô "Mã bài (tên file audio)" trong khối "Phân loại". Bài đã có trong danh mục (mã trùng) dùng lại audio trong `public/`.

1. **Chỉ chuyển audio**: `python process_lesson.py --audio-only [--id <mã>] [--dry-run] [--force] [--keep-inbox]` chuyển mọi file audio trong `inbox/lessons/` (hoặc đúng một file với `--id`) sang `public/lessons/voa/<mã>.mp3` (mono, 48 kbps), không cần file `.txt` và không đụng `index.json`. Bỏ qua (có thông báo) nếu file đích đã có, trừ khi dùng `--force`; in độ dài và dung lượng trước/sau; file gốc được chuyển vào `inbox/lessons/done/` (trừ khi `--keep-inbox`).
2. **Nút "Đưa vào danh mục"**: chạy `npm run dev`, mở `/?admin=<khóa>`, tải file audio (tên file = mã bài) cùng chữ đã dán, "Tách câu", chọn "Trình độ", bấm "Đưa vào danh mục". Máy chủ dev gọi `python process_lesson.py --import-json -`: kiểm tra bài, chuyển audio gốc (hoặc dùng lại `public/lessons/voa/<mã>.mp3` đã có), thêm bài vào `public/lessons/index.json` (sao lưu `index.json.bak`) rồi chuyển file gốc vào `inbox/lessons/done/`. App tự nạp lại danh mục (quay lại danh sách là thấy bài, bấm "Chỉnh sửa" lần nữa thì thấy trình độ và thư mục mới). Nếu mã bài đã có, app báo và hiện nút "Thay bài cũ". Lệnh `--import-json` dùng được riêng: `python process_lesson.py --import-json bai.json` (hoặc `-` để đọc stdin); nhật ký ra stderr, dòng cuối của stdout là một dòng JSON `{"ok": ...}`.

3. **Chỉnh sửa bài có sẵn**: ở `npm run dev` với `/?admin=<khóa>`, mỗi bài trong tab "Bài tập" có nút "Chỉnh sửa". Nút mở màn Review với các câu của bài (audio lấy từ `public/`), trình độ chọn sẵn; sửa thời điểm hoặc chữ, bấm "Đưa vào danh mục" rồi "Thay bài cũ" (giữ nguyên mã và thứ tự), tải lại trang để áp dụng. Nút này cũng không có trong bản public.
4. **Xóa bài có sẵn**: cũng ở `/?admin=<khóa>`, nút "Xóa" trên mỗi bài có sẵn (có hỏi xác nhận) gọi `python process_lesson.py --delete-lesson <mã>`: bỏ bài khỏi `index.json` (sao lưu `index.json.bak`) và chuyển file mp3 vào `inbox/lessons/done/` (không xóa hẳn). Dùng riêng được: `python process_lesson.py --delete-lesson <mã> [--dry-run]`.

Nút này **không bao giờ có trong bản public**: cầu nối (`scripts/admin-publish.ts`) là plugin Vite chỉ chạy ở `npm run dev` (không có trong `vite build`, `vite preview` hay trang đã đăng), nút chỉ hiện khi `import.meta.env.DEV` và có `?admin=<khóa>`, và máy chủ chỉ nhận yêu cầu từ chính máy này (socket loopback, Origin cục bộ; chạy `npm run dev -- --host` thì máy khác bị trả 403).

## Tiến độ và lịch sử luyện

Tiến độ lưu trong localStorage (`fam.prog`): XP, streak, điểm cao nhất của từng bài (`lessonsDone`), tiến độ nghe (`listens`), và `history`: điểm trung bình của từng lần hoàn thành bài (tối đa 30 lần gần nhất mỗi bài). Trên Home, mỗi bài đã luyện hiện tối đa 10 ô vuông nhỏ (cũ trái, mới phải; "+N" nếu nhiều hơn): đỏ nhạt dưới 60 điểm, màu chính từ 60 đến 89, xanh lá từ 90. Bài chưa có lịch sử thì không hiện ô nào.

## Đưa lên hosting tĩnh (GitHub Pages, Cloudflare Pages)

App là web tĩnh (không máy chủ). Đường dẫn gốc lấy từ biến `VITE_BASE` (mặc định `/`); mọi đường dẫn bài, audio, ảnh QR và favicon đều đi qua đó nên chạy được ở thư mục con.

- **Build cho thư mục con**: `npm run build:pages` (mặc định `/fam/`). Đổi bằng biến môi trường, ví dụ PowerShell: `$env:VITE_BASE = "/ten-repo/"; npm run build:pages`; bash: `VITE_BASE=/ten-repo/ npm run build:pages`. (Git Bash trên Windows tự đổi `/ten-repo/` thành đường dẫn Windows; nếu gặp lỗi "VITE_BASE không hợp lệ" hãy thêm `MSYS_NO_PATHCONV=1` hoặc dùng PowerShell.) Xem thử: `npm run build:pages` rồi `npx vite preview` với cùng `VITE_BASE`, mở `http://localhost:4173/fam/`.
- **GitHub Pages**: workflow `.github/workflows/deploy.yml` chạy khi push lên `main`: `npm ci`, `npm test`, build với `VITE_BASE=/<tên repo>/`, rồi đăng thư mục `dist`. Bật một lần: Settings → Pages → Source: **GitHub Actions**.
- **Cloudflare Pages**: build command `npm run build`, output `dist`, không đặt `VITE_BASE` (chạy ở gốc tên miền).
- **Bản public không có `VITE_ADMIN_TOKEN`**: workflow và `build:pages` đều không đặt biến này (`build:pages` còn xóa nó khỏi môi trường). Lưu ý: hiện app chưa dùng token nào; chế độ `?admin=<khóa>` chỉ là tiện ích, không phải bảo mật (xem `src/lib/features.ts`).

## Trang giới thiệu, ủng hộ và ảnh QR

Chân trang Home có hai liên kết nhỏ: "Giới thiệu và nguồn" (giới thiệu, nguồn VOA và Met, email hợp tác, nút "Ủng hộ dự án") và "Ủng hộ" (lời kêu gọi song ngữ, mã QR, tên chủ tài khoản, ngân hàng, nội dung chuyển khoản, nút sao chép). Mọi văn bản công khai nằm trong `src/lib/siteInfo.ts` (`OWNER_NAME`, `BANK_NAME`, `TRANSFER_NOTE`, `CONTACT_EMAIL`, ...); số tài khoản (`ACCOUNT_NUMBER`) cũng nằm ở đó và hiển thị công khai trên màn Ủng hộ; muốn ẩn thì xóa dòng này và dòng hiển thị tương ứng.

Ảnh QR đặt ở `public/images/support-qr.jpg` (khoảng 600×600 px; app luôn tìm đúng tên file này). Nếu thiếu file hoặc không tải được, màn hình hiện dòng "Mã QR sẽ được cập nhật." thay cho ảnh. Ghi chú về nơi lưu tiến độ nằm ở thẻ "Sao lưu tiến độ" của màn Giới thiệu.

## PWA và chạy offline

`public/sw.js` là service worker viết tay (không thêm thư viện). Chỉ đăng ký ở bản production (`import.meta.env.PROD`), không bao giờ ở `npm run dev`; mọi đường dẫn suy ra từ scope của worker nên chạy được ở `/` lẫn `/fam/`.

- **Chiến lược**: khi cài đặt, lưu sẵn `index.html`, manifest, icon và các file JS/CSS trong `assets/` mà `index.html` dùng, cùng danh mục bài (`lessons/index.json` và các file `lessons/<thư mục>.json`). Điều hướng: ưu tiên mạng, mất mạng thì dùng `index.html` đã lưu. Danh mục bài: stale-while-revalidate (bài mới hiện sau một lần tải lại). `assets/` và audio `.mp3`: ưu tiên bản đã lưu, lưu lần đầu được tải. Audio hỗ trợ Range (trả 206 từ file đã lưu, cần cho Safari). Chỉ xử lý GET cùng nguồn; Google Fonts và các nguồn ngoài không bị lưu.
- **Phiên bản cache**: `fam-static-v3`, `fam-media-v3`, `fam-data-v3` (số cuối là `CACHE_VERSION` trong `sw.js`). Khi đổi luật lưu trong `sw.js`, tăng `CACHE_VERSION` ở đầu file; lúc kích hoạt, mọi cache `fam-` cũ bị xóa.
- **Cập nhật**: worker mới chờ đến khi người học bấm "Tải lại" ở thanh "Có bản mới"; app không tự tải lại (nhất là khi đang luyện). Chỉ cần đổi nội dung file `sw.js` hoặc build mới là trình duyệt tự phát hiện bản mới.
- **Thử offline**: `npm run build` (hoặc `build:pages`), `npx vite preview`, mở trang, tải lại một lần để worker nắm quyền, nghe một bài, rồi DevTools → Network → Offline và tải lại.
- **Nhạc nền cũng tải để nghe offline**: khi phần bài của một lần tải xong (danh sách ở màn nghe, thư mục gắn sao, hoặc bấm biểu tượng tải của thư mục), `useOfflineMusic` tải tiếp danh sách nhạc `music/index.json` và cả 12 bài nhạc (khoảng 9 MB). Service worker giữ `music/index.json` như các danh mục bài (stale-while-revalidate) nên nút nhạc vẫn hiện và phát được khi không có mạng. Không đổi `CACHE_VERSION` khi thêm luật này, vì đổi sẽ xóa các bài đã tải.
- **Tải trước bài và thư mục yêu thích**: công tắc "Tải trước bài và thư mục yêu thích" ở màn Giới thiệu (mặc định tắt, lưu `fam.offlineFavorites`). Khi bật, và khi màn hình chính đang mở, `useFavoriteOffline` tải lần lượt âm thanh của bài gắn sao rồi tới các thư mục gắn sao (`favoriteAudio` trong `src/lib/favoriteOffline.ts`; thư mục có mật khẩu chưa mở hoặc bị ẩn thì bỏ qua). Mỗi thư mục ở tab Thư mục có một biểu tượng sau số bài: **hình tròn xanh có dấu tick** khi đủ mọi file đã lưu trên máy (dù có gắn sao hay không), **biểu tượng tải xuống** khi chưa (bấm để tải thư mục đó ngay; trên 30 bài thì hỏi xác nhận; không bấm được nếu không có service worker, ví dụ `npm run dev`), và vòng tiến độ khi đang tải (thư mục gắn sao với công tắc bật, hoặc vừa bấm tải) (`OfflineRing`, `useCachedAudio` dò kho lưu); bài gắn sao có vòng cạnh ngôi sao. Bỏ sao không xóa bài đã tải. Tạm dừng khi vào màn nghe (màn nghe tự tải danh sách của nó). iPhone không cho tải ngầm khi thoát app và không cho biết đang dùng wifi hay 4G nên mới cần công tắc.
- **Tải trước danh sách để nghe offline**: khi mở màn nghe, `useOfflineAudio` + `prefetchAudio` (`src/lib/offline.ts`) tải lần lượt âm thanh của cả danh sách (bài đang phát để cuối cùng), service worker tự lưu từng file. Vòng tròn cạnh nút nhạc đầy dần theo số bài và phần bài đang tải; đầy kèm dấu tick là xong. Mất mạng thì vòng chuyển xám và dừng, bấm vào (hoặc có mạng lại) để tải tiếp. Cần service worker đang điều khiển trang (bản build, đã tải lại một lần); khi chạy `npm run dev` không có vòng tròn. Lưu ý: danh sách dài tải rất nhiều dữ liệu (mỗi bài khoảng 1 MB).

## Header bảo mật

`public/_headers` (Cloudflare Workers đọc file này từ thư mục build) gắn cho mọi phản hồi: `Content-Security-Policy` (chỉ chạy script của chính trang; script nội tuyến duy nhất trong `index.html`, đặt giao diện sáng/tối, được cho phép bằng mã băm SHA-256), `X-Content-Type-Options`, `X-Frame-Options: DENY` (không cho nhúng khung), `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` và `Strict-Transport-Security`. Phông chữ vẫn lấy từ Google Fonts nên CSP có cho phép `fonts.googleapis.com` và `fonts.gstatic.com`. **Sửa script nội tuyến trong `index.html` thì phải cập nhật mã băm trong `_headers`**: `src/lib/securityHeaders.test.ts` báo lỗi khi hai bên lệch nhau. GitHub Pages (`npm run build:pages`) không đọc file `_headers`. Sau khi đưa lên Cloudflare, kiểm bằng `curl -I https://<tên miền>/`.

Mã băm khoá admin/editor (`src/lib/features.ts`) chỉ có khi chạy `npm run dev`; bản build để chuỗi rỗng nên không nằm trong `dist`.

## Sao lưu tiến độ

Màn "Giới thiệu và nguồn" có thẻ "Sao lưu tiến độ": "Xuất tiến độ" tải về `fam-progress-YYYY-MM-DD.json` (trên máy có bảng chia sẻ file như iPhone thì mở bảng chia sẻ để lưu vào Tệp) và "Nhập tiến độ" đọc file đó. Nhập sẽ **thay thế** tiến độ hiện tại sau khi xác nhận; file sai (không phải JSON, sai `app`/`kind`, phiên bản mới hơn, lớn hơn 1 MB) bị từ chối bằng thông báo tiếng Việt và không đổi gì. Dữ liệu nhập được làm sạch bằng cùng hàm `parseProgress` với dữ liệu đọc từ localStorage. Bài tự tải lên (IndexedDB) không nằm trong file sao lưu. Ngoài tiến độ, file còn có mục `extras` (vẫn là phiên bản 1; app cũ bỏ qua mục này, file cũ không có mục này thì nhập xong các cài đặt trên máy giữ nguyên): bài và thư mục yêu thích, thư mục có mật khẩu đã mở, tùy chọn nghe (tốc độ, chế độ phát, phụ đề, thời gian nói theo), chép chính tả dở và giao diện sáng/tối (chỉ khi đã chọn rõ). Mỗi phần được làm sạch bằng hàm đọc riêng của nó (`parseExtras` trong `src/lib/backup.ts`); nhập xong trang tự tải lại để đọc các cài đặt mới. Lưu ý: file có tên các thư mục đã mở khóa, ai nhập file đó sẽ mở được các thư mục này (khóa mềm).

## Thư mục public/

- `favicon.ico`, `sw.js`, `site.webmanifest`: ở gốc `public/` (trình duyệt tìm sẵn các file này ở gốc).
- `icons/`: favicon.svg, favicon-16/32/48.png, apple-touch-icon.png, icon-192/512.png, icon-maskable-512.png. Khi cập nhật bộ nhận diện, chép các ảnh trong `fam-brand/favicon/` vào `public/icons/`; `favicon.ico` và `site.webmanifest` vào `public/`.
- `images/`: `support-qr.jpg` (ảnh QR ủng hộ).
- `lessons/`: danh mục và audio.

## Cấu trúc

- `src/lib/`: logic thuần (ngôn ngữ, so sánh từ và tính điểm, tách câu và căn thời điểm, XP/streak, danh mục bài, lưu trữ IndexedDB).
- `src/components/`: màn hình (Home, NewLesson, Review, Practice, Result, TopBar, PictureCard).
- `src/hooks/`: `useSegmentPlayer`, `useTheme`.
- `src/workers/`: chỗ dành cho nhận dạng giọng nói (Whisper) ở bước sau; hiện chỉ có kiểu dữ liệu.
- `scripts/`: công cụ dòng lệnh (`build-pages.ts`, `base.ts` chuẩn hóa `VITE_BASE`).
- `process_lesson.py`, `tests/`: nạp bài bằng Python và test của nó.
- `public/lessons/index.json` (danh sách thư mục) và `public/lessons/<thư mục>.json` (bài của từng thư mục, `{ version, lessons }`); dán bài xuất từ màn Review ("Xuất bài (JSON)") vào mảng `lessons` ở file thư mục tương ứng. `process_lesson.py` ghi vào các file này.

**Yêu thích và quay lại:** ngôi sao ở mỗi thư mục (tab Menu) và mỗi thẻ bài nghe đưa mục đó lên đầu danh sách (lưu trên máy này, `fam.favorites`). Mở một thư mục rồi vào Từ vựng hay bài nghe, nút quay lại về danh sách của thư mục đó; chip tên thư mục (mũi tên) quay lại Menu.

**Admin tạo thư mục:** ở `?admin=<khóa>` (`npm run dev`), tab Menu có form tạo thư mục (tên, tối đa 30 ký tự, và mật khẩu tùy chọn) ghi vào mục `folders` của `public/lessons/index.json`. Thư mục rỗng chỉ admin thấy (0 bài) và hiện trong gợi ý ô "Thư mục" ở màn Review; người học chỉ thấy khi nó có bài. Đổi hay bỏ mật khẩu thì dùng ô "Mật khẩu thư mục" ở màn Review của một bài trong thư mục đó.

**Dữ liệu bài chia theo thư mục:** `public/lessons/index.json` chỉ còn danh sách thư mục `{ "version": 1, "folders": [{ "name": "Redo 1", "file": "redo-1.json", "lock": {...} }, ...] }` (thư mục chưa có bài thì không có `file`; mật khẩu nằm ở đây). Bài của mỗi thư mục nằm trong `public/lessons/<tên thư mục>.json` (`{ version, lessons }`), tên file lấy theo tên thư mục viết thường, bỏ dấu, thay ký tự lạ bằng dấu gạch ngang (`Redo 1` thành `redo-1.json`, `A2` thành `a2.json`; thư mục đã có file thì giữ tên file). Thư mục của bài là `folder`, nếu không có thì trình độ. App tải `index.json` rồi tất cả file thư mục song song (một file lỗi chỉ mất bài của thư mục đó và có cảnh báo); `process_lesson.py` (nạp, import, xóa, đặt mật khẩu) tự chia và ghi lại đúng file, bỏ file của thư mục không còn bài (có `.bak`). Chuyển danh mục cũ (một file có mảng `lessons`) sang dạng mới: `python process_lesson.py --split-catalog [--dry-run]` (chạy một lần; dạng cũ vẫn đọc được). Service worker cũng lưu các file `lessons/<thư mục>.json` theo kiểu stale-while-revalidate.

**Khóa admin:** chế độ admin chỉ mở khi địa chỉ có `?admin=<khóa>` (chỉ ghi `?admin` thì không mở). Mã băm SHA-256 của khóa nằm ở `ADMIN_KEY_HASH` trong `src/lib/features.ts` (khóa không nằm trong mã); muốn đổi khóa thì băm khóa mới (`node -e "console.log(require('crypto').createHash('sha256').update('khóa mới').digest('hex'))"`) rồi thay hằng số đó. Đây chỉ là rào chắn tiện dụng: công cụ admin vẫn chỉ có ở `npm run dev` trên máy bạn. **Ngôn ngữ giao diện (Việt / Anh):** trên cùng, cạnh nút giao diện sáng/tối, có nút lá cờ tròn (cờ Việt Nam, bấm để sang cờ Anh). Mọi chữ của app dành cho người học có hai bản trong `src/lib/messages.ts` (hai đối tượng `vi` và `en` cùng một dạng, trình biên dịch và test `i18n.test.ts` kiểm tra khớp nhau); thêm chữ mới thì thêm ở cả hai. Lần đầu mở app, máy cài tiếng Anh thì giao diện tiếng Anh, còn lại tiếng Việt (`detectUiLang`); lựa chọn được nhớ ở `localStorage` khóa `fam.ui.lang` và có trong file sao lưu (`extras.uiLang`). Ngôn ngữ giao diện **không** liên quan tới phụ đề của bài (nút EN/VN trong trình phát). Các màn quản trị (Review, form thư mục, xuất bản) chỉ có tiếng Việt. **Thanh công cụ (tab Nghe; tab Gần đây chỉ có nút chọn nhiều bài):** dưới ba tab là (nút quay lại thư mục) | chọn nhiều bài | bánh răng; bấm bánh răng thì mở thêm yêu thích | nghe dở | sắp xếp | tìm kiếm (ngôi sao chỉ hiện các bài đã đánh dấu yêu thích; hình tròn tô nửa chỉ hiện các bài đang nghe dở, tức là có vị trí để nghe tiếp), bấm lần nữa thì gấp lại (bánh răng đổi màu khi đang sắp xếp mà bị gấp). Thanh này dính ở đầu màn hình khi cuộn xuống. **Sắp xếp:** nút hai mũi tên. Tab Nghe: bấm lần lượt đổi giữa thứ tự mặc định, bài cuối lên đầu, bài đầu lên đầu (theo thứ tự bài trong tên, số được so như số: "Lesson P2" trước "Lesson P10"; không theo ngày đăng hay sửa; trong từng thư mục, bài yêu thích vẫn đứng trước). Tab Gần đây luôn xếp bài nghe gần nhất lên đầu (không có sắp xếp, lọc hay tìm). Cách sắp xếp và bộ lọc của tab Nghe được nhớ trong phiên đang mở, không lưu lâu dài. **Nguồn tham khảo (link hoặc chữ):** ô "Nguồn tham khảo" ở màn Review nhận một đường dẫn `http(s)://` hoặc một đoạn chữ (tối đa 500 ký tự). Bài có nguồn thì thẻ bài hiện biểu tượng nhỏ cạnh "19 câu · 0:48": link thì bấm để mở tab mới, chữ thì bấm để hiện/ẩn đoạn chữ ngay dưới thẻ. Link lưu ở `source` với `name` "Nguồn tham khảo", chữ lưu với `name` "Ghi chú nguồn" (nội dung nằm trong `url`); để trống thì là nguồn mặc định (Voice of America) và không có biểu tượng. Logic ở `parseReference` / `referenceOf` trong `src/lib/sources.ts`. **Khóa biên tập (không xóa được bài):** có thêm khóa thứ hai, mã băm ở `EDITOR_KEY_HASH`. Mở `?admin=<khóa biên tập>` thì thêm bài, sửa bài, tạo thư mục và đổi vị trí thư mục được; **không** có nút "Xóa" bài, nút ẩn/hiện thư mục và mật khẩu thư mục (kể cả ô mật khẩu ở màn Review và ở form tạo thư mục). Các việc này chỉ khóa chính (`ADMIN_KEY_HASH`) mới làm được. **Mật khẩu thư mục ở tab Menu (admin):** mỗi thư mục có nút ổ khóa; bấm để đặt, đổi (gõ mật khẩu mới rồi ✓) hoặc bỏ mật khẩu (nút mở khóa), ghi vào `index.json` qua `--set-folder`.

**Tìm nhanh:** ở tab Nghe và tab Gần đây có nút kính lúp (khi danh mục có hơn 3 bài); bấm vào thì thanh "Tìm bài…" mới hiện ra, bấm lại để đóng (đóng là bỏ lọc). Tab Menu không có ô tìm. Gõ vài chữ, không phân biệt hoa thường và dấu ("chep" tìm được "Chép"); bài hiện ra khi tên bài hoặc tên thư mục chứa đúng cụm đã gõ, theo đúng thứ tự ("part 1" ra các bài Part 1, không ra "Test 1 - Part 2"; dấu câu như " - " và ":" coi như khoảng trắng nên "test 2 part 1" cũng tìm được). Nút ✕ xóa chữ đã gõ. "Chọn nhiều bài để nghe liền" và chọn tất cả chỉ tính các bài đang hiện, nên có thể lọc rồi chọn cả nhóm. Ô tìm không được nhớ khi đóng app. Tab Nghe và tab Gần đây có ô tìm riêng: mở hay gõ ở tab này không ảnh hưởng tab kia.

**Ẩn hiện thư mục (admin):** ở `?admin=<khóa>`, tab Menu mỗi thư mục có nút con mắt: mắt gạch chéo là đang ẩn với người học (thẻ mờ đi, admin vẫn thấy và vẫn nghe được). Trạng thái ghi thành `"hidden": true` ở mục thư mục trong `public/lessons/index.json` (qua `--set-folder` với `{"name", "hidden": true|false}`; không đụng tới mật khẩu), nên cần commit và deploy thì website mới đổi. Thư mục ẩn không hiện ở Menu, tab Nghe và Gần đây của người học, và mật khẩu cũng không mở được nó. Đây chỉ là ẩn trong app, **không phải bảo mật**: `index.json`, file bài và audio vẫn công khai.

**Sắp xếp thư mục (admin):** ở `?admin=<khóa>`, tab Menu mỗi thư mục có hai mũi tên nhỏ bên trái (lên, xuống). Thứ tự của mục `folders` trong `public/lessons/index.json` chính là thứ tự thư mục hiện trong app (thư mục không có trong danh sách đó thì xếp sau: các trình độ, rồi theo thứ tự xuất hiện). Bấm mũi tên là đổi chỗ với thư mục kế bên (`--set-folder` với `{"name", "swap_with"}`, không đụng tới mật khẩu và trạng thái ẩn). Admin thấy đúng thứ tự chung, không bị sao lên đầu; người học vẫn có thư mục yêu thích lên đầu. Thư mục mới tạo nằm cuối. Cần commit và deploy để website đổi.

**Phát khi tắt màn hình:** âm thanh dùng một phần tử audio nên tiếp tục khi khóa máy (có điều khiển trên màn khóa: phát, dừng, tua 5 giây, bài trước, bài sau, kèm trạng thái phát hoặc dừng). Khi trang bị ẩn, app không chờ gì cả: bài kế tiếp hoặc lặp lại chạy ngay mà không chờ thẻ chúc mừng, và chế độ shadow không dừng giữa các câu (chỉ câu cuối vẫn được tính lượt nghe). Mở lại màn hình thì mọi thứ trở lại bình thường.

**Hàng nút của tab Nghe và Gần đây:** chọn nhiều bài | kính lúp | thanh tìm (khi mở). Tab Gần đây cũng chọn nhiều bài để nghe liền, chọn tất cả và nghe danh sách như tab Nghe; hai tab có phần chọn và phần tìm riêng, không ảnh hưởng nhau.

**Báo bản mới:** vì `sw.js` hầu như không đổi giữa các lần deploy, app tự so sánh phiên bản: khi quay lại phía trước, khi có mạng lại và mỗi 30 phút nó tải `index.html` và so file `assets/index-<mã>.js` với bản đang chạy; khác nhau thì hiện thanh "Có bản mới – Tải lại". Trên iPhone, mở lại app từ màn hình chính (hoặc tab Safari) là đủ để thấy thanh này sau vài giây.

### Nhạc nền (chế độ xem phim)

Thêm file mp3 không lời (đã hạ âm lượng sẵn) vào `public/music/` rồi khai báo trong `public/music/index.json`: `[{"id":"calm","title":"Calm","file":"calm.mp3","credit":"Nguồn, giấy phép"}]`. Danh sách rỗng thì nút nhạc không hiện.

Để thêm hàng loạt: bỏ mp3 vào `inbox/music/` rồi chạy `python process_music.py` (cần ffmpeg). Script cắt gọn, hạ âm lượng, đổi tên và ghi lại `public/music/index.json` (ghi đè).
