# Bài học rút ra khi viết code

Ghi ngắn, mới nhất ở trên cùng. Mỗi mục: chuyện gì xảy ra, vì sao, lần sau làm gì. (Bài học về chuẩn bị bài nghe nằm ở `docs/lesson-notes.md`.)

## Nhận hội thoại "Man:/Woman:" bằng quy tắc đoán thì phải quét cả kho file, không thử một file

**Chuyện gì (AutoDownload, 26/12/2026):** ba lần liền người dùng báo cùng một lỗi trên ba file khác nhau (`A1-Object-Pronouns`, `Redo 1.1 - Daily Life Q and A`, `DET-READING/1-Resilience-and-Determination`): audio vẫn đọc "Man", "Woman" thành lời, phụ đề VI còn nhãn, giọng chia theo dấu "?".

**Vì sao:** bộ nhận hội thoại (`apply_dialogue` trong `text_to_audio.py`) là một quy tắc đoán, và mỗi lần mình chỉnh nó theo đúng một file vừa lỗi:
- Lần 1: chỉ nhận khi nhãn chiếm >= 1/3 số dòng. Bài có lượt nói dài nhiều dòng không nhãn bị loại.
- Lần 2: đổi sang "dòng đầu phải có nhãn". Bài mở đầu bằng vài dòng độc thoại rồi mới tới "Woman:/Man:" lại bị loại.
- Dòng `Presentation: ...` bị coi là một người nói thứ ba (hoặc bị đọc nguyên chữ "Presentation").
Mỗi lần mình chỉ kiểm tra file người dùng vừa gửi nên lỗi kế tiếp mới lộ ra.

**Đã sửa:** nhận hội thoại khi có 2-4 người nói và (dòng đầu có nhãn hoặc có đủ nhãn nam lẫn nữ); dòng không nhãn ở đầu bài dùng giọng người nói đầu tiên; `Presentation:` chỉ là nhãn phần, bị bỏ và đọc bằng giọng người nói đầu. Sau đó quét toàn bộ `FAM/inbox` (hơn 570 file) bằng một script kiểm tra: còn nhãn trong lời đọc, nhãn còn trong VI, số dòng EN và VI lệch nhau, file có nhãn Man/Woman mà không được nhận. Kết quả sạch (141 file hội thoại, 0 lỗi).

**Lần sau:**
1. Khi sửa một quy tắc nhận dạng (đoán cấu trúc từ văn bản), **không chốt sau khi thử một file**. Viết ngay script quét cả kho dữ liệu thật và in ra: file được nhận, file không được nhận mà có dấu hiệu (ví dụ có dòng `Man:`), và dòng còn sót nhãn.
2. Đừng dùng tỉ lệ hoặc "dòng đầu" làm điều kiện cứng; dùng tín hiệu trực tiếp (có đủ nhãn nam và nữ, 2-4 nhãn khác nhau) và để các dòng thừa nối theo người nói trước.
3. Mỗi lần người dùng báo "vẫn còn lỗi ở file X", coi X là một mẫu của cả nhóm: hỏi "những file nào khác trong kho có cấu trúc giống X?" rồi sửa cho cả nhóm.
4. Sau khi sửa phải tạo lại audio và chạy lại `process_lesson --force`; audio và JSON đã publish vẫn mang lỗi cũ.

## Rà soát tỉ mỉ các trường hợp biên (boundary)

**Chuyện gì (shadow, 29/11/2026):** ở câu cuối, thẻ "+40 XP" hiện ra khi người học chưa kịp nói theo xong.

**Vì sao:** "nghe xong bài" được nhận ra bằng một tín hiệu thay thế (thời gian phát đã tới cuối câu cuối), không phải bằng chính sự kiện cần có (khoảng dừng shadow của câu cuối đã hết). Với các câu giữa bài thì hai thứ trùng nhau nên không ai thấy; chỉ câu cuối mới lộ ra. Đi kèm là ba chỗ biên mà lần làm đầu chưa nghĩ tới:
- **Âm thanh tự kết thúc trước khi đồng hồ kịp nhận ra:** trong 16 bài hiện có, 6 bài có câu cuối kết thúc đúng bằng độ dài file. Lúc đó sự kiện "ended" của audio đến trước, và nó chạy luôn bước kế tiếp (lặp, bài sau) mà bỏ qua khoảng dừng của câu cuối.
- **Hai đường cùng kết thúc bài:** khoảng dừng của câu cuối xong lại gọi đúng hàm mà "ended" gọi, nên trong chế độ shadow có thể kết thúc hai lần hoặc lặp vô hạn.
- **Các câu chồng nhau 0,15 giây:** đồng hồ đã sang câu kế khi câu trước còn chưa hết, nên dòng tô sáng nháy sang câu kế 0,1 giây trước mỗi lần dừng.

**Đã sửa:** việc đếm lượt nghe và XP của chế độ shadow dời về đúng lúc khoảng dừng của câu cuối hết; sự kiện "ended" của audio khi shadow đang bật chỉ bắt đầu khoảng dừng câu cuối; kết thúc bài tách thành một hàm riêng (`endLesson`) mà cả hai đường dùng chung; dòng tô sáng không sang câu kế khi câu trước chưa hết.

**Lần sau, trước khi coi một tính năng theo trình tự là xong, rà theo danh sách này:**
1. **Liệt kê từng bước của trình tự** (phát, dừng, tiếp, kết thúc, lặp) và hỏi với mỗi **hiệu ứng phụ** (cộng XP, đếm lượt, lưu vị trí, hiện thẻ): nó gắn vào sự kiện thật, hay vào một tín hiệu gần giống? Gắn vào sự kiện thật.
2. **Đứng ở hai đầu:** câu đầu, câu cuối, bài chỉ có một câu, bài không có câu, vị trí lưu lớn hơn số câu hiện có.
3. **Đứng đúng trên ngưỡng:** bằng ngưỡng, dưới một chút, trên một chút (ví dụ hở đúng 1,5 giây, tốc độ đúng 5,5 từ/giây, 0,8 giây tối thiểu). Viết test cho cả ba điểm.
4. **Đọc số liệu thật, không đoán:** tính từ danh mục thật các giá trị cực trị (đuôi sau câu cuối, độ chồng giữa hai câu, bài ngắn nhất) rồi chọn bài thử theo đó. Bài mẫu đầu tiên thường là bài "đẹp" và che mất lỗi.
5. **Hai đường tới cùng một đích:** nếu một kết quả có thể đến từ hai sự kiện (audio kết thúc và đồng hồ chạy tới cuối), cả hai phải đi qua cùng một hàm và có cơ chế chống chạy hai lần.
6. **Người dùng chen vào giữa chừng:** bấm phát, chạm câu khác, tua, tắt chế độ, đổi bài ngay lúc đang dừng; và các chế độ lặp (không lặp, lặp một bài, cả danh sách) cùng lúc thẻ chúc mừng đang hiện.
7. **Thử chạy thật đến hết bài, cả hai kiểu:** một bài có đuôi dài sau câu cuối và một bài câu cuối trùng độ dài file. Ghi lại dòng thời gian (câu nào sáng, đang dừng hay không, thẻ chúc mừng) và so với thứ tự mong đợi; đừng chỉ kiểm tra kết quả cuối.

**Lần sau trong cùng ngày (thẻ chúc mừng đè lên vòng lặp):** ở chế độ lặp, bài phát lại ngay dưới thẻ "+40 XP" thay vì đợi thẻ tắt. Nguyên nhân: bước kế tiếp (lặp, bài sau) chỉ chờ khi biến `celebrating` đã là true, nhưng ngay trong cùng một nhịp lúc đếm lượt nghe, thẻ chưa kịp được vẽ nên biến vẫn false. Trên đường không shadow còn có một lỗi lệch nhịp nặng hơn: sự kiện audio "ended" đôi khi đến trước khi đồng hồ báo "đã hết bài", nên bài lặp lại mà chưa hề được đếm (mất 40 XP, không có thẻ). Đã sửa: khi audio tự hết thì đếm lượt nghe ngay rồi mới quyết định bước kế tiếp; bước kế tiếp luôn đặt vào hàng chờ và chỉ chạy ở lần vẽ sau khi thẻ đã tắt. Rút ra thêm cho danh sách trên: **khi một quyết định phụ thuộc vào một trạng thái giao diện vừa mới đặt, đừng đọc biến đã cũ; để quyết định chạy ở lần vẽ kế tiếp**, và với mỗi sự kiện "hết", hỏi "sự kiện nào đến trước, và nếu đảo thứ tự thì sao?". Thử nhiều lần liên tiếp vì lỗi này lúc có lúc không (3 lần chạy đầu cho 3 kết quả khác nhau).

**Cách đã dùng để kiểm tra:** trình duyệt Chrome không giao diện điều khiển qua DevTools, mỗi 0,1 giây ghi lại `câu đang sáng / đang dừng / thẻ chúc mừng`, chạy bài 1 (đuôi 0,05 giây) và bài 5 (đuôi 0 giây) ở tốc độ 2x và hệ số 1x cho nhanh, rồi thêm chế độ lặp một bài để chắc không kết thúc hai lần (5 vòng, đúng 5 lần cộng 40 XP).

## Nhãn thay thế chỉ hiện khi không còn gì khác để hiện

Ở danh sách câu của màn nghe, nhãn "Câu n" thay cho chữ khi nút EN tắt. Nhưng khi chỉ bật một phụ đề (ví dụ VN) thì nhãn vẫn hiện thêm phía trên bản dịch, thừa. Quy tắc: **một nhãn thay thế (placeholder) chỉ hiện khi không có nội dung thật nào của hàng đó được hiện.** Với mỗi hàng, nội dung là chữ tiếng Anh, hoặc phụ đề của ngôn ngữ đang chọn; "Câu n" chỉ hiện khi cả hai đều ẩn (hoặc câu đó không có phụ đề cho ngôn ngôn ngữ đang chọn). Khi thêm một công tắc hiển thị mới, kiểm lại mọi tổ hợp bật/tắt: EN, phụ đề, cả hai, không cái nào, và nút mắt từng câu.

## Tìm kiếm: so khớp cả cụm, đừng so khớp từng từ rời

Ô tìm bài ban đầu tách chữ gõ thành từng từ và bắt mỗi từ xuất hiện ở đâu đó trong tên bài. Gõ "part 1" ra cả "Test 1 - Part 2": từ "part" khớp, và từ "1" khớp vì tên có "Test 1". Người dùng phải gõ "Part 1:" (có dấu hai chấm) mới ra đúng. Quy tắc: **với các tên có số hoặc từ ngắn lặp lại, so khớp cả cụm đúng thứ tự trong cùng một chuỗi, không phải "mỗi từ ở đâu đó".** Chuẩn hóa cả hai phía (bỏ dấu, hoa thường) và coi mọi dấu câu (" - ", ":", "'") là một khoảng trắng, để "test 2 part 1" khớp "Test 2 - Part 1:" mà "part 1" không khớp "Part 2". Khi thử, dùng dữ liệu thật (tên dạng "CAM 19 - Test 1 - Part 1: ..."), không chỉ tên ví dụ như "Food and Meals", vì lỗi chỉ lộ ra khi cùng một chữ số xuất hiện ở hai chỗ.

## Hai màn hình giống nhau không có nghĩa là dùng chung một trạng thái

Tab Nghe và tab Gần đây có cùng nút kính lúp và cùng thanh tìm, nên lúc đầu mình dùng chung một cặp biến (`mở/đóng`, `chữ đã gõ`). Bấm kính lúp ở Gần đây là thanh tìm ở Nghe cũng mở theo, và chữ gõ ở tab này lọc luôn tab kia. Quy tắc: **khi cùng một giao diện xuất hiện ở nhiều nơi, mặc định mỗi nơi có trạng thái riêng; chỉ dùng chung khi có lý do rõ ràng (ví dụ cùng một cài đặt của người dùng).** Cách làm: một hàm dựng nút và thanh (`searchUi`) nhận trạng thái của từng nơi làm tham số, mỗi tab giữ cặp biến của mình. Khi thêm một tính năng dùng lại ở màn thứ hai, kiểm tra: mở ở màn B thì màn A có đổi không, và quay lại màn A thì chữ đã gõ còn nguyên không. Mình đã thử đúng ba bước đó trong trình duyệt (mở ở Gần đây rồi sang Nghe, gõ ở Nghe rồi sang lại Gần đây, và quay lại).

## Phát trong nền (tắt màn hình): đừng để bài đứng chờ một việc chỉ có ích khi màn hình đang sáng

Trên iPhone, trang web đang không phát tiếng sẽ bị hệ điều hành đóng băng sau vài giây khi tắt màn hình: `setTimeout` và việc vẽ lại dừng hẳn, và `play()` không còn được gọi nữa. Vì thế mọi chỗ "dừng một lúc rồi phát tiếp" đều làm bài đứng luôn khi màn hình tắt: (1) bài kế tiếp hay lặp lại chờ thẻ chúc mừng tắt (~4,5 giây, mình thêm ở lần sửa thẻ đè); (2) chế độ shadow tạm dừng âm thanh rồi chờ hẹn giờ. Quy tắc: **mỗi lần chờ phải có đường tắt khi trang đã ẩn (`document.visibilityState === 'hidden'`): làm tiếp ngay, bỏ phần chỉ để người xem.** Cụ thể: bước kế tiếp sau bài chạy ngay (không chờ thẻ), shadow không tạm dừng khi ẩn (chỉ câu cuối vẫn tính lượt nghe), và khi màn hình tắt giữa lúc đang chờ thì phát tiếp luôn. Thêm `mediaSession.playbackState` để màn khóa hiện đúng nút phát hoặc dừng. Khi thêm một khoảng chờ mới trong luồng phát, hỏi: "nếu lúc này màn hình tắt thì sao?". Kiểm tra giả lập bằng cách ghi đè `document.visibilityState` thành `hidden` rồi gửi `visibilitychange`; việc đó không thay thế được thử trên iPhone thật.

## Lưu trạng thái khi đóng màn hình: lưu TRƯỚC khi dọn dẹp, và nhớ thứ tự cleanup

Bấm quay lại khi đang nghe thì vị trí đang nghe bị xóa, nên thẻ bài mất thanh tiến độ. Lý do: khi một component bị gỡ, React chạy các hàm dọn dẹp (cleanup) của `useEffect` theo đúng thứ tự khai báo. Effect tạo phần tử audio được khai báo trước nên dọn trước: nó gỡ nguồn và gọi `load()`, làm `currentTime` về 0. Rồi cleanup của effect nguồn mới "lưu vị trí" và lưu đúng số 0 đó; mà lưu vị trí dưới 1 giây nghĩa là xóa vị trí. Thêm nữa sự kiện `pause` đến muộn cũng lưu 0 một lần nữa. Quy tắc: **trong cleanup, đọc và lưu trạng thái trước khi hủy tài nguyên, và nơi nào đọc trạng thái từ một tài nguyên đã bị hủy thì phải biết nó đã bị hủy (cờ `disposed`, hoặc ref đã null).** Khi viết cleanup, hỏi: "cleanup nào chạy trước, và lúc cleanup của mình chạy thì giá trị mình đọc còn thật không?". Kiểm tra bằng đường đi thật của người dùng (nghe 8 giây rồi bấm quay lại, đọc `fam.prog`): trước khi sửa còn `position` lúc đang nghe nhưng mất sau khi quay lại, sau khi sửa còn 8,2 giây. Test chỉ chạy hàm thuần thì không bắt được lỗi này.

## Điện thoại không lên bản mới: service worker không đổi thì trình duyệt không báo gì

Website đã deploy xong (Cloudflare báo Ready, tải trang từ máy khác thấy bản mới) nhưng Safari trên iPhone vẫn giữ bản cũ từ tối hôm trước. Hai nguyên nhân cộng lại: (1) iPhone giữ nguyên trang đang mở (cả tab Safari lẫn app trên màn hình chính) nhiều ngày, nên không tải lại trang, tức không lấy `index.html` mới; (2) thông báo "Có bản mới" của app chỉ hiện khi trình duyệt thấy file `sw.js` đổi nội dung, mà `sw.js` hầu như không đổi giữa các lần deploy (mã ứng dụng nằm trong các file `assets/` có mã băm), nên không có sự kiện nào cả. Quy tắc: **muốn báo bản mới thì phải tự so sánh phiên bản, đừng chờ trình duyệt báo.** Cách làm: khi app quay lại phía trước, khi có mạng lại và mỗi 30 phút, tải `index.html` (không dùng cache) và so tên file `assets/index-<mã>.js` đang chạy với tên trong trang mới; khác nhau thì hiện "Có bản mới – Tải lại" (bấm là tải lại trang, trang luôn lấy từ mạng trước). Khi gặp "đã deploy mà máy này chưa thấy", kiểm tra theo thứ tự: tải trang trực tiếp bằng curl để xem server đã mới chưa (so mã băm file JS), rồi mới nghi ngờ cache hay trang cũ trên máy.

## Sau khi ghi vào kho dữ liệu, nạp lại bản trong bộ nhớ

Admin đổi trình độ rồi "Đưa vào danh mục" thành công, nhưng mở lại "Chỉnh sửa" vẫn thấy trình độ cũ: file đã đổi, còn danh mục app đang giữ trong bộ nhớ thì không. Mọi thao tác ghi (đưa bài, xóa, đổi thư mục) phải kết thúc bằng việc nạp lại danh mục; đừng dặn người dùng "tải lại trang". Khi gặp "đã lưu mà màn hình không đổi", so file trên đĩa với state trong bộ nhớ trước khi nghi ngờ phần lưu.

## Trạng thái giao diện phải sống sót khi rời màn hình

Mở thư mục Podcast, bật sắp xếp, vào Từ vựng của một bài rồi quay lại thì sắp xếp biến mất. Nguyên nhân: Home bị gỡ khỏi cây giao diện mỗi khi mở một màn khác, và `useState` bên trong Home mất theo. Thư mục đang mở đã được nâng lên `App` từ trước vì lý do này, nhưng sắp xếp, tìm kiếm, lọc và công cụ thì quên.

Quy tắc: mỗi lần thêm một trạng thái cho một màn hình, hỏi "người dùng đi sang màn khác rồi quay lại thì có muốn giữ không?". Có thì dùng `useKept` (`src/hooks/useKept.ts`, giá trị sống đến khi tải lại trang), không thì để `useState`. Chế độ chọn nhiều bài cố ý không giữ: sau khi bấm nghe cả danh sách, quay lại mà vẫn đang chọn dở thì lạ. Khi kiểm tra một tính năng giao diện, thử cả vòng "làm gì đó, đi sang màn khác, quay lại", không chỉ thao tác trên một màn.

## iPhone: bài kế tiếp phải bắt đầu ngay trong sự kiện "ended"

Triệu chứng: tắt màn hình khi nghe cả danh sách (hoặc lặp), màn hình khóa vẫn có thanh tiến trình và số giây chạy nhưng không có tiếng. Màn hình khóa tự nội suy thời gian từ `playbackState` và `setPositionState` nên vẫn "chạy" dù âm thanh đã dừng; iPhone đóng băng trang ngay khi âm thanh dừng, nên mọi thứ chờ React vẽ, tải file rồi mới `play()` đều đến quá muộn.

Cách làm: ngay trong sự kiện `ended`, gán `src` bài kế và gọi `play()` đồng bộ (`handOff` trong `useListenPlayer`); phần React đuổi theo sau và nhận lại bài đang phát thay vì tải lại. Chỉ làm khi trang đang ẩn và bài kế là bài có sẵn (link); bài tự tải lên (Blob trong IndexedDB) cần đọc bất đồng bộ nên chưa làm được.

Bài học chung: với phát nền trên iOS, mọi bước nối hai bài phải nằm trong cùng một lần chạy của sự kiện kết thúc, không có `await`, không chờ render. Giả lập ở Chrome (ghi đè `visibilityState`) chỉ kiểm được logic nối bài, không kiểm được việc iOS đóng băng trang: phải thử trên iPhone thật.

## Hủy một tính năng: xóa theo lớp, giữ lại phần dùng chung

Khi hủy dự án tranh, phần ghép tranh dính vào nhiều lớp: dữ liệu, bộ nạp, tiến độ người dùng, giao diện (tab, thẻ, màn hình), service worker, test, tài liệu. Thứ tự đỡ rối: (1) tìm những hàm dùng chung nằm lẫn trong file của tính năng (ở đây `shuffle` của chế độ nghe ngẫu nhiên nằm trong `pictures.ts`) và chuyển ra file riêng trước; (2) xóa file và dữ liệu; (3) để trình biên dịch (`tsc -b`) dẫn đường sửa từng chỗ còn tham chiếu, rồi dọn mã chết mà nó báo "declared but never read"; (4) sửa test cho đúng hành vi mới, đừng xóa test chung chỉ vì nó nằm cạnh test của tính năng; (5) dọn CSS, service worker, README và TASKS. Dữ liệu cũ trong máy người dùng (khóa `picture`, `album` trong tiến độ) không cần di chuyển: bộ đọc bỏ qua trường lạ, lần lưu sau là mất hẳn; chỉ cần có một test khẳng định điều đó.

## Đa ngôn ngữ giao diện: chốt trước, gom chữ một chỗ, kiểm bằng máy

Yêu cầu "thêm cờ VN/EN và làm tiếng Anh cho đúng" có ba chỗ chủ dự án phải quyết (cờ Anh hay Mỹ, có dịch màn admin không, lần đầu mở theo ngôn ngữ nào). Đã hỏi trước khi viết mã nên không phải làm lại: với việc lớn có nhiều lựa chọn thì hỏi trước, đừng đoán.

