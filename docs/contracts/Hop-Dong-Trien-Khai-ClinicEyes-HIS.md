# CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
## Độc lập – Tự do – Hạnh phúc
---

# HỢP ĐỒNG CUNG CẤP QUYỀN SỬ DỤNG VÀ TRIỂN KHAI PHẦN MỀM
**HỆ THỐNG QUẢN LÝ PHÒNG KHÁM CHUYÊN KHOA MẮT & KÍNH THUỐC (CLINICEYES HIS)**

**Số:** `[....../2026/HĐTK-CLINICEYES]`

---

### CĂN CỨ PHÁP LÝ:
- Căn cứ **Bộ luật Dân sự số 91/2015/QH13** ngày 24 tháng 11 năm 2015 của Quốc hội nước Cộng hòa xã hội chủ nghĩa Việt Nam;
- Căn cứ **Luật Sở hữu trí tuệ số 50/2005/QH11** ngày 29 tháng 11 năm 2005 (đã được sửa đổi, bổ sung các năm 2009, 2019 và 2022);
- Căn cứ **Luật Khám bệnh, chữa bệnh số 15/2023/QH15** ngày 09 tháng 01 năm 2023 và các văn bản hướng dẫn thi hành;
- Căn cứ **Luật Giao dịch điện tử số 20/2023/QH15** ngày 22 tháng 6 năm 2023;
- Căn cứ các quy định hiện hành của **Bộ Y tế** về kê đơn thuốc bằng hình thức điện tử, kết nối liên thông Hệ thống thông tin quốc gia về quản lý kê đơn thuốc và bán thuốc theo đơn (`donthuocquocgia.vn`) và các quy định pháp luật hiện hành về bảo vệ dữ liệu cá nhân trong lĩnh vực y tế;
- Căn cứ nhu cầu ứng dụng công nghệ thông tin quản lý khám chữa bệnh chuyên khoa Mắt – Kính thuốc của Bên A và năng lực phát triển, triển khai phần mềm của Bên B.

Hôm nay, ngày `[...]` tháng `[...]` năm `[2026]`, tại `[..................................................]`, chúng tôi gồm có:

---

### BÊN THUÊ TRIỂN KHAI VÀ SỬ DỤNG PHẦN MỀM (GỌI TẮT LÀ "BÊN A"):
- **Tên cơ sở khám chữa bệnh / Hộ kinh doanh:** `PHÒNG KHÁM CHUYÊN KHOA MẮT [........................................]`
- **Người đại diện / Chủ phòng khám:** **Bác sĩ `[........................................]`** — Chức vụ: Chủ phòng khám / Người chịu trách nhiệm chuyên môn kỹ thuật
- **Số CCCD:** `[....................]` — Ngày cấp: `[.../.../......]` — Nơi cấp: `[..............................]`
- **Giấy phép hoạt động KCB số:** `[....................]` do Sở Y tế `[.........................]` cấp ngày `[.../.../......]`
- **Chứng chỉ / Giấy phép hành nghề số:** `[....................]` do `[.........................]` cấp ngày `[.../.../......]`
- **Mã cơ sở khám chữa bệnh (Mã CSKCB):** `[..........]`
- **Giấy chứng nhận ĐK Hộ kinh doanh / Mã số thuế (nếu có):** `[..............................]`
- **Địa chỉ phòng khám triển khai:** `[...........................................................................]`
- **Điện thoại:** `[....................]` — **Email:** `[........................................]`

### BÊN CUNG CẤP VÀ TRIỂN KHAI PHẦN MỀM (GỌI TẮT LÀ "BÊN B"):
- **Họ và tên (Cá nhân / Trưởng nhóm kỹ sư đại diện):** **Ông/Bà `[........................................]`**
- **Ngày sinh:** `[.../.../......]`
- **Số CCCD:** `[....................]` — Ngày cấp: `[.../.../......]` — Nơi cấp: `[..............................]`
- **Mã số thuế cá nhân:** `[..............................]`
- **Địa chỉ liên hệ:** `[...........................................................................]`
- **Điện thoại / Zalo hỗ trợ kỹ thuật:** `[....................]` — **Email:** `[........................................]`
- **Tài khoản nhận thanh toán:** Số tài khoản `[.........................]` tại Ngân hàng `[.........................]` — Chủ tài khoản: `[........................................]`

*(Trường hợp Bên B là Nhóm kỹ sư cùng tham gia phát triển và triển khai, cá nhân đứng tên ký kết nêu trên cam kết có đầy đủ thẩm quyền đại diện hợp pháp cho toàn bộ các thành viên trong nhóm, chịu trách nhiệm toàn diện trước Bên A về việc thực hiện Hợp đồng này và đảm bảo Bên A không phát sinh bất kỳ nghĩa vụ hay tranh chấp nào với các thành viên còn lại của nhóm).*

Hai Bên cùng thống nhất thỏa thuận và ký kết Hợp đồng cung cấp quyền sử dụng và triển khai Hệ thống phần mềm **ClinicEyes HIS** với các điều khoản và điều kiện chi tiết dưới đây:

---

## ĐIỀU 1. GIẢI THÍCH TỪ NGỮ

Trong Hợp đồng này, các thuật ngữ dưới đây được hiểu thống nhất như sau:
1. **"Phần mềm" hoặc "Hệ thống ClinicEyes HIS":** Là Hệ thống phần mềm Quản lý Phòng khám Chuyên khoa Mắt & Kính thuốc ngoại trú do Bên B thiết kế, xây dựng và làm chủ quyền tác giả (kiến trúc Modular Monolith Web-based gồm Backend API, Giao diện Web Portal, Cơ sở dữ liệu PostgreSQL và Hàng đợi đồng bộ nền Redis/BullMQ), được mô tả chi tiết tại **Phụ lục 01**.
2. **"Quyền sử dụng trọn gói tại 01 cơ sở" (Single-Site Perpetual License):** Là quyền sử dụng Phần mềm không độc quyền, không giới hạn thời gian sử dụng và không giới hạn số lượng tài khoản nhân viên nội bộ hoạt động tại **01 (một) địa điểm Phòng khám** của Bên A ghi tại phần đầu Hợp đồng.
3. **"Hạ tầng On-Premise / VPS riêng":** Là máy chủ vật lý đặt trực tiếp tại Phòng khám của Bên A (mạng LAN/Wi-Fi nội bộ) hoặc máy chủ ảo riêng (VPS / Cloud Server) do Bên A đứng tên thuê bao và nắm toàn quyền quản trị tài khoản gốc.
4. **"Cổng Đơn thuốc Quốc gia":** Là Hệ thống thông tin quốc gia về quản lý kê đơn thuốc và bán thuốc theo đơn của Bộ Y tế tại địa chỉ `donthuocquocgia.vn` (hoặc địa chỉ API chính thức tương đương theo quy định của Bộ Y tế).
5. **"Dữ liệu Phòng khám":** Là toàn bộ dữ liệu phát sinh trong quá trình hoạt động của Bên A trên Phần mềm, bao gồm nhưng không giới hạn: hồ sơ hành chính và lịch sử khám mắt của người bệnh, kết quả đo thị lực – khúc xạ – nhãn áp – cận lâm sàng, đơn kính mắt, đơn thuốc, phiếu thu viện phí, danh mục giá nhập/giá bán thuốc và tròng/gọng kính.
6. **"Yêu cầu thay đổi / nâng cấp" (Change Request – CR):** Là các yêu cầu bổ sung tính năng mới, viết thêm phân hệ mới, kết nối thiết bị/phần mềm bên thứ ba hoặc thiết kế lại quy trình nằm ngoài phạm vi đặc tả đã chốt tại **Phụ lục 01**.

---

## ĐIỀU 2. ĐỐI TƯỢNG VÀ PHẠM VI CÔNG VIỆC CỦA HỢP ĐỒNG

