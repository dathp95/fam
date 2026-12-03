# FAM — Yêu cầu công việc cho Claude Code

Dự án: Vite + React + TypeScript (xem `CLAUDE.md` và `README.md`). Đọc toàn bộ file này trước, rồi làm **từng Task theo thứ tự A → B → C → E**. Mỗi Task là một lần làm việc riêng và một commit riêng. **Task E thay thế thiết kế chuỗi tranh (series) của Task C.**

## Quy tắc chung
- Giữ nguyên hành vi và giao diện hiện có, trừ phần được nêu trong Task.
- Giao diện tiếng Việt, mã nguồn và tên biến tiếng Anh. Có chế độ sáng/tối (dùng token màu trong `src/index.css`), dùng được trên điện thoại.
- Logic thuần để trong `src/lib/` và có test Vitest (import tường minh `describe, it, expect` từ 'vitest').
- **Không bịa nội dung**: không tự tạo file audio, không tự bịa tên tác phẩm, tác giả, URL, mã đối tượng (objectId) hay số câu. Phần nào cần nội dung thật do người dùng cung cấp thì dùng dữ liệu giả cho test và để trống/`[]` trong file dữ liệu thật.
- Cuối mỗi Task: chạy `npm run build`, `npm run lint`, `npm test`; báo kết quả, danh sách file đã đổi và gợi ý commit message (không tự commit/push).
- Không thêm thư viện mới nếu không thật cần; nếu thêm thì nói rõ lý do.

## Quyết định đã chốt
1. Ngưỡng để một lần hoàn thành bài được tính là "qua bài": điểm trung bình **>= 60** (hằng số `PASS_SCORE = 60`).
2. Nguồn audio A1: VOA "Let's Learn English – Level 1" (public domain). Ghi nguồn trong app. ELLLO chưa gắn sẵn (chưa rõ điều khoản dùng lại), chỉ dùng qua chế độ tải file của người dùng.
3. **Bộ sưu tập tranh ngẫu nhiên (Task E)**: mỗi tranh là một tác phẩm public domain của Met (Open Access), lưới cố định 3×2 (6 mảnh), thứ tự mở ngẫu nhiên. **Mỗi lần qua bài (kể cả luyện lại) mở thêm `TILES_PER_PASS` mảnh: hiện là 1 (cần 6 bài); đặt 6 để thử nghiệm (một bài mở cả bức tranh).** Mở đủ 6 mảnh thì hiện mô tả tiếng Việt, nguồn ảnh và bài thưởng; lần qua bài tiếp theo bắt đầu một tranh mới. Quyết định này thay thế các quyết định cũ về chuỗi tranh "thiên nhiên" 10 bài (lưới 5×2, mở theo `lessonIds`).

---

## Task A — Sửa tách câu với chữ viết tắt
File: `src/lib/segment.ts` (`splitSentences`), test trong `src/lib/segment.test.ts`.

Lỗi hiện tại: "I live in Washington, D.C. and I like it." bị tách thành "…Washington, D." và "C." và "and I like it.".

Yêu cầu:
- Không tách câu sau các chữ viết tắt chắc chắn không kết thúc câu: Mr., Mrs., Ms., Dr., St., Jr., Sr., vs., etc. (chỉ khi theo sau là chữ thường), e.g., i.e.
- Với viết tắt nhiều chữ cái như U.S., U.K., D.C., a.m., p.m.: dấu chấm bên trong luôn là dấu chấm của từ. Dấu chấm cuối chỉ kết thúc câu khi sau đó là khoảng trắng + chữ in hoa hoặc hết văn bản.
- Số thập phân, giá tiền, giờ (5.5, $3.50, 9.30) không bị tách.
- Chữ viết tắt trong `[...]`, ngoặc kép, hoặc sau dấu `?`/`!` vẫn hoạt động đúng.
- Triển khai gợi ý: thay các dấu chấm "được bảo vệ" bằng ký tự giữ chỗ trước khi tách, rồi khôi phục. Giữ nguyên quy tắc tách hiện có (câu > 16 từ tách tại `, ; :` thành đoạn >= 6 từ).

Test tối thiểu:
- "I live in Washington, D.C. and I like it very much." → 1 câu.
- "I live in Washington, D.C. Anna lives there too." → 2 câu.
- "Mr. Smith and Dr. Lee arrive at 9 a.m. today." → 1 câu.
- "It is 5 p.m. We go home." → 2 câu.
- "The ticket costs 5.5 dollars." → 1 câu.
- Các test cũ vẫn qua.

---

## Task B — Bài có sẵn (static), nguồn bài, xuất JSON

### B1. Kiểu dữ liệu (`src/lib/types.ts`)
```ts
export type Level = 'A1' | 'A2'
export interface SourceInfo { name: string; url: string; license: string }

export interface StaticLesson extends LessonBase {
  kind: 'static'
  /** Đường dẫn tương đối tới file audio, ví dụ "lessons/voa/l01.mp3" (tính từ BASE_URL). */
  audioUrl: string
  duration: number
  sentences: TimedSentence[]
  level: Level
  topic: string
  source: SourceInfo
  /** Thứ tự trong cùng trình độ và chủ đề (bắt đầu từ 1). Từ Task K không còn `seriesId`. */
  order?: number
}
// Lesson = SampleLesson | MediaLesson | StaticLesson
```
`order` của bài học chỉ dùng để sắp xếp bài trong cùng trình độ và chủ đề trên Home (`seriesId` đã bỏ ở Task K); chúng không liên quan đến tranh (xem Task E).

### B2. Danh mục bài (`public/lessons/index.json`)
```json
{ "version": 1, "lessons": [], "pictures": [] }
```
- `lessons`: mảng `StaticLesson` (đã có `kind: "static"`).
- `pictures`: bộ sưu tập tranh của Task E. (Khóa `series` của Task C đã bỏ; nếu còn trong file cũ thì bị bỏ qua, không báo lỗi.)
- Người dùng thêm bài bằng nút xuất JSON; thêm tranh bằng công cụ `npm run ingest:pictures` (Task E).
- `src/lib/catalog.ts`: `loadCatalog(): Promise<Catalog>` đọc `import.meta.env.BASE_URL + 'lessons/index.json'`, kiểm tra kiểu ở runtime (hàm `parseCatalog(raw: unknown)` thuần, có test). Bài hoặc tranh sai định dạng bị bỏ qua và ghi vào danh sách cảnh báo; lỗi mạng/JSON hỏng trả về catalog rỗng kèm thông báo tiếng Việt, không làm app lỗi.

### B3. Phát audio từ URL
- `useSegmentPlayer(source: Blob | string | null)`: nếu là `string` thì dùng thẳng làm `src` (nối `BASE_URL` ở nơi gọi), **không** tạo hay thu hồi object URL. Giữ nguyên logic chờ `loadedmetadata`, dọn dẹp, `stop()`.
- `Practice` nhận nguồn phát thay cho `media: Blob | null`. Với `kind: 'tts'` vẫn dùng speechSynthesis.
- `App.loadMedia`: `static` trả về URL; `media` đọc Blob từ IndexedDB như cũ.
- Video hay audio quyết định bằng đuôi file (`.mp4/.webm` = video, còn lại audio) khi nguồn là chuỗi.

### B4. Chọn nguồn bài (`src/lib/sources.ts`)
```ts
export interface LessonSourceOption {
  id: 'catalog' | 'upload' | 'auto' | 'link'
  label: string
  description: string
  available: boolean   // false = hiện mờ, ghi "Sắp có"
}
export const LESSON_SOURCES: LessonSourceOption[] = [...]
```
- `catalog` (Bài có sẵn, nguồn VOA) và `upload` (Tải file của bạn) có `available: true`; `auto` (nhận dạng tự động bằng Whisper) và `link` (dán đường dẫn) có `available: false`.
- Home hiện nhóm "Chọn nguồn bài" gồm các thẻ này. Thêm nguồn mới sau này chỉ cần thêm một phần tử vào mảng và một nhánh xử lý.

### B5. Home
- (Đã thay bằng Task K: nhóm theo trình độ/chủ đề, không còn dòng nguồn.) Nhóm "Bài có sẵn" nằm trên cùng (dưới "Chọn nguồn bài" nếu đang hiện): một danh sách phẳng, không có tiêu đề nhóm, sắp theo `seriesId` rồi `order`; mỗi bài có nhãn `level`, chủ đề, số câu và dòng nguồn ("Nguồn: Voice of America · public domain") lấy từ `source`. Bài đã qua (có điểm trong `lessonsDone`) có nền xanh nhẹ (`--ok-bg`) và nhãn "Đã qua · điểm".
- Nhóm "Bài của bạn": bài `media` như hiện nay (Chỉnh sửa/Xóa).
- Không còn bài mẫu TTS trên Home (đã bỏ).
- Khi catalog rỗng hoặc lỗi: dòng thông báo trung tính, không chặn các phần khác.

### B6. Xuất JSON từ màn hình Review (`Review.tsx`)
- (Đã thay bằng khối "Phân loại" ở Task K.) Thêm khối thu gọn "Thông tin xuất bản (tùy chọn)": `level` (A1/A2), `topic`, `source.name`, `source.url`, `source.license`, `seriesId`, `order`, `audioUrl`.
- Nút "Xuất bài (JSON)": tạo `StaticLesson` từ trạng thái hiện tại (id lấy từ `audioUrl` hoặc ô nhập, `kind: 'static'`, `sentences` đang chỉnh) và tải về bằng Blob + thẻ `<a download>`. Không đưa file audio vào JSON.
- Hàm dựng JSON là hàm thuần trong `src/lib/export.ts` (`buildStaticLesson(...)`), có test, kiểm tra đủ trường bắt buộc và trả lỗi tiếng Việt nếu thiếu.
- Quy trình nội dung: nạp audio → căn câu → xuất JSON → người dùng đặt audio vào `public/lessons/...` và dán phần tử vào `lessons` của `index.json`.

### B7. Test
- `parseCatalog` (hợp lệ, thiếu trường, sai kiểu, bài trùng id).
- `buildStaticLesson`.
- Logic nhóm/sắp xếp bài trên Home (tách thành hàm thuần).

---

## Task C — Chuỗi tranh mở dần (ĐÃ BỊ THAY THẾ bởi Task E)

Thiết kế cũ: mỗi chuỗi (`series`) gắn với một danh sách `lessonIds`, lưới `cols × rows` bằng số bài, `revealOrder` cố định trong JSON, mở mảnh khi qua đúng các bài của chuỗi. **Không còn dùng.** Đã gỡ khỏi code: kiểu `Series`, `src/lib/series.ts`, khóa `series` trong `index.json`, `lessonIds`, `revealOrder`, `grid` theo từng tranh.

Những gì được giữ lại trong Task E: `PASS_SCORE = 60`, lưới ô che phủ lên ảnh, hiệu ứng mờ dần ~600 ms và `prefers-reduced-motion`, bài thưởng đọc chính tả các câu giới thiệu bằng TTS, và bức tranh Hokusai (nay là `met-39799`). Chi tiết thiết kế cũ nằm trong lịch sử git.

---

## Task E — Bộ sưu tập tranh ngẫu nhiên