Cách làm và các bẫy gặp phải:
- Gom mọi chữ của người học vào một file (`messages.ts`) với hai đối tượng cùng kiểu (`en: typeof vi`): thêm chữ ở một bên mà quên bên kia thì `tsc` báo ngay. Thêm test so "hình dạng" của hai bên để chắc.
- Hàm chữ có hai nhánh (ví dụ `on ? 'A' : 'B'`) bị TypeScript suy ra kiểu chữ cố định ('A' | 'B'), nên bản tiếng Anh không gán được: khai báo kiểu trả về `string`.
- Chữ sinh ra lúc sự kiện xảy ra (lời chúc mừng sau khi nghe xong) mà lưu thành chuỗi thì đổi ngôn ngữ không đổi theo: lưu đầu vào (`count`, `levelUp`, số ngẫu nhiên `pick`) rồi dịch lúc hiển thị.
- Lỗi trả về từ hàm thuần (đọc file sao lưu) nên trả mã (`errNotJson`...) chứ không trả câu tiếng Việt, để màn hình chọn câu theo ngôn ngữ; giữ cả câu cũ để test cũ vẫn dùng được.
- File vừa có hook vừa có component làm cảnh báo fast refresh: tách hook/context ra `.ts`, component ra `.tsx`.
- Kiểm bằng máy, không bằng mắt: một đoạn quét DOM ở chế độ tiếng Anh tìm ký tự có dấu trong chữ, `aria-label`, `title`, `placeholder` (bỏ qua nội dung bài) tìm ra các chỗ sót như nhãn "Tiếng Việt subtitles".
- Chủ dự án muốn nhớ lâu dài mọi lần "bảo sửa" nên mỗi sửa đổi đều ghi vào file này.

## Nghe liền nhiều bài: sang bài mới phải về đầu danh sách ngay

- **Lỗi:** nghe xong bài 1 (có thẻ cộng điểm), sang bài 2 nhưng màn hình không ở đầu bài; phải đến câu thứ 2 mới cuộn về đúng chỗ.
- **Nguyên nhân:** (1) `window.scrollTo(0, 0)` chạy trong `goToPos` khi danh sách cũ còn trên màn hình, rồi danh sách mới vẽ ra với vị trí cuộn cũ; (2) `time` còn của bài trước nên câu "đang phát" bị tính sai; (3) lần chạm/cuộn tay trong lúc xem thẻ chúc mừng làm tự cuộn bị tạm hoãn sang bài sau.
- **Cách sửa:** khi đổi bài, một effect sau lần vẽ lại đặt lại tạm hoãn cuộn tay, cuộn về đầu và ẩn nút "về câu đang phát"; câu đang phát là -1 cho tới khi trình phát báo `ready`.
- **Bài học:** thao tác cuộn/focus sau khi đổi nội dung phải đặt trong effect chạy sau render, không đặt cạnh `setState`; trạng thái "của bài trước" (time, cờ cuộn tay) phải bị vô hiệu khi đổi bài.

## Chế độ xem phim: hỏi chốt trước, dùng lại dữ liệu và trình phát sẵn có

- **Việc:** màn đen, mỗi lúc một câu (EN trắng, VN vàng) như phụ đề phim. Đã hỏi chốt trước: nút vào ở màn nghe, giữ câu cũ khi có khoảng lặng, theo nút EN/VN hiện có, điều khiển gồm phát/dừng, tốc độ, câu trước/sau, thoát.
- **Cách làm:** không thêm trình phát mới; lớp phủ toàn màn hình dùng chung `player`, `active`, `prefs`. Câu giữ lại khi `active = -1` lưu theo bài (`held`) để sang bài mới không hiện nhầm câu cũ.
- **Bài học:** tính năng "chỉ đổi cách hiển thị" nên đứng trên trạng thái đã có, không nhân đôi trạng thái phát.

- **Chỉnh lại (chế độ xem phim):** bản đầu mình chép nguyên màu trong ảnh tham khảo (nền đen, vàng chói) nên lệch phong cách app. Ảnh người dùng gửi chỉ để tham khảo bố cục, không phải bảng màu. Màn mới dùng biến của app (`--bg`, `--ink`, `--accent`, `--card`, `--line`, `--display`) nên tự theo sáng/tối và đồng bộ với các nút khác.
- **Bài học:** ảnh mẫu từ app khác chỉ lấy ý tưởng; màu, phông, viền luôn lấy từ biến theme của FAM, không viết cứng mã màu.

- **Chế độ xem phim + shadow:** thêm nút mic (bật shadow) và nút hệ số thời gian nói theo ngay trong màn đen, cùng thanh đếm ngược; dùng lại `shadow`, `waiting`, `prefs.shadowFactor` của màn nghe nên không có logic shadow thứ hai. Yêu cầu có chữ lặp/khó hiểu ("thay timer shadow"): mình hiểu là "thêm timer shadow" và nói rõ cách hiểu để người dùng sửa nếu sai.

- **Chế độ xem phim dùng đúng thanh điều khiển của màn nghe:** bản trước mình tự vẽ một thanh nút riêng (mic, hệ số, tốc độ, trước/sau), người dùng muốn giữ nguyên thanh quen thuộc (tốc độ, chế độ lặp, thanh tiến trình, hệ số shadow, mic, 5 giây, bài trước/sau). Cách sửa: không nhân đôi thanh; khi vào chế độ xem phim chính thanh `listen-bar` đó được nâng lên cố định ở đáy, trên lớp màn đen (`over-cinema`).
- **Bài học:** muốn "giữ như màn cũ" thì dùng lại chính phần tử cũ và chỉ đổi vị trí/lớp, đừng vẽ bản mới giống giống.

- **Nút thoát chế độ xem phim tự ẩn:** hiện 1 giây khi vào rồi ẩn, chạm màn hình thì hiện lại 1 giây (như trình xem video). Dùng bộ đếm yêu cầu `exitShown` làm khóa của effect để mỗi lần chạm tự đặt lại hẹn giờ. Vì chạm giờ dành cho việc gọi nút thoát, mình bỏ việc "chạm chữ để phát/dừng" để khỏi dừng nhầm; phát/dừng đã có ở thanh dưới. Nút ẩn vẫn phải tắt `pointer-events` và `tabIndex` để không bấm trúng khi vô hình.

- **Thanh điều khiển dưới cũng tự ẩn trong chế độ xem phim:** dùng chung cơ chế với nút X (`exitVisible`): hiện 1 giây rồi ẩn, chạm màn hình thì hiện lại, bấm vào thanh cũng gia hạn. Thanh không ẩn khi menu tốc độ/shadow đang mở (ẩn lúc đó thì menu biến mất giữa chừng). Dùng `visibility:hidden` để nút ẩn không bấm được và không nhận Tab.

- **Hai thời gian hiện khác nhau:** nút X hiện 1 giây, thanh điều khiển dưới hiện 2 giây (bấm vào thanh 2 giây là đủ để chọn nút). Mỗi phần tử có cờ hiện riêng (`exitVisible`, `barVisible`) nhưng chung một hẹn giờ khởi động lại bằng `exitShown`; đừng dùng chung một cờ khi thời gian khác nhau.

- **Chế độ xem phim: thanh trên và thanh dưới cùng tự ẩn sau 2 giây:** thanh trên (quay lại, EN, VN, xem phim, giao diện, hẹn giờ) cũng được nâng lên trên màn đen và dùng chung hẹn giờ 2 giây với thanh dưới; chạm màn hình hoặc bấm vào thanh thì hiện lại. Không ẩn khi menu tốc độ/shadow/hẹn giờ đang mở. Vì thanh trên đã có chỗ thoát, mình bỏ nút X riêng (nó chồng lên nút giao diện/hẹn giờ ở góc phải): nút xem phim (đang bật) và nút mũi tên quay lại đều thoát chế độ này.
- **Bài học:** yêu cầu nói "cả thanh trên và dưới" là nói tới thanh có sẵn trong ảnh; dùng lại chúng thay vì giữ thêm một nút phụ chồng lên. Khi bỏ một nút đã làm theo lời yêu cầu trước, phải nói rõ với người dùng.

- **Hiểu nhầm phạm vi "tự ẩn thanh" (chế độ xem phim hay màn nghe thường):** người dùng muốn thanh trên và thanh dưới tự ẩn ở **màn nghe thường** (sau 2 giây phát), còn chế độ xem phim giữ như bản trước (nút X hiện 1 giây, thanh dưới 2 giây). Mình đã gắn nhầm vào chế độ xem phim và còn bỏ nút X. Đã hoàn tác (`git revert`) rồi làm đúng chỗ: ở màn nghe thường, khi đang phát, hai thanh mờ đi sau 2 giây; chạm vào màn hình thì hiện lại; tạm dừng thì hiện luôn; menu đang mở thì không ẩn.
- **Bài học:** khi yêu cầu có ảnh của màn nào thì phạm vi là màn đó; nếu một câu có thể hiểu hai nơi (ảnh màn nghe nhưng đang bàn chế độ xem phim) thì hỏi lại trước khi làm, và không tự bỏ nút người dùng chưa bảo bỏ.

- **Hoàn tác "chỉ để thanh timer khi shadow":** người dùng thử thấy không ổn nên đã `git revert` về bản trước (thanh dưới ẩn hẳn sau 2 giây, chạm thì hiện lại). Cách làm cũ (ẩn con trừ `.shadow-strip` bằng CSS) không còn trong code; nếu cần thử lại thì hỏi người dùng muốn thấy gì khi thanh ẩn (timer, hay thanh tiến trình mảnh) trước khi làm.

## Nhạc nền không lời trong chế độ xem phim

- **Đã hỏi chốt trước:** chỉ chế độ xem phim; nhạc đã hạ âm lượng sẵn trong file (iPhone không cho đổi `volume` của audio thường, Web Audio thì có nguy cơ làm ngắt âm thanh khi tắt màn hình); một nút bấm đổi bài lần lượt (tắt → bài 1 → bài 2 → … → tắt); nguồn nhạc mình chỉ gợi ý, người dùng tự tải.
- **Cách làm:** danh sách ở `public/music/index.json` (`id`, `title`, `file`, `credit`), đọc bằng `parseMusic` (bỏ mục sai, trùng, tên file lạ như `../`). Một phần tử `Audio` thứ hai, lặp lại, chỉ chạy khi chế độ xem phim bật và bài nghe đang phát; thoát chế độ hoặc tạm dừng là dừng. Danh sách rỗng thì nút nhạc không hiện.
- **Bài học:** tính năng cần file người dùng tự chuẩn bị thì làm khung chạy được với danh sách rỗng, rồi cho cách thêm file rõ ràng; mức âm lượng chỉnh trong file (kiểm tra trên iPhone thật).

- **Chuẩn bị nhạc nền bằng script, đo thay vì đoán:** `process_music.py` đọc `inbox/music`, cắt tối đa 150 giây, fade vào/ra, chuẩn hóa độ to bằng `loudnorm`, mã hóa mp3 48 kbps (nhạc nền nhỏ nên đủ dùng; 12 bài khoảng 9 MB), đặt tên `music-NN.mp3` và tạo `public/music/index.json`. Mình đo độ to bài học thật bằng ffmpeg (`ebur128`) trước khi chốt mức: bài học khoảng -18 đến -21 LUFS (có bài -27), nên nhạc đặt -32 LUFS, thấp hơn giọng khoảng 12 dB. Lần đầu mình đặt -30 theo ước đoán, đo thấy chỉ thấp hơn bài nhỏ nhất 3 dB nên hạ thêm.
- **Bài học:** mức âm lượng phải đo trên dữ liệu thật; tên bài tự đặt là "Instrumental NN" và ghi tác giả vào `credit` từ tên file Pixabay (đổi trong `index.json` nếu muốn tên hay hơn).

- **Nút nhạc: bấm bật/tắt, giữ để chỉnh âm lượng:** bản đầu bấm là đổi bài lần lượt nên phải bấm 13 lần mới tắt, người dùng không tắt được. Đã đổi: mặc định tắt; bấm lần 1 bật (mỗi lần bật là bài kế tiếp), bấm lần 2 tắt; giữ khoảng nửa giây hiện thanh âm lượng (tự đóng sau 3,5 giây không kéo, hoặc chạm ra ngoài), âm lượng được nhớ (`fam.music.volume`). Cờ `held_` để cú nhả sau khi giữ không bị tính là một lần bấm.
- **Lưu ý iPhone:** `audio.volume` bị iOS bỏ qua nên thanh âm lượng chỉ có tác dụng trên Android và máy tính; trên iPhone vẫn dựa vào mức đã hạ sẵn trong file. Chưa kiểm trên iPhone thật.
- **Bài học:** chu trình "nhiều trạng thái qua một nút" (tắt → bài 1 → … → tắt) làm người dùng không tắt được; nút bật/tắt phải có đúng hai trạng thái, chọn bài đưa sang thao tác khác. Kiểm bằng cách mô phỏng bấm và giữ thật qua Chrome, nhớ rằng lần chạm đầu khi nút đang ẩn chỉ gọi nút hiện ra.

- **Bỏ thanh âm lượng nhạc, làm lại đơn giản:** người dùng muốn nút nhạc chỉ bật/tắt. Đã xóa phần giữ-để-chỉnh-âm-lượng, hàm đọc/ghi âm lượng và test của nó. Mỗi lần vào chế độ xem phim nhạc luôn tắt; bấm bật (bài kế tiếp), bấm tắt, bấm tiếp lại bật. Mức to nhỏ chỉ nằm trong file (đã hạ về -32 LUFS).
- **Bài học:** thêm tính năng phụ (thanh âm lượng, nhận biết giữ) khi người dùng chỉ mô tả bật/tắt làm phức tạp thêm và vẫn bị bỏ; làm đúng phần được nói trước, hỏi trước khi thêm điều khiển mới.

- **Hàng nút trên của chế độ xem phim: nhạc | EN | VN … X:** gom nút nhạc, EN, VN (và X căn phải) vào một hàng `.cinema-top` thay cho các nút đặt tuyệt đối riêng lẻ; cả hàng cùng hiện 1 giây rồi ẩn như trước. EN/VN dùng lại `updatePrefs` của màn nghe nên màn xem phim và danh sách câu luôn đồng bộ. Hàng ẩn dùng `inert` để không nhận chạm lẫn Tab.
- **Bài học:** nút cùng nhóm thì đặt chung một hàng flex, đừng đặt `position: absolute` từng nút (khó thêm nút thứ ba, dễ chồng nhau). Chụp màn hình thật để kiểm bố cục.

- **Một thời gian ẩn chung 2,5 giây:** hàng nút trên của chế độ xem phim và thanh dưới (cả màn nghe thường) cùng ẩn sau `BARS_HIDE_MS = 2500` ms thay vì 1 giây và 2 giây riêng. Một hằng số duy nhất để lần sau đổi một chỗ; các cờ hiện riêng `exitVisible`/`barVisible` vẫn tách nhưng cùng hẹn giờ.

- **Chế độ xem phim khi tắt cả EN và VN:** giữa màn hình hiện logo FAM (dấu `mark` có mầm cây) trong vòng tròn 168 px. Vòng tròn dùng nền `--card`, viền `--line`, độ đậm 0,85; logo dùng sẵn biến `--fam-logo-body`/`--fam-logo-leaf` của bộ thương hiệu nên tự đổi màu theo sáng/tối, không viết cứng mã màu. Điều kiện hiện: không dòng nào được hiển thị (`!(showText || (showSub && subLang))`), nên bài không có bản dịch mà đang bật VN cũng hiện logo thay vì màn trống.
- **Bài học:** màn trống cần một trạng thái "nghỉ" có chủ ý; dùng lại logo/biến thương hiệu có sẵn, kiểm bằng ảnh chụp cả sáng lẫn tối trước khi báo xong.

- **Logo xem phim đổi thành biểu tượng app tròn, quay chậm:** thêm kiểu `disc` cho `FamLogo` (nền tròn `--fam-logo-tile`, chữ A kem `--fam-logo-on-tile`, mầm vàng `--fam-logo-leaf-on-tile`, đúng bộ màu biểu tượng app trong ảnh người dùng gửi) thay vì vòng tròn xám với logo mảnh. Quay 12 giây một vòng, `animation-play-state: paused` khi bài tạm dừng nên dừng tại chỗ chứ không giật về 0 độ (nếu gỡ class animation thì logo nhảy về vị trí đầu). Tắt hẳn khi máy bật "giảm chuyển động" (`prefers-reduced-motion`). Độ đậm 0,9 và bóng đổ nhẹ để dịu mắt ở cả hai theme.
- **Bài học:** ảnh người dùng đưa là mẫu cụ thể thì bám theo mẫu (màu, hình), đừng tự suy diễn lại; mọi màu vẫn qua biến thương hiệu có sẵn.

## Chế độ đặc biệt F / A / M trong chế độ xem phim

- **Đã hỏi chốt trước:** hết vòng thì dừng; F, A, M loại trừ nhau (bấm lại nút đang bật thì về chế độ thường); nút EN/VN hiện đúng trạng thái từng bước và vẫn bấm được (chỉ đổi bước này); không hiện chữ "bước 1/4". Bước shadow của M mình tự chọn **không phụ đề** (nói theo trí nhớ) và nói rõ với người dùng.
- **F** chỉ tắt cộng điểm. **A**: EN → EN+VN → VN → không phụ đề (hiện logo tròn). **M**: như A rồi thêm bước shadow theo tốc độ và hệ số đang cài. Cả ba không đếm lượt nghe, không cộng XP và không lưu vị trí nghe dở (khỏi để thẻ bài báo "dừng ở cuối bài").
- **Cách làm:** logic thuần ở `src/lib/cinemaModes.ts` (có test); `Listen.tsx` giữ `special`, `step`, `stepView` (cái A/M đang hiển thị, `null` = công tắc EN/VN của người dùng, nên không ghi đè cài đặt đã lưu). Mỗi lần âm thanh phát hết (`ended`) mà còn bước thì sang bước sau và phát lại từ đầu. Chặn cộng điểm ở **một chỗ** (`finishLesson` và `save` hỏi `countsListen`) thay vì sửa từng nơi gọi. Thoát chế độ xem phim hay bấm lại nút thì trả shadow về như trước khi vào A/M.
- **Cách kiểm:** Chrome thử nghiệm, chặn `HTMLMediaElement.play` để lấy phần tử âm thanh rồi bắn sự kiện `ended` bằng tay; thấy M đi đúng EN → EN+VN → VN → logo → shadow (mic bật) rồi dừng.
- **Bài học:** muốn kiểm luồng phụ thuộc thời gian dài thì giả lập sự kiện thay vì chờ phát thật; khi mở trình dev bằng thư mục khác (vite chạy nhầm thư mục tạm) cả lần kiểm sẽ sai im lặng, luôn chạy từ thư mục dự án.

- **F / A / M không phụ thuộc nút EN/VN:** đã hỏi chốt: F luôn hiện EN + VN; trong F, A, M các nút EN/VN bị khóa (`disabled`) và chỉ sáng theo cái chế độ đang hiển thị; thoát chế độ thì trả về đúng công tắc EN/VN người dùng đã đặt trước đó (không bị ghi đè vì chế độ dùng `stepView` riêng). Nút khóa vẫn phải sáng rõ (`opacity: 1`), nếu để mặc định của `disabled` thì trông như hỏng. Đã kiểm trên Chrome: tắt cả EN/VN rồi bấm F vẫn hiện cả hai dòng, bấm EN trong F không đổi gì, bấm A hiện EN, bấm A lần nữa về lại đúng trạng thái đã tắt cả hai.
- **Bài học:** bản đầu ("vẫn bấm được từng lượt") là lựa chọn của người dùng nhưng sau khi dùng thử họ muốn chế độ chạy "đúng như đã định"; khi người dùng đổi ý sau lúc thử thì cập nhật quyết định, ghi lại lý do, và hỏi lại những chỗ mới mơ hồ (F hiện gì) thay vì đoán.

## Danh sách phát ở chế độ A / M dừng sau bài đầu

- **Lỗi:** chạy một danh sách phát ở A hoặc M, xong bài đầu thì dừng, không sang bài kế.
- **Nguyên nhân:** lúc làm A/M mình đã hỏi "hết vòng thì làm gì" và người dùng chọn "Dừng lại", nhưng mình áp cho cả danh sách, trong khi câu hỏi chỉ nói về một bài. Với danh sách, "dừng" nghĩa là dừng ở cuối cả danh sách. Cả hai chỗ kết thúc (hết bước cuối của A, hết bước shadow của M) đều `return` thẳng, bỏ qua `afterEnd` mà chế độ thường dùng để chọn bài kế.
- **Cách sửa:** gom thành `endCycle()` dùng `afterEnd(queue.length, pos, repeat)` như chế độ thường: có bài kế thì sang bài đó và bắt đầu lại từ bước 1 (EN, tắt shadow); chế độ lặp một bài thì chạy lại vòng từ đầu; hết danh sách (hoặc chỉ một bài) thì dừng. Kiểm bằng Chrome: chọn 2 bài, bấm A, bắn sự kiện `ended` bằng tay, thấy bài 1 đi hết bốn bước rồi sang bài 2 bắt đầu bằng EN.
- **Bài học:** câu trả lời của người dùng cho một tình huống (một bài) không tự đúng cho tình huống lớn hơn (cả danh sách); khi làm tính năng mới phải thử cả trường hợp danh sách và lặp, không chỉ một bài. Nên nói rõ với người dùng "dừng" nghĩa là gì ở từng trường hợp.

- **Đổi thứ tự bước của M:** từ "EN → EN+VN → VN → không sub → shadow (không sub)" thành "EN → EN+VN → VN → **shadow (hiện EN+VN)** → chạy không phụ đề". A giữ nguyên bốn bước. Vì mỗi chế độ có bảng bước riêng, `viewOfStep` giờ nhận cả chế độ (`viewOfStep(mode, step)`) và bước shadow của M là chỉ số 3 (không còn là bước cuối), nên khi hết lượt shadow phải sang bước kế (`goToStep(step + 1)`) thay vì kết thúc vòng; bước cuối (không phụ đề, shadow tắt) mới gọi `endCycle()`. Kiểm bằng Chrome: M đi đúng 5 bước, bước 4 mic sáng cùng EN+VN, bước 5 hiện logo và mic tắt.
- **Bài học:** khi thứ tự bước là dữ liệu thì đặt trong một bảng (`VIEWS`) và để mọi chỗ khác hỏi bảng; đổi thứ tự chỉ cần sửa bảng và những chỗ giả định "bước shadow là bước cuối". Tìm các giả định kiểu đó trước khi đổi.

## Màn nghe thường: nhạc nền, mũi tên quay lại đặt trước tên bài