### 2.1. Phạm vi cung cấp và triển khai tiêu chuẩn
Bên A đồng ý thuê và Bên B đồng ý thực hiện cung cấp quyền sử dụng, cài đặt, cấu hình, đào tạo chuyển giao và bảo hành trọn bộ **Hệ thống ClinicEyes HIS (08 phân hệ khép kín)** tại Phòng khám của Bên A, bao gồm:
1. **Cấp quyền sử dụng trọn gói (License vĩnh viễn tại 01 cơ sở)** đối với toàn bộ 08 phân hệ nghiệp vụ chuẩn của ClinicEyes HIS:
   - Phân hệ 01: Tiếp nhận người bệnh & Quản lý hàng đợi phòng khám (`/reception`);
   - Phân hệ 02: Bàn khám Bác sĩ Chuyên khoa Mắt & Đo thị lực / Đo khúc xạ chuẩn biểu mẫu `OP002_BYT` (`/doctor`);
   - Phân hệ 03: Chẩn đoán hình ảnh Mắt (OCT, Đáy mắt, Siêu âm A/B, Thị trường) & Thủ thuật Nhãn khoa (`/cls`);
   - Phân hệ 04: Kê đơn thuốc điện tử & Worker liên thông tự động Cổng Đơn thuốc Quốc gia `donthuocquocgia.vn`;
   - Phân hệ 05: Thu ngân, Viện phí đa đợt / thu gộp & Tích hợp thanh toán mã QR động `VietQR` (`/cashier`);
   - Phân hệ 06: Quản lý Quầy Kính thuốc, Đơn kính, Quy trình Mài lắp – Giao kính & Bán lẻ kính (`/optical`);
   - Phân hệ 07: Quản lý Nhà thuốc nội bộ, Phát thuốc theo đơn & Bán lẻ thuốc nhãn khoa (`/pharmacy`);
   - Phân hệ 08: Báo cáo thống kê doanh thu – mặt bệnh ICD-10 chuyên khoa Mắt & Quản trị hệ thống, Phân quyền đa vai trò RBAC, Audit Log, Master Data Hãng/Tròng/Gọng kính & Cập nhật giá hãng hàng loạt (`/reports`, `/admin`).
2. **Dịch vụ cài đặt và cấu hình ban đầu:**
   - Cài đặt môi trường máy chủ (Docker, PostgreSQL 16, Redis 7, Backend, Frontend, cơ chế tự động khởi động lại khi cúp điện/khởi động máy và kịch bản sao lưu cơ sở dữ liệu định kỳ);
   - Cấu hình thông tin pháp lý Phòng khám, danh sách phòng chức năng, tài khoản người dùng theo 04 nhóm quyền (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `CASHIER`);
   - Khởi tạo bộ danh mục nền tảng: Danh mục mã bệnh ICD-10 (bao gồm chương bệnh Mắt `H00–H59`), hỗ trợ nạp (import Excel `.xlsx`) Danh mục thuốc chuẩn BYT, Danh mục kỹ thuật chuẩn BYT và Danh mục ban đầu Hãng / Tròng kính / Gọng kính do Bên A cung cấp;
   - Cấu hình kết nối mã hóa Token liên thông Cổng Đơn thuốc Quốc gia (`clinic_token`, `doctor_token`) và thông tin tài khoản nhận thanh toán `VietQR`;
   - Cấu hình tiêu đề thông tin Phòng khám trên 04 nhóm biểu mẫu in tiêu chuẩn (Phiếu đo khúc xạ `OP002_BYT`, Đơn kính mắt, Đơn thuốc có mã QR quốc gia, Phiếu thu viện phí/kính thuốc/nhà thuốc).
3. **Đào tạo và hỗ trợ vận hành:** Hướng dẫn trực tiếp hoặc trực tuyến cho Bác sĩ và nhân sự các bộ phận; đồng hành hỗ trợ trong giai đoạn chạy chính thức (Go-Live) và bảo hành miễn phí **12 (mười hai) tháng**.

### 2.2. Các hạng mục nằm ngoài phạm vi Hợp đồng tiêu chuẩn (Out-of-Scope)
Trừ khi được hai Bên thỏa thuận bổ sung bằng Phụ lục riêng có tính phí tại **Phụ lục 02**, giá trị Hợp đồng này **không bao gồm**:
1. Chi phí mua sắm thiết bị phần cứng (máy chủ, máy tính trạm, máy in, thiết bị mạng Wi-Fi/LAN, bộ lưu điện UPS), chi phí thuê VPS/Cloud hàng tháng, tên miền riêng, chứng chỉ SSL trả phí, chữ ký số (USB Token/HSM) hoặc phí dịch vụ ngân hàng/trung gian thanh toán tự động báo có Webhook VietQR (nếu ngân hàng thu phí).
2. Phân hệ giám định và thanh toán Bảo hiểm Y tế trực tuyến (xuất cổng dữ liệu XML 4210 / XML 130 kết nối Cổng Giám định BHXH Việt Nam).
3. Tích hợp phát hành trực tiếp Hóa đơn điện tử khởi tạo từ máy tính tiền kết nối cơ quan Thuế (VNPT, Viettel SInvoice, MISA meInvoice...).
4. Đấu nối cáp tín hiệu phần cứng (RS232/COM/DICOM/PACS) đọc tự động thông số thô trực tiếp từ máy đo khúc xạ tự động, máy đo nhãn áp hơi, máy chụp OCT hoặc máy sinh hiển vi vào phần mềm.
5. Phát triển ứng dụng di động độc lập (Native Mobile App trên iOS App Store / Google Play Store) dành riêng cho bệnh nhân đặt lịch.

---

## ĐIỀU 3. PHƯƠNG THỨC TRIỂN KHAI HẠ TẦNG

1. Hai Bên thống nhất triển khai Hệ thống ClinicEyes HIS theo mô hình *(đánh dấu `[x]` vào phương án áp dụng)*:
   - `[ ]` **Phương án A – Máy chủ cục bộ tại Phòng khám (On-Premise LAN):** Phần mềm và Cơ sở dữ liệu được cài đặt trên máy chủ / máy tính chính đặt tại Phòng khám của Bên A; các máy trạm (Bàn khám Bác sĩ, Lễ tân, Thu ngân, Quầy kính, Nhà thuốc, Phòng CLS) truy cập qua trình duyệt Web trong mạng nội bộ tốc độ cao (và chỉ cần kết nối Internet khi đẩy đơn thuốc lên `donthuocquocgia.vn` hoặc tạo/đối soát mã `VietQR`).
   - `[ ]` **Phương án B – Máy chủ ảo riêng (Private VPS / Cloud Server của Bên A):** Phần mềm và Cơ sở dữ liệu được cài đặt trên VPS tại Việt Nam do Bên A đứng tên thuê bao, cấu hình HTTPS bảo mật để Bác sĩ và nhân sự truy cập làm việc mọi nơi qua trình duyệt Web.
2. Cấu hình phần cứng / máy chủ khuyến nghị tối thiểu để hệ thống vận hành ổn định dưới 1 giây mỗi thao tác được quy định tại **Phụ lục 02**.
3. **Cơ chế an toàn và sao lưu dữ liệu (Backup):** Bên B thiết lập kịch bản tự động xuất bản sao lưu cơ sở dữ liệu định kỳ hàng ngày (Daily PostgreSQL Dump `.sql`) lưu sang phân vùng ổ cứng độc lập hoặc thư mục lưu trữ đám mây (Google Drive / OneDrive / Cloud Storage) của Bên A, đồng thời bàn giao tài liệu hướng dẫn sao lưu – phục hồi cho Bên A.

---

## ĐIỀU 4. TIẾN ĐỘ TRIỂN KHAI, ĐÀO TẠO VÀ NGHIỆM THU

Tổng thời gian triển khai dự kiến từ **07 đến 14 ngày làm việc** kể từ ngày Bên B nhận được khoản tạm ứng Đợt 1 và đầy đủ thông tin cấu hình cơ bản theo **Phụ lục 03**, chia làm 04 giai đoạn:

| Giai đoạn | Nội dung công việc chính | Thời gian dự kiến | Kết quả đầu ra |
| :--- | :--- | :---: | :--- |
| **Giai đoạn 1:** Khởi tạo hạ tầng | Kiểm tra thiết bị máy chủ/VPS, cài đặt Docker, Database PostgreSQL 16, Redis 7, Backend & Frontend ClinicEyes HIS. | 02 – 03 ngày làm việc | Hệ thống truy cập ổn định qua trình duyệt tại Phòng khám. |
| **Giai đoạn 2:** Cấu hình & Nạp danh mục | Cấu hình thông tin Phòng khám, tài khoản RBAC, nạp danh mục thuốc/dịch vụ/tròng-gọng kính từ file Excel chuẩn, cấu hình Token liên thông BYT & VietQR. | 02 – 04 ngày làm việc | Bộ dữ liệu Master Data sẵn sàng để chạy thử nghiệm. |
| **Giai đoạn 3:** Đào tạo & Chạy thử (UAT) | Đào tạo thao tác cho Bác sĩ, Lễ tân, CLS, Thu ngân, Quầy kính, Nhà thuốc; kiểm thử luồng khám thực tế từ tiếp đón đến in đơn kính/đơn thuốc/phiếu thu. | 02 – 03 ngày làm việc | Nhân sự nắm vững thao tác; tinh chỉnh thông tin hiển thị phiếu in (nếu có). |
| **Giai đoạn 4:** Vận hành chính thức & Nghiệm thu | Xóa dữ liệu nháp (test), đưa hệ thống vào khám chữa bệnh chính thức (Go-Live), theo dõi sát và ký Biên bản nghiệm thu bàn giao. | 05 ngày làm việc | Biên bản nghiệm thu bàn giao ký kết theo mẫu tại **Phụ lục 04**. |