### E1. Dữ liệu (`public/pictures/index.json` → `pictures`; từ Task I, trước đó nằm trong `public/lessons/index.json`)
```ts
export interface PictureCredit { text: string; url: string }   // text tiếng Việt, hiển thị nguyên văn
export interface Picture {
  id: string                  // "met-<objectId>"
  title: string
  byline?: string             // "tác giả · năm" (vd. "Pieter Bruegel the Elder · 1565"), hiện mờ dưới tên tranh; tùy chọn
  image: { src: string; width: number; height: number; alt: string; credit: PictureCredit }
  description: string[]       // tiếng Việt, 3–5 câu, hiện cho người dùng khi tranh hoàn chỉnh; KHÔNG nêu kích thước tác phẩm
  commentary: PictureCommentary // bắt buộc; hiện sau description khi tranh hoàn chỉnh
  intro: string[]             // tiếng Anh A1, 3–5 câu, <= 10 từ/câu, thì hiện tại đơn; dùng cho bài thưởng
}
export interface PictureCommentary {
  story: string               // chuyện gì đang diễn ra trong cảnh
  view: string                // họa sĩ thể hiện thế nào / nên chú ý gì
  takeaway: string            // một câu rút ra; lưu KHÔNG kèm nhãn "Rút ra" (giao diện tự thêm nhãn)
}
export interface PictureProgress { id: string; opened: number; order: number[] }
```
- `image.src` là đường dẫn tương đối `pictures/met-<objectId>.webp` (file nằm trong `public/pictures/`), `alt` tiếng Việt.
- **Lưới là hằng số**, không lưu theo từng tranh: `PICTURE_COLS = 3`, `PICTURE_ROWS = 2`, `PICTURE_TILES = 6` (trong `src/lib/pictures.ts`). Không có `lessonIds`, `revealOrder`, `grid`, `level` trong tranh.
- `parseCatalog` kiểm tra cấu trúc (id, title, image đủ trường, `description` và `intro` là danh sách chuỗi không rỗng, id không trùng) và kiểm tra **nghiêm ngặt** `commentary`: phải là đối tượng có `story`, `view`, `takeaway` đều là chuỗi không rỗng (lỗi tiếng Việt nêu đúng trường, vd. "commentary.story phải là chuỗi không rỗng."); `byline` nếu có thì phải không rỗng. Tranh sai bị bỏ qua kèm cảnh báo, không làm hỏng bài học.
- Quy tắc nội dung (hàm thuần `contentIssues` trong `src/lib/pictures.ts`, dùng ở công cụ ingest và test dữ liệu thật, **không** dùng ở parser để một câu dài không làm ẩn cả bức tranh): `description` và `intro` mỗi loại 3–5 câu; mỗi câu `intro` tối đa 10 từ; **không câu `description` nào chứa "Kích thước"** (kích thước tác phẩm không thuộc phần mô tả); `commentary` đủ `story`, `view`, `takeaway`. Nên tránh chữ có dấu trong `intro` (vd. "Cézanne"), vì trình chấm tiếng Anh chỉ giữ ký tự `a-z`, người học gõ "Cezanne" sẽ bị chấm sai.
- Không dùng và không migrate dữ liệu cũ: khóa `series` bị bỏ qua.
- Bức tranh có sẵn: `met-39799` (Hokusai, *Under the Wave off Kanagawa*), giữ nguyên ảnh, credit và `intro`; `description` gồm 4 câu tiếng Việt đã duyệt.

### E2. Tiến độ (`src/lib/progress.ts`)
```ts
interface Progress {
  xp; streak; last; sentences
  lessonsDone: Record<string, { best: number; at: number }>   // chỉ để hiện "Đã qua · 90"
  picture: PictureProgress | null     // tranh đang mở
  picturesDone: string[]              // tranh đã hoàn thành trong vòng hiện tại (cũ → mới)
}
```
- `loadProgress` kiểm tra các trường mới: `picture` phải có `id` không rỗng, `opened` nguyên 0..6, `order` là hoán vị của 0..5, nếu không thì `null`; `picturesDone` giữ chuỗi không rỗng, bỏ trùng. Dữ liệu cũ (không có trường mới, hoặc có `passes`/trường thừa) vẫn đọc được; trường thừa bị bỏ.
- Mọi hàm ngẫu nhiên nhận tham số `random: Random = Math.random` (`() => number` trong [0, 1)) để test xác định được. `shuffle(n, random)` là Fisher–Yates trong `pictures.ts`.
- `pickNextPicture(pictures, picturesDone, random)`: chọn ngẫu nhiên một tranh **chưa** có trong `picturesDone`. Nếu đã hoàn thành hết thì bắt đầu vòng mới: chọn trong các tranh khác tranh hoàn thành gần nhất (`picturesDone` còn lại đúng tranh đó); chỉ có một tranh thì lặp lại chính nó. Id đã xong nhưng không còn trong catalog bị bỏ qua.
- `ensureActivePicture(p, pictures, random)`: nếu chưa có tranh đang mở (hoặc tranh đó không còn trong catalog) thì chọn tranh mới, `opened = 0`, `order = shuffle(6)`. Tranh đang mở, kể cả đã hoàn chỉnh, được giữ nguyên. Gọi khi catalog tải xong để Home luôn có tranh để hiện.
- `recordPicturePass(p, pictures, avgScore, random, tilesPerPass = TILES_PER_PASS)` → `{ progress, outcome }`. `TILES_PER_PASS` là hằng số trong `src/lib/pictures.ts` (hiện **1 = chế độ thật**, 6 bài mỗi tranh; đặt **6** để thử nghiệm, một bài mở cả tranh; không cần sửa gì khác):
  - `avgScore < PASS_SCORE`: không đổi, `outcome = { kind: 'failed' }`.
  - Ngược lại: nếu chưa có tranh, tranh đã hoàn chỉnh hoặc không còn trong catalog thì bắt đầu tranh mới trước (`started = true` khi trước đó đã có tranh); sau đó `opened + 1` (kể cả luyện lại bài cũ). Khi `opened` chạm 6 thì tranh hoàn chỉnh và thêm vào `picturesDone` (không trùng). `outcome = { kind: 'opened', picture, revealed, fresh: order[opened-1], count, complete, started }`.
  - Mỗi lần qua bài mở `tilesPerPass` mảnh kế tiếp (tối thiểu 1, không vượt quá 6); `fresh` là danh sách các ô vừa mở. Màn Kết quả ghi "Bạn vừa mở k mảnh (n/6)" khi mở nhiều ô cùng lúc, "Bạn vừa mở mảnh thứ n/6" khi mở một ô.
  - Không có tranh nào trong catalog: `outcome = null`.
- `advancePicture(p, pictures, random)`: gọi khi bắt đầu luyện một bài (trừ bài thưởng, cả khi bấm "Luyện lại" ở màn Kết quả). Nếu tranh hiện tại đã hoàn chỉnh thì chọn ngay một tranh mới còn che (`opened = 0`), để màn luyện tập luôn hiện tranh còn trắng chứ không hiện lại tranh vừa xong. Tranh hoàn chỉnh chỉ hiện trên Home (mô tả, bài thưởng) cho đến lúc đó. Trạng thái khác thì giữ nguyên.
- Mọi bài hoàn thành đều tính (bài có sẵn, bài của người dùng, bài mẫu) **trừ bài thưởng** (`bonus:<pictureId>`), vì bài thưởng chỉ dành cho tranh đã hoàn chỉnh. Việc ghi điểm cao nhất của bài vào `lessonsDone` do `recordLessonDone` đảm nhiệm, tách khỏi việc mở mảnh.

### E3. Giao diện
- **Home**: mục "Bức tranh của bạn" hiện tranh đang mở (`PictureCard`): ảnh nằm dưới, 6 ô che phủ lên theo `opened`/`order` (ô đã mở trong suốt), chú thích "Đã mở x/6 mảnh". Khi chưa hoàn chỉnh, tiêu đề là "Bức tranh bí ẩn" kèm dòng hướng dẫn mở mảnh. Ảnh đặt `role="img"` với `aria-label` từ `alt`; ô che có `aria-hidden`.
- **Khi hoàn chỉnh** (Home và Album; không hiện khi còn đang mở dở), theo thứ tự: tiêu đề tác phẩm, dòng `byline` ("tác giả · năm", mờ), ảnh đầy đủ, `description` (tiếng Việt), rồi `commentary`: hai đoạn `story` và `view`, và `takeaway` trong khối nổi bật (nhãn nhỏ mờ "Rút ra" phía trên, thanh trái 3px màu `--accent`, chữ thường); sau cùng là dòng "Nguồn ảnh: <credit.text>" cùng link tới bảo tàng (chỉ khi là http/https) và nút "Bài thưởng: chép chính tả về bức tranh". Chữ dùng dòng cao ~1.6, cột chữ tối đa 62 ký tự. Lần qua bài tiếp theo bắt đầu tranh mới. Màn Kết quả khi vừa mở hết tranh không hiện phần chữ này (hướng người dùng về trang chính).
- **Result** khi qua bài: "Bạn vừa mở mảnh thứ k/6" và ảnh với ô vừa mở được làm nổi (viền nhấn và hiệu ứng mờ dần ~600 ms; tắt hiệu ứng khi `prefers-reduced-motion`, viền vẫn giữ). Nếu vừa bắt đầu tranh mới: "Một bức tranh mới bắt đầu!". Khi vừa hoàn chỉnh: nhắc về trang chính để xem giới thiệu và làm bài thưởng. Điểm < `PASS_SCORE`: "Cần điểm trung bình từ 60 để mở mảnh tranh" và nút "Luyện lại".
- **Bài thưởng**: bài `tts` dựng từ `picture.intro` (hàm thuần `buildBonusLesson` trong `pictures.ts`; id `bonus:<pictureId>`, `langId: 'en'`), chép chính tả các câu tiếng Anh. Hoàn thành thì ghi điểm vào `lessonsDone` với khóa `bonus:<pictureId>`, nhận XP như thường, không mở mảnh.
- Toàn bộ chữ trên giao diện là tiếng Việt, trừ `intro`.

### E3b. Album
- `Progress.album: string[]` là danh sách mọi tranh đã hoàn thành (cũ → mới), **không bao giờ bị đặt lại** (khác `picturesDone`, bị đặt lại mỗi vòng). Một tranh được thêm vào khi mở đủ 6 mảnh, không trùng. `loadProgress` với dữ liệu cũ chưa có `album` (hoặc `album` hỏng) thì suy ra từ `picturesDone` cộng tranh hiện tại nếu đã hoàn chỉnh.
- Hàm thuần `albumPictures(progress, pictures)` trả về các tranh trong album còn tồn tại trong catalog, theo thứ tự đã sưu tập.
- **Home**: mục "Album" (hiện khi catalog có tranh) với dòng "Đã sưu tập n/N tranh" và tối đa 3 ảnh thu nhỏ; bấm vào để mở màn Album.
- **Màn Album** (`Album.tsx`): lưới 2 cột các tranh đã sưu tập (ảnh đầy đủ, không che, kèm tên); chưa có tranh thì hiện câu hướng dẫn. Bấm một tranh để xem chi tiết (dùng `PictureCard` với `inAlbum`): tên, ảnh đầy đủ, mô tả tiếng Việt, nguồn ảnh và nút "Bài thưởng". Bài thưởng bắt đầu từ album hiện đúng tranh đó (đã mở đủ 6 mảnh), không đổi tranh đang mở và không mở mảnh.
- **Chuyển giữa các tranh trong màn chi tiết**: nút ‹ › (44px) kèm số thứ tự "2 / 3", phím ← →, và vuốt ngang trên điện thoại. Không quay vòng: nút bị vô hiệu ở tranh đầu/cuối. Hàm thuần `stepIndex` và `swipeDirection` trong `src/lib/album.ts` (vuốt tối thiểu 60px và phải ngang rõ rệt hơn dọc, để cuộn trang không đổi tranh). Màn chi tiết đặt `touch-action: pan-y` để vuốt ngang không kích hoạt cử chỉ "vuốt để quay lại" của trình duyệt.
- Khi bắt đầu một bài, tranh hoàn chỉnh trên Home được thay bằng tranh mới (`advancePicture`), nhưng tranh cũ vẫn nằm trong album.