- **Đổi bố cục:** hàng trên giờ là nhạc | EN | VN | xem phim … giao diện | hẹn giờ; mũi tên quay lại chuyển xuống đứng trước tên bài ("← Lesson P3"), nhỏ, không viền để không chiếm chỗ. Trước đây nút quay lại nằm đầu hàng trên nên khi bỏ chỗ đó cho nhạc thì phải có chỗ mới cho nó.
- **Nhạc dùng chung ở cả hai màn:** nút nhạc là một hàm `musicButton(className)` dùng cho hàng trên của màn nghe và của chế độ xem phim; trạng thái nhạc (đang bật, bài nào) nằm một chỗ nên bật ở màn này sang màn kia vẫn chạy tiếp. Danh sách bài nhạc tải ngay khi vào màn nghe (không đợi vào chế độ xem phim). Bỏ việc "mỗi lần vào chế độ xem phim nhạc luôn tắt" vì không còn hợp (bật nhạc ở màn nghe rồi vào chế độ xem phim mà tự tắt thì lạ).
- **Bài học:** khi thêm tính năng vào màn thứ hai, đưa phần chung (nút, trạng thái) ra khỏi chỗ ban đầu thay vì chép lại; và rà lại quyết định cũ gắn với màn cũ (ở đây là "nhạc tắt khi vào chế độ xem phim") xem còn đúng không, rồi ghi lại.

## Chế độ xem phim xoay ngang: chữ VN bị cắt

- **Lỗi:** xoay ngang iPhone thì câu dài bị tràn, dòng VN dưới bị cắt mất.
- **Nguyên nhân:** cỡ chữ chỉ tính theo chiều rộng (`5.5vw`), xoay ngang chiều rộng tăng gấp đôi nên chữ to lên trong khi chiều cao chỉ còn khoảng 390 px, lại còn bị hai thanh điều khiển chiếm bớt.
- **Cách sửa:** (1) cỡ chữ lấy cái nhỏ hơn của chiều rộng và chiều cao (`min(5.5vw, 6.5vh)`); (2) khi xoay ngang, khoảng chừa cho thanh dưới giảm từ 230 px còn 150 px; (3) quan trọng nhất: sau mỗi lần vẽ, nếu chữ vẫn tràn (`scrollHeight > clientHeight`) thì thu nhỏ từng 5% (có sàn 40%) bằng biến CSS `--cinema-scale`, chạy lại khi đổi câu, đổi lượt A/M, hoặc xoay/đổi cỡ màn hình. Không dùng `useState` cho hệ số này để tránh vẽ lại thừa.
- **Kiểm bằng Chrome:** giả lập 844×390 với câu dài trong ảnh của người dùng (EN 3 dòng, VN 2 dòng, vừa khít giữa hai thanh); màn nhỏ hơn 640×260 tự thu còn 70% mà không tràn.
- **Bài học:** cỡ chữ theo `vw` thôi chỉ đúng với màn dọc; màn hình xoay thì phải xét cả chiều cao. Nội dung độ dài tùy ý (lời thoại) nên có cơ chế "co vừa khung" chứ không dựa vào chọn một cỡ chữ cố định. Cần thử bằng câu dài thật rồi chụp ảnh, không chỉ câu ngắn.

## Chế độ xem phim xoay ngang: dải xanh hai bên (vùng tai thỏ)

- **Lỗi:** xoay ngang iPhone, hai bên màn đen của chế độ xem phim có hai dải xanh lá.
- **Nguyên nhân:** trang không khai báo `viewport-fit=cover`, nên iOS chừa vùng an toàn (tai thỏ) hai bên và tô nó bằng màu `theme-color` của app (xanh lá).
- **Cách sửa:** thêm `viewport-fit=cover` vào thẻ viewport để trang tràn hết màn; vì vậy mọi màn thường phải tự tránh tai thỏ nên `body` có `padding-left/right: env(safe-area-inset-*)`; riêng chế độ xem phim (`position: fixed; inset: 0`) tràn hết màn, còn các nút và chữ bên trong cũng cộng `env(safe-area-inset-*)` để không nằm dưới tai thỏ. `html` cũng có nền `var(--bg)` để không lộ màu khác khi kéo quá mép.
- **Cách kiểm:** Chrome không có tai thỏ, nhưng giả lập được bằng lệnh `Emulation.setSafeAreaInsetsOverride` (47 px hai bên, ngang 844×390): khung chế độ xem phim rộng đủ 844 px, hàng nút bắt đầu cách mép 59 px. Chưa thử trên iPhone thật.
- **Bài học:** dải màu lạ ở hai bên màn ngang trên iPhone gần như luôn là vùng an toàn chưa được phủ; sửa bằng `viewport-fit=cover` thì phải đồng thời bù `env(safe-area-inset-*)` cho phần nội dung thường, kẻo chữ chui xuống dưới tai thỏ. Thay đổi này ảnh hưởng toàn app khi xoay ngang, nên cần nhờ người dùng thử các màn khác.

- **F có lượt như A và M:** từ "chỉ phát, luôn EN+VN" thành ba lượt EN → EN+VN → VN (vẫn không cộng điểm). Hết lượt VN thì dùng đúng đường kết thúc của A/M (`endCycle()`): bài kế trong danh sách bắt đầu lại từ EN, lặp một bài thì chạy lại vòng, bài cuối hoặc một bài thì dừng. Vì cả ba chế độ giờ đều có bước, `hasSteps` chỉ loại chế độ thường và bảng `VIEWS` có ba hàng F/A/M; hằng `FULL_VIEW` (F luôn hiện hai dòng) không còn dùng nên đã xóa cùng nhánh code riêng của F. Kiểm bằng Chrome: bắn `ended` bằng tay, F đi EN → EN+VN → VN rồi đứng yên.
- **Bài học:** khi một chế độ đổi từ "không có bước" sang "có bước" thì cái đơn giản nhất là đưa nó vào cùng bảng dữ liệu với các chế độ còn lại và xóa nhánh đặc biệt, thay vì thêm nhánh nữa. Lần này mình vẫn nói rõ cho người dùng: F vẫn bị khóa nút EN/VN như A, M.

## F / A / M: câu trôi, thấy câu trước và câu sau

- **Đã hỏi chốt trước:** chỉ áp dụng khi lượt có EN (lượt chỉ VN vẫn hiện một câu như cũ); 1 câu trước và 1 câu sau; câu đang phát sáng và to, hai câu bên mờ và nhỏ hơn; lượt không phụ đề giữ logo. VN (lượt EN+VN) chỉ hiện dưới câu đang phát, không hiện dưới câu mờ, cho đỡ rối (mình tự chọn và báo người dùng).
- **Cách làm:** vẽ cả danh sách câu trong một khung cắt (`.cinema-viewport`), phần xa mờ hoàn toàn và ẩn; sau mỗi lần vẽ, `useLayoutEffect` đo vị trí câu đang phát rồi trượt danh sách bằng `translateY` cho câu đó nằm giữa khung (có hiệu ứng 0,45 giây, tắt khi máy bật giảm chuyển động). Cùng effect đó thu nhỏ chữ (`--cinema-scale`) cho tới khi ba câu trước/nay/sau vừa khung, nên xoay ngang vẫn vừa. Gán thẳng vào `style` thay vì `useState` để tránh vẽ lại.
- **Logo lệch:** logo nằm trong khung chữ có chừa chỗ cho hai thanh (trên 56 px, dưới 230 px) nên bị lệch lên. Khi các thanh ẩn thì thấy rõ. Đã đưa logo ra ngoài khung chữ, đặt `inset: 0` + `place-items: center` để căn đúng giữa **cả màn hình**; đo bằng Chrome ra đúng tâm (195, 400 trên màn 390×800).
- **Bài học:** phần tử trang trí không nên chia sẻ khung bố cục của chữ; "căn giữa" phải nói rõ là giữa khung nào. Kiểm bằng ảnh chụp ở giữa bài (không chỉ câu đầu) để thấy cả câu trước lẫn câu sau.

- **Làm mượt hiệu ứng trượt câu:** bản đầu trượt hơi giật vì khi đổi câu thì cỡ chữ (`font-size`) và dòng VN của câu cũ/mới đổi tức thì, làm chiều cao các dòng nhảy, mà vị trí trượt tính theo chiều cao sau khi nhảy. Cách sửa: mọi dòng luôn có **cùng cỡ chữ và cùng chiều cao** (dòng VN vẫn nằm đó nhưng `opacity: 0` ở câu mờ); câu bên cạnh chỉ thu nhỏ bằng `transform: scale(0.72)` và mờ đi, nên bố cục không đổi và cả danh sách trượt lên bằng một `transform` duy nhất với đường cong `cubic-bezier(0.22, 0.61, 0.36, 1)` trong 0,7 giây (vào nhanh, dừng êm). Không chạy hiệu ứng khi máy bật giảm chuyển động.
- **Bài học:** muốn chuyển động mượt thì chỉ animate `transform` và `opacity`; những thuộc tính làm đổi bố cục (cỡ chữ, chiều cao) khiến phép đo vị trí sai. Cái giá: câu mờ còn để lại chỗ trống của dòng VN ẩn nên khoảng cách hơi rộng; nếu muốn gọn hơn có thể ép dòng VN của câu mờ về chiều cao 0 nhưng phải tính lại vị trí trượt cho khớp.

- **Chỉnh lại: mọi câu cùng một cỡ chữ, chỉ cuộn lên và highlight câu đang đọc:** người dùng thấy câu bên cạnh nhỏ hơn không cần thiết. Đã bỏ `transform: scale()` ở câu gần/xa; mọi câu giờ cùng cỡ chữ, chỉ khác độ sáng (câu đang phát sáng rõ, câu gần mờ 0,38, câu xa mờ 0,16 và bị khung cắt). Danh sách vẫn trượt lên bằng một `translateY`. Bỏ luôn transition `transform` ở từng dòng.
- **Bài học:** khi người dùng nói "highlight", họ muốn khác biệt bằng màu/độ sáng chứ không phải kích thước; đừng thêm hiệu ứng thứ hai mà họ không xin.

- **Sửa lại phạm vi: "cùng cỡ chữ" chỉ áp dụng khi chỉ hiện EN:** người dùng chỉ muốn đổi hiệu ứng ở lượt chỉ EN; lượt EN+VN giữ như cũ (câu đang phát to, hai câu bên thu nhỏ 0,72, câu xa ẩn). Mình đã áp dụng cho cả hai lượt vì hiểu "tất cả" quá rộng. Giờ danh sách có thêm class `with-sub` khi đang hiện VN, chỉ class này mới có thu nhỏ.
- **Bài học:** khi yêu cầu chỉnh một hiệu ứng mà đang có nhiều trạng thái dùng chung, hỏi/đoán phạm vi hẹp nhất và chỉ đổi trạng thái được nhắc tới; ví dụ ảnh người dùng gửi kèm thường cho biết trạng thái nào.

- **Chỉ hiện sub VN thì chữ quá nhỏ:** cỡ chữ VN được đặt nhỏ hơn EN vì nó là dòng phụ dưới EN, nhưng khi EN tắt thì VN là chữ chính. Thêm class `vi-only` (khi tắt EN, bật VN) để VN dùng đúng cỡ chữ của EN; vẫn nằm trong vòng thu nhỏ `--cinema-scale` nên câu dài/xoay ngang vẫn vừa khung.
- **Bài học:** cỡ chữ phải theo vai trò hiện tại của dòng (chính/phụ), không gắn cứng theo ngôn ngữ.

- **Chỉ EN mới trôi; EN+VN hiện từng câu:** mình hiểu sai "giữ như cũ" là giữ danh sách trôi có thu nhỏ. Người dùng muốn lượt EN+VN trở về kiểu một câu một lần (EN trên, VN dưới, như ảnh). Giờ `flowing` chỉ bật khi hiện EN mà không hiện VN; đã xóa class `with-sub` và các luật thu nhỏ không còn dùng.
- **Bài học:** "như cũ" nghĩa là kiểu hiển thị trước khi có tính năng mới, không phải bản gần nhất mình làm; khi mơ hồ thì dựa vào ảnh người dùng gửi.

## Nút nhạc biến mất; bật nhạc phát ngẫu nhiên

- **Lỗi:** có lần mở chế độ xem phim thì không có nút nhạc (ảnh iPhone: chỉ EN VN F A M X).
- **Nguyên nhân:** nút chỉ vẽ khi đã đọc xong `music/index.json` (`tracks.length > 0 && ...`). Danh sách đọc một lần lúc mở màn nghe; nếu mạng 4G chập chờn làm lần đọc đó hỏng thì không bao giờ đọc lại, nút biến mất cho tới khi mở lại màn nghe. File này cũng không được service worker lưu nên offline là mất.
- **Cách sửa:** nút luôn hiện. Lần bấm bật nhạc mà chưa có danh sách thì đọc lại rồi mới phát; đọc lỗi thì lần bấm sau đọc tiếp.
- **Phát ngẫu nhiên:** `pickTrack(last, count, random)` chọn bài ngẫu nhiên, không trùng bài vừa phát (trừ khi chỉ có một bài); test bơm `random` để kiểm.
- **Bài học:** nút điều khiển không được phụ thuộc vào một lần tải mạng đã có thể thất bại; luôn hiện và tải lại khi người dùng bấm. Chưa thử trên iPhone thật.

- **Câu trôi chỉ hiện 3 câu, giãn cách rộng hơn:** màn dọc cao nên các câu xa (mờ 16%) cũng lọt vào khung, nhìn rối. Câu xa giờ ẩn hẳn (`opacity: 0; visibility: hidden`) nên chỉ còn câu trước, đang phát, kế tiếp; khoảng đệm mỗi dòng tăng từ 0,45em lên 0,8em. Vòng thu nhỏ chữ đã đo đúng khối ba câu nên vẫn vừa khung.
- **Bài học:** hiệu ứng "mờ dần theo khoảng cách" tùy vào độ cao màn hình; người dùng nói "3 câu" thì cắt cứng ở 3 chứ không dựa vào khung cắt.

## F / A / M: chú thích trước mỗi lượt

- **Yêu cầu:** mỗi lần chuyển lượt ở F / A / M hiện chú thích "Phương pháp luyện nghe của FAM: nghe với sub EN / EN+VN / VN / Shadow...", khoảng 2 giây trước khi chạy bài.
- **Cách làm:** `goToStep` không phát ngay nữa: tạm dừng, tua về 0, hiện lớp phủ `.cinema-caption` (tiêu đề, tên lượt, "A · Lần 2/4"), hẹn giờ `CAPTION_MS` (nay là 3000) rồi mới `play()`. Bài kế tiếp trong danh sách cũng chờ chú thích của lượt 1 (`goToPos(..., captioned)` đặt `autoPlay: false`). Tên lượt lấy từ `stepKind(mode, step)` trong `cinemaModes.ts` (có test). Thoát F/A/M thì hủy hẹn giờ và chú thích.
- **Ngoại lệ:** khi tắt màn hình (`inBackground()`) không chờ, phát luôn vì iOS treo trang không phát và hẹn giờ có thể không chạy.
- **Lint:** khai báo hàm `showCaption` bằng `function` làm cảnh báo `react(purity)` ở `Date.now` của shadow (trình biên dịch React suy sai chuỗi gọi); đổi thành `useCallback` đặt trước `goToStep` thì hết.
- **Kiểm:** Chrome không đầu: chú thích hiện đúng chữ ở lượt 1 và 2, mất sau ~2 giây. Chrome không đầu không tự phát âm thanh nên chưa thấy được âm thanh bắt đầu sau chú thích; chưa thử trên iPhone. Nhạc nền cũng tạm dừng trong 2 giây đó vì nó chỉ phát khi bài đang phát.

- **Rà soát chế độ xem phim (sau khi thêm chú thích):** đọc lại luồng F / A / M. Lỗi thật tìm được: nếu tắt màn hình đúng lúc đang hiện chú thích, iOS có thể không chạy hẹn giờ 2 giây nên bài đứng im. Đã thêm nghe `visibilitychange`: ẩn trang thì bỏ chú thích và phát ngay (dọn listener khi xong, khi thoát F/A/M, khi rời màn). Chưa thử trên iPhone thật.
- **Còn hỏi người dùng:** (1) bấm Tạm dừng trong 2 giây chú thích thì sau 2 giây vẫn tự phát; (2) bấm bài trước/sau (hoặc màn khóa) khi đang ở F/A/M thì giữ nguyên lượt hiện tại, không về lượt 1 và không có chú thích.

- **Chốt hai câu hỏi sau rà soát:** (1) bấm tạm dừng trong lúc chú thích thì chú thích đứng yên chờ người dùng bấm phát (bấm phát thì vào bài ngay). Trong 2 giây đếm ngược nút hiện "Tạm dừng" (vì bài sắp phát), sau khi giữ lại hiện "Phát"; lệnh từ phím cách và màn khoá đi qua cùng hàm `toggle`. Tắt màn hình lúc đang giữ thì không tự phát. (2) Bấm bài trước/sau trong F / A / M: luôn về lượt 1 của chế độ, kèm chú thích (`goStep` đặt lại step 0 và gọi `goToPos(..., true)`).
- **Bài học:** khi hỏi người dùng, chọn lại đúng chỗ mình để hở; câu trả lời là quy tắc nên ghi vào code dưới dạng một chỗ duy nhất (`toggle`, `goStep`) thay vì rải ra nhiều nút. Kiểm bằng Chrome: chú thích còn nguyên sau 2,6 giây khi đã bấm tạm dừng, bấm phát thì mất ngay; chưa kiểm được việc đổi bài vì chỉ thử một bài, và chưa thử trên iPhone.

## Trang Hướng dẫn (Guidance)

- **Yêu cầu:** nút "Hướng dẫn" ở chân trang, cạnh "Giới thiệu và nguồn" và "Ủng hộ"; ghi sơ qua cách dùng app: từ vựng, viết, nghe, chế độ nghe FAM (F / A / M) hiệu quả.
- **Cách làm:** màn mới `Guide` (view `guide` trong `App.tsx`), chữ nằm trong `messages.ts` (`guide.sections`, có cả tiếng Việt và tiếng Anh; nút chân trang tiếng Anh là "Guidance"). Chân trang cho phép xuống dòng khi màn hẹp vì giờ có ba nút.
- **Sai sót tự bắt được:** bản nháp đầu viết "nghe phát âm từng từ" ở phần từ vựng, nhưng màn từ vựng không có phát âm từng từ; đối chiếu `Vocab.tsx` rồi sửa. Tên nút tiếng Anh ("Listen again", "Continue dictation") cũng lấy lại đúng từ `messages.ts`.
- **Bài học:** văn bản hướng dẫn phải đối chiếu với code từng câu; mô tả tính năng theo trí nhớ dễ nói sai. Khi thêm tính năng mới, nhớ cập nhật `guide` trong `messages.ts`.

## Tên bài trước khi phát (chế độ xem phim)

- **Yêu cầu:** trước khi phát một bài, hiện tên bài 2 giây; ở F / A / M chỉ hiện ở lượt đầu tiên.
- **Cách hiểu (mình tự chọn, đã báo người dùng):** chỉ áp dụng trong chế độ xem phim, vì màn nghe thường đã luôn có tên bài. Dùng lại lớp chú thích 2 giây có sẵn: chú thích có thêm trường `title`. Chế độ thường: chỉ hiện tên bài (khi sang bài kế trong danh sách, bấm bài trước/sau, hoặc lặp lại một bài). F / A / M: tên bài nằm trên chú thích phương pháp, chỉ ở lượt 1 (`goToStep` truyền `title` khi `n === 0`; bài kế trong danh sách cũng vậy); các lượt sau chỉ có chú thích phương pháp. Không hiện khi vừa mở chế độ xem phim giữa lúc bài đang phát để khỏi làm ngắt bài.
- **Kiểm:** Chrome không đầu: lượt 1 của A có tên bài + phương pháp, lượt 2 chỉ phương pháp, thoát A thì không còn chú thích. Chưa thử chế độ thường (đổi bài, lặp một bài) và iPhone.
- **Bài học:** khi yêu cầu mơ hồ về phạm vi ("trước khi phát một bài"), chọn cách ít gây phiền nhất và nói rõ để người dùng sửa.

- **Chú thích 2 giây thành 3 giây:** người dùng muốn lâu hơn để kịp đọc (cả chú thích phương pháp lẫn tên bài). Chỉ đổi một hằng `CAPTION_MS` trong `Listen.tsx` từ 2000 lên 3000, và sửa chữ "2 giây" ở trang Hướng dẫn và `TASKS.md`. Bài học: con số hiển thị trong chữ hướng dẫn phải đi cùng hằng số; nên tìm các chỗ viết con số đó khi đổi.

## Tải trước danh sách để nghe offline

- **Vấn đề:** chọn 20 bài rồi tắt mạng thì chỉ phát được bài đã nghe, vì service worker chỉ lưu file khi nó được phát tới.
- **Cách làm:** `prefetchAudio` (`src/lib/offline.ts`) gọi `fetch` đầy đủ từng file âm thanh, lần lượt (bài đang phát để cuối vì player đang tải nó). Service worker có sẵn tự lưu file đi qua nó, nên không thêm đường lưu nào mới; mỗi file chỉ được tính xong khi `caches.match` thấy nó đã nằm trong kho. Vòng tròn `.offline-ring` đầy theo số bài đã xong cộng phần bài đang tải (đọc từng khúc theo `content-length`); đầy kèm dấu tick là xong. Mất mạng: dừng, vòng xám, bấm để tải tiếp hoặc tự tiếp khi sự kiện `online`. Không có service worker điều khiển (bản dev, lần mở đầu) thì không tải và không hiện vòng.
- **Kiểm:** bản build + `vite preview` trong Chrome không đầu: chọn tất cả 274 bài, vòng tăng dần tới 100%, rồi bật chế độ offline, 3 yêu cầu Range tới file âm thanh đều trả 206 từ kho. Có 6 test cho `fraction`/`prefetchAudio` (bài đã có thì bỏ qua, lỗi mạng, file 404, không có worker, hủy). Chưa thử iPhone thật.
- **Cần lưu ý:** danh sách dài tải rất nhiều dữ liệu (274 bài khoảng 296 MB); app không phân biệt wifi hay dữ liệu di động. Đã nói với người dùng để quyết giới hạn.
- **Bài học:** muốn "nghe được offline" thì phải kiểm bằng cách thật sự tắt mạng sau khi tải, không chỉ tin vào thanh tiến độ; và đo kích thước dữ liệu trước khi hứa "tải cả danh sách".

## Header bảo mật và mã băm admin trong bản build