**Quy định về Nghiệm thu:**
- Kết thúc Giai đoạn 4, hai Bên tiến hành đối chiếu các chức năng theo **Phụ lục 01** và ký **Biên bản nghiệm thu và bàn giao hệ thống** (**Phụ lục 04**). Các yêu cầu tinh chỉnh nhỏ về thẩm mỹ không làm ảnh hưởng đến tính đúng đắn của dữ liệu lâm sàng và tài chính sẽ không làm trì hoãn việc ký nghiệm thu mà được Bên B ghi nhận xử lý ngay trong chế độ bảo hành.
- **Nghiệm thu mặc nhiên:** Trong vòng **07 (bảy) ngày làm việc** kể từ ngày Bên B gửi thông báo hoàn tất triển khai bàn giao và Phòng khám của Bên A đã sử dụng Phần mềm vào hoạt động khám bệnh thực tế, nếu Bên A không có văn bản phản hồi nêu rõ các lỗi kỹ thuật chưa đạt so với **Phụ lục 01**, Hệ thống được mặc nhiên coi là đã nghiệm thu hoàn thành và đủ điều kiện thanh toán Đợt 3.

---

## ĐIỀU 5. GIÁ TRỊ HỢP ĐỒNG, THUẾ VÀ PHƯƠNG THỨC THANH TOÁN

### 5.1. Tổng giá trị Hợp đồng trọn gói ban đầu
Tổng chi phí cấp quyền sử dụng trọn gói Phần mềm ClinicEyes HIS (08 phân hệ tại 01 cơ sở Phòng khám) kèm dịch vụ cài đặt, cấu hình, đào tạo và 12 tháng bảo hành tiêu chuẩn là:
- **Bằng số:** **`[.........................]` VNĐ**
- **Bằng chữ:** *`[........................................................................... đồng]`*
*(Chi tiết cơ cấu hạng mục chi phí được quy định tại **Phụ lục 02**).*

### 5.2. Thỏa thuận về Thuế và Chứng từ thanh toán
Do Bên B là Cá nhân / Nhóm kỹ sư độc lập cung cấp phần mềm và dịch vụ triển khai, hai Bên thống nhất lựa chọn phương án thuế như sau *(đánh dấu `[x]` vào phương án thỏa thuận)*:
- `[ ]` **Phương án 1:** Giá trị Hợp đồng nêu tại Khoản 5.1 là **số tiền thực nhận (Net)** của Bên B. Trường hợp Bên A thuộc diện tổ chức/hộ kinh doanh phải kê khai, khấu trừ thuế thu nhập cá nhân / thuế GTGT tại nguồn theo quy định pháp luật thuế hiện hành, khoản thuế phát sinh (nếu có) sẽ do Bên A chịu và nộp thay trên cơ sở chứng từ chi trả hợp pháp.
- `[ ]` **Phương án 2:** Giá trị Hợp đồng nêu tại Khoản 5.1 **đã bao gồm** các nghĩa vụ thuế thu nhập cá nhân của Bên B theo quy định pháp luật hiện hành đối với cá nhân kinh doanh / hợp đồng dịch vụ cá nhân. Bên B cung cấp Bản sao CCCD, Mã số thuế cá nhân và Biên nhận thanh toán theo từng đợt để Bên A lưu hồ sơ kế toán.

### 5.3. Tiến độ và Phương thức thanh toán
Bên A thanh toán cho Bên B bằng hình thức chuyển khoản vào tài khoản ngân hàng của Bên B nêu tại phần đầu Hợp đồng (hoặc tiền mặt có ký Phiếu thu/Biên nhận) thành **03 (ba) đợt**:
- **Đợt 1 – Tạm ứng khởi tạo (40% giá trị Hợp đồng):** Tương ứng **`[....................]` VNĐ**, thanh toán trong vòng **03 (ba) ngày làm việc** kể từ ngày hai Bên ký kết Hợp đồng này.
- **Đợt 2 – Bàn giao cài đặt & Đào tạo (40% giá trị Hợp đồng):** Tương ứng **`[....................]` VNĐ**, thanh toán trong vòng **03 (ba) ngày làm việc** sau khi Bên B hoàn thành Giai đoạn 2 và buổi đào tạo hướng dẫn sử dụng ở Giai đoạn 3 (trước khi chuyển sang vận hành chính thức Go-Live).
- **Đợt 3 – Quyết toán nghiệm thu (20% giá trị Hợp đồng):** Tương ứng **`[....................]` VNĐ**, thanh toán trong vòng **05 (năm) ngày làm việc** kể từ ngày ký Biên bản nghiệm thu bàn giao (**Phụ lục 04**) hoặc ngày đủ điều kiện nghiệm thu mặc nhiên theo Điều 4.

### 5.4. Chính sách Phí bảo trì và Hỗ trợ kỹ thuật từ Năm thứ 02 trở đi (Tùy chọn)
1. Trong suốt **12 (mười hai) tháng đầu tiên** kể từ ngày nghiệm thu Go-Live, Bên A được **miễn phí 100%** chi phí bảo hành, sửa lỗi và hỗ trợ kỹ thuật theo Điều 8.
2. Kể từ tháng thứ 13 trở đi, Bên A có toàn quyền lựa chọn:
   - **Tiếp tục gia hạn Gói Bảo trì & Hỗ trợ kỹ thuật thường niên** với mức phí ưu đãi cố định là **`[....................]` VNĐ/năm** *(thông thường từ 15% – 20% giá trị Hợp đồng ban đầu; cam kết biên độ điều chỉnh nếu có trong các năm tiếp theo không vượt quá 10%/năm)* để được hỗ trợ kỹ thuật liên tục, kiểm tra sức khỏe cơ sở dữ liệu định kỳ và cập nhật miễn phí các thay đổi chuẩn dữ liệu liên thông của Bộ Y tế; **HOẶC**
   - **Không gia hạn Gói Bảo trì thường niên:** Bên A **vẫn được toàn quyền tiếp tục sử dụng vĩnh viễn** phiên bản Phần mềm đã bàn giao trên máy chủ của mình mà không bị khóa bất kỳ chức năng nào; khi phát sinh nhu cầu hỗ trợ kỹ thuật lẻ theo sự vụ (cài lại máy chủ khi đổi máy tính mới, nâng cấp phiên bản mới...), hai Bên sẽ tính phí theo từng lần công việc thực tế thỏa thuận.

---

## ĐIỀU 6. QUYỀN SỞ HỮU TRÍ TUỆ VÀ QUYỀN SỞ HỮU DỮ LIỆU Y TẾ

### 6.1. Quyền Sở hữu Trí tuệ đối với Phần mềm (Thuộc Bên B)
1. Toàn bộ quyền tác giả, mã nguồn (Source Code), cấu trúc thiết kế hệ thống, thuật toán xử lý nghiệp vụ và tài liệu kỹ thuật của Hệ thống **ClinicEyes HIS** thuộc quyền sở hữu trí tuệ hợp pháp và duy nhất của Bên B theo Luật Sở hữu trí tuệ Việt Nam.
2. Hợp đồng này là hợp đồng cấp quyền sử dụng Phần mềm cài đặt thực thi (Executable / Container Deployment) tại **01 (một) Phòng khám** của Bên A, **không phải** là hợp đồng chuyển nhượng quyền sở hữu mã nguồn độc quyền.
3. Bên A cam kết không tự ý hoặc cho phép bên thứ ba sao chép, dịch ngược mã nguồn (decompile / reverse engineer), gỡ bỏ thông tin bản quyền, cho thuê lại, bán lại hoặc tự ý nhân bản hệ thống sang cơ sở khám chữa bệnh / chi nhánh phòng khám thứ hai khi chưa có văn bản thỏa thuận mở rộng License với Bên B.

### 6.2. Quyền Sở hữu Tuyệt đối đối với Dữ liệu Phòng khám (Thuộc Bên A)
1. **100% Dữ liệu Phòng khám** (hồ sơ bệnh nhân, lịch sử khám mắt – đo khúc xạ, hình ảnh cận lâm sàng, đơn kính, đơn thuốc, dữ liệu doanh thu viện phí, danh mục nhà cung cấp, giá vốn/giá bán tròng – gọng kính và thuốc) thuộc **quyền sở hữu độc quyền và tuyệt đối của Bên A**.
2. Bên A có toàn quyền truy xuất, sao lưu, kết xuất dữ liệu ra các định dạng mở tiêu chuẩn (`.sql`, `.xlsx`, `.csv`) bất kỳ lúc nào phục vụ quản trị, kiểm tra chuyên môn của Sở Y tế hoặc chuyển đổi hệ thống trong tương lai.
3. Bên B cam kết **không cài đặt bất kỳ đoạn mã độc hại hay cơ chế khóa dữ liệu trái phép nào** nhằm giữ hoặc cản trở quyền truy cập dữ liệu khám chữa bệnh của Bên A trong mọi trường hợp (kể cả khi phát sinh tranh chấp thương mại, hai Bên giải quyết theo thủ tục pháp lý tại Điều 14 chứ tuyệt đối không làm hư hại hay chiếm giữ dữ liệu bệnh án của người bệnh).