### E4. Công cụ nạp tranh (`npm run ingest:pictures`)
Mã: `scripts/ingest-pictures.ts` (chạy bằng `node`, không thêm thư viện); phần thuần nằm ở `src/lib/ingest.ts` và có test. Thư mục `inbox/` đã được gitignore.

Bước 1, chuyển ảnh (`npm run ingest:pictures`):
- Đầu vào: `inbox/images/<objectId>.(jpg|jpeg|png)`, trong đó `<objectId>` là số ở cuối link Met.
- Với mỗi file, gọi `https://collectionapi.metmuseum.org/public/collection/v1/objects/<objectId>` (không cần API key). **Nếu `isPublicDomain` không phải đúng `true` thì bỏ qua và báo bằng tiếng Việt; không bao giờ dùng ảnh đó** (kiểm tra xong mới chuyển ảnh).
- Thu nhỏ về rộng 1600 px, định dạng webp bằng ffmpeg vào `public/pictures/met-<objectId>.webp`; đọc `width`/`height` bằng ffprobe. ffmpeg/ffprobe lấy từ biến `FFMPEG_PATH`/`FFPROBE_PATH`, rồi PATH, rồi thư mục cài WinGet (`Gyan.FFmpeg`).
- Ghi `inbox/images/<objectId>.draft.json` chỉ gồm các trường API: `title`, `artistDisplayName`, `objectDate`, `medium`, `dimensions`, `department`, `culture`, `period`, `creditLine`, `objectURL`.

Bước 2, viết nội dung (làm trong cuộc trò chuyện với Claude, không tự động):
- Claude đọc từng draft và viết `inbox/images/<objectId>.content.json` gồm `description` (tiếng Việt, 3–5 câu, không nêu kích thước), `commentary` (bắt buộc), `intro` (tiếng Anh A1, 3–5 câu, <= 10 từ, thì hiện tại đơn) và `alt` (tiếng Việt). Định dạng:
  ```json
  {
    "alt": "Bức tranh sơn dầu trên vải tên …",
    "description": ["Câu 1.", "Câu 2.", "Câu 3."],
    "commentary": {
      "story": "Chuyện gì đang diễn ra trong cảnh.",
      "view": "Họa sĩ thể hiện thế nào, nên chú ý gì.",
      "takeaway": "Một câu rút ra (không ghi nhãn \"Rút ra\")."
    },
    "intro": ["This picture is called …", "The artist is …", "It is from …"]
  }
  ```
  `byline` ("tác giả · năm") không cần viết tay: công cụ tự tạo từ `artistDisplayName` và `objectDate` của draft. `commentary` mô tả điều nhìn thấy trong tranh và ý nghĩa của nó; không thêm sự kiện lịch sử hay tiểu sử ngoài draft. Thiếu hoặc rỗng `commentary` thì bước ghép từ chối và không ghi `index.json`.
- **Chỉ dùng dữ kiện có trong draft; không bịa, không thêm kiến thức nền.** `alt` chỉ mô tả cảnh khi rõ từ tên tác phẩm/chất liệu; nếu không rõ thì bỏ trống để dùng `alt` trung tính "Tác phẩm <title>".

Bước 3, ghép (`npm run ingest:pictures -- --merge`):
- Với mỗi draft có file nội dung: dựng `Picture` (id `met-<objectId>`, `src` `pictures/met-<objectId>.webp`, kích thước đo bằng ffprobe, `credit.url = objectURL`), kiểm tra bằng `parsePicturesFile` và `contentIssues`, rồi ghép vào mảng `pictures` của `public/pictures/index.json` (cùng id thì thay thế).
- Credit tiếng Việt: `<artistDisplayName>, "<title>", <objectDate>. The Metropolitan Museum of Art, <creditLine>. Ảnh thuộc phạm vi công cộng (Met Open Access).` (bỏ phần tác giả khi rỗng; hàm thuần `buildCreditText`).
- **Chỉ ghi `index.json` khi toàn bộ danh mục hợp lệ**; nếu có lỗi thì in lỗi và giữ nguyên file. Ghi qua file tạm rồi đổi tên. File được ghi lại với thụt lề 2 dấu cách.

### E5. Test
- `pictures.ts`: `shuffle` (hoán vị, xác định theo nguồn ngẫu nhiên), `isPermutation`, `revealedTiles`, bài thưởng, `contentIssues` (3–5 câu, 10 từ).
- `progress.ts`: `loadProgress` với dữ liệu cũ/hợp lệ/sai; `recordLessonDone`; `pickNextPicture` (chưa xong, vòng mới tránh tranh vừa xong, một tranh duy nhất, id không còn trong catalog); `ensureActivePicture`; `recordPicturePass` (dưới/đúng ngưỡng 60, mở từng mảnh theo `order`, hoàn chỉnh ở mảnh 6, tranh mới sau khi hoàn chỉnh, không trùng trong `picturesDone`, không sửa đầu vào).
- `catalog.ts`: tranh hợp lệ/thiếu trường/sai kiểu/trùng id, khóa `series` cũ bị bỏ qua.
- `ingest.ts`: tên file, `isPublicDomain` (chỉ `true`), `pickDraftFields` (chỉ 10 trường), `buildCreditText` (có/không tác giả), `parseContent`, `buildPicture`, `mergePicture`, `mergeIntoCatalog` (không ghi khi sai).
- Dữ liệu thật (`shippedCatalog.test.ts`): cả hai file `index.json` không có cảnh báo, mọi tranh có file ảnh trong `public/pictures/`, đúng quy tắc nội dung, credit là credit Met bằng tiếng Việt.

---

## Việc người dùng tự làm (Claude Code không làm thay)
1. **Chọn tranh** ở https://www.metmuseum.org: bật lọc Open Access, tải ảnh về, đổi tên thành `<objectId>.jpg` (số cuối link trang tác phẩm) và đặt vào `inbox/images/`. Chạy `npm run ingest:pictures`; nhờ Claude viết file nội dung từ các file `.draft.json`; đọc lại cho đúng rồi chạy `npm run ingest:pictures -- --merge`.
2. **Nạp bài VOA bằng Python** (xem mục "Nạp bài bằng Python" trong README): cắt audio nếu cần (`ffmpeg -ss <bắt đầu> -to <kết thúc> -i bai.mp4 -vn l01.mp3`), đặt `<id>.mp3` và `<id>.txt` (transcript, có thể kèm phần đầu title/url/topic/level/order) vào `inbox/lessons/`, chạy `python process_lesson.py --id <id> --dry-run` để xem bảng câu rồi chạy không có `--dry-run`. Đối chiếu transcript với trang VOA, nghe thử từng câu và sửa mốc thời gian trong `public/lessons/index.json` nếu lệch. (Cách cũ vẫn dùng được: nạp ở màn hình "Tải file" → "Xem lại các câu" → "Xuất bài (JSON)" rồi dán vào mảng `lessons` của `public/lessons/index.json`; hiện mục "Tải file" ẩn trừ khi mở bằng `?admin=<khóa>`.)
3. Chỉ lấy chữ và audio VOA, không lấy ảnh của họ. Giữ dòng ghi nguồn "Voice of America · public domain".

---

## Task H — Nạp bài bằng Python (`process_lesson.py`)

Script độc lập ở thư mục gốc, Python 3.10+ chỉ dùng thư viện chuẩn, gọi ffmpeg/ffprobe qua `subprocess`; không đụng vào mã TypeScript của app.

- **Đầu vào**: `inbox/lessons/<id>.(mp3|m4a|wav)` + `<id>.txt` cùng tên; `<id>` (chỉ `a-z`, `0-9`, `-`) là mã bài. Phần đầu tùy chọn `title`, `url`, `topic`, `level` (thuộc `LEVELS` trong `src/lib/types.ts`), `order`, kết thúc bằng dòng `---`. Mặc định: title = id, level A1, topic "Daily English", nguồn "Voice of America" / "public domain", url trang chung kèm CẢNH BÁO.
- **Làm sạch transcript**: nháy cong thành nháy thẳng, bỏ nháy kép, "..." và "…" thành khoảng trắng, bỏ nhãn người nói ở đầu dòng (tối đa 2 từ), nối dòng bằng khoảng trắng; dòng không kết thúc bằng `. ! ?` được thêm dấu chấm (script liệt kê các dòng đó). Dòng kết thúc bằng `, ; :` coi như câu còn tiếp, trừ dòng cuối (đổi thành dấu chấm).
- **Tách câu, im lặng, căn thời điểm**: bản port trung thực của `splitSentences`, `findSilences`, `alignSentences` trong `src/lib/segment.ts` (cùng hằng số; `round2` làm tròn nửa lên như `Math.round`). Audio được chuyển bằng `ffmpeg -ac 1 -b:a 48k -map_metadata -1` vào `public/lessons/voa/<id>.mp3`; độ dài đo bằng ffprobe trên file đã chuyển; quãng im lặng tìm trên bản giải mã mono 16 kHz.
- **Bài tạo ra** đúng lược đồ `parseStaticLesson` (id, kind, title, langId, createdAt, audioUrl, duration, sentences với id `<id>-<n>`, level, topic, source, và `order` nếu có), được kiểm tra trong Python trước khi ghi.
- **Ghi `index.json` an toàn**: giữ nguyên mọi thứ khác (kể cả các khóa lạ), chỉ thêm bài (thay bài cùng id khi `--force`, không thì bỏ qua); luôn sao lưu `index.json.bak`; ghi file tạm cùng thư mục rồi `os.replace`; thụt lề 2 dấu cách, UTF-8, có xuống dòng cuối. File gốc được chuyển sang `inbox/lessons/done/`; script không bao giờ xóa file người dùng.
- **Cờ**: `--id`, `--force`, `--dry-run` (không chuyển audio, không ghi gì; đo từ file gốc), `--keep-inbox`. Mã thoát 1 nếu có bài lỗi. Mọi thông báo bằng tiếng Việt; sau mỗi bài in bảng `n, start, end, text` và cảnh báo (câu > 16 từ, câu < 0,6 giây, câu kết thúc bằng dấu phẩy, im lặng đầu/cuối > 2 giây, không tìm thấy quãng im lặng nào).
- **Test**: `tests/test_process_lesson.py` (`npm run test:py`), đối chiếu với code TypeScript qua `tests/segment_vectors.json` (sinh bằng `node tests/gen_segment_vectors.mjs`); phần chạy thật với ffmpeg tự bỏ qua nếu máy không có ffmpeg.