- **Header:** thêm `public/_headers` (Vite chép vào `dist`, Cloudflare Workers đọc). CSP chặt: `default-src 'self'`, script chỉ của trang + một mã băm cho script nội tuyến đặt giao diện, `frame-ancestors 'none'`, `object-src 'none'`; kèm `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `HSTS`. Style và phông cho phép Google Fonts. Mã băm script dễ lệch khi ai đó sửa `index.html`, nên có test (`securityHeaders.test.ts`) tính lại mã băm và so với `_headers`; dùng `?raw` import vì dự án không có `@types/node` (không thêm thư viện).
- **Kiểm:** chạy một máy chủ nhỏ phát `dist` với đúng các header trong `_headers`, mở bằng Chrome không đầu: trang hiện, service worker chạy, chọn 2 bài, màn nghe, vòng tải offline, chế độ xem phim đều không có lỗi CSP; script giao diện chạy (chọn tối thì `data-theme=dark`); thử chèn script nội tuyến lạ thì bị chặn. Đây là máy chủ giả lập trên máy, chưa phải Cloudflare thật: sau khi đưa lên cần `curl -I` để chắc header có mặt.
- **Mã băm khoá admin trong `dist`:** các hằng `ADMIN_KEY_HASH`/`EDITOR_KEY_HASH` vẫn nằm trong bản build vì `isSourcePickerVisible` (mặc định tham số) còn dùng chúng dù công cụ admin đã bị bỏ. Đổi thành `import.meta.env.DEV ? '<mã băm>' : ''` nên bản build chứa chuỗi rỗng; `hasAdminParam` thêm điều kiện `keyHash !== ''` để mã băm rỗng không khớp khoá nào. Kiểm: `grep` hai mã băm trong `dist/assets/*.js` ra 0.
- **Bài học:** `import.meta.env.DEV && ...` ở nơi gọi chưa đủ để bundler bỏ dữ liệu nhạy cảm; hằng số được tham chiếu ở bất kỳ chỗ nào còn sống đều đi vào bản build, nên phải bọc ngay tại nơi khai báo và `grep` kiểm `dist`. Chưa làm: tự phục vụ Google Fonts (để bỏ phụ thuộc Google và CSP gọn hơn).

## Tải trước bài và thư mục yêu thích

- **Đã hỏi chốt trước (3 câu):** (1) công tắc, mặc định tắt, vì iPhone không phân biệt được wifi và 4G; (2) bỏ sao thì giữ bản đã tải; (3) vòng tròn tiến độ cạnh ngôi sao của thư mục và bài.
- **Cách làm:** `favoriteAudio` (thuần, có test) tính danh sách file: bài gắn sao trước, rồi thư mục gắn sao, bỏ thư mục ẩn hoặc có mật khẩu chưa mở. `useFavoriteOffline` dùng lại `prefetchAudio`, thêm tham số thứ ba cho `onProgress` (file vừa xong) để mỗi thư mục tự đếm số file đã sẵn sàng; hook nằm trong Home nên tự dừng khi mở màn nghe (màn nghe có việc tải của riêng nó) và tiếp tục khi quay lại. `OfflineRing` tách ra dùng chung cho màn nghe và Home. Công tắc đặt ở màn Giới thiệu (lưu `fam.offlineFavorites`), có dòng giải thích tốn dữ liệu; trang Hướng dẫn nhắc cách bật.
- **Kiểm:** bản build + `vite preview` trong Chrome không đầu: đặt sao cho thư mục A1 (6 bài) và TOEIC (100 bài) và bật công tắc: vòng của hai thư mục hiện "All 6 / All 100 lessons downloaded", kho âm thanh có 106 file, rồi bật offline vẫn đọc đủ. Chưa chụp được trạng thái đang tải dở (localhost tải quá nhanh) và chưa thử iPhone thật.
- **Giới hạn đã nói với người dùng:** chỉ tải khi app đang mở ở màn hình chính (iPhone không cho tải ngầm); bài đã lưu không tự cập nhật nếu đổi file âm thanh mà giữ nguyên tên.
- **Bài học:** khi một tính năng tốn dữ liệu của người dùng mà nền tảng không cho biết loại mạng, đặt công tắc tắt mặc định và nói rõ chi phí thay vì tự bật.

- **Chỉnh lại chỗ đặt dấu "nghe offline được" của thư mục:** người dùng muốn một hình tròn xanh ngay sau số bài ("A1 | 6 bài | ●") cho **mọi thư mục nghe offline được**, không chỉ thư mục gắn sao. Bản đầu mình đặt vòng cạnh ngôi sao và chỉ khi gắn sao. Giờ `useCachedAudio` dò kho lưu (`caches.match`) cho mọi file của các thư mục mở được; đủ file thì hiện hình tròn xanh đặc có dấu tick (`OfflineRing solid`), thư mục gắn sao đang tải thì hiện vòng tiến độ ở cùng chỗ. Thư mục có file thiếu (nghe dở một phần) không hiện gì để khỏi hứa quá. Kiểm bằng Chrome không đầu: gắn sao A1, A2 và bật công tắc: chỉ A1, A2 có dấu, các thư mục khác không (ảnh chụp đúng ý).
- **Lưu ý:** dấu chỉ hiện ở bản có service worker (bản build đã đưa lên mạng HTTPS hoặc `localhost`); chạy `npm run dev` hoặc mở qua `http://` địa chỉ wifi thì trình duyệt không có kho lưu nên không có dấu nào.
- **Bài học:** khi người dùng mô tả vị trí bằng chuỗi "A1 | 6 bài | icon", đặt đúng thứ tự đó trong cùng một hàng; và "thư mục nào nghe được offline" là một sự thật về dữ liệu trên máy, không phụ thuộc vào sao hay công tắc.

- **Mỗi thư mục có biểu tượng trạng thái offline (người dùng chỉnh lần 2):** ảnh chụp của người dùng không có dấu nào vì họ chạy bản dev (không có service worker nên không có kho lưu âm thanh): không phải lỗi dò kho mà là do bản dev. Chỉnh theo yêu cầu: sau số bài của **mọi** thư mục luôn có một biểu tượng: hình tròn xanh có tick (đủ file), biểu tượng tải xuống (chưa đủ), vòng tiến độ khi đang tải. Biểu tượng tải xuống là nút: bấm thì thêm thư mục vào danh sách "tải ngay" (`manual`) dùng chung `useFavoriteOffline`; trên 30 bài hỏi xác nhận vì tốn dữ liệu (mình tự thêm điều này); khi không có service worker thì nút mờ và chú giải nói rõ chỉ chạy ở bản đã cài trên web. Nút nằm ngoài nút thư mục (không lồng nút trong nút); khe trạng thái rộng 24 px để số bài thẳng hàng.
- **Kiểm:** bản build trong Chrome không đầu, hồ sơ mới: cả 7 thư mục hiện biểu tượng tải; bấm A1 thì thành vòng rồi hình tròn xanh sau vài giây; các thư mục khác vẫn là biểu tượng tải (ảnh chụp đúng ý). Chưa thử iPhone.
- **Bài học:** khi người dùng báo "chưa hiện", kiểm trước môi trường họ đang chạy (dev, http, không có service worker) và nói rõ cho họ, thay vì chỉ sửa code; với tính năng chỉ hoạt động ở một số môi trường, vẫn hiện biểu tượng (mờ, có chú giải) để họ thấy chỗ và hiểu vì sao chưa dùng được.

## Tải luôn nhạc nền để nghe offline

- **Yêu cầu:** tải cả nhạc nền cùng lúc với bài để nghe offline.
- **Cách làm:** `useOfflineMusic(ready)` chạy khi phần bài của một lần tải đã xong (`offline.status === 'done'` ở màn nghe, `favOffline.status === 'done'` ở màn hình chính): đọc `music/index.json`, rồi `prefetchAudio` cho cả 12 file nhạc (~9 MB). Không tính nhạc vào vòng tiến độ hay hình tròn xanh của thư mục để các con số vẫn nói về bài nghe. Service worker thiếu luật cho `music/index.json` (trước đó đi thẳng ra mạng) nên nút nhạc biến mất khi offline: thêm luật stale-while-revalidate vào `public/sw.js`.
- **Không bump `CACHE_VERSION`:** theo ghi chú đầu `sw.js`, đổi số này xóa mọi kho "fam-" cũ, tức là xóa luôn các bài người dùng đã tải. File `sw.js` đổi nội dung là đủ để trình duyệt cài bản mới; người dùng cũ nhận qua thông báo "Có bản mới".
- **Kiểm:** bản build trong Chrome không đầu, hồ sơ mới: bấm tải thư mục A1, đợi, bật offline: `music/index.json` trả 200 với 12 bài, một file nhạc trả 206 từ kho. Chưa đếm đủ 12 file trong kho (đoạn đếm của mình lỗi biểu thức) và chưa thử iPhone.
- **Bài học:** tính năng "offline" phải đi kèm mọi tài nguyên mà tính năng đó cần, kể cả file danh sách nhỏ; kiểm bằng cách tắt mạng thật. Khi sửa service worker thì tránh động tới số phiên bản kho nếu không muốn xóa dữ liệu người dùng.

- **Bỏ vòng tròn tải ở hàng nút trên của màn nghe:** người dùng không cần ô đó (nó chiếm chỗ trong hàng nút). Đã xóa nút và nhãn, bỏ luật CSS riêng của nó; việc tải danh sách vẫn chạy ngầm (hook `useOfflineAudio` giữ nguyên, tự tải lại khi có mạng) và trạng thái xem ở tab Thư mục. Cập nhật lại trang Hướng dẫn (hai ngôn ngữ) và README cho khớp. Bài học: sau khi bỏ một thành phần giao diện, rà lại chữ hướng dẫn nhắc tới nó.
- **Sai sót của chính mình:** khi sửa chữ tiếng Anh trong `messages.ts` bằng lệnh thay chuỗi, mình chèn dấu nháy đơn ("folder's") vào chuỗi đặt trong nháy đơn, làm hỏng cả build và 2 file test; mình đã commit (fa6d034) trước khi chạy lại build rồi mới thấy lỗi, nên sửa bằng commit sau. Bài học: sau MỖI lần sửa chữ, chạy `npm run build` và test rồi mới commit; trong chuỗi dùng nháy đơn tránh dấu `'`.

## Chuyển sang tải offline do người dùng tự bấm

- **Yêu cầu:** bỏ mọi việc tải tự động; người dùng bấm biểu tượng tải của từng thư mục hoặc từng bài (dòng 2 bài: "biểu tượng tải | 64 câu | thời lượng"); tải kèm nhạc nền, nhạc đã có thì không tải lại; chạy nền.
- **Đã bỏ:** tải danh sách khi vào màn nghe (`useOfflineAudio`), tải bài/thư mục gắn sao (`favoriteAudio`, `loadOfflineFavorites`, hook `useFavoriteOffline`), công tắc và nhãn ở màn Giới thiệu. Đổi tên hook còn lại thành `useDownloads(urls)` (chạy khi có file được yêu cầu). Sao yêu thích vẫn dùng để xếp lên đầu danh sách, không còn liên quan tới tải.
- **Cách làm:** Home giữ danh sách `wanted` (các file được yêu cầu trong lượt mở app); `downloadStatus(urls, tên, cỡ)` dùng chung cho thư mục và bài: tải đủ thì hình tròn xanh; đã yêu cầu thì vòng tiến độ; chưa thì nút tải (trên 30 file hỏi xác nhận). Nhạc theo sau khi bài xong (`useOfflineMusic`); bài nhạc đã có trong kho thì `prefetchAudio` bỏ qua.
- **Kiểm:** bản build, hồ sơ mới: lúc đầu kho rỗng (không tự tải), bấm biểu tượng của bài 1 thì bài 1 thành hình tròn xanh, kho có 1 bài + 12 file nhạc + `music/index.json`, các bài khác vẫn là biểu tượng tải (ảnh chụp đúng ý). Chưa thử trên iPhone, chưa thử bấm thư mục lớn (hộp xác nhận).
- **Bài học:** khi người dùng đổi hướng (từ tự động sang chủ động), xóa hẳn đường code cũ thay vì để lại cờ tắt: ít chỗ sai hơn, và nhớ rà lại chữ hướng dẫn nhắc tới tính năng đã bỏ. Mình vẫn gặp lỗi chuỗi có `\n` khi viết file bằng script: dùng hằng `String.fromCharCode(10)` hoặc công cụ ghi file.

- **Biểu tượng tải của bài chuyển lên dòng tên bài:** người dùng muốn thứ tự "ngôi sao | biểu tượng tải | tên bài" (không còn ở dòng 2 cạnh số câu). Đã chuyển lại vào `.title-row` và bỏ lớp `.lesson-meta`. Ảnh chụp cho thấy chữ tên bài lệch nhau 4 px giữa bài đã tải (hình tròn 20 px) và chưa tải (nút 24 px): đặt chiều rộng hình tròn bằng nút (24 px). Bài học: các trạng thái thay nhau trong cùng một khe phải có cùng kích thước, nếu không các hàng không thẳng.

## Đổi mật khẩu thư mục thì các máy đã mở khoá phải bị khoá lại

- **Lỗi:** đổi mật khẩu thư mục "Redo 1" nhưng điện thoại từng mở khoá vẫn vào thẳng. Nguyên nhân: máy chỉ lưu **tên** thư mục khi mở khoá (`fam.folders.unlocked`), không lưu gì về mật khẩu, nên mật khẩu mới không làm mất mở khoá cũ.
- **Cách sửa:** máy lưu `unlockToken` = tên thư mục (chữ thường) + `::` + mã băm mật khẩu lúc mở. `isClosed` so token hiện tại với những token đã lưu; đổi mật khẩu thì mã băm đổi (muối mới) nên token cũ không khớp, thư mục tự khoá lại. Định dạng cũ (chỉ lưu tên) không khớp nên mọi máy phải nhập mật khẩu lại một lần sau khi cập nhật (đã báo người dùng). Phần sao lưu tiến độ vẫn lưu danh sách chuỗi nên không cần đổi định dạng file sao lưu.
- **Kiểm:** 1 test mới (đổi mật khẩu thì khoá lại; định dạng cũ bị hỏi lại) và bản build trong Chrome: định dạng cũ → "password protected"; token đúng mã băm → "unlocked"; token mã băm khác → "password protected".
- **Bài học:** trạng thái "đã mở khoá" phải gắn với phiên bản bí mật mà nó mở (mã băm), không chỉ với tên; mọi chỗ lưu quyền truy cập cục bộ nên có cách thu hồi khi bí mật đổi. Chỉ là khoá mềm: người biết đường dẫn vẫn tải thẳng được file.

## Nút "về câu đang phát" bị thanh điều khiển che mất một nửa

- **Lỗi:** trên iPhone, nút tròn (biểu tượng ngắm) giúp cuộn về câu đang phát nằm nửa dưới thanh điều khiển, chỉ thấy nửa trên (ảnh của người dùng).
- **Nguyên nhân:** `.jump-btn` đặt `position: sticky; bottom: 150px`, tức là con số cố định, trong khi thanh điều khiển cao hơn thế: có hai hàng nút, `padding-bottom: 28px` cộng vùng an toàn của iPhone (khoảng 34 px), nên cao hơn 180 px. Nút nằm dưới đỉnh thanh nên bị thanh (z-index cao hơn) che.
- **Cách sửa:** đo chiều cao thật của thanh bằng `ResizeObserver` (`barRef`), ghi vào biến CSS `--listen-bar-h`, và đặt nút ở `bottom: calc(var(--listen-bar-h) + 14px)`, vẫn `align-self: center` nên nằm giữa chiều ngang. Thanh đổi chiều cao (xoay màn hình, mở menu, vùng an toàn) thì nút theo.
- **Kiểm:** Chrome không đầu, 390×800, giả lập vùng an toàn dưới 34 px: thanh cao 181 px, nút cách đỉnh thanh đúng 14 px, tâm nút ở giữa (195 / 195), ảnh chụp thấy nút trọn vẹn. Chưa thử iPhone thật.
- **Bài học:** đừng đặt khoảng cách cố định (px) cho thứ nằm sát một thanh có chiều cao thay đổi theo máy; đo thanh rồi đặt theo. Khi thêm hoặc đổi padding cho thanh, nhớ rà các phần tử nằm trên nó.

## Màn nghe: thanh trên và dưới cũng tự ẩn khi đang tạm dừng (sau 5 giây)

- **Yêu cầu:** ở màn nghe thường, khi bài đang tạm dừng (ảnh người dùng: nút phát, chưa nghe), sau 5 giây không chạm thì ẩn thanh trên và dưới; khi đang phát vẫn như cũ. Người dùng nói "2s" cho trường hợp đang phát, nhưng mình giữ hằng `BARS_HIDE_MS = 2,5 giây` vì trước đó chính họ đã yêu cầu thống nhất 2,5 giây; mình nói rõ điều này để họ sửa nếu muốn đúng 2 giây.
- **Cách làm:** bỏ điều kiện "chỉ ẩn khi đang phát" (`hides`); độ trễ là `hideAfter` = 2,5 giây khi đang phát hoặc ở chế độ xem phim, 5 giây (`BARS_HIDE_PAUSED_MS`) khi tạm dừng. Chạm màn hình (`pointerdown`) đánh thức thanh ở mọi trạng thái. Trạng thái đầu của `barVisible` là true để màn nghe không nhấp nháy ẩn một khung hình lúc vào.
- **Thêm để tránh lỗi:** khi tạm dừng mà thanh đang ẩn, cú chạm đánh thức thanh lại rơi xuống câu nằm dưới (thanh ẩn bằng `visibility`), làm câu đó phát luôn. Nên cú nhấp đầu tiên sau khi thanh ẩn (lúc tạm dừng) bị chặn ở pha capture (`swallowClickUntil`); cú chạm thứ hai mới bấm câu như bình thường. Khi đang phát vẫn giữ nguyên hành vi cũ.
- **Kiểm:** Chrome không đầu: tạm dừng, 1 giây và 4 giây chưa ẩn, 5,8 giây đã ẩn cả hai thanh; chạm vào câu lúc ẩn: 0 lần bấm câu và thanh hiện lại; chạm lần hai: 1 lần bấm; không chạm thêm 5,6 giây thì lại ẩn. Chưa thử iPhone và chưa thử lại phần đang phát sau thay đổi này (logic chung không đổi).
- **Bài học:** khi cho thanh tự ẩn ở trạng thái tạm dừng, phải tính đến cú chạm đánh thức rơi xuống phần tử bên dưới; hai yêu cầu về thời gian khác nhau của cùng một người (2 giây và 2,5 giây) nên hỏi lại hoặc nói rõ mình chọn con số nào.

## Máy tính (laptop): khoảng cách giữa các dòng ở chế độ xem phim

- **Yêu cầu:** trên laptop (ảnh người dùng, màn rộng ~1900 px) các dòng F / A / M còn sát nhau; cần giãn ra. Người dùng nhắc ghi lại: app cũng được dùng trên máy tính, không chỉ điện thoại.
- **Cách sửa:** `.cinema-line` có khoảng đệm dọc `0.8em` cho điện thoại; thêm `@media (min-width: 900px) and (hover: hover)` đặt `1.25em`. Phần vừa khít chữ (`--cinema-scale`) và vị trí câu đang phát đo theo chiều cao thật nên tự theo, không cần sửa thêm.
- **Bài học:** cỡ chữ bị chặn trên (42 px) còn màn thì rộng, nên trên máy tính khoảng cách tính theo `em` trông chặt hơn. Mỗi lần chỉnh giao diện phải nghĩ cả hai: điện thoại dọc/ngang và laptop; kiểm bằng ảnh chụp cả khung ~390 px và ~1900 px.

## Luyện viết: biểu tượng phụ đề EN cạnh biểu tượng gợi ý

- **Yêu cầu:** thêm nút "hiện câu tiếng Anh" đứng cạnh bóng đèn gợi ý (thứ tự: phụ đề | bóng đèn). Bấm thì đáp án EN hiện ở vùng trống phía trên; kiểm tra xong thì vùng đó hiện điểm và đáp án như cũ. Bấm Tiếp sang câu mới thì vùng đó hiện bản EN của câu trước. Mình hỏi lại một điều chưa rõ, người dùng chọn: **chỉ hiện khi nút đang bật**.
- **Cách làm:** `enMode` = `off` | `current` | `previous`. Bấm nút: tắt ↔ `current` (đáp án câu đang làm). Bấm Tiếp khi đang bật thì chuyển sang `previous` (lưu `previousText`), giữ bật cho tới khi bấm lại. Vùng trống (`practice-stage`) ưu tiên kết quả sau khi kiểm tra, rồi mới tới dòng EN. Câu trước hiện nhạt hơn đáp án.
- **Bài học:** yêu cầu có hai nghĩa ("hiện đáp án câu này" và "hiện câu trước") thì hỏi một câu để chốt trước khi viết, thay vì đoán.

- **Sửa lại (người dùng xem ảnh):** họ muốn hiện **tất cả các câu từ đầu tới câu vừa làm**, không chỉ câu trước. Mình đã hiểu thiếu chữ "các câu" ở yêu cầu đầu. Danh sách `practice-en-list` hiện các câu 1..i, câu mới nhất đậm nhất, tự cuộn xuống cuối; bỏ `previousText`. Bài học: câu "bản EN câu trước, cứ thế tiếp tục" có thể là dồn lại cả chuỗi, lần sau hỏi rõ "một câu hay cả danh sách".

- **Sửa lần 2:** vào lại bài đang làm dở (câu 4/12) rồi bật phụ đề thì thấy đáp án câu đang gõ, người dùng muốn thấy các câu trước. Nguyên nhân: lần bấm đầu luôn vào chế độ `current`. Nay bấm theo vòng: tắt → các câu trước (nếu đã có câu trước) → đáp án câu đang gõ → tắt; ở câu đầu tiên: tắt → đáp án → tắt. Bài học: trạng thái bắt đầu của một nút phải đúng với cả lúc vào giữa chừng, không chỉ lúc làm từ câu đầu.

- **Gỡ chế độ đáp án câu đang gõ:** người dùng nói nút phụ đề chỉ để xem các câu trước, không bao giờ để xem đáp án câu đang gõ (mình đã thêm bước đó vì hiểu nhầm yêu cầu đầu và còn giữ lại ở lần sửa 2). Nay chỉ còn bật/tắt (`showDone`): bật thì hiện các câu đã làm; ở câu đầu tiên chưa có câu nào nên vùng trống để trống. Bài học: khi người dùng mô tả hai trạng thái và tôi thêm trạng thái thứ ba "cho đủ", dễ làm lộ đáp án; chỉ làm đúng điều được nói.

## Tab Từ vựng (tổng hợp từ vựng của các bài)

- **Yêu cầu:** thêm một tab thứ tư (biểu tượng quyển sách) gom từ vựng của mọi bài đang mở, có thanh lọc để tìm và nút nghe phát âm từ.
- **Cách làm:** `src/lib/vocabIndex.ts` (`collectVocab` gom theo từ, không phân biệt hoa thường; từ trùng ở nhiều bài thành một dòng, gộp nghĩa khác nhau, tối đa 2 ví dụ, danh sách bài chứa từ; `filterVocab` tìm theo từ hoặc nghĩa, bỏ dấu). `src/components/Words.tsx`: ô tìm, đếm, thẻ từng từ, hiện 50 từ một lần với nút "Hiện thêm" (khoảng 6.600 từ khác nhau), bấm tên bài thì vào nghe. Phát âm dùng giọng của máy (`speechSynthesis`, `en-US`) qua `lib/tts.ts`; không có giọng thì ẩn nút loa. Chỉ lấy từ của các thư mục đã mở.
- **Sửa khi kiểm:** ban đầu ô tìm cũng khớp tên bài, nên gõ "routine" ra cả "balance" (vì bài của nó tên "Daily Routine"). Bỏ tên bài khỏi điều kiện tìm; có test.
- **Kiểm:** Chrome không đầu 390×800: 6.657 từ, gõ "routine" còn 33 từ, ảnh chụp thẻ từ đẹp. Chưa thử nghe phát âm (không có loa trong môi trường kiểm) và chưa thử iPhone.
- **Bài học:** ô tìm trong danh sách phải chỉ khớp những gì người dùng nghĩ mình đang tìm; kiểm bằng một từ thật trên dữ liệu thật mới thấy kết quả lạc.

- **Chỉnh giao diện tab Từ vựng (đề xuất của người dùng):** (1) chỉ hiện biểu tượng kính lúp, bấm mới mở ô gõ; kéo xuống thì hàng kính lúp + ô gõ đứng yên ở đầu màn (`.words-search` dùng `position: sticky; top: 0` với nền che chữ cuộn bên dưới); đóng ô tìm thì xoá chữ đã gõ. (2) Mỗi từ có biểu tượng (i), bấm mới hiện danh sách các bài chứa từ (các bài xếp dọc, bấm để nghe); bỏ giới hạn 3 bài vì nay đã ẩn mặc định. Kiểm: Chrome không đầu, cuộn xuống 500 px thì hàng tìm kiếm ở y = 0. Bài học: danh sách dài thì công cụ tìm phải đứng yên; thông tin phụ (tên bài) nên ẩn sau một biểu tượng cho thẻ gọn.
- **Lưu ý khi kiểm:** script chụp ảnh chạy từ thư mục dự án làm rơi `words.png` vào gốc dự án (đã chuyển đi, không commit); luôn ghi ảnh bằng đường dẫn tuyệt đối ngoài dự án.

## Từ vựng yêu thích (ngôi sao) và bộ lọc yêu thích

- **Yêu cầu:** mỗi từ có thêm ngôi sao sau biểu tượng loa và (i) (thứ tự loa | i | sao), và thêm nút lọc chỉ hiện từ yêu thích.
- **Cách làm:** từ yêu thích nằm chung trong `Favorites.words` (chữ thường, tối đa 5.000), nên tự được lưu trong `fam.favorites` và tự vào bản sao lưu tiến độ; `toggleWord` bật/tắt. Hàng cố định ở đầu gồm kính lúp và nút sao lọc (đứng cạnh nhau, ô gõ mở ra bên phải). Lọc sao kết hợp với ô tìm; không có từ nào được gắn sao thì hiện câu hướng dẫn thay vì "không tìm thấy".
- **Kiểm:** 1 test mới cho `toggleWord`, các test cũ cập nhật thêm `words: []`; Chrome không đầu: lọc khi chưa có sao hiện câu hướng dẫn, gắn sao lưu `{"words":["a bit"]}`, lọc ra 1 từ, ảnh chụp đủ loa | i | sao. Chưa thử iPhone.
- **Bài học:** khi thêm trường vào kiểu dữ liệu đã lưu và sao lưu, cho trường đó luôn có mặt (mảng rỗng) và đọc được bản cũ không có nó, rồi sửa các test so sánh nguyên khối.

- **Đổi chỗ nút ở tab Từ vựng:** hàng cố định ở đầu nay là ngôi sao yêu thích | kính lúp | ô gõ (trước là kính lúp | sao). Chỉ đổi thứ tự trong `Words.tsx`, không đổi hành vi.

- **Ngôi sao ở màn Từ vựng của từng bài:** thêm nút sao ở đầu mỗi từ EN; dùng chung `Favorites.words` (qua `toggleWord`, `saveFavorites`) với tab Từ vựng, nên sao ở đâu cũng đồng bộ: màn này đọc lại từ localStorage khi mở, còn Home được dựng lại khi quay về nên tab Từ vựng thấy ngay. Phiên âm lùi 30 px cho thẳng với chữ. Bài học: một dữ liệu hiện ở hai màn thì lưu một nơi duy nhất và để mỗi màn đọc lại khi mở.

## Tab Từ vựng chậm khi bấm sao và khi gõ tìm (đo và sửa)

- **Yêu cầu:** bỏ dòng "6657 từ"; đo độ trễ khi tra từ và bấm yêu thích. Dòng đếm chỉ còn câu báo khi danh sách trống / không tìm thấy.
- **Đo (bản build thật, Chrome không đầu, 390 px, giả lập CPU chậm gấp 4 lần):** bản đầu bấm sao mất **1–2 giây** ngay cả CPU thường. Nguyên nhân: mỗi lần bấm sao làm Home vẽ lại, và Home tạo mới danh sách bài đang mở, nên `collectVocab` gom lại 11.000 mục và sắp xếp (bằng `localeCompare`, chậm) mỗi lần.
- **Sửa:** (1) Home dùng `useMemo` cho `openList` (một danh sách cho mỗi lần đổi danh mục/khoá, không phải mỗi lần vẽ); (2) `collectVocab` dùng một `Intl.Collator` và tính sẵn khoá tìm kiếm (`keys`) cho mỗi từ, nên lọc chỉ là `includes`; (3) mỗi thẻ từ là `memo` với hàm xử lý ổn định (`WordCard`), bấm sao chỉ vẽ lại thẻ đó; (4) `useDeferredValue` cho chữ gõ: ô gõ trả lời ngay, danh sách theo sau; (5) mỗi lần hiện 30 từ thay vì 50; (6) bấm sao ở Home dùng cập nhật dạng hàm để hàm xử lý không đổi.
- **Kết quả (CPU chậm 4 lần):** bấm sao 70–100 ms → 35–65 ms; gõ một chữ 330–515 ms → 30–75 ms; xoá ô tìm 430 ms → 36 ms; CPU thường mọi thao tác ≈ một khung hình (33 ms). Chưa đo trên điện thoại thật.
- **Bài học:** (a) đo trên **bản build**, không phải máy chủ phát triển: lần đo đầu của mình vô tình chạy trên máy chủ dev còn mở ở cổng cũ và số liệu lệch rất nhiều; luôn kiểm tra cổng đang chạy bản nào (tên file `assets/index-*.js`). (b) Danh sách lớn: gom dữ liệu một lần (`useMemo` với đầu vào ổn định), tính sẵn chuỗi tìm kiếm, `memo` cho thẻ, và trì hoãn việc vẽ danh sách khi gõ.

## Nút Chép chính tả ngay trong màn nghe

- **Yêu cầu:** thêm biểu tượng Writing (bút) cạnh tên bài ở màn nghe, nghe xong bấm vào để luyện chép chính tả.
- **Cách làm:** `Listen` nhận thêm prop `onDictate(lesson)`; nút bút (`.writing-btn`) nằm bên phải tên bài, gọi hàm `dictate` có sẵn của `App` (cùng đường với nút bút ở danh sách bài: tiếp tục chỗ dang dở nếu có, tính XP cả bài). Dùng bài đang phát (`current.lesson`), nên khi nghe nhiều bài liên tiếp thì chép đúng bài đang hiện. Nút luôn hiện, không cần nghe xong mới bấm.
- **Kiểm:** bản build trong Chrome không đầu: màn nghe có nút bút, bấm thì mở màn luyện viết đúng bài ("Lesson 1: Welcome!"). Chưa thử iPhone. Thoát luyện viết thì về trang chủ (chưa quay lại màn nghe).
- **Bài học:** tính năng đã có ở một màn thì dùng lại đúng hàm đó cho chỗ mới, để cùng một hành vi (tiếp tục, XP) ở mọi nơi.

## Màn kết quả luyện viết: bốn nút biểu tượng

- **Yêu cầu:** màn "Hoàn thành bài học" thêm biểu tượng nghe và biểu tượng từ vựng (đưa về màn nghe và màn từ vựng của bài), và đổi "Luyện lại" / "Về trang chính" thành biểu tượng.
- **Cách làm:** `Result` nhận `onListen` và `onVocab` (tuỳ chọn). Hàng nút (`.result-actions`, bốn nút đều nhau): làm lại (`UndoIcon`, nút chính) | nghe (`HeadphonesIcon`) | từ vựng (`BookIcon`) | trang chủ (`HomeIcon`, biểu tượng mới). `App` chỉ truyền `onListen` khi bài có âm thanh (không phải bài đọc bằng giọng máy `tts`), và `onVocab` khi bài có từ vựng, nên bài không có thì nút tự ẩn. Chữ chuyển thành `aria-label` và `title` (thêm `result.listen`, `result.vocab`).
- **Kiểm:** bản build trong Chrome không đầu: chép hết bài bằng nút Bỏ qua tới màn kết quả; bài thử không có từ vựng nên chỉ có 3 nút (làm lại, nghe, trang chủ), bấm nút nghe mở màn nghe. Chưa chụp bài có từ vựng (4 nút) và chưa thử iPhone.
- **Bài học:** nút điều hướng tới màn khác chỉ nên hiện khi màn đó có nội dung; chữ trong nút biểu tượng phải còn ở `aria-label` cho người đọc màn hình.

- **Nút Writing ở màn Từ vựng của bài:** thêm nút bút (chép chính tả) đứng trước nút nghe ở đầu màn (Writing | Listening), dùng lại hàm `dictate` của `App` và chữ `listen.writing`. Bấm thì vào luyện viết đúng bài đang xem từ vựng.

## F / A / M: chỉ hiện từng câu, bỏ chế độ 3 câu trôi

- **Yêu cầu:** ở chế độ nghe F A M khi chỉ hiện sub EN, hiện từng câu một (bỏ kiểu 3 câu có câu trên và câu dưới mờ).
- **Cách làm:** gỡ hẳn chế độ trôi (`flowing`, vòng thu nhỏ cho 3 câu, danh sách `.cinema-flow` trượt, các lớp `.cinema-line / .near / .far`, khoảng cách rộng hơn cho laptop vì chỉ dành cho kiểu cũ), thay vì để lại mã chết. Mọi tổ hợp EN / VN / EN+VN đều dùng chung một cách hiện: một câu ở giữa, vẫn tự thu nhỏ cho vừa khung.
- **Kiểm:** bản build trong Chrome không đầu, F + chỉ EN: một dòng "Hi, are you Anna?" ở giữa, không có câu nào khác.
- **Lỗi của mình khi làm:** xoá khối CSS bằng cách cắt tới dấu `}` đầu tiên làm sót một dấu `}` ngoài khối, bản build lỗi ("Invalid empty selector") nhưng 464 test vẫn qua vì test không dựng CSS. Mình suýt không thấy vì chỉ in dòng cuối của lệnh build. Bài học: sau mỗi lần xoá CSS phải chạy build và đọc dòng "built in"/"failed" chứ không chỉ chạy test; khi xoá một khối có `{ }` lồng nhau thì tìm dấu đóng đúng cấp.

## Một phím tắt "Nghe lại" thống nhất: bấm Alt

- **Lỗi / yêu cầu:** gợi ý của nút nghe lại lúc hiện "Shift+F1", lúc "Alt+R". Nguyên nhân: phím tắt từng sửa được và lưu trong `localStorage` (`fam.shortcut`), máy nào đã đổi thì hiện phím đã lưu, máy khác hiện mặc định Alt+R. Người dùng muốn một phím chung trên máy tính: bấm Alt thì nghe lại.
- **Cách làm:** bỏ hẳn `shortcut.ts` (phím tuỳ chỉnh và dữ liệu đã lưu); thay bằng `altTap.ts`: "bấm Alt một mình" tính khi nhả Alt mà giữa chừng không có phím nào khác, không có cú nhấp chuột/chạm, cửa sổ không mất tiêu điểm và không giữ Ctrl/Shift/Meta. Nên Alt+Tab, Alt+R, Alt+← không làm phát lại. Chọn lúc nhả (không phải lúc nhấn) để không phát nhầm khi dùng tổ hợp Alt; `preventDefault` để trình duyệt không nhảy vào thanh menu. Gợi ý nút luôn là "Phím tắt: Alt" cho mọi máy (cả khi giá trị cũ còn trong máy).
- **Kiểm:** 5 test cho `createAltTap`; bản build trong Chrome không đầu (gửi phím thật): bấm Alt → phát 1 lần, Alt+R → không phát thêm; gợi ý "Shortcut: Alt". Chưa thử trên Mac (phím Option) và trình duyệt Firefox/Safari.
- **Bài học:** một tuỳ chọn đã bị gỡ khỏi giao diện nhưng giá trị lưu cũ vẫn có tác dụng sẽ làm các máy khác nhau; khi gỡ tính năng cấu hình thì bỏ luôn đường đọc giá trị cũ.

## Bỏ "Lesson P1 :" … khỏi tiêu đề bài ở thư mục Podcast

- **Yêu cầu:** bỏ phần "Lesson P1 :", "Lesson P2 :"… trong tên 20 bài Podcast (`public/lessons/podcast.json`), chỉ còn tên bài.
- **Vấn đề kèm theo:** nút sắp xếp mới/cũ (`sortByLessonOrder`) dựa vào **số trong tiêu đề** để biết thứ tự; bỏ tiêu đề thì thứ tự sẽ thành theo bảng chữ cái. Cách xử lý: gán `order` = số cũ (1..20) cho từng bài Podcast, và `sortByLessonOrder` dùng `order` khi **mọi** bài trong danh sách đều có `order`, ngược lại vẫn dùng số trong tiêu đề (điều kiện "mọi bài" để so sánh nhất quán). Việc này còn sửa luôn việc "P2 đứng đầu" trong danh sách mặc định: bài P2 có `order: 9` lẻ loi nên được xếp trước các bài chưa có `order`; nay cả 20 bài có `order` 1..20 nên xếp đúng P1, P2, P3…
- **Kiểm:** thêm test cho sắp xếp theo `order` (cả trường hợp có một bài thiếu `order`); xem danh sách trong bản build.
- **Bài học:** trước khi xoá một phần của tiêu đề, tìm xem có chỗ nào đang dùng nó làm khoá sắp xếp. Các thư mục khác (IELTS, TOEIC, A2) cũng có vài bài mang `order` lẻ loi (ví dụ IELTS bài đầu `order: 9`) làm bài đó nổi lên đầu danh sách; nên rà lại khi có dịp.

## Tab "Thành tích": bài đã học theo ba mục Từ vựng | Nghe | Viết

- **Yêu cầu:** thêm tab Thành tích (biểu tượng cúp, đứng sau tab Từ vựng) với ba mục nhỏ, mỗi mục liệt kê các bài đã học hoặc đã làm.
- **Quyết định (đã hỏi người dùng):** Từ vựng = bài đã đọc hết từ vựng (`fam.vocab.read`); Nghe = bài đã nghe hết ít nhất 1 lần (`listens[id].count > 0`, mới nhất trước, hiện số lần và ngày); Viết = bài chép chính tả đã đạt điểm (`lessonsDone`, hiện điểm cao nhất và ngày). Bấm một bài mở đúng màn tương ứng (từ vựng / nghe / chép chính tả).
- **Cách làm:** `Achievements.tsx` (mới) nhận danh sách bài đang mở (`openList` và bài của người dùng), `progress` và tập `vocabRead`; không tạo dữ liệu mới. Thêm `TrophyIcon`, chữ `ach.*` và `tabs.achievements` (vi/en), tab `achievements` trong `LISTEN_TABS` (test `homeTabs` và `stepTab` cập nhật).
- **Kiểm:** bản build trong Chrome không đầu với dữ liệu giả cho một bài thật: cả ba mục hiện đúng bài, số lần nghe, điểm, số từ. Chưa thử iPhone.
- **Giới hạn:** mục Từ vựng chưa có ngày vì `vocab.read` chỉ lưu id, không lưu thời điểm.
- **Môi trường:** lần chạy này `vitest run` mặc định báo "Cannot read properties of undefined (reading 'config')" ở cả 42 file, kể cả khi bỏ hết thay đổi của mình (không phải lỗi mã); `--pool=vmForks` chạy bình thường (466 test qua). Chưa rõ nguyên nhân gốc.

## Thành tích: bài lặp và dòng "Điểm cao nhất" lọt vào mục Nghe

- **Lỗi người dùng thấy:** mục Nghe có 3 dòng "Lesson 1: Welcome!", dòng đầu hiện "Điểm cao nhất 98" (thông tin của mục Viết) thay vì số lần nghe và ngày.
- **Nguyên nhân (suy ra, chưa tái hiện được):** danh sách bài ghép bài có sẵn với bài của người dùng; nếu một id xuất hiện hai lần thì cùng một bài hiện hai lần và hai dòng dùng chung `key` của React, nên khi đổi mục React tái dùng dòng cũ và còn sót chữ của mục trước. Catalog có sẵn không có id trùng, nên trùng nhiều khả năng đến từ bài của người dùng.
- **Cách sửa:** gộp theo id trước khi dựng danh sách (mỗi bài một dòng). Build và 466 test qua.
- **Bài học:** `key` phải là duy nhất; khi ghép hai nguồn danh sách thì gộp theo id trước. Nếu còn thấy ba dòng trùng thì ba bài đó có id khác nhau (cùng tên), cần xem lại dữ liệu bài.

## Nút Back: về đúng chỗ đã rời (tab, mục, danh sách, vị trí cuộn)

- **Lỗi người dùng thấy:** ở tab Thành tích, mục Nghe, bấm vào một bài nghe rồi bấm Back thì về tab Thành tích nhưng mục nhảy về "Từ vựng".
- **Nguyên nhân:** Home bị gỡ khỏi màn hình khi mở bài, nên mọi `useState` bên trong mất (mục đang chọn, ô tìm, bộ lọc sao, các thẻ (i) đã mở, số từ đã hiện). Tab và thư mục thì đã được giữ ở `App`, nên chỉ phần bên trong tab bị đặt lại. Ngoài ra mọi màn đều về đầu trang, và Back luôn về trang chủ dù màn được mở từ nơi khác.
- **Rà lại toàn bộ hành vi Back và sửa:**
  - Mục của Thành tích và ô tìm, bộ lọc sao, thẻ (i), "hiện thêm" của tab Từ vựng dùng `useKept` (giữ trong lượt dùng, tải lại trang thì về mặc định), như các bộ lọc của tab Nghe đã làm.
  - Vị trí cuộn của trang chủ được nhớ khi rời và khôi phục khi quay về; màn khác vẫn bắt đầu từ đầu. Chỉ ghi lại khi danh sách trang chủ còn trên màn hình, vì khi gỡ nó trang co lại và trình duyệt tự cuộn, nếu ghi lúc đó sẽ lưu sai.
  - Back quay về màn mà bài được mở từ đó: màn Từ vựng của bài mở từ màn kết quả → Back về màn kết quả; nghe hoặc viết mở từ màn từ vựng → Back về màn từ vựng; nghe mở từ màn kết quả → Back về màn kết quả. Làm bằng trường `from` (tuỳ chọn) trên các màn vocab, listen, practice, result và hàm `goBack`; không có `from` thì về trang chủ như cũ. Nút "Trang chủ" biểu tượng vẫn về thẳng trang chủ.
  - Không đổi: nút ngôi nhà ở thanh trên, Streak, About, Guide, Donate (về About nếu mở từ About), Mới/Review vẫn về trang chủ. Nút bút trên màn nghe vẫn về trang chủ khi thoát (về màn nghe sẽ phát lại từ đầu).
- **Kiểm:** bản build trong Chrome không đầu: Thành tích > Nghe > mở bài > Back → vẫn tab Thành tích, mục Nghe; mục Từ vựng > mở từ vựng > Back → vẫn mục Từ vựng; tab Từ vựng cuộn 500px, mở thẻ (i), bấm bài → nghe (cuộn 0) → Back → cuộn 500, thẻ (i) còn mở. Build, oxlint và 466 test qua (`--pool=vmForks`). Chưa thử từ màn kết quả trong trình duyệt (chưa chép hết một bài) và chưa thử iPhone (cử chỉ vuốt Back của hệ điều hành/nút Back của trình duyệt không đi qua các nút này, vì app chưa dùng lịch sử trình duyệt).
- **Bài học:** mọi màn con mà người dùng quay lại bằng Back phải giữ trạng thái giao diện của màn cha; mỗi khi thêm trạng thái cục bộ vào một tab (mục, bộ lọc, ô tìm) dùng `useKept` ngay từ đầu. Màn mở từ nhiều nơi cần biết nơi mở nó (`from`) chứ không mặc định về trang chủ.

## Thành tích: mục "Thống kê"

- **Yêu cầu:** thêm một mục hiển thị thống kê trong tab Thành tích (mục thứ tư sau Từ vựng | Nghe | Viết).
- **Quyết định:** người dùng chưa nói rõ số liệu nào, nên mình chọn những gì app đã lưu sẵn, không thêm dữ liệu mới: Thói quen (cấp độ, tổng XP, chuỗi ngày, số ngày học trong 7 và 30 ngày gần nhất, tổng số ngày học), Nghe (bài đã nghe, tổng lượt nghe), Từ vựng (bài đã đọc từ vựng), Viết (bài đạt điểm, lượt viết xong, điểm viết trung bình = trung bình điểm cao nhất mỗi bài, câu đã gõ).
- **Cách làm:** hàm thuần `computeStats` (`src/lib/stats.ts`, 3 test: người mới, đếm ngày 7/30 có cả hôm nay, cộng dồn nghe/viết) và mục `stats` trong `Achievements.tsx` (các ô số theo nhóm, lưới 2 cột), biểu tượng `ChartIcon`, chữ `ach.stats / statLabels / group` vi/en. Hàng chip của Thành tích cho phép xuống dòng (`flex-wrap`) khi màn hẹp.
- **Kiểm:** build, 469 test qua (`--pool=vmForks`); bản build trong Chrome không đầu 390px: 4 chip vừa một hàng, 13 ô số. Chưa thử iPhone.
- **Giới hạn:** "Bài đã đọc từ vựng" đếm theo `fam.vocab.read` (id), có thể gồm bài đã bị xoá khỏi catalog; chưa có biểu đồ theo thời gian vì app chỉ lưu danh sách ngày học, không lưu XP theo ngày.

## Thành tích: đổi thứ tự mục và thêm biểu đồ trong Thống kê

- **Yêu cầu:** thứ tự mục thành Thống kê | Nghe | Viết | Từ vựng; trong Thống kê dựng biểu đồ dễ nhìn, mỗi loại một màu.
- **Cách làm:** Thống kê là mục mở đầu (mặc định). Biểu đồ gồm (1) ba thanh ngang "Bài đã học theo loại" (Nghe, Viết, Từ vựng), mỗi loại một màu cố định `--kind-listen` xanh dương, `--kind-write` cam, `--kind-vocab` tím, bộ sáng và bộ tối riêng; số lượng in ngay cạnh thanh nên màu không phải dấu hiệu duy nhất; (2) dải 30 ngày gần đây, mỗi ô một ngày, ô đậm là ngày có học (`recentDays`, có test). Màu chọn theo skill dataviz và chạy `validate_palette.js`: cả hai bộ qua mọi kiểm tra (khoảng cách mù màu >= 25); riêng cam trên nền sáng 2,88:1 (dưới 3:1) nên bắt buộc có nhãn số hiển thị, đã có.
- **Thanh dài** tỉ lệ theo loại nhiều nhất trong ba loại (không phải theo tổng số bài): lúc đầu mình tính theo tổng 279 bài, các thanh chỉ còn một chấm nhỏ nên đổi lại.
- **Giới hạn:** app chỉ lưu danh sách ngày học chứ không lưu loại hoạt động từng ngày, nên dải ngày chỉ dùng một màu chung, chưa tách theo loại. Muốn tách phải lưu thêm dữ liệu theo ngày.
- **Kiểm:** build, 470 test qua (`--pool=vmForks`); ảnh chụp 390px bản build với dữ liệu giả. Chưa xem lại ảnh sau khi đổi cách tính độ dài thanh, chưa thử chế độ tối trên máy thật.

## Thành tích: bốn mục chỉ còn biểu tượng

- **Yêu cầu:** bỏ tên, chỉ để biểu tượng ở Thống kê | Nghe | Viết | Từ vựng.
- **Cách làm:** nút dùng lớp `icon-chip` (tròn, như các nút biểu tượng khác); tên chuyển sang `aria-label` và `title` để người đọc màn hình và gợi ý khi rê chuột vẫn có chữ. Bốn nút nay chỉ chiếm nửa hàng nên hàng không còn cần xuống dòng ở màn hẹp.
- **Kiểm:** build, ảnh chụp 390px. Lưu ý: biểu tượng của Nghe, Viết, Từ vựng trùng biểu tượng trên thẻ bài nên dễ nhận ra.

- **Căn đều bốn nút Thành tích:** hàng nút dùng `justify-content: space-between` (bỏ `flex-wrap`, vì bốn nút biểu tượng luôn vừa một hàng), nên khoảng cách giữa các nút bằng nhau và nút đầu, nút cuối chạm hai mép. Đã kiểm ảnh 390px.

## Thống kê: màu ô ngày theo số kỹ năng đã học

- **Yêu cầu:** trong dải 30 ngày, ngày học đủ 3 kỹ năng là xanh đậm, 2 kỹ năng xanh nhạt, 1 kỹ năng màu cam.
- **Vấn đề:** app chỉ lưu danh sách ngày có học, không lưu học loại gì, nên không thể tô như vậy chỉ với dữ liệu cũ. Đã thêm `Progress.skills` (ngày -> tổng các bit: nghe 1, viết 2, từ vựng 4), ghi bởi `touchDay` trong `recordListen` (nghe), `recordAnswer` và `recordDictationDone` (viết) và hàm mới `recordVocab` (từ vựng, gọi khi cuộn hết danh sách từ vựng của bài, qua prop `onRead` của `Vocab`). Dữ liệu cũ và bản sao lưu cũ đọc bình thường (`skills` mặc định rỗng, mục hỏng bị bỏ); bản sao lưu mới có `skills` vì sao lưu đi qua `parseProgress`.
- **Quyết định mình tự chọn:** (1) đọc hết từ vựng nay tính là ngày có học (giữ chuỗi ngày, vào số ngày học); trước đây không tính. (2) Các ngày học trước khi có tính năng này không biết kỹ năng, hiện màu xám trung tính và chú thích "Chưa rõ kỹ năng" (chỉ hiện khi có ngày như vậy), không đoán là 1 kỹ năng. (3) Màu cam của ô 1 kỹ năng giống màu cam của thanh Viết theo yêu cầu "màu cam"; có chú thích bên dưới nên không nhầm.
- **Kiểm:** 473 test qua (thêm test cho bit kỹ năng, từ vựng đếm là ngày học, dữ liệu cũ/hỏng, `recentDays`); ảnh chụp 390px với dữ liệu giả cho đủ 4 màu; trong trình duyệt mở từ vựng một bài, `fam.prog` có `skills`. Chưa thử iPhone, chưa xem chế độ tối.
- **Bài học:** muốn thống kê theo chiều nào thì phải lưu chiều đó từ sớm; thêm trường vào `Progress` thì phải sửa mọi nơi dựng `Progress` trong test.

- **Màu 2 kỹ năng (chỉnh lại):** trước là xanh trộn 45% với nền nên nhìn gần như xám, dễ nhầm với ô "Chưa rõ kỹ năng". Nay dùng biến `--day-2`: nền sáng `#7cc79c` (xanh lá nhạt rõ, đối lập với xanh đậm `#1F6B45` của 3 kỹ năng); nền tối `#3f9467` (vì ở nền tối màu 3 kỹ năng là xanh sáng `#7CC79C`, nên 2 kỹ năng phải là xanh đậm hơn). Đã chụp cả hai chế độ ở 390px.

- **Màu theo dải mẫu của người dùng (xanh kiểu biểu đồ đóng góp):** 2 kỹ năng `--day-2` = `#86e3a5` (xanh lá nhạt), 3 kỹ năng `--day-3` = `#16a34a` (xanh lá đậm), 1 kỹ năng vẫn cam, chưa rõ vẫn xám. Nền tối đảo cho đúng thứ tự sáng dần: 2 kỹ năng `#2f9e5b`, 3 kỹ năng `#4ade80`. Màu 3 kỹ năng không còn dùng màu chủ đạo (`--accent`) của app. Đã chụp sáng và tối ở 390px.

## Dải 30 ngày: chú thích thiếu ô "Không học" và ô "chưa rõ" dễ nhầm

- **Lỗi người dùng thấy:** trên dải có hai độ xám (nhạt và đậm hơn) nhưng chú thích chỉ có một màu xám "Chưa rõ kỹ năng".
- **Nguyên nhân:** ô xám nhạt là ngày không học (nền), vốn không có trong chú thích; ô xám đậm là ngày có học nhưng chưa ghi kỹ năng. Hai màu xám gần nhau nên nhìn như chỉ khác độ sáng.
- **Sửa:** thêm ô "Không học" vào chú thích; ô "Có học, chưa rõ kỹ năng" đổi sang **sọc chéo** để khác hẳn màu nền chứ không chỉ khác độ sáng. Chú thích nay có đủ năm trạng thái: không học, 3, 2, 1 kỹ năng, chưa rõ (ô chưa rõ vẫn chỉ hiện khi dải có ngày như vậy).
- **Để người dùng tự thử:** thêm `?demo=days` vào địa chỉ thì dải 30 ngày hiện một tháng mẫu lặp đủ năm trạng thái theo thứ tự (không học, 1, 2, 3, chưa rõ) và chú thích đầy đủ, không đụng dữ liệu thật (`sampleDays`, có test). Đã chụp sáng và tối ở 390px.
- **Bài học:** chú thích phải liệt kê mọi màu có trên biểu đồ, kể cả màu nền "không có gì"; hai trạng thái khác nghĩa không được chỉ khác nhau độ sáng của cùng một màu.

## Dải 30 ngày: chỉ còn ba trạng thái

- **Yêu cầu (thay cho bản năm trạng thái):** học đủ 3 kỹ năng là xanh, có học là cam, không học là xám.
- **Cách làm:** ô có `skills === 3` là xanh (`--day-all`), mọi ngày có học còn lại (1 hay 2 kỹ năng, và ngày cũ chưa ghi kỹ năng) là cam (`--day-some`), ngày không học là nền xám. Bỏ màu xanh nhạt, ô sọc chéo và chú thích tương ứng; chú thích còn ba ô: Không học, Có học, Học đủ 3 kỹ năng. Nền tối dùng xanh sáng `#4ade80` và cam `#e76624`. Dữ liệu kỹ năng theo ngày vẫn được ghi như trước, nên sau này muốn chia lại nhiều bậc chỉ cần đổi cách tô. `?demo=days` vẫn dùng được (nay lặp xám, cam, cam, xanh, cam).
- **Kiểm:** build, 474 test qua (`--pool=vmForks`); ảnh chụp sáng và tối ở 390px.

- **Dải 30 ngày, gam xanh:** ngày "Có học" đổi từ cam sang xanh nhạt hơn ngày "Học đủ 3 kỹ năng". Nền sáng: có học `#86e3a5`, đủ 3 `#16a34a`; nền tối (đảo cho sáng dần theo mức): có học `#2f9e5b`, đủ 3 `#4ade80`. Đã chụp cả hai nền ở 390px. Lưu ý: ở nền sáng ô xám (không học) và xanh nhạt (có học) vẫn tách được nhờ sắc xanh, nhưng nếu thấy khó phân biệt có thể làm xám đậm hơn hoặc xanh nhạt đậm hơn một chút.

## Nền tối: màu "Học đủ 3 kỹ năng" phải đậm hơn "Có học"

- **Lỗi người dùng thấy:** ở nền tối, ô học đủ 3 kỹ năng (`#4ade80`, xanh sáng) lại **nhạt/sáng hơn** ô có học (`#2f9e5b`), ngược với nền sáng và ngược ý người dùng (đủ 3 kỹ năng phải là xanh đậm hơn).
- **Nguyên nhân:** mình đảo màu ở nền tối với suy nghĩ "học nhiều hơn thì sáng hơn" (trên nền tối thì sáng = nổi bật), nhưng người dùng đọc "đậm" theo màu xanh đậm ở mọi nền.
- **Sửa:** bỏ hai bộ màu riêng của nền tối; `--day-all: #16a34a` (đậm) và `--day-some: #86e3a5` (nhạt) dùng chung cho cả hai nền, nên đủ 3 kỹ năng luôn là xanh đậm hơn. Đã chụp lại nền tối ở 390px: ô đủ 3 kỹ năng đậm, ô có học nhạt, vẫn tách rõ khỏi nền xám.
- **Bài học:** khi người dùng đã chọn một quy ước màu (đậm = nhiều hơn) thì giữ nguyên ở mọi giao diện, đừng tự đảo theo suy luận riêng cho nền tối; nếu thấy khó nhìn thì hỏi hoặc điều chỉnh độ tương phản chứ không đổi thứ tự.

- **Bốn nút của Thành tích: gần nhau, hình vuông:** bỏ căn đều hai mép (`space-between`), nay xếp sát từ bên trái với khoảng cách 8px (`gap`), mỗi nút 44x44px (đủ chạm) và bo góc nhẹ 10px thay vì tròn. Đã chụp ở 390px.

## Thứ tự tab trang chủ: Gần đây | Thư mục | Nghe | Từ vựng | Thành tích

- **Yêu cầu:** sắp lại thanh tab theo thứ tự Gần đây, Danh sách thư mục, Nghe, Từ vựng, Thành tích.
- **Cách làm:** đổi thứ tự trong `LISTEN_TABS` (`homeTabs.ts`); phím mũi tên trái/phải (`stepTab`) tự theo thứ tự mới. Cập nhật hai test (`LISTEN_TABS` và `stepTab`). Kiểm trong trình duyệt: các tab theo đúng thứ tự mới. 474 test qua.
- **Giữ nguyên:** tab mở mặc định vẫn là Nghe (`defaultTab`), nay nằm ở vị trí thứ ba; nếu muốn mở thẳng Gần đây thì đổi `defaultTab`.

## Tab "Gần đây": chỉ hiện bài làm dở

- **Yêu cầu:** tab Gần đây chỉ hiện bài đang nghe dở hoặc viết dở.
- **Cách làm:** hàm mới `unfinishedLessons` (`homeTabs.ts`) thay `recentLessons`: một bài hiện nếu có vị trí nghe đã lưu (`listens[id].position`) hoặc chép chính tả dở (`resumeDictation`: câu kế tiếp chưa tới hết bài); bài làm xong (nghe hết thì vị trí bị xoá, viết hết thì trạng thái dở bị xoá) tự biến khỏi tab. Xếp theo lần chạm gần nhất, lấy thời điểm muộn hơn nếu bài vừa nghe dở vừa viết dở. Bỏ `recentLessons` cùng test cũ (kể cả chiều "cũ nhất trước" không còn dùng); viết test mới (nghe dở, viết dở, cả hai, đã xong, id lạ). Đổi câu "tab trống" và hai câu hướng dẫn (vi/en) cho khớp.
- **Hệ quả:** bài nghe hết rồi không còn ở Gần đây; muốn xem lại bài đã nghe thì vào Thành tích > Nghe. Lối tắt "tiếp tục nghe/viết" vẫn là nút trên thẻ bài trong tab.
- **Kiểm:** build, 474 test qua (`--pool=vmForks`). Chưa kiểm bằng mắt trong trình duyệt tab Gần đây với dữ liệu nghe dở/viết dở.

- **Gần đây: bài làm dở quá 2 ngày tự biến khỏi tab:** `unfinishedLessons` nhận thêm `now` và chỉ giữ nghe dở hoặc viết dở được chạm trong `RECENT_DAYS = 2` ngày gần nhất (nghe: `listens[id].last`, viết: `dictations[id].at`); tính riêng từng loại, nên bài nghe dở đã cũ nhưng viết dở còn mới vẫn ở lại. Chỉ **ẩn khỏi tab**: vị trí nghe và câu viết đã lưu vẫn còn, nên bài vẫn "Nghe tiếp"/"Viết tiếp" được từ tab Nghe hoặc Thư mục. Danh sách tính lại mỗi lần vẽ Home, nên mở lại tab hoặc quay về là cập nhật. Test mới: ranh giới 47 giờ còn, 49 giờ mất, hai loại tính riêng. Đổi câu tab trống và hai câu hướng dẫn (vi/en) có chữ "2 ngày". 475 test qua.
- **Lưu ý:** chép chính tả dở lưu từ bản cũ không có thời điểm (`at` = 0) sẽ không hiện ở tab này; chúng vẫn tiếp tục được từ tab khác.

- **Dải 30 ngày thành 3 hàng:** lưới 10 cột x 3 hàng, đọc từ trái sang phải, trên xuống dưới (ngày cũ nhất ở góc trên trái, hôm nay ở góc dưới phải), khoảng cách 6px, mỗi ô hình vuông nhờ `aspect-ratio: 1` (không đặt chiều cao cố định nên vuông ở mọi bề rộng màn hình), bo góc 5px. Đã chụp ở 390px. Lưu ý: mẫu `?demo=days` lặp mỗi 5 ngày nên trên lưới 10 cột các cột trông thẳng hàng; dữ liệu thật thì không.

- **Dải 30 ngày về lại một hàng, chỉnh cho điện thoại:** 30 cột một hàng, ô vuông (`aspect-ratio: 1`, chiều cao theo chiều rộng, thay cho chiều cao cố định 22px làm ô trước đây thành hình chữ nhật hẹp); khoảng cách 2px ở điện thoại để ô to nhất có thể, 4px từ 640px trở lên cho thoáng; bo góc 2px. Đã chụp ở 390px (ô khoảng 9px) và 1000px (ô khoảng 20px). Giới hạn: một hàng 30 ô trên màn 390px không thể to hơn khoảng 9-10px; nếu cần to hơn thì phải chia hàng (đã thử 3 hàng, người dùng chọn quay lại một hàng).

## Hoàn tác việc để trống url VOA (người dùng giữ `source.url` bắt buộc)

- **Diễn biến:** mình đã để trống `source.url` của 147 bài ngoài A1 và nới kiểm tra để cho phép url trống. Người dùng nói url là "link ra bài phát mp3", bắt buộc là đúng và không sửa nữa, nên mình hoàn tác (`git revert`): dữ liệu 147 bài và kiểm tra `name/url/license` bắt buộc về như cũ (TS và `process_lesson.py`). Build và test qua sau khi hoàn tác.
- **Điểm cần nhớ:** theo code, đường dẫn mp3 là `audioUrl` (đó mới là thứ phát âm thanh), còn `source.url` chỉ là trang nguồn hiển thị/ghi công (và là liên kết tham khảo trên thẻ bài khi tên nguồn là "Nguồn tham khảo"). Khi để trống url, cả chín file vẫn nạp đủ bài nên âm thanh không bị ảnh hưởng; nhưng người dùng quyết giữ url bắt buộc thì làm theo, và nếu muốn bỏ link VOA khỏi các bài ngoài A1 thì phải thay bằng một địa chỉ khác (không để trống) hoặc nới lại kiểm tra.
- **Bài học:** trước khi đổi một trường dữ liệu mà người dùng gọi tên theo ý riêng ("url"), hỏi rõ trường đó dùng để làm gì với họ; mình đã làm luôn rồi mới biết họ hiểu nó là link phát âm thanh.

## Màn viết: thanh cuộn danh sách câu tiếng Anh kín đáo

- **Yêu cầu:** thanh cuộn của danh sách câu đã làm (màn viết) trông thô; muốn không hiện sẵn nhưng khi chạm vào thì vẫn lăn hoặc kéo được.
- **Cách làm (chỉ CSS, `.practice-en-list`):** `scrollbar-width: thin` với `scrollbar-color` trong suốt; khi rê chuột vào, có tiêu điểm bên trong hoặc đang giữ (`:hover`, `:focus-within`, `:active`) thì thanh hiện mảnh, màu mực nhạt 32%. Có phương án dự phòng `::-webkit-scrollbar` cho trình duyệt chưa hỗ trợ `scrollbar-color`. Danh sách vẫn lăn bằng bánh xe, cảm ứng và kéo mọi lúc; trên điện thoại thanh cuộn hệ điều hành vốn tự ẩn.
- **Kiểm:** bản build trong Chrome không đầu (535px, màn viết với 20 câu đã làm): chưa rê chuột thì không thấy thanh, rê vào danh sách thì hiện thanh mảnh. Chưa thử Safari, Firefox, iPhone. Lưu ý: Chrome trên máy tính vẫn vẽ hai mũi tên nhỏ ở hai đầu thanh khi nó hiện.

## Màn kết quả: nút ngôi nhà về thư mục chứa bài

- **Yêu cầu:** nút ngôi nhà ở màn "Hoàn thành bài học" bấm vào thì về thư mục chứa bài đó, không về trang chủ nữa.
- **Cách làm:** `App` có `goToFolder(name)`: đặt thư mục (`setHomeFolder`) và chuyển sang tab Nghe, giống bấm vào thư mục trong tab Thư mục, rồi về Home; thư mục lấy từ `folderOf(lesson)` (thư mục của bài hoặc cấp độ nếu bài không có thư mục). Chỉ bài có sẵn (`kind: static`) có thư mục; bài từ file của người dùng và bài đọc bằng giọng máy không có, nên nút vẫn về trang chủ như cũ. `Result` nhận prop `homeFolder`; chữ của nút (`aria-label`, `title`) thành "Về thư mục <tên>" khi có thư mục, ngược lại vẫn "Về trang chính". Biểu tượng ngôi nhà giữ nguyên.
- **Kiểm:** bản build trong Chrome không đầu: chép bài A2 tới hết (bỏ qua câu cuối), màn kết quả hiện nút "Về thư mục A2"; bấm vào thì sang tab Nghe với bộ lọc thư mục A2 (nút quay lại ghi "Thư mục A2, về menu"). 475 test qua (chưa viết test riêng cho điều hướng vì nó nằm trong `App`, kiểm bằng trình duyệt). Chưa thử bài trong thư mục có mật khẩu, bài của người dùng, và iPhone.
- **Các nút khác của màn kết quả** (làm lại, nghe, từ vựng) và nút quay lại của các màn khác không đổi; nút `onQuit` của màn viết vẫn về trang chủ (hoặc màn đã mở bài từ đó).

## Tắt màn hình khi nghe cả danh sách: bài kế tiếp phải có sẵn trong bộ nhớ, đừng tải lúc bài trước vừa hết

- **Lỗi:** chọn một danh sách bài, bấm nghe rồi tắt màn hình điện thoại: nghe hết bài đầu thì dừng, không sang bài sau.
- **Nguyên nhân (suy luận, chưa tái hiện được trên điện thoại thật):** lần sửa trước đã cho bài sau bắt đầu ngay trong sự kiện `ended` (`handOff`), nhưng chỉ làm được cho bài của FAM, và vẫn phát bằng đường dẫn mạng: file chưa được tải nên có một khoảng im lặng cho tới khi đủ dữ liệu. Với bài tự tải lên (lưu trong IndexedDB) thì còn không có `handOff`, phải đợi đọc kho lưu trữ rồi vẽ lại rồi mới nạp. Điện thoại đóng băng trang không phát tiếng sau vài giây, nên danh sách đứng sau bài đầu. Trong Chrome giả lập thì không đóng băng nên không thấy lỗi.
- **Cách sửa:** trong lúc bài hiện tại phát, `Listen` đọc sẵn âm thanh bài kế tiếp vào bộ nhớ (`prefetched`: bài FAM qua `fetch` thành Blob, bài tự tải lên qua `resolveSource`). Khi hết bài và màn hình tắt, `handOff` nhận luôn Blob đó (`useListenPlayer` giờ nhận cả chuỗi và Blob, tự tạo và thu hồi object URL) nên tiếng bài sau có ngay, không chờ mạng hay kho lưu trữ. Không đọc sẵn được (mất mạng, lỗi đọc) thì quay về cách cũ.
- **Quy tắc:** mọi bước "chuyển sang việc kế tiếp lúc nền" phải làm xong phần chuẩn bị trước, rồi chỉ còn một thao tác đồng bộ trong sự kiện kết thúc. Khi sửa lỗi kiểu này, nhớ rằng giả lập `visibilityState` không tái hiện được việc điện thoại đóng băng trang; cần người dùng thử trên máy thật.
- **Kiểm:** giả lập trang ẩn, nhảy gần cuối từng bài của thư mục A1 (6 bài) và xem bài sau phát tiếp bằng `blob:` với độ dài đã biết ngay (3 bài liền, mỗi lần trong 1,5 giây). Build, oxlint và 475 test qua.

### Bổ sung: iPhone cài như app vẫn thỉnh thoảng dừng sau bài đầu (nghe bài có sẵn, chế độ thường)

- **Nguyên nhân thêm (suy luận):** mọi đường tắt khi tắt màn hình đều dựa vào `document.visibilityState === 'hidden'`. Trên iPhone, khi đang phát tiếng, trang có thể vẫn báo "visible" dù màn hình đã khóa (và việc này lúc có lúc không, nên chỉ "thỉnh thoảng" mới dừng). Khi đó bài đầu hết, app đi đường "đang sáng": chờ thẻ chúc mừng tắt bằng một bộ hẹn giờ ~4,5 giây. Trang không phát tiếng nên bị đóng băng, hẹn giờ không bao giờ chạy, danh sách đứng.
- **Cách sửa:** hết bài thì sang bài kế **ngay**, không chờ thẻ chúc mừng (thẻ nổi lên trên và tự tắt), và bài kế được bắt đầu ngay trong sự kiện kết thúc (`handOff`) dù trang báo hiện hay ẩn; chỉ khi cinema cần hiện tiêu đề trước thì mới chờ. Chế độ shadow vẫn có khoảng dừng để nói theo (chưa đổi).
- **Quy tắc:** đừng giả định tín hiệu "màn hình tắt" luôn đến. Với luồng nền, đường **mặc định** phải là không chờ gì cả; việc chờ chỉ dành cho phần trang trí và phải là ngoại lệ.
- **Kiểm:** không giả lập "hidden": 3 lần chuyển bài liền, bài sau phát lại trong vòng 1,5 giây kể từ lúc bài trước hết (trước đây phải chờ thẻ). Chưa thử trên iPhone thật.

## Phụ đề VN của chế độ xem phim dùng màu vàng thương hiệu

- **Yêu cầu:** sub VN trong chế độ xem phim bỏ màu xanh lá, dùng màu vàng của FAM.
- **Cách làm:** `.cinema-sub` đổi từ `--accent` (xanh) sang `--fam-accent` (vàng `#F2A81D` ở nền sáng, `#F5B82E` ở nền tối), chữ đậm hơn một nấc (600) để dễ đọc. Chỉ đổi dòng phụ đề; các chỗ khác của chế độ xem phim giữ nguyên.
- **Lưu ý:** vàng trên nền kem sáng có độ tương phản thấp (khoảng 1,9:1), trên nền tối thì rõ. Nếu khó đọc ở theme sáng, thử một vàng đậm hơn riêng cho theme sáng.

## Admin: đưa bài lên đầu / xuống cuối thư mục (chỉ `npm run dev` + `?admin=`)

- **Yêu cầu:** bài AES 1.1 nằm cuối thư mục AES Automotive (do thứ tự trong file); cần nút để admin đưa một bài lên đầu hoặc xuống cuối, giống nút lên/xuống của thư mục.
- **Cách làm:** thứ tự bài trong app là thứ tự trong danh mục (app gom theo cấp độ, rồi theo `order` nếu có). Thêm `process_lesson.py --move-lesson=ID --to=top|bottom|up|down` (hàm `move_lesson`): chỉ đổi chỗ trong cùng thư mục và cùng cấp độ; nếu nhóm có `order` thì đánh lại 1..n theo thứ tự mới (nếu không, `order` cũ sẽ thắng thứ tự mới); ghi qua `write_catalog` như các thao tác khác (có `.bak`). Cầu nối dev `/__admin/move-lesson` (`parseMoveBody`, `moveArgs`), `moveCatalogLesson` ở client, và hai nút mũi tên (lên đầu, xuống cuối) trên thẻ bài của danh sách Nghe, chỉ hiện khi `import.meta.env.DEV && hasAdminAccess`. Bài AES 1.1 đã được đưa lên đầu bằng chính lệnh này.
- **Quy tắc:** thêm thao tác admin mới thì đi cùng đường cũ (script Python là nơi duy nhất ghi dữ liệu; cầu nối chỉ kiểm tra đầu vào và chạy lệnh cố định), và nghĩ xem thứ tự hiển thị còn do trường nào quyết định (ở đây là `order`) để không bị nó ghi đè.
- **Kiểm:** 6 test Python (đầu, cuối, một bước, đã ở đúng chỗ, đánh lại `order`, lỗi và chạy thử), test cầu nối và client, 480 test Vitest, 208 test Python; trong trình duyệt với dev server: 8 nút hiện ra, bấm "xuống cuối" rồi "lên đầu" thì danh sách đổi đúng và về như cũ.

## Mở app lên tab Thư mục, không phải tab Nghe

- **Yêu cầu:** vừa mở app, trang chủ phải ở tab danh mục thư mục (menu), không phải tab Nghe.
- **Sửa:** `defaultTab` trong `src/lib/homeTabs.ts` trả `'menu'` khi tắt chế độ chép chính tả; test cập nhật theo.

## Tắt thẻ "chấm điểm" (celebration) để danh sách nghe không dừng khi tắt màn hình

- **Hiện tượng:** chọn danh sách, nghe hết bài 1 rồi tắt màn hình thì vẫn dừng (iPhone, thỉnh thoảng).
- **Nguyên nhân nghi ngờ còn lại:** thẻ "well done" nổi trên màn hình và chế độ shadow vẫn chờ thẻ này biến mất (bằng timer) rồi mới sang bài; iOS treo trang trước khi timer chạy.
- **Sửa:** bỏ hẳn thẻ celebration (XP/streak vẫn được ghi), bài kế tiếp chạy ngay, kể cả sau lần dừng cuối của shadow. Bỏ prop `celebrating`. Đã bỏ khỏi App, giữ lại `Celebration.tsx` / `celebrate.ts` để bật lại nếu cần.
- **Bài học:** không để bước chuyển bài phụ thuộc vào hiệu ứng giao diện hay timer.

## Màn hình nghe thường: chạm đúp mới hiện thanh điều khiển

- **Yêu cầu:** khi thanh trên/dưới đã ẩn, chạm 1 lần không làm chúng hiện; phải chạm đúp.
- **Sửa:** trong `Listen.tsx`, `pointerdown` chỉ đánh thức thanh ẩn khi hai lần chạm cách nhau dưới `DOUBLE_TAP_MS` (350 ms); lần chạm thứ hai bị nuốt click để không bấm nhầm câu bên dưới. Khi thanh đang hiện, chạm bất kỳ vẫn giữ chúng hiện. Chế độ xem phim giữ nguyên.
- **Chưa kiểm tra trên máy thật:** chỉ chạy test và kiểm tra kiểu; cảm giác chạm đúp cần thử trên điện thoại.

## Bài học tiếng Trung (lang: zh) trong chế độ nghe

- **Yêu cầu:** thêm bài tiếng Trung: header `lang` (mặc định `en`); sau `---` là Hanzi, rồi `=== PINYIN ===`, `=== VI ===`, `=== VOCAB ===`, ba khối cùng số dòng; player hiện Hanzi lớn, Pinyin nhỏ bên dưới, rồi tiếng Việt, có nút bật/tắt Pinyin và Việt; `text_to_audio.py` có giọng zh-CN và chỉ đọc dòng Hanzi; kiểm tra dòng nhận 。！？ và không đếm từ theo khoảng trắng; bài tiếng Anh giữ nguyên.
- **Dữ liệu:** `langId: "zh"`; mỗi câu `text` = Hanzi, `pinyin` (khóa mới, tùy chọn), `subs.vi`. Bài cũ không có `pinyin` hay `langId` khác `en` nên không đổi.
- **process_lesson.py:** `lang` (en|zh); mỗi dòng Hanzi là một câu (không tách theo dấu câu, thiếu dấu kết câu thì thêm 。); lệch số dòng giữa Hanzi/PINYIN/VI là LỖI cứng (không âm thầm bỏ phần dịch như bài tiếng Anh, vì lệch sẽ gắn nhầm); `=== PINYIN ===` trong bài tiếng Anh bị từ chối; cảnh báo độ dài/tốc độ đếm chữ Hán (40 chữ, 9 chữ/giây), không đếm theo khoảng trắng; không dùng Whisper cho zh (nó căn theo từ tiếng Anh), mốc lấy từ `.times.json`.
- **Player:** công tắc `中` (Hanzi, thay cho EN) và `拼` (Pinyin, chỉ hiện khi bài có pinyin); `showPinyin` trong prefs; nút mắt cũng hiện Pinyin; chế độ xem phim hiện Pinyin dưới Hanzi; thẻ chữ có `lang="zh-CN"` để trình duyệt chọn đúng phông chữ Hán.
- **text_to_audio.py (ngoài repo, `C:\REDO\AutoDownload`):** văn bản có `lang: zh` thì danh sách giọng chuyển sang 6 giọng zh-CN (edge-tts), Kokoro bị chặn vì chỉ đọc tiếng Anh; chỉ các dòng Hanzi được đọc (PINYIN/VI không); nghỉ sau 。！？ đúng như . ! ?; ghi cả khối PINYIN vào .txt. Bản cũ giữ ở `text_to_audio.py.bak-zh`.
- **Chưa làm:** màn Review (admin) chưa có ô sửa pinyin; gộp/tách câu trong Review không mang pinyin theo (pinyin còn nguyên khi chỉ sửa chữ); chế độ chép chính tả (Practice) chưa hỗ trợ tiếng Trung.
- **Đã chạy thật:** tạo audio bằng edge-tts (giọng Xiaoxiao) → process_lesson trong thư mục tạm → bài hợp lệ có pinyin, vi, mốc chính xác. Chưa xem giao diện trong trình duyệt.

## Hội thoại tiếng Trung: tên người nói (`小明: ...`) không vào app, đổi người nói thì đổi giọng

- **Yêu cầu:** viết hội thoại kiểu `小明: 你好！` / `阿达: 我很好。`; khi nạp vào app không hiện tên người nói, giọng đọc đổi theo người nói.
- **Nhận diện hội thoại:** chỉ khi ít nhất 2 dòng Hanzi và ít nhất một nửa số dòng có nhãn `Tên:` hoặc `Tên：` (tên tối đa 12 ký tự, không dấu câu/số). Một dòng `注意：…` lẻ hay `时间：三点。` không bị coi là nhãn. Dòng không nhãn nối tiếp người nói trước.
- **process_lesson.py:** bỏ nhãn khỏi Hanzi; PINYIN và VI cũng bỏ nhãn (`Xiǎo Míng:`, `Tiểu Minh:`) nhưng chỉ khi MỌI dòng của khối đó có nhãn, nên không cắt nhầm câu bình thường. Nhờ vậy file `.txt` có nhãn nạp thẳng cũng ra bài sạch tên.
- **text_to_audio.py (ngoài repo):** `parse_fam_format` bỏ nhãn, trả thêm `speakers`; người nói thứ 1 = kind `a` (giọng chính), người thứ 2 = kind `q` (giọng thứ hai), người thứ 3 lại dùng giọng thứ nhất; vì chỉ có hai giọng. Dùng đúng cơ chế sẵn có của chế độ Question - Answer (giọng khác nhau, nghỉ trước lượt người thứ hai), `.txt` đầu ra không còn tên. Chế độ Presentation / Kể chuyện vẫn gộp một giọng. Bản trước khi sửa: `text_to_audio.py.bak-speakers`.
- **Lưu ý khi sửa:** `text_to_audio.py` đã có thay đổi khác (giọng Kokoro tiếng Trung, ô chọn ngôn ngữ, `zh_distinct`...) giữa hai lần mình sửa; mình đọc lại và ghép vào, không ghi đè.

## Chế độ xem phim với bài tiếng Trung: nút 中 / 拼 / VN, Pinyin không dùng màu vàng

- **Vấn đề:** thanh trên của chế độ xem phim vẫn ghi EN / VN cho bài tiếng Trung, không có nút bật/tắt Pinyin; Pinyin và tiếng Việt cùng màu vàng nên khó phân biệt.
- **Sửa:** bài `langId: zh` hiện `中` (thay EN) và `拼` (chỉ khi bài có pinyin); Pinyin đi theo Hanzi (bước A / M hiện Hanzi thì hiện luôn Pinyin nếu `拼` bật; bước chỉ VN thì chỉ có tiếng Việt, luật F/A/M không đổi). Hanzi chữ lớn màu mực, Pinyin nhỏ hơn màu mực nhạt (`.cinema-py`), tiếng Việt giữ vàng FAM, nên vàng luôn nghĩa là tiếng Việt.
- **Đã xem bằng trình duyệt:** bài Greetings (HSK1) ở chế độ xem phim (ảnh chụp thấy đúng thanh nút và ba tầng chữ); tắt `拼` thì Pinyin biến mất.

## Nghe thường: chỉ hiện phụ đề dịch thì chữ to bằng dòng chữ chính

- **Yêu cầu:** tắt phụ đề English (hoặc Hanzi) mà vẫn bật VN thì chữ Việt to bằng chữ EN; khi hiện cả hai thì giữ như cũ (VN nhỏ hơn).
- **Sửa:** `SentenceRow` thêm lớp `sub-only` khi không hiện chữ chính, không hiện Pinyin và có dịch; `.sentence-text.sub-only .vi { font-size: inherit }` (17px như chữ EN). Bài tiếng Trung còn Pinyin đang hiện thì chưa tính là "chỉ có dịch" (Pinyin là dòng chính thứ hai); tắt cả `中` và `拼` thì VN lên 17px.
- **Đã kiểm tra bằng trình duyệt:** cả hai bật: 14px; chỉ VN (bài zh, tắt `中` và `拼`): 17px.

## Nghe danh sách có nhạc nền, tắt màn hình: nhạc không được dừng giữa hai bài

- **Hiện tượng:** chọn danh sách, nghe chế độ thường, bật nhạc, tắt điện thoại: hết bài 1 thì dừng; bật máy lên bài phát tiếp nhưng nhạc im cho tới khi sang bài kế.
- **Nguyên nhân tìm được:** nhạc là một `Audio` riêng, bị `pause()` mỗi khi `playing` thành false và `play()` lại khi true. Cuối bài, sự kiện `pause` của bài đến TRƯỚC `ended`, nên nhạc bị dừng giữa hai bài (đo trong Chrome: 1 sự kiện pause nhạc mỗi lần chuyển bài). Khi màn hình tắt, `play()` không do chạm của nhạc có thể bị từ chối, nhạc im tới lần chuyển bài sau; việc dừng/bật lại nhạc và `playbackState` nhảy sang "paused" giữa hai bài cũng có thể làm iPhone treo trang (chưa kiểm chứng trên iPhone, đây là suy luận).
- **Sửa (`Listen.tsx`):** (1) nhạc chờ 400 ms sau khi bài dừng rồi mới dừng, và chỉ dừng nếu bài thật sự đứng yên; (2) cờ `musicHold` đặt khi bài kết thúc và bài kế/lặp sắp tự chạy: nhạc không dừng, `playbackState` không nhảy sang paused, tự nhả sau 6 s nếu bài kế không bắt đầu; (3) mở lại màn hình (`visibilitychange`) mà nhạc đang dừng khi bài đang chạy thì phát lại nhạc.
- **Đã kiểm tra:** Chrome, danh sách A2, bật nhạc, nhảy tới cuối bài 2 lần: số sự kiện pause của nhạc = 0 (trước khi sửa: 1 mỗi lần chuyển bài), nhạc luôn chạy. Pause tay vẫn dừng nhạc (sau 0,4 s). Chưa thử trên iPhone thật.

## Từ vựng đánh dấu `*` tự thành yêu thích (2026-12-16)

- Yêu cầu: trong file nạp, dòng từ vựng bắt đầu bằng `*` (vd `* routine | /ruːˈtiːn/ | thói quen`) thì khi vào app từ đó tự được gắn sao ở tab Từ vựng.
- Cách làm: `process_lesson.py` đọc `*` đầu ô từ (không tính `**đậm**`) và ghi `"star": true` vào vocab; app (`parseVocab`, `parseVocabText`, `formatVocab`) giữ cờ này, ô sửa của admin hiện lại `* từ`.
- Gắn sao chỉ MỘT lần mỗi từ: danh sách đã gắn lưu ở `fam.favorites.seeded` (tách khỏi favorites để không đổi định dạng sao lưu). Nếu không, từ bị bỏ sao sẽ tự quay lại mỗi lần mở app.
- Bài đã nạp trước đó không có `star`; muốn đánh dấu phải nạp lại hoặc thêm `"star": true` vào JSON.
- Effect trong `Home.tsx` thêm 1 cảnh báo oxlint `set-state-in-effect` (đồng bộ từ catalog vào localStorage, chấp nhận).

## Folder `hidden` không còn tải file JSON (2026-12-17)

- Trước đây `loadLessons` tải file của MỌI folder, kể cả folder admin đã ẩn, nên ẩn IELTS vẫn tốn ~845 KB (nén) mỗi lần mở app.
- Giờ người học không tải file của folder có `hidden: true` (và service worker cũng không lưu chúng); admin (dev + `?admin=khóa`) vẫn tải đủ để quản lý, `loadLessons(fetchFn, includeHidden)`.
- Folder có mật khẩu (`lock`) vẫn tải cho mọi người vì cần sẵn dữ liệu khi nhập đúng mật khẩu.
- Hệ quả: bài của folder ẩn không còn trong thống kê/tiến độ của người học; muốn bật lại folder thì bỏ ẩn trong admin rồi deploy.

## Xem phim + Shadow: dừng rồi phát lại không chạy (2026-12-20) - CHƯA tái hiện được

- Báo cáo: ở chế độ xem phim có Shadow, bấm dừng rồi bấm phát lại thì không chạy nữa.
- Đã mô phỏng trên Chrome (dev và bản build có service worker), bấm nút và phím Space ngẫu nhiên hàng trăm lần: giữa câu, sát cuối câu, trong lúc chờ nói theo, hệ số shadow 1.0 / 1.2 / 1.3 / 2.5, danh sách và bài lẻ, lặp 1 bài, chế độ F / A / M, bật nhạc nền, dừng 3 / 25 / 30 / 90 giây rồi phát. Không lần nào bị kẹt: bấm phát luôn chạy tiếp hoặc vào pha chờ nói theo.
- Chưa sửa code, vì chưa có nguyên nhân thật. Không đoán rồi sửa: cần các bước chính xác (bài nào, đang ở pha nào, trình duyệt nào, có bật nhạc / lặp bài / F-A-M không).
- Điểm cần lưu ý khi tái hiện: trong pha chờ nói theo, âm thanh đang tạm dừng nên nút hiện "Phát"; bấm nó là "sang câu tiếp" chứ không phải "tiếp tục". Nếu muốn dừng hẳn trong pha chờ thì hiện chưa có cách.

## Redo 1: lời và âm thanh lệch nhau do bộ nhớ đệm giữ mp3 cũ (2026-12-21)

- Báo cáo: vài bài Redo 1 nghe không khớp lời, nghi do xóa file rồi nạp lại.
- Đã kiểm tra bằng Whisper (small.en) cả 34 bài Redo 1: độ khớp chữ - tiếng 93-100% (không bài nào lời khác hẳn audio), thời lượng JSON = thời lượng file mp3 ở cả 34 bài, và đo năng lượng âm thanh thì mốc câu trong JSON đúng chỗ có tiếng (Whisper chỉ lệch ở các quãng lặng, không phải lỗi dữ liệu). Tức là DỮ LIỆU TRONG REPO ĐỀU KHỚP.
- Nguyên nhân thật: commit "REDO 1 - c2" thay 52 file mp3 CÙNG TÊN. Service worker giữ audio theo URL, "cache first" và không bao giờ hỏi lại, trong khi file JSON thì "stale-while-revalidate" (cập nhật). Máy đã nghe/tải bài trước đó sẽ phát mp3 CŨ với lời và mốc thời gian MỚI.
- Cách sửa: `lessonAudioUrl()` (catalog.ts) thêm `?v=<createdAt>-<thời lượng>` vào URL audio của bài; bài làm lại có createdAt/thời lượng khác nên thành URL mới, cache cũ không còn dính. App, Home (tải offline, trạng thái đã tải) và Listen đều dùng hàm này. `CACHE_VERSION` của sw.js lên 4 để xóa cache audio cũ (bài đã tải offline phải tải lại một lần).
- Đã kiểm trên bản build: audio phát được và lưu trong cache `fam-media-v4` với URL có `?v=`.
- Bài học: file nội dung đổi mà giữ nguyên tên thì mọi cache cache-first sẽ giữ bản cũ. Khi làm lại một bài, URL của nó phải đổi theo nội dung. Nếu làm lại bài mà thời lượng và createdAt đều giữ nguyên thì URL không đổi: chạy lại bằng process_lesson thì createdAt mới nên vẫn ổn.
- Dọn thêm: test "keeps the existing lesson" của shippedCatalog đòi bài `voa-l01-welcome` đã bị bỏ khỏi catalog từ trước (test đỏ sẵn); đổi thành kiểm tra mọi bài đều không có `seriesId`.

## 2026-12-26 — Xóa bài rồi nạp lại vẫn còn "dữ liệu cũ" (thanh đã nghe dở, lần chép, điểm)

**Hiện tượng:** xóa bài (admin) rồi nạp lại cùng tên, thẻ bài vẫn hiện thanh "đã nghe đến phút..." của lần trước.

**Nguyên nhân:** catalog (JSON, mp3) được xóa thật, nhưng việc học của bài được lưu trong trình duyệt theo **mã bài**: `fam.prog` (vị trí nghe dở, số lần nghe, điểm các lần, bài đã đạt) và `fam.dictate` (chép dở). Bài nạp lại có cùng mã (suy ra từ tên) nên các dữ liệu này gắn lại vào bài mới. Tệ hơn: vị trí cũ tính theo audio cũ, không còn đúng với audio/mốc thời gian mới.

**Cách sửa:** `forgetLesson(progress, id)` (progress.ts) xóa listens/history/lessonsDone của bài; `deleteStatic` (App.tsx) gọi nó cùng `forgetDictation`. XP, streak, lịch giữ nguyên. Có test.

**Còn lại, không sửa được từ code:** máy khác (hoặc bản đã deploy) vẫn giữ dữ liệu cũ của mã đó vì việc xóa chỉ chạy trên trình duyệt của admin. Ngôi sao yêu thích (`fam.favorites`) cũng giữ theo mã, cố ý không xóa vì là lựa chọn của người dùng.

## 2026-12-28 — Bỏ quy tắc "*" đánh dấu từ yêu thích trong file bài

**Yêu cầu:** sao yêu thích chỉ do người học tự bấm, không tự gắn từ file .txt/vocab nữa.

**Đã làm:** hoàn lại commit 101e84c: bỏ `star` ở `VocabItem`, `parseVocab`/`formatVocab`, `process_lesson.py` (dòng bắt đầu bằng `*` giờ là chữ thường như mọi dòng khác), `seedStarred`/`fam.favorites.seeded` và hiệu ứng gắn sao trong Home. Sao đã gắn trước đó nằm trong `fam.favorites` của người học nên giữ nguyên (đó là dữ liệu của họ); `fam.favorites.seeded` còn lại trong localStorage là vô hại.

## 2026-12-28 — Chép chính tả: nghỉ vài phút rồi bấm nghe thì im lặng (chưa tái hiện được)

**Hiện tượng (người dùng báo):** ở màn chép chính tả, để yên vài phút rồi bấm "Nghe câu" thì không có tiếng.

**Đã thử tái hiện:** bản build có service worker, Chrome mô phỏng điện thoại, mở chép chính tả, nghe một câu, để yên 6 phút thật rồi bấm nghe lại: vẫn phát (readyState 4, `play()` thành công). Thử ép phần tử audio bị bỏ (`load()` khi chặn mạng) cũng không tái hiện, vì Chrome desktop nạp lại từ bộ nhớ đệm. Không thấy lỗi trên desktop.

**Lỗ hổng tìm được trong code (nguyên nhân khả dĩ trên điện thoại, chưa kiểm chứng trên máy thật):** `useSegmentPlayer.play` khi file chưa có metadata thì chờ sự kiện `loadedmetadata`. Nếu trình duyệt đã bỏ file sau thời gian nghỉ (hoặc phần tử ở trạng thái lỗi), sự kiện này không bao giờ đến, nên nút nghe im lặng mãi. `play()` bị từ chối cũng chỉ tắt biểu tượng, không thử lại.

**Đã sửa (phòng thủ):** nếu phần tử đang lỗi hoặc đã mất file thì gọi `load()` lại rồi mới phát; nếu `play()` bị từ chối (trừ `AbortError`) thì nạp lại và thử một lần nữa; sự kiện `error` kết thúc việc chờ. Không có test tự động vì dự án chưa có môi trường DOM.

**Cần người dùng xác nhận:** nếu vẫn lỗi, cho biết điện thoại/trình duyệt (iPhone Safari hay Android Chrome), mở từ biểu tượng PWA hay trình duyệt, và có tắt màn hình/chuyển app trong lúc nghỉ không.

## 2026-12-29 — Nghe thường: phụ đề VN của câu đang phát màu vàng

**Yêu cầu:** ở chế độ nghe thường có sub EN và VN, câu đang nghe hiện phụ đề tiếng Việt màu vàng như ở xem phim.

**Đã làm:** `.sentence-row.active .sentence-text .vi` dùng `--fam-accent` (cùng màu `.cinema-sub`) và đậm 600 ([index.css](src/index.css)). Chỉ đổi màu, không đổi bố cục. Lưu ý: vàng `#F2A81D` trên nền xanh nhạt của hàng đang phát ở giao diện sáng có độ tương phản thấp (~2:1); nếu khó đọc thì pha vàng với màu chữ cho đậm hơn ở giao diện sáng.

**Chỉnh tiếp (cùng ngày):** giao diện sáng dùng vàng sậm hơn (`color-mix(var(--fam-accent) 55%, #000)` ≈ #855C10, tương phản khoảng 5:1 trên nền hàng đang phát); giao diện tối (theo hệ thống hoặc ép tay) giữ vàng gốc như xem phim.

## 2026-12-29 — Nghe thường + Shadow: thanh trên/dưới và thanh đếm shadow cứ hiện lại sau mỗi câu

**Yêu cầu:** khi bật Shadow ở chế độ nghe thường, ẩn thanh điều hướng trên và dưới (kể cả thanh thời gian và thanh đếm shadow).

**Nguyên nhân:** các thanh tự ẩn sau 2,5 s khi đang phát, nhưng shadow dừng sau mỗi câu: `playing` đổi liên tục nên `hideAfter` đổi giữa 2,5 s và 5 s, và mỗi lần đổi effect hiện thanh lại.

**Cách sửa:** `hideAfter` dùng 2,5 s khi `shadow` bật (như xem phim), nên giá trị không đổi theo các lần dừng. Thanh đếm shadow và hàng tua nằm trong thanh dưới nên ẩn cùng. Hiện lại bằng chạm hai lần (cơ chế có sẵn). Đã kiểm tra trên bản build: 14 lần lấy mẫu trong 21 s với nhiều lần chờ shadow, cả hai thanh luôn ở trạng thái `faded`.

## 2026-12-30 — Nghe thường, xoay ngang điện thoại: chữ to nhỏ không đều

**Hiện tượng (iPhone, ảnh người dùng gửi):** xoay ngang thì chữ của một số câu to hơn hẳn các câu khác (cả tiếng Anh lẫn dòng dịch cỡ cố định 14px, nên không thể do CSS).

**Nguyên nhân:** Safari iOS tự phóng chữ khi xoay ngang (`text-size-adjust` mặc định "auto"), và phóng từng khối một cách khác nhau theo lượng chữ trong khối. Trang chưa đặt `text-size-adjust`.

**Cách sửa:** `html { -webkit-text-size-adjust: 100%; text-size-adjust: 100% }` để mọi câu có cỡ chữ bình thường. Theo đề xuất của người dùng: khi điện thoại xoay ngang (chiều cao ≤ 520px), câu đang phát to hơn (EN 1,3em, dòng dịch 18px), câu chưa đọc và câu đã đọc xong giữ cỡ thường. Chưa thử trên iPhone thật: máy này chỉ mô phỏng được bố cục, không mô phỏng được việc tự phóng chữ của iOS.

**Mở rộng (2026-12-30):** theo yêu cầu, câu đang phát to hơn ở cả chế độ dọc (không còn giới hạn ngang): EN 1,3em, dòng dịch 18px; khi chỉ hiện phụ đề thì 1,3em; bài tiếng Trung chữ Hán 31px (thường 24px).

## 2026-12-30 — Đề xuất 1 và 2 cho màn nghe thường (cuộn theo câu, câu đã đọc nhạt hơn)

- **Cuộn theo câu khi câu đang phát to hơn:** kiểm tra trên bản build (390×800, 40 s, 11 câu): từ câu thứ 5 trở đi hàng đang phát luôn nằm đúng giữa màn hình (lệch 0px), cuộn không đổi chiều lần nào trong 400 mẫu. Các câu đầu không vào giữa được vì trang chạm đỉnh, đó là hành vi cũ. Không cần sửa code. Lý do chạy tốt: `scrollIntoView` chạy sau khi layout đã đổi (hàng trước thu lại, hàng sau phình ra trong cùng một lần render).
- **Câu đã phát nhạt hơn:** hàng có chỉ số nhỏ hơn câu đang phát nhận lớp `played`; chữ tiếng Anh/pinyin còn 70% độ đậm, dòng dịch giữ nguyên để không mất độ tương phản. Nút ↺ không đổi.

## 2026-12-30 — Đề xuất 3: nút "Aa" chọn cỡ chữ của câu (màn nghe thường)

- **Làm:** nút "Aa" ở hàng trên (cạnh nút xem phim) đổi vòng thường → lớn (×1,15) → rất lớn (×1,3). Lưu ở `textSize` trong `fam.listen.prefs` (chỉ số vào `TEXT_SIZES`, giá trị sai quay về 0; tự vào bản sao lưu cùng các tùy chọn nghe khác). Danh sách đặt biến CSS `--ts`; mọi cỡ chữ của câu (EN, dịch, pinyin, chữ Hán, câu đang phát) nhân với nó.
- **Kiểm tra:** 485 test qua (thêm kiểm tra phân tích `textSize`), tsc sạch. Trên bản build 360×740: ba mức cho EN 17 / 19,6 / 22,1px và dịch 14 / 16,1 / 18,2px, câu đang phát to hơn tương ứng; lưu `textSize` đúng; hàng nút trên vẫn một dòng ở 360px. Chưa thử trên iPhone thật.

## 2026-12-30 — Đề xuất tiếp: "Aa" trong xem phim, và giới hạn cỡ chữ khi xoay ngang

- **Xem phim dùng cỡ "Aa":** màn xem phim có nút "Aa" riêng (cùng giá trị `textSize`). Phần tự co chữ cho vừa màn hình (`--cinema-scale`) giờ bắt đầu từ cỡ đã chọn rồi giảm dần tới khi vừa, nên câu dài không bao giờ tràn. Kiểm tra 844×390: EN 25,4 / 29,2 / 33,0px theo ba mức, không tràn.
- **Xoay ngang giữ mức tối đa "lớn":** danh sách câu đổi biến `--ts-pick` (lựa chọn của người học) thành `--ts`; điện thoại xoay ngang (chiều cao ≤ 520px) bị chặn ở 1,15 bằng `min()`. Đo: ngang, mức "rất lớn" ra 25,4px (bằng "lớn"); dọc vẫn 28,7px. Lựa chọn lưu không đổi, xoay dọc lại là có mức rất lớn.

## 2026-12-30 — Màn "Từ vựng" của bài: thêm loa đọc từ

- **Làm:** mỗi từ có nút loa ngay sau chữ (cùng kiểu với tab Từ vựng), đọc bằng giọng của máy (`speak`, ngôn ngữ theo `langId` của bài: en-US, bài tiếng Trung zh-CN). Bấm lại khi đang đọc thì dừng; đổi từ khác thì từ cũ dừng; rời màn hình cũng dừng. Máy không có giọng đọc thì không hiện nút.
- **Kiểm tra:** bản build 360px: 24 từ có 24 nút loa; bấm nút đầu thì `aria-pressed` true và `speechSynthesis.speaking` true; ảnh chụp thẳng hàng. Chưa nghe tiếng thật (trình duyệt không đầu), chưa thử iPhone.

## 2026-12-30 — Màn Từ vựng: loa câu ví dụ, đọc chậm, đọc cả danh sách

Kiểm tra bằng Chrome mô phỏng điện thoại (390×800) với `speechSynthesis` giả (mỗi câu "nói" 150 ms, `cancel` bắn `onerror` như trình duyệt thật), nên đã thử được thứ tự, dừng, chuyển nút; chưa nghe tiếng thật, chưa thử iPhone.

1. **Loa câu ví dụ:** mỗi câu ví dụ có loa nhỏ trước chữ. 24 từ → 24 loa từ + 24 loa ví dụ; bấm lần nữa thì dừng; bấm nút khác thì nút cũ tắt, nút mới sáng.
2. **Đọc chậm:** giữ nút loa 450 ms (hoặc Shift + bấm) đọc với 0,7 lần tốc độ (rate 0,67 trong thực tế). Đo: bấm thường 0,95; giữ ra đúng một lần đọc chậm (lần click sau khi thả bị bỏ qua); Shift + bấm 0,67; đang đọc thường mà giữ thì đọc lại chậm (không bị tắt); kéo ngón ra ngoài nút thì hủy; menu chuột phải/giữ lâu của trình duyệt bị chặn.
3. **Đọc cả danh sách:** nút "Đọc cả danh sách / Dừng đọc" phía trên danh sách; đọc lần lượt từng từ (nghỉ 0,4 s), hàng đang đọc nổi nền xanh và cuộn vào giữa. Mỗi lượt đọc có số riêng (`run`) nên lượt cũ bị dừng/đã rời màn hình không đọc tiếp. Đo: đọc đủ 24 từ đúng thứ tự rồi nút tự trở lại; dừng giữa chừng không đọc thêm; bấm một loa lẻ khi đang đọc cả danh sách thì danh sách dừng, chỉ đọc từ vừa bấm; rời màn hình giữa chừng thì không có thêm câu nào và `speaking` = false.
- Bài học khi viết: `speak()` gọi `cancel()` làm câu trước bắn `onend/onerror`; nếu không kiểm tra số lượt thì hàng đợi tự chạy tiếp ngoài ý muốn.

## 2026-12-30 — Màn Review (admin): link "Nguồn tham khảo" có được lưu khi bấm "Lưu bài" không?

- **Trả lời:** KHÔNG. "Lưu bài (n câu)" ở cuối màn chạy `save()` và chỉ ghi một bài cá nhân vào trình duyệt này (IndexedDB, kiểu `MediaLesson`: tên, câu, từ vựng; không có nguồn, thư mục, trình độ). Link/ghi chú nguồn chỉ vào dữ liệu khi bấm **"Đưa vào danh mục"** (hoặc "Thay bài cũ" nếu mã bài đã có) hoặc "Xuất bài (JSON)": hai nút này gọi `buildStaticLesson`, đặt `source = {name: "Nguồn tham khảo", url: <link>, license: ...}` rồi `process_lesson.py --import-json` ghi vào file thư mục trong `public/lessons/`.
- **Kiểm tra:** `buildStaticLesson` đã có test (link, ghi chú, link sai); thêm test Python `test_a_pasted_reference_link_or_note_is_saved_as_the_lesson_source`: nhập một bài có source là link YouTube → catalog giữ nguyên; nhập lại cùng mã với `force` và ghi chú khác → thay source. Chưa bấm thử nút trên giao diện admin thật.
- **Dễ nhầm:** hai nhóm nút gần nhau nhưng khác đích; người dùng dán link rồi bấm "Lưu bài" sẽ tưởng link đã lưu.

## 2026-12-31 — Xem phim: nút đóng (X) bị đẩy ra khỏi màn hình iPhone

**Hiện tượng (iPhone, ảnh người dùng gửi):** hàng nút trên của chế độ xem phim hiện đủ nhạc, EN, VN, Aa, F, A, M nhưng không còn nút X, nên không thoát được.

**Nguyên nhân:** mình thêm nút "Aa" vào hàng này (lần "đề xuất"). Hàng không xuống dòng, 8 nút 44px + khoảng cách rộng hơn màn hình 375px nên nút X (cuối hàng) bị đẩy ra ngoài. Lúc kiểm tra mình đo ở 390px (vừa khít) nên không thấy. Bài học: khi thêm nút vào hàng cố định phải đo ở chiều rộng iPhone nhỏ nhất (375/360), và nút thoát không bao giờ được phụ thuộc vào chỗ trống của hàng.

**Cách sửa (theo đề xuất của người dùng + thêm lớp bảo vệ):**
1. Bỏ nút "Aa" khỏi màn xem phim. Cỡ chữ vẫn theo mức đã chọn ở màn danh sách (xem phim bắt đầu từ `textSize` đó rồi tự co cho vừa).
2. Nút X đặt cố định góc trên phải (`position: absolute`), hàng nút còn lại chừa 52px bên phải và được phép xuống dòng; bài tiếng Trung (thêm 中, 拼) hoặc màn hẹp chỉ làm hàng nút xuống dòng, không bao giờ làm mất nút X.

**Kiểm tra:** bản build, bài tiếng Anh: 6 nút một dòng, X ở góc (right 378/390, top 10); thêm giả 2 nút (giống bài tiếng Trung): 2 dòng, X vẫn ở đúng góc. Tính tay ở 375px: 6×44 + 5×6 = 294px ≤ 375 − 24 − 52 = 299px nên một dòng. Chưa thử trên iPhone thật, và trình duyệt mô phỏng không đổi được sang 375px nên chưa đo trực tiếp ở độ rộng đó.

## 2026-12-31 — Xem phim: ba việc chống mất nút thoát

1. **Xoay ngang:** màn thấp (≤ 520px) thu nút hàng trên xuống 36px, chữ 13px, chừa 44px cho nút X. Đo ở 667×375: nút cao 36px, hàng chỉ một dòng, kể cả khi thêm giả hai nút 拼 / 中; X ở góc (right 655, top 10).
2. **Cách thoát thứ hai:** chạm đúp (hai lần trong 350 ms) vào vùng chữ để thoát. Không tính khi chạm vào nút hoặc ô nhập. Kiểm tra bằng chuột giả (CDP): chạm một lần thì ở lại; hai lần cách 600 ms thì ở lại; chạm đúp vào nút thì ở lại; chạm chữ rồi chạm nút thì ở lại; chạm đúp vào chữ thì thoát; vào lại được.
3. **Test chống tái phát** (`scripts/cinemaExit.test.ts`): kiểm tra trên mã nguồn (dự án chưa có môi trường DOM): nút X có trong hàng trên và gọi `leaveCinema`; CSS ghim X ở góc (`position: absolute; right: 0`) và hàng nút được xuống dòng; có cách thoát bằng chạm đúp; không đặt lại nút cỡ chữ vào hàng xem phim. Đã thử phá (đổi lại thành `margin-left: auto`) thì test báo đỏ. Giới hạn: đây là kiểm tra chữ trong mã, không đo bố cục thật. Test nằm trong `scripts/` vì thư mục đó có kiểu Node (đọc file) còn `src/` thì không; và Vitest trả về CSS rỗng nếu `import` CSS.

## Nút định vị (tâm ngắm) tự ẩn cùng hai thanh
- Yêu cầu: nút `jump-btn` ở màn nghe vẫn nằm lại khi hai thanh trên/dưới đã mờ đi.
- Sửa: nút dùng chung trạng thái `barsFaded` (class `faded`, cùng hiệu ứng mờ 0,25 s). Chạm đúp để gọi lại thanh thì nút hiện lại.

## Chữ VN ở màn chép chính tả (khung hiện đáp án) màu vàng
- Yêu cầu: chữ dịch VN sau khi kiểm tra câu phải cùng màu vàng với chế độ nghe thường.
- Sửa: `.practice-reveal span` dùng cùng màu như `.sentence-row.active .vi` (vàng sậm ở nền sáng, vàng `--fam-accent` ở nền tối), đậm 600.

## Phím tắt Shift / Ctrl ở màn chép chính tả
- Yêu cầu: sau khi kiểm tra câu, gõ riêng Shift = "Làm lại", gõ riêng Ctrl = "Tiếp" (Enter vẫn là Tiếp).
- Làm: `createModifierTap(key)` trong `src/lib/altTap.ts` (Alt dùng chung). Chỉ tính khi phím được bấm và nhả một mình, nên Shift+Enter (xuống dòng), Shift+chữ, Ctrl+C/V không kích hoạt. Chỉ bật khi đã có kết quả (`done`); tooltip hai nút ghi phím tắt.

## Hướng dẫn: thêm mục phím tắt chép chính tả
- Thêm một dòng trong mục "Luyện viết" của Hướng dẫn (vi + en): Alt nghe lại, Shift làm lại, Ctrl/Enter tiếp.

## Shift cũng là phím tắt "Bỏ qua"
- Nút trái ở màn chép chính tả là "Bỏ qua" trước khi Kiểm tra và "Làm lại" sau đó; phím Shift (gõ riêng) giờ điều khiển cả hai. Ctrl vẫn chỉ hoạt động sau khi Kiểm tra. Hướng dẫn và tooltip đã cập nhật.

## Đăng bài tự động báo "Không đăng được": UnicodeEncodeError
- Hiện tượng: công cụ AutoDownload chạy `publish_lessons.py --yes` xong báo lỗi; log cuối là `UnicodeEncodeError: 'charmap' codec can't encode characters`.
- Nguyên nhân: khi chạy qua pipe (`capture_output`), stdout của Python trên Windows dùng cp1252, nên câu `print("Thay đổi sẽ được đưa lên…")` đầu tiên bị lỗi. Script dừng trước khi commit/push nên không có gì bị đăng dở.
- Sửa: `publish_lessons.py` (file cục bộ, nằm trong .gitignore nên không vào git) gọi `use_utf8_output()` ở đầu `main()` (stdout/stderr utf-8); công cụ AutoDownload cũng truyền `PYTHONIOENCODING=utf-8`. Test mới `tests/test_publish_lessons.py` (stdout pipe cp1252 vẫn in được tiếng Việt).
- Rút kinh nghiệm: script có thể chạy từ công cụ khác thì mọi `print` tiếng Việt phải an toàn với pipe; thử bằng `PYTHONIOENCODING=cp1252`, đừng chỉ chạy tay trong terminal.

## iPhone: kéo màn hình sang trái/phải lộ nền xanh
- Hiện tượng: ở màn nghe trên iPhone 11, giữ và kéo trang sang trái hoặc phải thì cả trang dịch đi ~130px và lộ màu xanh (theme-color) phía sau.
- Điều tra: đo bằng Chrome giả lập 414×896 (bài DET 47 câu, cỡ chữ lớn nhất, có bật mắt, đang đọc một câu): `scrollWidth = clientWidth = 414`, không phần tử nào tràn phải. Không tìm được phần tử nào gây tràn, nên KHÔNG khẳng định được nguyên nhân gốc (iOS cho kéo ngang/bật nảy ngang riêng).
- Sửa phòng thủ: `html, body { overflow-x: clip; overscroll-behavior-x: none; touch-action: pan-y pinch-zoom }`. Đã kiểm tra: thêm một phần tử rộng 900px rồi `scrollTo(200, 0)` thì `scrollX` vẫn 0; cuộn dọc và thanh điều khiển dính dưới vẫn chạy. App không có vùng cuộn ngang nên không ảnh hưởng. Test chống tái phát: `scripts/noSidePan.test.ts` (đọc chữ trong CSS).
- Chưa kiểm chứng trên iPhone thật; nếu vẫn kéo được thì cần ảnh chụp lúc đang bị và biết đang ở chế độ nào (trình duyệt hay PWA).