---

## ĐIỀU 7. BẢO MẬT THÔNG TIN VÀ BẢO VỆ DỮ LIỆU CÁ NHÂN TRONG Y TẾ

1. Hai Bên nhận thức đầy đủ rằng dữ liệu khám chữa bệnh của người bệnh là **thông tin bí mật đời tư và dữ liệu cá nhân nhạy cảm** được pháp luật bảo vệ nghiêm ngặt theo Luật Khám bệnh, chữa bệnh năm 2023 và các quy định pháp luật hiện hành về bảo vệ dữ liệu cá nhân.
2. **Cam kết kỹ thuật bảo mật của Hệ thống ClinicEyes HIS:**
   - Thông tin xác thực nhạy cảm gồm Mã kết nối cơ sở (`clinic_token`) và Mật khẩu liên thông bác sĩ (`doctor_token`) với Cổng Đơn thuốc Quốc gia được mã hóa chuẩn **`AES-256-GCM`** trước khi lưu trữ vào cơ sở dữ liệu; mật khẩu người dùng được băm một chiều (`bcrypt`);
   - Phân quyền truy cập theo vai trò (`RBAC`) tách biệt rõ Lễ tân – Bác sĩ – Thu ngân/Kính/Dược – Quản trị viên;
   - Mọi thao tác nhạy cảm (như yêu cầu hủy phiếu thu, phê duyệt hủy phiếu thu, hủy/thay thế đơn thuốc đã liên thông, cập nhật bảng giá kính hàng loạt) đều được ghi nhận nhật ký kiểm toán (`Audit Log`) kèm thời gian và tài khoản thực hiện.
3. **Quy tắc bảo mật khi hỗ trợ kỹ thuật từ xa:**
   - Bên B chỉ truy cập vào máy chủ hoặc máy trạm của Bên A qua công cụ điều khiển từ xa (UltraViewer, AnyDesk, RustDesk, SSH...) khi có yêu cầu hoặc sự đồng ý theo từng phiên hỗ trợ của Bên A;
   - Bên B tuyệt đối không sao chép, chụp ảnh, phát tán, chia sẻ hoặc sử dụng danh sách bệnh nhân, số điện thoại người bệnh, hồ sơ bệnh án hay bảng giá nhập/bán kính thuốc và dược phẩm của Bên A cho bất kỳ bên thứ ba nào dưới mọi hình thức.
4. Nghĩa vụ bảo mật tại Điều này có hiệu lực ràng buộc vô thời hạn, kể cả sau khi Hợp đồng đã nghiệm thu thanh lý hoặc chấm dứt.

---

## ĐIỀU 8. BẢO HÀNH, BẢO TRÌ VÀ CAM KẾT HỖ TRỢ KỸ THUẬT (SLA)

### 8.1. Thời hạn và Phạm vi Bảo hành miễn phí
1. **Thời hạn bảo hành:** **12 (mười hai) tháng** tính từ ngày ký Biên bản nghiệm thu đưa Hệ thống vào vận hành chính thức (**Phụ lục 04**).
2. **Nội dung bảo hành miễn phí:**
   - Khắc phục miễn phí mọi lỗi kỹ thuật của Phần mềm (bug, sai lệch công thức tính tiền/tồn kho, lỗi hiển thị biểu mẫu in, lỗi phân quyền) không đúng với đặc tả tại **Phụ lục 01**;
   - Hỗ trợ kiểm tra và xử lý các trường hợp đơn thuốc bị treo/lỗi đồng bộ lên Cổng Đơn thuốc Quốc gia (`donthuocquocgia.vn`) do nguyên nhân từ phía cấu trúc dữ liệu gửi đi của Phần mềm; cập nhật tương thích miễn phí nếu Cổng `donthuocquocgia.vn` có điều chỉnh nhỏ về trường dữ liệu trong phạm vi chuẩn API hiện hành;
   - Hỗ trợ cài đặt lại Phần mềm từ bản sao lưu (tối đa **02 lần miễn phí** trong năm bảo hành) trong trường hợp Phòng khám của Bên A nâng cấp hoặc thay mới máy tính chủ do hỏng phần cứng.

### 8.2. Cam kết Thời gian Phản hồi và Khắc phục Sự cố (SLA)
Nhằm phù hợp đặc thù giờ khám của phòng khám tư nhân (bao gồm khám ngoài giờ chiều tối và cuối tuần), Bên B duy trì kênh tiếp nhận hỗ trợ kỹ thuật trực tiếp qua **Nhóm Zalo Kỹ thuật riêng của Phòng khám & Điện thoại Hotline** trong khung giờ **07:30 – 20:30 hàng ngày (từ Thứ Hai đến Chủ Nhật)** theo phân cấp sau:

| Mức độ sự cố | Mô tả tình huống điển hình | Thời gian phản hồi tiếp nhận | Thời gian khắc phục / đưa giải pháp xử lý |
| :--- | :--- | :---: | :---: |
| **Mức 1 – Khẩn cấp** | Hệ thống ngừng hoạt động hoàn toàn; Bác sĩ không thể lưu phiếu khám/kê đơn hoặc Thu ngân không thể lập phiếu thu cho bệnh nhân đang chờ. | Tối đa **30 phút** | Trong vòng **02 – 04 giờ** |
| **Mức 2 – Quan trọng** | Một chức năng phụ gặp lỗi nhưng không làm gián đoạn luồng khám chính (ví dụ: lỗi lệch căn lề in, lỗi xuất báo cáo Excel, lỗi đồng bộ nền 1 đơn thuốc cá biệt). | Tối đa **02 giờ** | Trong vòng **24 giờ** |
| **Mức 3 – Thông thường** | Giải đáp thắc mắc thao tác cho nhân viên mới, hỗ trợ import lại bảng giá hãng kính từ Excel, tinh chỉnh nhỏ câu chữ lời dặn mặc định. | Tối đa **04 giờ** | Trong vòng **01 – 03 ngày làm việc** |

---

## ĐIỀU 9. TRÁCH NHIỆM CHUYÊN MÔN Y KHOA VÀ GIỚI HẠN TRÁCH NHIỆM PHÁP LÝ

1. **Nguyên tắc trách nhiệm chuyên môn y khoa:**
   - Hệ thống **ClinicEyes HIS** là công cụ phần mềm hỗ trợ ghi chép, lưu trữ, tính toán số học và truyền tải dữ liệu hành chính – lâm sàng; **không phải là thiết bị chẩn đoán tự động và không thay thế quyết định chuyên môn của Bác sĩ**.
   - Bên A cùng đội ngũ Bác sĩ, Khúc xạ viên, Dược sĩ và Nhân viên của Phòng khám chịu hoàn toàn trách nhiệm chuyên môn và pháp lý trước người bệnh, Sở Y tế và Bộ Y tế đối với: độ chính xác của kết quả đo thị lực – khúc xạ – nhãn áp, chẩn đoán bệnh ICD-10, chỉ định cận lâm sàng/thủ thuật, thông số độ kính kê đơn (Cầu `SPH`, Trụ `CYL`, Trục `AXIS`, `ADD`, `KCĐT`), chủng loại – hàm lượng – liều dùng thuốc, cảnh báo dị ứng thuốc, thông tin người giám hộ trẻ em dưới 72 tháng tuổi, cũng như tính hợp lệ của Giấy phép hoạt động và Chứng chỉ hành nghề khi liên thông đơn thuốc quốc gia.
2. **Các trường hợp miễn trừ trách nhiệm kỹ thuật của Bên B:**
   - Gián đoạn liên thông đơn thuốc hoặc đối soát thanh toán QR xuất phát từ việc mất kết nối mạng Internet tại Phòng khám, sự cố bảo trì/quá tải từ phía máy chủ Cổng Đơn thuốc Quốc gia (`donthuocquocgia.vn`) của Bộ Y tế hoặc hệ thống Ngân hàng/Napas *(trong thời gian Cổng BYT bảo trì, Phần mềm vẫn cho phép Bác sĩ kê đơn – in đơn bình thường tại Phòng khám và tự động xếp hàng đợi đẩy bù khi Cổng hoạt động trở lại)*;
   - Mất mát dữ liệu do nhân sự của Bên A tự ý chạy lệnh xóa phân vùng dữ liệu gốc của Docker/Database (như `docker compose down -v`, format ổ cứng), nhiễm mã độc tống tiền (Ransomware) do tải phần mềm không rõ nguồn gốc lên máy chủ trái hướng dẫn an toàn của Bên B mà Bên A không duy trì ổ lưu trữ sao lưu tách biệt theo khuyến nghị tại Điều 3;
   - Sai lệch số liệu tài chính hoặc tồn kho do nhân sự Bên A dùng chung tài khoản đăng nhập, lộ mật khẩu nội bộ hoặc nhập sai giá vốn/giá bán/tồn kho đầu kỳ.