## Task I — Tách danh mục tranh khỏi danh mục bài

Chỉ tổ chức lại dữ liệu và bộ nạp; không đổi giao diện, lối chơi hay nội dung.

- **Hai file danh mục**: `public/lessons/index.json` = `{ "version": 1, "lessons": [...] }` (bài có sẵn; `process_lesson.py` và "Xuất bài (JSON)" ghi/dán vào đây, mảng `lessons`) và `public/pictures/index.json` = `{ "version": 1, "pictures": [...] }` (tranh; `npm run ingest:pictures -- --merge` ghi vào đây, tự tạo file nếu chưa có). `image.src` vẫn tính từ `public/` (`pictures/met-<id>.webp`).
- **Bộ nạp** (`src/lib/catalog.ts`): `parseLessonsFile` và `parsePicturesFile` (cùng cách kiểm tra như trước: version, từng mục, id trùng bị bỏ và có cảnh báo tiếng Việt). Khóa cũ `pictures` hay `series` trong file bài bị bỏ qua. `parseCatalog` đã bỏ. Hằng số `LESSONS_INDEX`, `PICTURES_INDEX`.
- **`loadCatalog()`** tải song song hai file (`Promise.allSettled`), không bao giờ ném lỗi; một file hỏng không làm mất file kia. Lỗi file bài: `lessons = []` và `error` như cũ; lỗi file tranh: `pictures = []` và cảnh báo "Không tải được danh sách tranh.".
- **Test**: `shippedCatalog.test.ts` đọc cả hai file thật (không cảnh báo, ảnh tồn tại, quy tắc nội dung và credit); `catalog.test.ts` có test `loadCatalog` khi một file lỗi và khi file bài còn mảng `pictures` cũ; `test_process_lesson.py` có test file bài không có khóa `pictures`.

## Task K — Nhóm bài theo trình độ/chủ đề; form xuất bài tối giản