3. **Giới hạn bồi thường thiệt hại:** Trong mọi trường hợp phát sinh lỗi trực tiếp từ phía Bên B gây thiệt hại thực tế được chứng minh hợp pháp cho Bên A, tổng mức bồi thường thiệt hại tối đa của Bên B đối với toàn bộ Hợp đồng không vượt quá **100% tổng giá trị phí phần mềm thực tế mà Bên A đã thanh toán cho Bên B** theo Hợp đồng này; không bên nào phải chịu trách nhiệm đối với các thiệt hại gián tiếp hoặc khoản lợi nhuận kỳ vọng bị suy giảm.

---

## ĐIỀU 10. QUYỀN VÀ NGHĨA VỤ CỦA BÊN A

1. **Quyền của Bên A:**
   - Được cấp quyền sử dụng hợp pháp, ổn định và lâu dài Hệ thống ClinicEyes HIS tại Phòng khám theo đúng phạm vi Hợp đồng;
   - Yêu cầu Bên B triển khai đúng tiến độ, đào tạo đầy đủ và thực hiện nghiêm túc cam kết bảo mật dữ liệu y tế cũng như chế độ bảo hành 12 tháng tại Điều 7 và Điều 8;
   - Toàn quyền quản trị tài khoản `ADMIN` cao nhất của Phòng khám, chủ động thêm/bớt nhân viên, đổi mật khẩu, cấu hình luồng thu phí và kiểm tra lịch sử `Audit Log`.
2. **Nghĩa vụ của Bên A:**
   - Chuẩn bị sẵn sàng máy tính chủ/VPS, máy trạm, máy in, mạng nội bộ/Internet đạt cấu hình khuyến nghị tại **Phụ lục 02** và bố trí bộ lưu điện (UPS) cho máy chủ cục bộ (nếu chạy On-Premise);
   - Cung cấp kịp thời, chính xác các thông tin cấu hình pháp lý CSKCB, tài khoản/mã liên thông `donthuocquocgia.vn`, bảng giá dịch vụ, danh mục thuốc và kính thuốc theo **Phụ lục 03**; cử đầu mối phụ trách phối hợp kiểm thử và nghiệm thu với Bên B;
   - Quản lý chặt chẽ việc phân quyền tài khoản nội bộ, định kỳ kiểm tra tệp sao lưu cơ sở dữ liệu theo hướng dẫn của Bên B;
   - Thanh toán đầy đủ, đúng hạn các đợt chi phí cho Bên B theo quy định tại Điều 5.

---

## ĐIỀU 11. QUYỀN VÀ NGHĨA VỤ CỦA BÊN B

1. **Quyền của Bên B:**
   - Nhận thanh toán đầy đủ và đúng thời hạn theo quy định tại Điều 5;
   - Đề nghị Bên A cung cấp thông tin danh mục, tài khoản liên thông thử nghiệm/chính thức và bố trí nhân sự tham gia đào tạo để đảm bảo tiến độ dự án;
   - Từ chối thực hiện các yêu cầu can thiệp sửa/xóa trái phép lịch sử đơn thuốc đã liên thông thành công lên Cổng Bộ Y tế trái quy định pháp luật y tế *(Hệ thống bắt buộc tuân thủ quy trình Hủy đơn cũ có lý do – Tạo đơn thay thế mới có truy vết)*.
2. **Nghĩa vụ của Bên B:**
   - Triển khai Phần mềm đúng chất lượng, đầy đủ 08 phân hệ và tính năng đặc tả tại **Phụ lục 01**;
   - Đào tạo tận tình để Bác sĩ (bao gồm thao tác phím tắt khám nhanh) và nhân sự Phòng khám sử dụng thành thạo; bàn giao Tài liệu hướng dẫn sử dụng & vận hành sao lưu hệ thống;
   - Thực hiện nghiêm ngặt cam kết bảo mật dữ liệu bệnh nhân và bí mật kinh doanh của Phòng khám theo Điều 7; thực hiện đầy đủ nghĩa vụ bảo hành và hỗ trợ kỹ thuật theo Điều 8.

---

## ĐIỀU 12. CHẬM TIẾN ĐỘ, TẠM NGỪNG VÀ CHẤM DỨT HỢP ĐỒNG

1. **Chậm thanh toán / Chậm tiến độ:**
   - Trường hợp Bên A chậm thanh toán quá **10 (mười) ngày làm việc** so với thời hạn quy định tại Điều 5 mà không có lý do chính đáng được hai Bên thống nhất, Bên B có quyền tạm hoãn triển khai giai đoạn tiếp theo hoặc tạm ngừng dịch vụ hỗ trợ kỹ thuật cho đến khi khoản thanh toán được hoàn tất, đồng thời Bên A chịu lãi chậm trả theo mức **0,03%/ngày** trên số tiền chậm trả (nhưng tổng mức không vượt quá giới hạn lãi suất chậm trả theo Bộ luật Dân sự 2015).
   - Trường hợp Bên B chậm bàn giao hoàn thành triển khai quá **10 (mười) ngày làm việc** do lỗi chủ quan của Bên B (không bao gồm thời gian chờ Bên A cung cấp danh mục hoặc chờ Sở Y tế/Bộ Y tế cấp mã liên thông), Bên B chịu mức phạt chậm tiến độ **0,03%/ngày** tính trên giá trị phần công việc bị chậm (tối đa không quá **8%** giá trị Hợp đồng).
2. **Đơn phương chấm dứt Hợp đồng trước nghiệm thu:**
   - Nếu Bên B vi phạm nghiêm trọng nghĩa vụ triển khai dẫn đến Phần mềm không thể vận hành các chức năng cốt lõi theo **Phụ lục 01** và không khắc phục được trong vòng **15 (mười lăm) ngày** kể từ khi nhận thông báo bằng văn bản của Bên A, Bên A có quyền chấm dứt Hợp đồng và yêu cầu Bên B hoàn trả lại **100%** số tiền Bên A đã tạm ứng trong vòng 07 ngày làm việc.
   - Nếu Bên A đơn phương hủy bỏ Hợp đồng sau khi Bên B đã khởi tạo cài đặt mà không do lỗi của Bên B, khoản tạm ứng tương ứng với phần khối lượng công việc Bên B đã thực hiện sẽ không được hoàn lại; đồng thời Bên B bàn giao lại toàn bộ dữ liệu Bên A đã cung cấp (nếu có).

---

## ĐIỀU 13. SỰ KIỆN BẤT KHẢ KHÁNG

Sự kiện bất khả kháng là sự kiện xảy ra một cách khách quan, không thể lường trước và không thể khắc phục được mặc dù đã áp dụng mọi biện pháp cần thiết và khả năng cho phép (như thiên tai, hỏa hoạn, dịch bệnh phong tỏa, chiến tranh, đứt cáp quang diện rộng quốc gia, thay đổi đột ngột chính sách pháp luật làm đình chỉ hoạt động liên thông trên toàn quốc). Bên gặp sự kiện bất khả kháng phải thông báo cho Bên kia trong vòng **03 (ba) ngày** và được miễn trừ trách nhiệm vi phạm trong thời gian sự kiện bất khả kháng kéo dài.

---

## ĐIỀU 14. LUẬT ĐIỀU CHỈNH VÀ GIẢI QUYẾT TRANH CHẤP

1. Hợp đồng này được điều chỉnh và giải thích theo pháp luật nước Cộng hòa xã hội chủ nghĩa Việt Nam.
2. Mọi vướng mắc, bất đồng phát sinh trong quá trình thực hiện Hợp đồng trước hết được hai Bên ưu tiên giải quyết thông qua thương lượng, hòa giải trên tinh thần hợp tác và tôn trọng lẫn nhau trong thời hạn **30 (ba mươi) ngày** kể từ ngày phát sinh tranh chấp.
3. Trường hợp thương lượng không đạt kết quả, một trong hai Bên có quyền đưa vụ việc ra giải quyết tại **Tòa án nhân dân có thẩm quyền tại Việt Nam** theo quy định của Bộ luật Tố tụng dân sự. Phán quyết có hiệu lực pháp luật của Tòa án là quyết định cuối cùng mà hai Bên có nghĩa vụ thi hành; án phí do bên thua kiện chịu (trừ khi Tòa án có quyết định khác).

---

## ĐIỀU 15. ĐIỀU KHOẢN CHUNG

1. Hợp đồng này có hiệu lực kể từ ngày hai Bên ký kết. Các Phụ lục đính kèm (**Phụ lục 01, Phụ lục 02, Phụ lục 03 và Phụ lục 04**) là bộ phận cấu thành không tách rời và có giá trị pháp lý ngang với các điều khoản trong Hợp đồng này.
2. Mọi sửa đổi, bổ sung nội dung Hợp đồng hoặc yêu cầu nâng cấp tính năng mở rộng (Change Request) phải được hai Bên thống nhất lập thành Phụ lục Hợp đồng bằng văn bản có chữ ký của đại diện hai Bên.
3. Hợp đồng này được lập thành **02 (hai) bản gốc** bằng tiếng Việt có giá trị pháp lý ngang nhau, Bên A giữ **01 (một) bản**, Bên B giữ **01 (một) bản** để làm căn cứ thực hiện.

---

| ĐẠI DIỆN BÊN A<br>*(Chủ Phòng khám ký, ghi rõ họ tên & đóng dấu Phòng khám nếu có)* | ĐẠI DIỆN BÊN B<br>*(Ký và ghi rõ họ tên)* |
| :---: | :---: |
| <br><br><br><br><br>**Bác sĩ `[........................................]`** | <br><br><br><br><br>**`[........................................]`** |

---
---

# PHỤ LỤC 01
## ĐẶC TẢ KỸ THUẬT VÀ PHẠM VI 08 PHÂN HỆ HỆ THỐNG CLINICEYES HIS
*(Đính kèm Hợp đồng số `[....../2026/HĐTK-CLINICEYES]` ký ngày `[.../.../2026]`)*

### I. NỀN TẢNG KIẾN TRÚC KỸ THUẬT BÀN GIAO
- **Kiến trúc phần mềm:** Modular Monolith + State-driven Outpatient Workflow (kiểm soát chặt trạng thái lượt khám và điểm chạm thu phí).
- **Công nghệ nền tảng:** Backend NestJS (TypeScript) + Prisma ORM; Cơ sở dữ liệu quan hệ PostgreSQL 16 (hỗ trợ chỉ mục tìm kiếm nhanh dưới 1 giây và ràng buộc toàn vẹn dữ liệu); Hàng đợi bất đồng bộ Redis 7 + BullMQ; Giao diện Web Portal Next.js / React hỗ trợ chế độ Sáng/Tối (Light/Dark Mode), song ngữ Việt – Anh và phím tắt thao tác nhanh cho Bác sĩ (`F2`, `F4`, `F8`, `Ctrl+S`).

### II. CHI TIẾT CHỨC NĂNG 08 PHÂN HỆ NGHIỆP VỤ

| STT | Tên Phân hệ | Chi tiết Chức năng Nghiệp vụ Bàn giao |
| :---: | :--- | :--- |
| **01** | **Tiếp nhận & Hàng đợi**<br>(`/reception`) | • Tra cứu cực nhanh hồ sơ bệnh nhân cũ qua Số điện thoại, CCCD hoặc Họ tên (< 1 giây).<br>• Tiếp đón bệnh nhân mới: mã bệnh nhân tự động, ngày sinh, giới tính, BHYT, địa chỉ, cân nặng, tiền sử dị ứng; tự động kiểm tra quy tắc bắt buộc nhập **Người giám hộ** đối với bệnh nhi dưới 72 tháng tuổi.<br>• Xếp số thứ tự tự động theo từng Phòng khám Mắt trong ngày (`queue_number`).<br>• Hỗ trợ cấu hình linh hoạt 02 luồng vận hành: *(1) Thu phí công khám trước khi vào phòng Bác sĩ* hoặc *(2) Vào thẳng hàng đợi phòng khám Bác sĩ*. |
| **02** | **Khám Mắt & Đo Khúc Xạ**<br>(`/doctor`) | • Quản lý hàng đợi chờ khám theo thời gian thực, gọi khám, ghi nhận sinh hiệu, lý do khám, bệnh sử, chẩn đoán sơ bộ và chốt mã bệnh **ICD-10 chính/phụ**.<br>• **Phiếu Khám Mắt & Đo Thị Lực / Đo Khúc Xạ chuẩn biểu mẫu `OP002_BYT`** gồm 05 khối thông số tách biệt Mắt Phải (`MP/OD`) – Mắt Trái (`MT/OS`) kèm `KCĐT Xa/Gần (mm)`: *(1) Kính cũ, (2) Khúc xạ hiện tại, (3) Khúc xạ liệt điều tiết, (4) Soi bóng đồng tử (Skiascopy), (5) Kính đề nghị* — tích hợp bộ chọn nhanh (`QuickPick`) độ Cầu (`SPH`), Trụ (`CYL`), Trục (`AXIS`), `ADD`, Thị lực không kính / kính lỗ / có kính.<br>• Ghi nhận **Nhãn áp (`IOP - mmHg`)** kèm phương pháp đo & thời điểm đo.<br>• Khám **Sinh hiển vi (`Slit-Lamp`) & Đáy mắt** tách riêng `OD/OS` theo 09 cấu trúc giải phẫu (Mi – Lệ đạo, Kết mạc, Giác mạc, Tiền phòng, Mống mắt – Đồng tử, Thủy tinh thể, Dịch kính, Đáy mắt/Võng mạc – Gai thị, Vận nhãn – Lác) kèm mẫu điền nhanh bình thường.<br>• Xem nhanh toàn bộ **Lịch sử khám mắt & độ kính các lần khám trước** của bệnh nhân trên cùng màn hình.<br>• Lập **Đơn Kính Mắt (`OP002_BYT`)**: chọn loại tròng đề nghị, mục tiêu cấp mới/thay tròng, liên kết chọn trực tiếp sản phẩm Tròng kính & Gọng kính từ Master Data để chuyển sang Quầy Kính/Thu ngân. |
| **03** | **CĐHA & Thủ thuật Mắt**<br>(`/cls`) | • Bác sĩ chỉ định dịch vụ CĐHA mắt (chụp OCT, chụp đáy mắt màu, siêu âm mắt A/B, đo thị trường...) và thủ thuật nhãn khoa ngay tại bàn khám.<br>• **Quy tắc kiểm soát thất thoát viện phí:** Phòng CLS chỉ thực hiện và trả kết quả khi chỉ định đã được Thu ngân xác nhận thu phí (`is_paid = true`).<br>• Nhập mô tả kết quả, kết luận bình thường/bất thường, đính kèm tệp/hình ảnh kết quả trả ngược tức thời về màn hình Bác sĩ. |
| **04** | **Kê đơn Thuốc & Liên thông Cổng BYT**<br>(`donthuocquocgia.vn`) | • Kê đơn thuốc nhãn khoa hỗ trợ chọn vị trí dùng đặc thù (**`OD` Mắt phải, `OS` Mắt trái, `OU` Hai mắt, Uống, Khác**), liều Sáng – Trưa – Chiều – Tối, số ngày dùng, lời dặn và ngày hẹn tái khám.<br>• Tự động sinh **Mã đơn thuốc quốc gia 14 ký tự** chuẩn quy định Bộ Y tế (`[Mã CSKCB 5 ký tự][7 ký tự định danh]-[Loại đơn c/h/n]`).<br>• Kiểm tra hợp lệ trước khi lưu (Pre-validation: mã dược quốc gia, ICD-10, cân nặng & người giám hộ trẻ < 72 tháng).<br>• Hàng đợi nền **BullMQ Worker** tự động đẩy đơn lên `donthuocquocgia.vn` với cơ chế tự động thử lại khi mạng chập chờn (`1 phút → 5 phút → 15 phút`).<br>• Tuân thủ quy trình pháp lý khi sửa đơn đã liên thông: **Gọi API Hủy đơn cũ có lý do → Khởi tạo đơn thay thế mới** (lưu vết chuỗi `replaced_by_id`, tuyệt đối không ghi đè mất dấu vết). |
| **05** | **Thu ngân, Viện phí & VietQR**<br>(`/cashier`) | • Thu tiền tách đợt linh hoạt (Công khám / Cận lâm sàng / Đơn kính / Đơn thuốc) hoặc thu gộp; hỗ trợ chiết khấu/miễn giảm.<br>• Đa phương thức thanh toán: **Tiền mặt, Quẹt thẻ POS, Chuyển khoản ngân hàng và tạo mã QR động `VietQR`** đúng số tiền từng hóa đơn (hỗ trợ sẵn cổng Webhook đối soát tự động).<br>• **Kiểm soát nội bộ chặt chẽ:** Nhân viên Thu ngân không thể tự ý xóa phiếu thu đã thanh toán; mọi thao tác hủy phiếu thu phải gửi yêu cầu kèm lý do (`VOID_PENDING_APPROVAL`) và bắt buộc có tài khoản `ADMIN` (Bác sĩ chủ phòng khám) phê duyệt (`VOIDED`). |
| **06** | **Quầy Kính thuốc & Mài lắp**<br>(`/optical`) | • Tiếp nhận đơn kính điện tử trực tiếp từ phòng khám Bác sĩ.<br>• Quản lý trọn vẹn vòng đời đơn kính: `Mới kê đơn (PRESCRIBED)` → `Đặt cắt tại PK (ORDERED)` → `Đã thanh toán (PAID)` → `Đang mài lắp (IN_LAB)` → `Kính hoàn tất chờ giao (READY)` → `Đã giao kính (DELIVERED)`.<br>• Hỗ trợ bán lẻ trực tiếp Tròng kính, Gọng kính, Kính áp tròng, Phụ kiện kính cho khách vãng lai không qua khám và tự động trừ tồn kho khi thanh toán. |
| **07** | **Nhà thuốc & Bán lẻ Dược**<br>(`/pharmacy`) | • Tiếp nhận đơn thuốc từ Bác sĩ, kiểm tra trạng thái thanh toán, xác nhận xuất phát thuốc (`is_dispensed`) và trừ tồn kho tự động.<br>• Hỗ trợ lập hóa đơn **Bán lẻ thuốc tại quầy** cho khách mua lẻ kèm hướng dẫn sử dụng trên phiếu in. |
| **08** | **Báo cáo & Quản trị Master Data**<br>(`/reports`, `/admin`) | • **Báo cáo quản trị:** Thống kê KPI lượt khám theo ngày/tuần/tháng/năm, cơ cấu doanh thu theo Công khám – CLS – Kính thuốc – Nhà thuốc, đối soát ca thu ngân, thống kê mô hình bệnh tật ICD-10 chuyên khoa Mắt, giám sát trạng thái đẩy đơn thuốc quốc gia và xuất báo cáo Excel.<br>• **Quản trị Master Data Kính thuốc chuyên sâu:** Quản lý Thương hiệu/Hãng kính (Essilor, Zeiss, Hoya, Chemi, Ray-Ban...), thông số chiết suất (`1.56`, `1.60`, `1.67`, `1.74`), thiết kế tròng, lớp phủ (`Coatings`), dải độ `SPH/CYL`, chất liệu/kiểu dáng/kích thước gọng, **03 mức giá** (Giá niêm yết hãng – Giá vốn nhập – Giá bán lẻ), cảnh báo tồn kho tối thiểu.<br>• **Công cụ cập nhật giá hãng hàng loạt:** Cập nhật giá theo công thức hàng loạt (`%` hoặc `+/- VNĐ` theo Hãng/Nhóm) hoặc **Import bảng giá hãng từ file Excel (`.xlsx`)** có lưu lịch sử biến động giá từng đợt (`OpticalPriceBatch` & `OpticalPriceHistory`).<br>• Quản trị cấu hình pháp lý CSKCB, tài khoản đa vai trò (`Multi-role RBAC`), Danh mục kỹ thuật chuẩn BYT, Danh mục thuốc chuẩn BYT và tra cứu `Audit Log` toàn hệ thống. |