- **Nhóm bài trên Home**: trình độ (theo thứ tự `LEVELS`) → chủ đề (theo thứ tự xuất hiện đầu tiên trong danh mục) → bài sắp theo `order` (thiếu `order` thì xuống cuối, bằng nhau giữ thứ tự danh mục). Hàm thuần `groupStaticLessons` trong `src/lib/lessonGroups.ts` trả về `LevelGroup { level, topics: { topic, lessons }[] }`. Tiêu đề trình độ chỉ hiện khi có từ hai trình độ; tiêu đề chủ đề luôn hiện (nhỏ, màu mờ).
- **`seriesId` không còn**: đã bỏ khỏi kiểu `StaticLesson`, bộ nạp, xuất bài và form. Khóa `seriesId` cũ trong file JSON bị bỏ qua, không cảnh báo và không được chép vào bài đã nạp. `order` nay là thứ tự trong cùng trình độ và chủ đề.
- **Mỗi dòng bài trên Home**: tên bài, "N câu" (mờ), bên phải "Đã qua · điểm cao nhất" hoặc dấu `›` khi chưa qua, và nút "Luyện tập". Không còn dòng "Nguồn: … · giấy phép" và không còn thẻ level/topic trên từng dòng. Dữ liệu `source` vẫn nằm trong JSON và kiểu dữ liệu, chỉ không hiển thị.
- **Form xuất bài (admin, màn Review)**: khối "Phân loại" luôn hiện, chỉ có "Trình độ" (bắt buộc), "Chủ đề" (gợi ý bằng các nút chủ đề đã có trong danh mục; trước đây dùng `<datalist>` nhưng ô gợi ý gốc của trình duyệt có thể hiện lệch vị trí) và nút "Xuất bài (JSON)". Giá trị tự suy ra (hàm thuần có test trong `src/lib/export.ts`): `id` = tên file audio bỏ đuôi, chữ thường a-z, 0-9 và gạch ngang (không ra được thì báo lỗi bảo đổi tên file); `audioUrl` = `lessons/voa/<id>.mp3`; `order` = giữ `order` của bài cùng `id` trong danh mục, nếu không thì (`order` lớn nhất trong cùng trình độ và chủ đề) + 1, hoặc 1; `source` lấy từ hằng số `DEFAULT_LESSON_SOURCE` trong `src/lib/sources.ts` (Voice of America, https://learningenglish.voanews.com/, public domain). Bài mở lại từ "Bài của bạn" không còn nhớ tên file gốc nên lấy `id` từ tên bài.
- Sau khi xuất, app báo tên file JSON, nơi đặt audio (`public/<audioUrl>`) và dán JSON vào mảng `lessons` của `public/lessons/index.json`.

## Task M — Lịch sử các lần luyện (ô vuông màu trên dòng bài)

- **Dữ liệu** (`src/lib/progress.ts`): `Progress.history: Record<lessonId, number[]>` lưu điểm trung bình của mỗi lần hoàn thành bài (đạt hay không, kể cả luyện lại), cũ nhất trước, giữ tối đa `HISTORY_LIMIT` = 30 lần gần nhất. Hàm thuần `recordAttempt`; `finishLesson` gọi nó trước `recordLessonDone`. `lessonsDone` (điểm cao nhất) giữ nguyên. `loadProgress` tương thích ngược: thiếu `history` thì rỗng (không bịa lần luyện cho bài đã làm trước đó), mục sai (không phải mảng, điểm ngoài 0–100 hoặc không phải số) bị bỏ, không bao giờ ném lỗi.
- **Hiển thị** (`Home.tsx`): dưới dòng "N câu" của mỗi bài, một hàng ô vuông 10×10 px (bo 3 px, cách 3 px), cũ bên trái, mới bên phải; tối đa 10 ô gần nhất, nếu nhiều hơn thì có "+N" mờ phía trước (N = số lần − 10). Màu theo điểm lần đó: dưới `PASS_SCORE` (60) = `var(--bad)` mờ, 60–89 = `var(--accent)`, từ 90 = `var(--ok)`. Mỗi ô có `title` và `aria-label` ("Lần 3: 84 điểm"), cả hàng có `aria-label` "N lần luyện". Bài chưa có lịch sử thì không hiện gì.

## Task P — Hosting tĩnh, giới thiệu, ủng hộ, ghi chú nơi lưu tiến độ

- **Hosting**: `vite.config.ts` đặt `base` từ `VITE_BASE` qua `normalizeBase` (`scripts/base.ts`, có test; chỉ nhận `/` hoặc đường dẫn con như `/fam/`, giá trị lạ báo lỗi tiếng Việt). `npm run build:pages` (`scripts/build-pages.ts`, không thêm thư viện, chạy được trên PowerShell) build với `VITE_BASE` mặc định `/fam/`. `.github/workflows/deploy.yml` triển khai lên GitHub Pages khi push `main` (test → build → đăng `dist`), không đặt `VITE_ADMIN_TOKEN`. Hiện app chưa có cơ chế token nên `?admin=<khóa>` vẫn là tiện ích không phải bảo mật.
- **Màn "Giới thiệu và nguồn"** (`About.tsx`) mở từ liên kết ở chân Home: giới thiệu FAM (FAMILY, "farm", phi lợi nhuận), nguồn VOA và Met Open Access (liên kết mở tab mới, `rel="noreferrer noopener"`), email mời hợp tác (`mailto:`) và nút "Ủng hộ dự án".
- **Màn "Ủng hộ FAM"** (`Donate.tsx`) mở từ chân Home hoặc từ màn giới thiệu (nút quay lại về đúng nơi đã mở): lời kêu gọi tiếng Việt và tiếng Anh, ảnh QR `public/images/support-qr.jpg` (tối đa ~280 px; lỗi tải thì hiện "Mã QR sẽ được cập nhật. / The QR code will be added soon."), chủ tài khoản, ngân hàng, nội dung chuyển khoản, nút sao chép (`navigator.clipboard`, im lặng nếu không dùng được) và email. App không thu tiền hay dữ liệu cá nhân; số tài khoản hiển thị công khai theo `ACCOUNT_NUMBER` trong `siteInfo.ts`.
- **Ghi chú nơi lưu tiến độ** (đã bỏ nút trên Home ở Task R, nay là dòng trong thẻ "Sao lưu tiến độ" ở màn Giới thiệu).
- **Chỉnh nội dung**: tất cả văn bản công khai và hằng số (`SITE_NAME`, `OWNER_NAME`, `BANK_NAME`, `TRANSFER_NOTE`, `CONTACT_EMAIL`) nằm trong `src/lib/siteInfo.ts`.

## Task Q — PWA offline và sao lưu tiến độ

- **Service worker** (`public/sw.js`, viết tay, không thêm thư viện): scope lấy từ `self.registration.scope`. Lưu sẵn vỏ app khi cài đặt; điều hướng ưu tiên mạng, mất mạng dùng `index.html`; hai danh mục stale-while-revalidate; `assets/` và `pictures/` ưu tiên cache; audio ưu tiên cache và xử lý Range (206). Cache `fam-static-v2`, `fam-media-v2`, `fam-data-v2`, xóa cache `fam-` cũ khi kích hoạt. `skipWaiting`/`clients.claim` chỉ chạy khi trang gửi `{type:'SKIP_WAITING'}`.
- **Đăng ký** (`src/lib/pwa.ts`, gọi ở `src/main.tsx`): chỉ ở production, URL `${BASE_URL}sw.js`. `UpdateBanner` hiện "Có bản mới / Tải lại" và chỉ tải lại khi người học bấm. `requestPersistence()` đã được `App` gọi lúc khởi động. Manifest thêm `id` và `scope` (vẫn dùng đường dẫn tương đối).
- **Sao lưu**: `src/lib/backup.ts` (`exportProgress`, `parseBackup`, giới hạn 1 MB, từ chối app/kind/version sai) dùng `parseProgress` tách từ `loadProgress` (bỏ khóa `__proto__`); `src/lib/backupFile.ts` lo chia sẻ/tải xuống và đọc file; thẻ "Sao lưu tiến độ" và dòng hướng dẫn cài đặt (Android/iPhone) nằm ở `About.tsx`, chữ ở `siteInfo.ts` (`BACKUP`, `INSTALL_HINT`).
- **Test**: `backup.test.ts` (đi vòng, file sai, dữ liệu rác, `__proto__`) và `sw.test.ts` (nạp `public/sw.js` bằng `?raw`, kiểm `parseRange`/`sliceResponse`). Thử tay: xem mục "PWA và chạy offline" trong README.

## Task R — Đơn giản hóa phần đầu Home

- Bỏ công tắc "Sáng | Tối | Theo hệ thống" và nút "Tiến độ được lưu ở đâu?". Chỉ còn hàng XP/chuỗi ngày và một nút tròn 🌕 (`theme-toggle`) đổi giao diện: đang tối thì sang sáng, đang sáng thì sang tối. Khi chưa chọn, giao diện theo hệ thống; chạm lần đầu thì lưu lựa chọn rõ ràng (`fam.theme`). Logic thuần: `resolveTheme`, `toggledMode` trong `src/lib/theme.ts` (có test).

## Task S — Home có ba tab: Đang học | Bài tập | Albums

- Dưới header là một dòng tab (`role="tablist"`, tab đang chọn có đường kẻ chân bằng màu chính; ← / → đổi tab). Tab nhớ trong phiên (state ở `App`), mặc định "Đang học".
- **Đang học**: bài để học tiếp (bài đầu tiên chưa qua theo thứ tự danh sách, hết bài chưa qua thì bài cuối; hàm thuần `currentLesson` trong `src/lib/homeTabs.ts`) và bức tranh bí ẩn hiện tại.
- **Bài tập**: chỉ danh sách bài (có tiêu đề trình độ nếu từ hai trình độ trở lên; không còn tên chủ đề). Với admin/người đã có bài tải lên vẫn thấy "Chọn nguồn bài" và "Bài của bạn" ở tab này.
- **Albums**: tranh đã sưu tập (lưới, bấm vào xem chi tiết với ‹ ›). Màn hình `album` riêng và thẻ "Album" trên Home đã bỏ.
- Đã bỏ các tiêu đề "Bài có sẵn", "Bức tranh của bạn", "Album" và tên chủ đề.

## Task T — Dọn thư mục public/

- Xóa `public/brand/` (bản sao thừa của `fam-brand/`) và `public/icons.svg` (file mẫu của Vite), đã kiểm tra không nơi nào tham chiếu.
- Icon ứng dụng chuyển vào `public/icons/` bằng `git mv` (favicon.svg, favicon-16/32/48, apple-touch-icon, icon-192/512, icon-maskable-512); `favicon.ico`, `sw.js`, `site.webmanifest` ở lại gốc `public/`. Ảnh QR chuyển sang `public/images/support-qr.jpg` (`QR_IMAGE = 'images/support-qr.jpg'`, vẫn qua `assetUrl`).
- Đã cập nhật `index.html`, `site.webmanifest` (đường dẫn tương đối `icons/...`), danh sách precache trong `sw.js` và tăng `CACHE_VERSION` lên 2 để máy đã cài làm mới cache, cùng README và `fam-brand/`.


## Task U — Chỉ chuyển audio và đưa bài vào danh mục khi chạy dev

- **`process_lesson.py --audio-only`**: chuyển audio trong `inbox/lessons/` (hoặc đúng `--id`) sang `public/lessons/voa/<id>.mp3` (mono, 48 kbps), không cần `.txt`, không đụng `index.json`. Bỏ qua khi file đích đã có (trừ `--force`), hỗ trợ `--dry-run` và `--keep-inbox` (mặc định chuyển file gốc vào `inbox/lessons/done/`), kiểm tra mã bài bằng `check_id`, in độ dài và dung lượng trước/sau; mã thoát khác 0 chỉ khi có lỗi thật.
- **`process_lesson.py --import-json <đường dẫn|->`**: nhận MỘT bài đã xuất từ màn Review, kiểm tra bằng `validate_lesson` (và `audioUrl` phải khớp `lessons/voa/<id>.mp3`), tìm audio gốc `inbox/lessons/<id>.(mp3|m4a|wav)` (hoặc dùng lại file đã chuyển; không có cả hai thì báo "Không tìm thấy file audio. Đặt file gốc vào inbox/lessons/<id>.mp3 …"), chuyển audio, thêm/thay bài vào `index.json` (thay chỉ với `--force`, còn không thì báo "Bài đã có"), chuyển file gốc vào `done/`. Nhật ký ra stderr; dòng cuối của stdout là JSON `{"ok":true,"id","action":"added|replaced","audio"}` hoặc `{"ok":false,"error"[,"exists":true]}`.
- **Cầu nối dev** (`scripts/admin-publish.ts`, plugin Vite `apply: 'serve'`): `POST /__admin/publish-lesson` với `{lesson, force?}`. Chỉ nhận từ socket loopback và Origin cục bộ trùng Host (còn lại 403), Content-Type JSON, tối đa 1 MB; gọi `python` (rồi `py -3` trên Windows, rồi `python3`) bằng `spawn` với danh sách đối số cố định, không qua shell, bài truyền qua stdin; trả lại dòng JSON cuối của script (200 nếu ok, 400/500 nếu lỗi). Phần thuần (kiểm tra loopback/Origin, đọc body, đọc dòng JSON cuối, danh sách lệnh Python) có test trong `scripts/admin-publish.test.ts`.
- **Giao diện**: ở màn Review, cạnh "Xuất bài (JSON)", nút "Đưa vào danh mục" chỉ hiện khi `import.meta.env.DEV` và có `?admin=<khóa>`; kết quả hiện ở các dòng `exportNote`/`exportError`, lỗi "đã có" kèm nút "Thay bài cũ" (gửi lại với `force: true`). Hàm gọi nằm ở `src/lib/adminPublish.ts` (có test với `fetch` giả); đường dẫn được dựng bên trong hàm nên bản build không chứa chuỗi `__admin`.

## Task V — Bỏ chủ đề (topic)

- Bài học không còn trường `topic`: đã bỏ khỏi kiểu `StaticLesson`, `parseStaticLesson`, xuất bài, form Review (không còn ô "Chủ đề" và các nút gợi ý), `process_lesson.py` (không còn tạo hay kiểm tra `topic`; dòng `topic:` trong phần đầu file `.txt` cũ vẫn đọc được nhưng bị bỏ qua; `--import-json` bỏ `topic` cũ trước khi ghi). Khóa `topic` cũ trong file JSON bị bỏ qua, không cảnh báo, không được chép vào bài đã nạp.
- Home và `groupStaticLessons` chỉ nhóm theo trình độ rồi `order` (`LevelGroup { level, lessons }`); `order` tự động nay là số kế tiếp trong cùng trình độ. Dữ liệu `public/lessons/index.json` đã xóa `topic` ("Meeting people") khỏi các bài và được ghi lại đúng định dạng chuẩn của script (nội dung các bài khác không đổi).
- Các mục cũ nhắc đến chủ đề (Task B, C, K...) là lịch sử; mô tả hiện hành nằm ở README và mục này.

## Task W — Chỉnh sửa bài có sẵn (admin)

- Ở `npm run dev` với `?admin=<khóa>`, mỗi bài có sẵn trên Home (tab "Bài tập") có thêm nút "Chỉnh sửa": tải audio của bài (`assetUrl`), mở màn Review với các câu hiện có (`draftFromStaticLesson` trong `src/lib/editStatic.ts`; `fileName` = `<mã>.mp3` nên xuất ra đúng mã bài và giữ `order`; trình độ được chọn sẵn). Sửa xong bấm "Đưa vào danh mục" rồi "Thay bài cũ".
- Người học thường và bản build không có nút này (`import.meta.env.DEV && hasAdminParam`, giống nút "Đưa vào danh mục").

## Task X — Xóa bài có sẵn (admin)

- `process_lesson.py --delete-lesson ID`: bỏ bài khỏi `index.json` (sao lưu `.bak`), file mp3 được chuyển vào `inbox/lessons/done/` (không xóa hẳn; giữ lại nếu bài khác còn dùng). Kết quả là một dòng JSON ở cuối stdout, hỗ trợ `--dry-run`.
- Cầu nối dev `scripts/admin-publish.ts` có thêm `POST /__admin/delete-lesson {id}` (cùng các kiểm tra loopback/Origin; id phải khớp `^[a-z0-9][a-z0-9-]*$`, truyền dạng `--delete-lesson=<id>`, không qua shell).
- Ở `npm run dev` với `?admin=<khóa>`, thẻ bài có sẵn có nút "Xóa" (có hộp xác nhận), xong thì nạp lại danh mục. Không có ở bản public.

## Rà soát quyền admin

- Mọi công cụ admin (Chọn nguồn bài/tải file, Chỉnh sửa, Xóa, Đưa vào danh mục, Thay bài cũ) chỉ có khi `import.meta.env.DEV` **và** có `?admin=<khóa>`. Trước đây `?admin=<khóa>` trên bản public vẫn mở "Chọn nguồn bài"; nay `isSourcePickerVisible` cũng đòi `DEV` (`isAdminMode` trong `src/lib/features.ts`), nên `?admin=<khóa>` trên trang đã đăng hay máy khác không đổi gì: chỉ có giao diện luyện tập.
- Cầu nối ghi file (`/__admin/*`) chỉ tồn tại ở `npm run dev` và chỉ nhận yêu cầu từ chính máy này. `dist` không chứa `__admin`, `publish-lesson`, `delete-lesson`, "Đưa vào danh mục", "Thay bài cũ".

## Chuyển sang chế độ thật cho tranh

- `TILES_PER_PASS` = 1: mỗi lần qua bài mở một mảnh, đủ 6 lần thì mở cả tranh và vào album. Test mặc định kiểm tra 1 mảnh/lần; các test chế độ thử (6 mảnh) truyền `tilesPerPass` rõ ràng.

## Sửa lỗi Safari "Response served by service worker has redirections" (Cloudflare)

- Nguyên nhân: Cloudflare (Workers Assets) chuyển hướng `/index.html` sang `/`. Service worker lấy `index.html`, nhận phản hồi đã qua chuyển hướng (`redirected`) và trả thẳng cho trang điều hướng; Safari từ chối loại phản hồi này.
- Cách sửa (`public/sw.js`): điều hướng và cài đặt lấy địa chỉ gốc (`/`, không bị chuyển hướng); mọi phản hồi `redirected` được dựng lại thành phản hồi thường (`clean`), cả khi lấy từ cache; tăng `CACHE_VERSION` lên 3 để bỏ bản `index.html` đã lưu hỏng ở máy đã truy cập. Có test cho `clean`.

## Task L — Chế độ nghe (listening)

Quyết định (Milestone 0): bỏ Albums, Home chỉ có tab "Nghe" | "Gần đây"; nghe trọn bài vẫn có XP và chuỗi ngày (dữ liệu giữ để xử lý sau); nghe tiếp từ chỗ dừng; phụ đề mặc định BẬT (nhớ ở `fam.listen.prefs`); phụ đề tiếng Việt làm luôn (trường `vi` tùy chọn mỗi câu); đổi chữ thành "Luyện nghe" và sửa giới thiệu.

- [x] **M1 — Ẩn chép chính tả, Home thành danh sách Nghe.** `DICTATION_ENABLED = false` (`features.ts`); `Home` nhận `dictation`: tắt thì chỉ có tab Nghe | Gần đây (`LISTEN_TABS`, `tabsFor`, `defaultTab`, `recentLessons` trong `homeTabs.ts`), không có nút "Luyện tập", tranh hay album; `App.start` không làm gì khi cờ tắt nên không có đường vào `practice`/`result`. Thẻ bài: tên, số câu · độ dài (`formatDuration`), ✓ Đã nghe · N lần, "Nghe" (hoặc "Nghe tiếp" khi có vị trí dừng). Dữ liệu `listens` trong `progress.ts` (`recordListen`, `recordPosition`, `resumePosition`, `LISTEN_XP = 20`), tương thích file cũ và sao lưu. `Sentence.vi?` được đọc và bỏ qua nếu rỗng. Màn `Listen.tsx` hiện chỉ là bản tạm (thẻ audio của trình duyệt + danh sách câu), được thay ở M2. About bỏ phần nguồn tranh khi cờ tắt.
- [x] **M2 — Trình phát nghe cả bài.** `Listen.tsx` + `src/hooks/useListenPlayer.ts` + helper thuần trong `src/lib/listen.ts` (có test): một phần tử audio phát cả bài; câu đang phát được tô sáng bằng `activeSentenceIndex` (tìm nhị phân, khoảng lặng giữa hai câu giữ câu trước) và tự cuộn vào giữa (mượt, tôn trọng `prefers-reduced-motion`; cuộn tay thì tạm dừng tự cuộn 3 giây và hiện nút "Về câu đang phát"). Thanh điều khiển cố định ở đáy: chip "Tốc độ: 1.0" mở danh sách 0.25–2.0 (nhớ trong `fam.listen.prefs`), chip thời gian, thanh tua, câu trước / −5 / phát-tạm dừng / +5 / câu sau; phím Space, ← và →; chạm một câu để nhảy tới và phát. Thời gian cập nhật bằng `timeupdate` khi dừng và `requestAnimationFrame` chỉ khi đang phát. Lỗi audio có thông báo và nút "Thử lại". Media Session (tiêu đề, phát/dừng, tua, câu trước/sau). Phụ đề English và Tiếng Việt (nút bật/tắt, mặc định bật; nút Tiếng Việt chỉ hiện khi bài có `vi`). Nghe tiếp từ chỗ dừng: vị trí lưu mỗi 5 giây, khi tạm dừng, khi ẩn tab và khi rời màn; nghe tới hết câu cuối thì tính một lần nghe (+XP, chuỗi ngày) và xóa vị trí. Mỗi câu có nút hình con mắt khi phụ đề của câu đó đang bị ẩn: bấm để hiện chữ (và tiếng Việt) riêng câu đó, bấm lại để ẩn; đổi nút phụ đề chung thì các câu đã hiện được đặt lại. Đã kiểm tra bằng Chrome headless: phát, đổi tốc độ 1.5 (2 giây thực = 3 giây audio), chạm câu, câu sau, lưu và nghe tiếp, nghe hết bài (XP 20, chuỗi 1, đếm 1 lần).

## Task L — phụ đề dịch nhiều ngôn ngữ

- Dữ liệu: mỗi câu có thể có `subs: {mã ngôn ngữ: chữ}` (thay cho `vi` đơn lẻ; `vi` cũ vẫn đọc được). `src/lib/subtitles.ts`: `parseSubs`, `availableSubLangs`, `withSub`, `mergeSubs`, `applySubtitleLines`, `SUB_LANGUAGES`; `process_lesson.py` kiểm tra `subs` hợp lệ. Dữ liệu `index.json` của 3 bài đã có bản dịch tiếng Việt (`subs.vi`, 61 câu, bản dịch do Claude viết, cần đọc lại).
- Người học: trong trình phát, mỗi ngôn ngữ mà bài có là một nút chọn (chỉ một ngôn ngữ dịch cùng lúc, bấm lại để tắt); lựa chọn nhớ trong `fam.listen.prefs` (`showSub`, `subLang`; khóa cũ `showVi` vẫn đọc được). Nút mắt từng câu hiện chữ English và bản dịch của ngôn ngữ đang chọn.
- Admin (`npm run dev` + `?admin=<khóa>`): màn Review có mục "Phụ đề dịch" (chọn ngôn ngữ, đếm số câu đã có, dán nhiều dòng) và ô phụ đề cho từng câu. Gộp câu nối các phụ đề; tách câu xóa phụ đề của câu đó. Xuất bài và "Đưa vào danh mục" giữ nguyên `subs`.

## Task L — nghe danh sách nhiều bài

- Tab "Nghe": nút "Chọn nhiều bài để nghe liền" bật chế độ chọn (hộp tick trên mỗi bài, "Chọn tất cả / Bỏ chọn hết", "Nghe danh sách (N)"); bài được phát theo thứ tự hiển thị.
- Trình phát nhận một hàng đợi (`queue`; một bài = hàng đợi 1 bài). Hết bài thì tự chuyển bài sau và phát luôn; nút "‹ Bài trước", "Bài sau ›", "Bài x/n", nút "Ngẫu nhiên" (bài đang phát giữ nguyên, các bài còn lại xáo trộn) và nút "Lặp: Tắt | Cả danh sách | Một bài" (bài lẻ chỉ có Tắt | Một bài). Lựa chọn nhớ trong `fam.listen.prefs` (`repeat`, `shuffle`). Màn hình khóa: bài trước/sau chuyển bài khi có danh sách.
- Logic thuần ở `src/lib/playlist.ts` (có test): `makeOrder`, `afterEnd`, `stepPosition`, `nextRepeat`. Phần tử audio được dùng lại cho mọi bài (chỉ đổi `src`) để iOS không chặn việc tự phát bài sau. Mỗi bài vẫn được tính một lần nghe (XP, chuỗi) và lưu vị trí riêng; danh sách bắt đầu từng bài từ đầu.

- Thanh điều khiển chỉ dùng biểu tượng (không chữ): Ngẫu nhiên, Bài trước, Lùi 5 giây, Phát/Tạm dừng, Tiến 5 giây, Bài sau, Lặp (biểu tượng có số 1 khi lặp một bài). Nút bật thì đổi sang màu nhấn; tên đầy đủ nằm ở `aria-label` và tooltip. Khi nghe một bài lẻ, hai nút trước/sau chuyển câu (nhãn "Câu trước/Câu sau") và nút Ngẫu nhiên ẩn; khi nghe danh sách chúng chuyển bài (mờ đi khi không còn bài).

- Tốc độ là nút biểu tượng viền bo góc ghi "1x", "1.5x", "0.25x" ở bên trái; thanh tua ở giữa; thời gian "đã phát / tổng" ở bên phải (một hàng); bấm nút tốc độ mở danh sách 0.25x–2x phía trên. Bộ nút biểu tượng điều khiển nằm hàng dưới. (`formatRate` thay cho `formatSpeed`.)

## Task L — ưu tiên biểu tượng, EN/VN/CH, hẹn giờ tắt

- Nguyên tắc mới (ghi ở README): giao diện ưu tiên biểu tượng để tối giản; chữ nằm ở `aria-label` và tooltip.
- Nút "Về câu đang phát" thành biểu tượng tròn (◎, `LocateIcon`). Nút phụ đề: `EN` cho English, mã hai chữ cái cho ngôn ngữ dịch (`short` trong `SUB_LANGUAGES`: VN, CH, FR, JP, KR, ES, DE; mã lạ viết hoa; `subShort`). Admin vẫn thấy tên đầy đủ trong danh sách chọn ngôn ngữ.
- Hẹn giờ tắt: biểu tượng đồng hồ ở bên phải hàng phụ đề; menu Tắt hẹn giờ / 5 / 10 / 15 / 30 / 45 / 60 phút; khi đang hẹn, biểu tượng sáng màu và hiện số phút còn lại; hết giờ thì tạm dừng (vị trí vẫn được lưu để nghe tiếp). Không lưu giữa các lần mở (mỗi lần nghe tự đặt). Logic thuần: `SLEEP_MINUTES`, `sleepRemaining`, `formatCountdown` trong `src/lib/listen.ts`.

- Đổi tiếp sang biểu tượng (`src/components/icons.tsx`): tab Nghe (tai nghe) và Gần đây (lịch sử), nút "Về danh sách" (mũi tên trái), "Chọn nhiều bài để nghe liền" (danh sách có tick; "Xong" là dấu tick), chọn tất cả / bỏ chọn (✓✓), "Nghe danh sách" (tai nghe kèm số bài), nút nghe trên mỗi bài (tai nghe; ▶ khi có vị trí dừng để "nghe tiếp"), nhãn đã nghe (✓ kèm số lần) và "dừng ở" (⏸ kèm thời gian). Tên đầy đủ nằm ở `aria-label`/tooltip. Nút admin (Chỉnh sửa, Xóa) và các nút ở màn Review vẫn là chữ.

## Task L — chuỗi liên tiếp kiểu lịch ngọn lửa

- Thanh trên cùng: thay "N ngày / Chuỗi liên tiếp" bằng ngọn lửa có số (`FlameIcon`, màu `--xp`, xám khi chuỗi bằng 0); bấm vào mở màn Chuỗi (`Streak.tsx`, view `streak`).
- Màn Chuỗi: ngọn lửa lớn với số ngày, câu nhắc ("Hôm nay bạn đã nghe rồi" / "Nghe hôm nay để giữ chuỗi nhé!"), hàng tuần này (T2…CN, tuần bắt đầu từ thứ Hai) và lịch từng tháng (mũi tên tháng trước/sau, từ tháng của ngày đầu tiên đến nay); ngày đã nghe là ngọn lửa có số ngày, hôm nay có chấm, ngày ngoài tháng/tương lai mờ.
- Dữ liệu: `Progress.days` (các ngày có hoạt động, `YYYY-MM-DD`, tối đa `DAYS_LIMIT` = 800), cập nhật khi nghe hoặc trả lời; dữ liệu cũ chưa có `days` được dựng lại từ `streak` và `last` (chuỗi N ngày kết thúc ở ngày cuối). `effectiveStreak` cho số hiển thị: chỉ tính khi ngày cuối là hôm nay hoặc hôm qua, nếu không là 0. Logic lịch thuần ở `src/lib/streak.ts` (`monthGrid`, `weekDays`, `monthsBetween`), có test; sao lưu/nhập tiến độ mang theo `days`.

## Theme tối dịu hơn

- Tối trước đây là xanh đậm `#17382A` với chữ kem sáng `#FFF7E6` (chói, thẻ và nền cùng tông xanh khó phân biệt). Nay: nền xám than ngả xanh `--fam-night-800` (`#222926`), chữ kem nhạt `--fam-cream-200` (`#ECE6D6`); xanh bạc hà và vàng giữ nguyên. Đổi ở `src/styles/theme.css` (bản sao ở `fam-brand/tokens/theme.css` và `tokens.json`); không đụng đến theme sáng.

- Bố cục thanh điều khiển (sửa theo iPhone): hàng trên là `1x` · (ngẫu nhiên khi nghe danh sách) · lặp · thanh tua · thời gian; hàng dưới chỉ còn 5 nút (bài/câu trước, lùi 5 giây, phát/dừng, tiến 5 giây, bài/câu sau) xếp đều quanh nút phát nên căn giữa chuẩn.

- Hàng `EN | VN | … | đồng hồ` được ghim ở đầu màn hình khi cuộn danh sách câu (`position: sticky`), nên luôn bật/tắt được phụ đề và hẹn giờ; menu hẹn giờ mở ngay bên dưới. Thanh điều khiển dưới cùng (và thanh chọn bài) có thêm 28px đệm đáy để không bị thanh Home của iPhone che.

- Màn nghe không còn thanh trên cùng (logo, cấp độ, XP, ngọn lửa) để dành chỗ cho nội dung bài; hàng ghim ở đầu giờ có thêm nút mũi tên quay lại ở bên trái (`←  EN  VN … đồng hồ`), tiêu đề bài nằm ngay dưới. Về trang chủ thì thanh trên cùng hiện lại.

- Nút đổi giao diện sáng/tối (☀️ / 🌕, cùng kiểu với thanh trên cùng) nằm trong hàng ghim của màn nghe, ngay trước đồng hồ; đổi theme khi đang nghe không làm gián đoạn phát.

- Hàng thanh tua bỏ số thời gian: `1x` ở trái, thanh tua ở giữa, lặp (và ngẫu nhiên khi nghe danh sách) ở phải; hai bên rộng bằng nhau (92px) nên thanh tua luôn căn giữa màn hình. Vị trí và tổng thời gian vẫn được đọc cho trình đọc màn hình (`aria-valuetext`).

- Thanh tua dài hơn: hai bên chỉ còn 52px khi nghe một bài (thanh rộng khoảng 246px trên màn 390px), và 90px khi nghe danh sách vì cần chỗ cho cả ngẫu nhiên và lặp (thanh khoảng 170px); luôn căn giữa. Chỉnh bằng biến `--side` của `.listen-seekrow` trong `src/index.css`.

## Task L — thanh trên cùng mới và hiệu ứng chúc mừng

- Thanh trên cùng (màn hẹp): hàng 1 là logo | ngọn lửa chuỗi | cấp độ | nút theme; hàng 2 là thanh XP dài hết chiều ngang. Màn rộng: logo ... chuỗi | cấp | thanh XP | theme (CSS `order`).
- Sau mỗi lần nghe tới hết bài: một thẻ chúc mừng nổi ở đầu màn hình (`Celebration.tsx`, `src/lib/celebrate.ts`): ngôi sao bật lên, tiêu đề chúc mừng (câu riêng cho lần đầu, mỗi 5 lần và khi lên cấp, còn lại chọn ngẫu nhiên), "+20 XP" bật lên, thanh XP chạy từ mức cũ lên mức mới (đầy thanh khi lên cấp), ngọn lửa chuỗi, và pháo giấy (CSS thuần). Tự tắt sau khoảng 4,5 giây hoặc chạm để tắt; không chặn việc nghe (nghe danh sách vẫn chạy tiếp, mỗi bài một lần chúc mừng). Tôn trọng `prefers-reduced-motion` (không pháo giấy, không chuyển động).

- Sửa: cuối danh sách câu, thanh điều khiển không còn bị đẩy lên. Nguyên nhân là chân trang ("Giới thiệu và nguồn", "Ủng hộ") nằm dưới thanh dính nên đẩy nó lên khi cuộn hết; nay màn nghe không hiển thị chân trang và không có đệm đáy, nên thanh luôn sát đáy màn hình.

- Hết bài thì chờ chúc mừng tắt rồi mới chạy tiếp: khi audio kết thúc mà thẻ chúc mừng còn hiện, bài dừng ở cuối (nút Phát) và bước kế tiếp (lặp lại bài, hoặc sang bài sau trong danh sách) được hoãn tới khi thẻ tự tắt (khoảng 4,5 giây) hoặc được chạm để tắt. Bấm phát hoặc chuyển bài trong lúc chờ thì hủy bước đang chờ. Không có bước kế tiếp (bài cuối, không lặp) thì chỉ dừng như trước.

- Gộp "ngẫu nhiên" và "lặp" thành một nút chế độ phát (`PlayMode` trong `src/lib/playlist.ts`): nghe danh sách bấm xoay vòng Không lặp → Lặp cả danh sách → Lặp một bài → Ngẫu nhiên → Không lặp; nghe một bài chỉ có Không lặp ↔ Lặp một bài (không có ngẫu nhiên). Ngẫu nhiên là thứ tự xáo trộn chạy mãi (bài đang phát giữ nguyên, hết lượt thì quay lại). Cài đặt vẫn lưu `repeat` và `shuffle` trong `fam.listen.prefs` (tương thích bản cũ). Vì chỉ còn một nút bên phải nên thanh tua rộng như nhau (khoảng 246px trên màn 390px) cho cả bài lẻ và danh sách.

- **Chép chính tả từ danh sách nghe** (`src/lib/dictate.ts`, `PencilIcon`, nút bút trong `ListenCard`, nhánh `plain` của view `practice` trong `App.tsx`, props `plain` / `startAt` / `startScores` / `onSave` / `onRestart` của `Practice`): dùng lại Practice, `diff.ts` và `Result`, không tranh và không album. `dictationXp(avg)` = `DICTATION_XP` (5 × `LISTEN_XP`) × điểm trung bình / 100, cộng một lần khi hoàn thành bài qua `recordDictationDone` (lịch sử, bài đã qua, chuỗi ngày, số câu). Chép dở được lưu mỗi khi sang câu mới trong `fam.dictate` (`parseDictations` làm sạch, tối đa 100 bài, bài bị sửa còn ít câu hơn thì không chép tiếp được). Thẻ bài hiện bút và `n/tổng` khi đang chép dở, nút bút thành "Chép tiếp"; menu "⋯" có "Chép lại từ đầu". Tiêu đề thẻ bài 13,5 px, nút biểu tượng rộng 40 px. Test: `dictate.test.ts`, `progress.test.ts` (`recordDictationDone`).
- **Thanh tua chỉ để xem vị trí**: input `.seek` trong `Listen.tsx` là `readOnly`, `tabIndex={-1}`, `pointer-events: none` nên không kéo, không chạm và không dùng phím mũi tên để tua được. Muốn nhảy thì chạm một câu hoặc dùng nút lùi/tới 5 giây và nút câu trước/sau (`player.seek` vẫn dùng cho các nút đó).
- **Chế độ shadow (mức 1, không micro)** (`src/lib/shadow.ts`, nút micro `MicIcon` ở `.seek-side.shadow-side`, dải `.shadow-strip` trong `Listen.tsx`): bật thì sau mỗi câu `Listen` gọi `player.pause()` rồi hẹn `shadowPauseMs(câu, tốc độ)` = 1,3 × độ dài / tốc độ (0,8 đến 15 giây), sau đó `player.playFrom(câu kế)`; hết câu cuối thì gọi `onEnded` của chế độ phát. `shadowStep` theo dõi câu đang bám (một cú nhảy tay thì chọn lại câu, không dừng). Nút phát trong lúc dừng = sang câu kế ngay; mọi thao tác tay (`userMoved`) hủy khoảng dừng. `onFinished(id, shadowed)` cộng `SHADOW_XP` (40) thay vì `LISTEN_XP` qua tham số `xp` của `recordListen`. Test: `shadow.test.ts`, `progress.test.ts`. Chưa có ghi âm hay chấm điểm (mức 3, 4 đã bàn, chưa làm).
- **Shadow: bố cục và hệ số** (`Listen.tsx`): hàng thanh tua là `[1x][lặp] — thanh — [hệ số][micro]`, hai bên rộng 92 px (`--side`). Hệ số khoảng dừng chọn bằng `SpeedMenu` dùng chung với danh sách tốc độ (tham số `values`, `label`, `menuId`, `end`), lưu `shadowFactor` trong `fam.listen.prefs` (`parseListenPrefs` chỉ nhận giá trị trong `SHADOW_FACTORS`, mặc định `DEFAULT_SHADOW_FACTOR` = 1,3); `shadowPauseMs(câu, tốc độ, hệ số)`.
- **Shadow: câu cuối** (`Listen.tsx`): khi shadow bật, `reachedEnd` không còn đếm lượt nghe; `finishWait` của câu cuối gọi `finishLesson(true)` rồi `queueHandlers.current.endLesson()`. Sự kiện `ended` của audio (`queueHandlers.current.onEnded`) khi shadow bật chỉ bắt đầu khoảng dừng của câu cuối (nếu chưa chạy), vì nhiều bài có câu cuối kết thúc đúng bằng độ dài file. Dòng tô sáng không sang câu kế khi câu trước chưa hết (các câu chồng nhau). Xem `docs/lessons-learned.md`.
- **Nút quay lại từ thư mục và yêu thích** (`src/lib/favorites.ts`, `FavoriteIcon`, props `folder` / `onFolder` của `Home`): thư mục đang mở (`homeFolder`) được giữ trong `App.tsx` nên từ Từ vựng hay bài, nút quay lại về đúng danh sách của thư mục (không về cả tab Nghe); chip tên thư mục có mũi tên quay lại Menu. Ngôi sao ở mỗi thư mục (Menu) và mỗi thẻ bài nghe: được đánh dấu thì lên đầu (`favoritesFirst`, giữ thứ tự cũ trong từng nhóm), lưu trong `fam.favorites` trên máy này. Test: `favorites.test.ts`.
- **Admin tạo thư mục** (`?admin=<khóa>`, `npm run dev`): tab Menu có form "Tên thư mục mới" + mật khẩu tùy chọn (`onCreateFolder` trong `Home`, `createFolder` trong `App.tsx`) gọi `setFolderPassword` (`--set-folder`, mật khẩu `null` = thư mục không khóa) để thêm mục vào `folders` của `index.json`, rồi tải lại catalog. `listFolders(lessons, defs, includeEmpty)`: admin thấy cả thư mục chưa có bài (0 bài) và ô gợi ý thư mục ở Review cũng có chúng; người học vẫn không thấy thư mục rỗng. Test: `folders.test.ts`.
- **Chia dữ liệu bài theo thư mục**: `index.json` là danh sách thư mục (`name`, `file?`, `lock?`), bài nằm trong `public/lessons/<slug tên thư mục>.json`. `loadLessons` (`src/lib/catalog.ts`, `FOLDER_FILE`) tải song song và gộp theo thứ tự thư mục, vẫn đọc được dạng một file cũ. `process_lesson.py`: `load_catalog` gộp, `write_catalog` / `split_catalog` ghi từng file thư mục rồi `index.json`, `folder_slug`, `--split-catalog`. `public/sw.js` lưu `lessons/<thư mục>.json`. Test: `catalog.test.ts` (loadLessons), `shippedCatalog.test.ts`, `SplitCatalogTests` trong `tests/test_process_lesson.py`.
- **Khóa admin và mật khẩu thư mục ở Menu**: `hasAdminParam` (`src/lib/features.ts`) yêu cầu `?admin=<khóa>`, so mã băm SHA-256 với `ADMIN_KEY_HASH`. Tab Menu (admin) có nút ổ khóa mỗi thư mục (`onSetFolderPassword` trong `Home`, `changeFolderPassword` trong `App.tsx`) để đặt, đổi, bỏ mật khẩu. Test: `features.test.ts`.
- **Tìm bài (kính lúp)** (`src/lib/search.ts`: `normalizeText`, `matchesQuery`; `SearchBox`, `SearchIcon` và `searchOpen` / `query` trong `Home.tsx`): nút kính lúp ở hàng nút của tab Nghe và tab Gần đây mở thanh tìm, đóng thì xóa bộ lọc; lọc theo tên bài hoặc tên thư mục, so khớp cả cụm đúng thứ tự (dấu câu coi như khoảng trắng); tab Menu không có ô tìm; hai tab có trạng thái riêng (`listenOpen` / `query`, `recentOpen` / `recentQuery`, dựng bằng `searchUi`). Chọn nhiều bài chỉ tính các bài đang hiện. Test: `search.test.ts`.
- **Ẩn hiện thư mục** (`FolderDef.hidden`, `listFolders(..., admin)`, `isClosed`, `setFolderHidden`, `VisibilityIcon`, `onSetFolderHidden` trong `Home`, `changeFolderHidden` trong `App.tsx`): nút con mắt ở mỗi thư mục (admin) ghi `hidden` vào `index.json`; người học không thấy thư mục và bài của nó. `set_folder` (Python) nhận `hidden` riêng hoặc cùng `password`, `split_catalog` giữ `hidden`; `parseFolderBody` nhận `password?` và `hidden?`. Test: `folders.test.ts`, `scripts/admin-publish.test.ts`, `SetFolderTests` và `SplitCatalogTests`.
- **Sắp xếp thư mục** (`listFolders` theo thứ tự `folders` của `index.json`, `swapFolders`, `ChevronIcon`, `onSwapFolders` trong `Home`, `swapFolderPlaces` trong `App.tsx`): mũi tên lên xuống ở mỗi thư mục (admin) gọi `--set-folder` với `swap_with`; `set_folder` đổi chỗ hai mục (thêm mục còn thiếu từ các bài) và `parseFolderBody` nhận `swap_with`. Admin không áp dụng "yêu thích lên đầu" ở danh sách thư mục để thứ tự thấy được đúng là thứ tự lưu. Test: `folders.test.ts`, `scripts/admin-publish.test.ts`, `SetFolderTests`.
- **Thẻ bài nghe xếp hai tầng** (`ListenCard` trong `Home.tsx`, `.card.lesson.stacked`, `.lesson-foot`): tên bài (chữ 12,5 px, tối đa 3 dòng) chiếm cả bề ngang ở trên; dưới là số câu, độ dài và ba nút Từ vựng, Chép chính tả, Nghe.
- **Phát trong nền** (`inBackground()` trong `Listen.tsx`, `mediaSession.playbackState`): khi `document.visibilityState` là `hidden`, `endLesson` và effect của `pendingStep` chạy bước kế tiếp ngay (không chờ thẻ), `beginWait` không tạm dừng (câu cuối gọi `finishWait`), và một listener `visibilitychange` kết thúc khoảng dừng đang chờ. Xem `docs/lessons-learned.md`.
- **Hàng nút Nghe và Gần đây** (`selectUi`, `searchUi` trong `Home.tsx`): thứ tự chọn nhiều bài, kính lúp, thanh tìm; tab Gần đây có chế độ chọn riêng (`recentSelecting`, `recentSelected`) và danh sách chọn là các bài đang hiện sau khi lọc.
- **Thanh tiến độ bài nghe dở** (`.resume-bar` trong `ListenCard`): bài đang nghe dở hiện một thanh mỏng (vị trí / độ dài, tối thiểu 3%) thay cho biểu tượng tạm dừng và số phút; rê chuột hoặc đọc bằng trình đọc màn hình thấy "Dừng ở 1:50 / 3:43".
- **Báo bản mới** (`checkForNewVersion`, `entryScript` trong `src/lib/pwa.ts`; `UpdateBanner`): so tên file `assets/index-<mã>.js` đang chạy với `index.html` mới tải (không cache) khi app hiện lại, khi có mạng và mỗi 30 phút; `applyUpdate` tải lại trang khi chỉ là bản build mới (không có worker chờ). Test: `pwa.test.ts`.
- **Khóa biên tập** (`EDITOR_KEY_HASH`, `hasEditorParam`, `hasAdminAccess` trong `src/lib/features.ts`): `?admin=<khóa biên tập>` mở mọi công cụ admin trừ nút "Xóa" bài có sẵn (`onDeleteStatic` vẫn chỉ cho `hasAdminParam`, tức khóa chính). `isAdminMode`, `App.tsx` và `Review.tsx` dùng `hasAdminAccess`. Test: `features.test.ts`.
- **Biểu tượng nguồn tham khảo ở thẻ bài** (`parseReference`, `referenceOf`, `sourceOfReference`, `REFERENCE_NOTE_NAME` trong `src/lib/sources.ts`; `LinkIcon`, `InfoIcon`; `.ref-btn`, `.ref-note`): ô nguồn ở Review nhận link hoặc chữ; thẻ bài hiện biểu tượng link (mở tab mới, `rel=noopener noreferrer`) hoặc chữ (bấm để hiện). Chữ không bao giờ được mở như link (kể cả `javascript:`). Test: `export.test.ts`.
- **Nạp lại danh mục sau khi đưa bài vào** (`onPublished` của `Review`, gọi ở `App.tsx`): trước đây danh mục trong bộ nhớ không đổi sau "Đưa vào danh mục", nên mở lại "Chỉnh sửa" vẫn thấy trình độ/thư mục cũ cho tới khi tải lại trang.
- **Nút sắp xếp** (`SortOrder`, `sortByLessonOrder`, `nextSort`, `recentLessons(..., order)` trong `src/lib/homeTabs.ts`; `SortIcon`, `SortButton` trong `Home.tsx`): tab Nghe xoay vòng mặc định -> bài cuối lên đầu -> bài đầu lên đầu, theo số trong tên bài (không theo ngày đăng); tab Gần đây đổi qua lại hai chiều. Test: `homeTabs.test.ts`.
- **Bánh răng công cụ** (`ToolsButton`, `SettingsIcon`, `.home-tools` sticky, `.tools-on` trong `Home.tsx`/`index.css`): bánh răng dưới ba tab mở/gấp ba nút chọn | sắp xếp | tìm; thanh `position: sticky; top: 0` nên không trượt khi cuộn. Mỗi tab có trạng thái mở riêng; ô tìm đang mở vẫn hiện khi gấp. Đã kiểm tra bằng Chrome headless 390 px.
- **Thanh công cụ gọn** (`.home-tools .btn.chip` trong `index.css`): các nút 34 px, không viền, chỉ tô nền khi đang bật; nút quay lại thư mục chỉ còn mũi tên (tên thư mục nằm ở `title` và `aria-label`) để ô tìm có nhiều chỗ nhất. Đã kiểm tra bằng Chrome headless 390 px.
- **Chỉnh lại thanh công cụ**: chỉ còn bánh răng | chọn nhiều bài; bánh răng mở thêm sắp xếp | tìm. Chọn nhiều bài luôn hiện.
- **Thanh công cụ, chỉnh lại kích thước**: nút 44 px, biểu tượng 26 px (không viền); ô tìm nằm ở hàng riêng ngay dưới hàng nút (`.home-tools` bọc `.tools-row` và ô tìm, cả khối dính khi cuộn). Đã kiểm tra bằng Chrome headless 390 px.
- **Lọc yêu thích** (`FavoriteFilter`, `listenFav`/`recentFav` trong `Home.tsx`): ngôi sao trong nhóm công cụ của bánh răng chỉ hiện bài đã đánh dấu yêu thích, riêng cho từng tab (Nghe, Gần đây); có thông báo khi chưa có bài nào. Đã kiểm tra bằng Chrome headless (17 bài còn 1).
- **Đổi thứ tự thanh công cụ và lọc bài nghe dở** (`HalfwayFilter`, `InProgressIcon`, `listenHalf`/`recentHalf`, `isHalfway` trong `Home.tsx`): thứ tự quay lại | chọn nhiều bài | bánh răng; bánh răng mở yêu thích | nghe dở | sắp xếp | tìm. Bài nghe dở = có `position` trong `listens`. Đã kiểm tra bằng Chrome headless (1 bài nghe dở trong A2).
- **Sao lưu thêm cài đặt** (`BackupExtras`, `parseExtras`, `exportProgress(..., extras)` trong `src/lib/backup.ts`; `collectExtras`, `applyExtras` trong `backupFile.ts`; `THEME_KEY`): file sao lưu có mục `extras` (yêu thích, thư mục đã mở, tùy chọn nghe, chép dở, giao diện), phiên bản vẫn là 1 nên app cũ và file cũ vẫn dùng được; nhập xong trang tải lại. Test: `backup.test.ts`.
- **Nguồn tham khảo ở màn Giới thiệu và nguồn** (`ABOUT.references` trong `src/lib/siteInfo.ts`, hiện trong `About.tsx`): dòng "Tham khảo thêm: DailyDictation, VnExpress, YouTube và một số website khác" kèm link, ghi rõ nội dung thuộc chủ sở hữu từng nguồn. Thêm nguồn: thêm một mục vào `links`.
- **Giữ trạng thái Home khi rời màn** (`useKept` trong `src/hooks/useKept.ts`; sắp xếp, tìm kiếm, lọc yêu thích/nghe dở, mở/gấp công cụ của hai tab): quay lại từ Từ vựng hay trình phát vẫn giữ nguyên. Không giữ chế độ chọn nhiều bài. Đã kiểm tra bằng Chrome headless (Podcast, sắp xếp, Từ vựng, quay lại). Test: `useKept.test.ts`.
- **Từ vựng: cụm từ trên một dòng** (`.card.vocab dt`/`dd` trong `index.css`): từ hoặc cụm từ và phiên âm không bị bẻ dòng giữa chừng (rộng tới 66%), nghĩa và câu ví dụ nhận phần còn lại. Đã kiểm tra bằng Chrome headless 390 px với bài P1.
- **Nối bài khi tắt màn hình (iPhone)** (`handOff` trong `useListenPlayer.ts`, gọi trong `goToPos` của `Listen.tsx` khi `inBackground()` và bài kế là bài có sẵn): gán src và play() ngay trong sự kiện ended để iOS không đóng băng trang giữa hai bài. Kiểm tra bằng Chrome headless giả lập nền (bài 1 kết thúc, bài 2 phát trong 0,6 s, không tải lại); chưa thử trên iPhone thật.
- **Khóa biên tập bị bớt quyền** (`onSetFolderPassword`, `onSetFolderHidden` trong `App.tsx`, `canLock` trong `Review.tsx`, ô mật khẩu của form tạo thư mục trong `Home.tsx`): chỉ khóa chính (`hasAdminParam`) thấy ẩn/hiện thư mục, mật khẩu thư mục và xóa bài; khóa biên tập vẫn thêm/sửa bài, tạo thư mục, đổi vị trí. Đã kiểm tra bằng Chrome headless với cả hai khóa.
- **Chép chính tả: Bỏ qua hiện đáp án, gợi ý và đang phát bằng biểu tượng** (`skipped`/`done`, `playing` trong `Practice.tsx`; `LightbulbIcon`, `PlayingIcon` và `.playing-bars` (ba thanh nhảy, tôn trọng giảm chuyển động); `useSegmentPlayer` trả thêm `playing`; `speak(..., onEnd)` trong `tts.ts`): "Bỏ qua" tính 0 điểm, hiện câu tiếng Anh và phụ đề rồi phát lại câu, nút đổi thành "Làm lại" và "Tiếp"; "Gợi ý" thành biểu tượng bóng đèn; nút ▶ và "Nghe lại" đổi thành biểu tượng đang phát trong lúc phát. Đã kiểm tra bằng Chrome headless.
- **Chép chính tả: kết quả ở vùng trống phía trên** (`resultEl` trong `Practice.tsx`, `.practice-picture > .practice-result`): điểm và so sánh từng từ nằm ở giữa vùng trống khi không có tranh (có tranh thì vẫn nằm trên hàng nút); ô dưới hàng nút luôn hiện câu đúng và phụ đề (`.practice-reveal`) sau khi Kiểm tra hoặc Bỏ qua. Đã kiểm tra bằng Chrome headless.