### III. DANH MỤC BIỂU MẪU IN ẤN TIÊU CHUẨN TRONG HỆ THỐNG
1. **Phiếu Khám Mắt & Đo Khúc Xạ** (chuẩn bố cục chuyên khoa Mắt `OP002_BYT`, đầy đủ bảng khúc xạ, sinh hiển vi, nhãn áp, kết luận và lời dặn).
2. **Đơn Kính Mắt** (bảng thông số độ kính `MP/MT`, `KCĐT Xa/Gần`, tùy chọn tròng đề nghị, ghi chú sử dụng kính).
3. **Đơn Thuốc Ngoại Trú Điện Tử** (chuẩn thông tin Bộ Y tế kèm **Mã đơn 14 ký tự & Mã QR tra cứu liên thông quốc gia**).
4. **Phiếu Thu Viện Phí / Hóa Đơn Bán Lẻ Kính Thuốc – Nhà Thuốc** (hỗ trợ in khổ A5/A4 hoặc máy in hóa đơn tùy cấu hình trình duyệt).

---

# PHỤ LỤC 02
## BIỂU PHÍ TRIỂN KHAI, CẤU HÌNH HẠ TẦNG KHUYẾN NGHỊ & DỊCH VỤ MỞ RỘNG
*(Đính kèm Hợp đồng số `[....../2026/HĐTK-CLINICEYES]` ký ngày `[.../.../2026]`)*

### I. CHI TIẾT BIỂU PHÍ HỢP ĐỒNG TRỌN GÓI BAN ĐẦU

| STT | Hạng mục cung cấp và triển khai | Đơn vị tính | Số lượng | Thành tiền (VNĐ) |
| :---: | :--- | :---: | :---: | ---: |
| 1 | **Cấp quyền sử dụng trọn gói Hệ thống ClinicEyes HIS (08 phân hệ)**<br>*(Áp dụng vĩnh viễn tại 01 cơ sở Phòng khám; không giới hạn số tài khoản nhân viên nội bộ)* | Gói cơ sở | 01 | `[....................]` |
| 2 | **Dịch vụ cài đặt máy chủ, cấu hình CSKCB, nạp danh mục chuẩn BYT & Master Data Kính thuốc ban đầu, tích hợp Cổng Đơn thuốc Quốc gia & VietQR** | Gói triển khai | 01 | `[Đã bao gồm / ........]` |
| 3 | **Đào tạo chuyển giao vận hành trực tiếp/trực tuyến cho Bác sĩ và nhân sự Phòng khám** | Khóa đào tạo | 01 | `[Đã bao gồm / ........]` |
| 4 | **Bảo hành phần mềm & Hỗ trợ kỹ thuật tiêu chuẩn 12 tháng đầu tiên** | Năm | 01 | **Miễn phí** |
| | **TỔNG CỘNG GIÁ TRỊ HỢP ĐỒNG** | | | **`[....................]`** |

### II. CẤU HÌNH HẠ TẦNG PHẦN CỨNG / MÁY CHỦ KHUYẾN NGHỊ (DO BÊN A CHUẨN BỊ)

1. **Nếu triển khai Máy chủ cục bộ tại Phòng khám (On-Premise):**
   - **Máy tính chủ (có thể kiêm máy bàn khám hoặc máy quản lý cố định):** CPU tối thiểu Intel Core i5 thế hệ 10 trở lên (hoặc tương đương), **RAM 16 GB**, ổ cứng **SSD NVMe từ 256 GB trở lên**, Hệ điều hành Windows 10/11 Pro 64-bit hoặc Ubuntu Server LTS cài đặt Docker; kết nối mạng dây LAN Gigabit tới Router chính.
   - **An toàn điện & Sao lưu:** Trang bị **01 Bộ lưu điện (UPS)** cho máy chủ để tránh tắt máy đột ngột khi mất điện lưới; trang bị **01 ổ cứng gắn ngoài / USB dung lượng ≥ 64 GB** (hoặc tài khoản Google Drive/OneDrive) để nhận tệp sao lưu Database tự động hàng ngày.
2. **Nếu triển khai trên Máy chủ ảo riêng (VPS / Cloud Server tại Việt Nam):**
   - Cấu hình tối thiểu: **04 vCPU, 08 GB RAM, 80 GB NVMe SSD**, Hệ điều hành Ubuntu 22.04 / 24.04 LTS, băng thông trong nước ≥ 100 Mbps, bật tính năng Snapshot định kỳ của nhà cung cấp VPS.
3. **Máy trạm làm việc & Thiết bị in ấn:**
   - Máy tính/Laptop/Máy tính bảng tại Lễ tân, Bàn khám, Thu ngân, Quầy kính, Nhà thuốc chạy trình duyệt Google Chrome hoặc Microsoft Edge phiên bản mới;
   - Máy in Laser khổ A4/A5 để in Phiếu khúc xạ, Đơn kính, Đơn thuốc và Phiếu thu.

### III. BẢNG THAM CHIẾU DỊCH VỤ TÙY CHỌN MỞ RỘNG TRONG TƯƠNG LAI (NẾU BÊN A YÊU CẦU)

| STT | Hạng mục tùy chọn phát sinh ngoài phạm vi ban đầu | Đơn vị | Mức phí tham chiếu thỏa thuận |
| :---: | :--- | :---: | :--- |
| 1 | Gói Bảo trì & Hỗ trợ kỹ thuật thường niên (tùy chọn từ Năm thứ 02 trở đi) | Năm | `[....................]` VNĐ/năm |
| 2 | Cấp thêm quyền sử dụng (License) & triển khai cho Chi nhánh Phòng khám thứ 02 trở đi của cùng Bác sĩ | Cơ sở | Ưu đãi giảm `[30% – 40%]` so với cơ sở đầu |
| 3 | Thiết kế biểu mẫu in đặc thù riêng mới hoàn toàn hoặc lập trình báo cáo/tính năng mở rộng theo yêu cầu riêng (CR) | Man-day (Ngày công) | Báo giá theo khối lượng thực tế được hai Bên duyệt trước khi làm |

---

# PHỤ LỤC 03
## DANH MỤC THÔNG TIN PHÁP LÝ & DỮ LIỆU BÊN A CUNG CẤP ĐỂ CẤU HÌNH
*(Đính kèm Hợp đồng số `[....../2026/HĐTK-CLINICEYES]` ký ngày `[.../.../2026]`)*

Để đảm bảo tiến độ cài đặt Giai đoạn 1 và Giai đoạn 2, Bên A phối hợp cung cấp cho Bên B các thông tin sau:

| STT | Nhóm thông tin cấu hình | Nội dung chi tiết cần cung cấp | Trạng thái |
| :---: | :--- | :--- | :---: |
| 1 | **Thông tin pháp lý Phòng khám (hiển thị trên Phiếu in & Liên thông)** | Tên chính thức Phòng khám, Sở Y tế trực thuộc, Số GPHĐ & ngày cấp, Địa chỉ, Số điện thoại Hotline, Giờ làm việc, Logo phòng khám (nếu có). | `[ ]` |
| 2 | **Tài khoản Liên thông Cổng Đơn thuốc Quốc gia (`donthuocquocgia.vn`)** | • Mã CSKCB 5 ký tự & Mật khẩu/Token liên thông cơ sở (`clinic_token`);<br>• Danh sách Bác sĩ kê đơn: Họ tên, Số CCHN, Mã liên thông Bác sĩ (`ma_lien_thong_bac_si`) và Mật khẩu/Token liên thông Bác sĩ (`doctor_token`). | `[ ]` |
| 3 | **Tài khoản nhận thanh toán `VietQR`** | Tên Ngân hàng (mã BIN), Số tài khoản nhận tiền viện phí, Tên chủ tài khoản viết hoa không dấu. | `[ ]` |
| 4 | **Danh sách Nhân sự & Phân quyền (`RBAC`)** | Họ tên, số điện thoại và vai trò phân quyền (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `CASHIER`) của từng nhân sự tại Phòng khám; quy ước luồng thu phí công khám (thu trước hay khám trước). | `[ ]` |
| 5 | **Bảng giá Dịch vụ, Danh mục Thuốc & Master Data Kính thuốc** | • Bảng giá Công khám, dịch vụ CĐHA mắt (OCT, Đáy mắt, Siêu âm...) & Thủ thuật mắt;<br>• File Excel danh mục thuốc đang bán tại Nhà thuốc phòng khám (kèm giá bán & tồn kho đầu kỳ);<br>• File Excel danh mục Hãng kính, Tròng kính, Gọng kính đang kinh doanh (kèm giá niêm yết/giá vốn/giá bán & tồn kho đầu kỳ — theo file mẫu chuẩn do Bên B gửi). | `[ ]` |

---

# PHỤ LỤC 04
## MẪU BIÊN BẢN NGHIỆM THU VÀ BÀN GIAO ĐƯA HỆ THỐNG VÀO VẬN HÀNH
*(Sử dụng khi hoàn tất triển khai để kích hoạt Bảo hành 12 tháng & Quyết toán Đợt 3)*

**CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM**
**Độc lập – Tự do – Hạnh phúc**
***

### BIÊN BẢN NGHIỆM THU VÀ BÀN GIAO HỆ THỐNG PHẦN MỀM CLINICEYES HIS
*(Căn cứ Hợp đồng số `[....../2026/HĐTK-CLINICEYES]` ký ngày `[.../.../2026]`)*

Hôm nay, ngày `[...]` tháng `[...]` năm `[2026]`, tại Phòng khám `[........................................]`, đại diện hai Bên gồm:
- **Đại diện Bên A (Phòng khám):** Bác sĩ `[........................................]` — Chức vụ: Chủ phòng khám
- **Đại diện Bên B (Đơn vị triển khai):** Ông/Bà `[........................................]` — Chức vụ: Đại diện triển khai

Hai Bên cùng tiến hành kiểm tra, đánh giá thực tế và thống nhất nghiệm thu kết quả triển khai Hệ thống **ClinicEyes HIS** như sau:

#### 1. Kết quả kiểm tra các hạng mục bàn giao:
- `[ ]` **Hạ tầng & An toàn dữ liệu:** Đã cài đặt hoàn chỉnh Phần mềm và Cơ sở dữ liệu trên máy chủ/VPS của Bên A; đã kích hoạt và kiểm tra tệp sao lưu tự động định kỳ (`.sql`).
- `[ ]` **Phân hệ Tiếp nhận & Hàng đợi (`/reception`):** Tra cứu bệnh nhân, tiếp nhận mới, kiểm soát người giám hộ trẻ < 72 tháng và xếp số phòng khám hoạt động đúng.
- `[ ]` **Phân hệ Khám Mắt & Đo Khúc Xạ (`/doctor`):** Nhập liệu 05 khối khúc xạ `OP002_BYT`, nhãn áp, sinh hiển vi, tra cứu lịch sử mắt, in Phiếu đo khúc xạ và lập Đơn kính mắt hoạt động đúng.
- `[ ]` **Phân hệ CĐHA & Thủ thuật Mắt (`/cls`):** Chỉ định dịch vụ, kiểm soát thu phí trước thực hiện và trả kết quả về bàn khám hoạt động đúng.
- `[ ]` **Phân hệ Đơn thuốc & Liên thông Bộ Y tế (`donthuocquocgia.vn`):** Kê đơn thuốc nhãn khoa, sinh mã 14 ký tự, in đơn kèm QR và đồng bộ trạng thái liên thông hoạt động đúng.
- `[ ]` **Phân hệ Thu ngân & VietQR (`/cashier`):** Thu phí viện phí/kính/thuốc, hiển thị mã VietQR, in phiếu thu và luồng duyệt hủy phiếu thu của `ADMIN` hoạt động đúng.
- `[ ]` **Phân hệ Quầy Kính thuốc (`/optical`) & Nhà thuốc (`/pharmacy`):** Xử lý trạng thái mài lắp – giao kính, xuất thuốc theo đơn, bán lẻ và trừ tồn kho hoạt động đúng.
- `[ ]` **Phân hệ Báo cáo & Quản trị Master Data (`/reports`, `/admin`):** Phân quyền tài khoản `RBAC`, quản lý Master Data Tròng/Gọng kính, cập nhật giá hãng hàng loạt/Excel, báo cáo doanh thu và `Audit Log` hoạt động đúng.
- `[ ]` **Đào tạo & Tài liệu:** Đã hoàn thành đào tạo hướng dẫn sử dụng cho Bác sĩ và các bộ phận; đã bàn giao tài khoản `ADMIN` gốc và tài liệu hướng dẫn vận hành – sao lưu dữ liệu.

#### 2. Kết luận nghiệm thu:
1. Hệ thống phần mềm **ClinicEyes HIS** đạt đầy đủ yêu cầu kỹ thuật và nghiệp vụ theo Hợp đồng số `[....../2026/HĐTK-CLINICEYES]`, chính thức đưa vào vận hành phục vụ khám chữa bệnh (Go-Live) kể từ ngày ký Biên bản này.
2. Thời hạn bảo hành miễn phí **12 (mười hai) tháng** bắt đầu tính từ ngày `[.../.../2026]` đến hết ngày `[.../.../2027]`.
3. Biên bản này là căn cứ pháp lý hoàn tất để Bên A thanh toán giá trị quyết toán **Đợt 3 (20% giá trị Hợp đồng)** cho Bên B theo quy định tại Khoản 5.3 Điều 5 của Hợp đồng.

Biên bản được lập thành 02 (hai) bản gốc có giá trị pháp lý như nhau, mỗi Bên giữ 01 (một) bản.

| ĐẠI DIỆN BÊN A<br>*(Ký, ghi rõ họ tên)* | ĐẠI DIỆN BÊN B<br>*(Ký, ghi rõ họ tên)* |
| :---: | :---: |
| <br><br><br><br>**Bác sĩ `[........................................]`** | <br><br><br><br>**`[........................................]`** |
