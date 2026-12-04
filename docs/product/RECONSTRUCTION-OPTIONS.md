# M1.1 — Phương án tái xây dựng

**Source `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`**. Mọi phương án dưới đây là [P]. Mỗi phương án giữ quyền đọc dữ liệu cũ và các bất biến Truth Core. [Bằng chứng tính năng](FEATURE-MATRIX.md) · [Điểm gãy hành trình](PRODUCT-FLOWS.md)

| Phương án | Sản phẩm nhìn thấy | Công sức, rủi ro và điều kiện |
| --- | --- | --- |
| Phục hồi năng lực lịch sử | Practice, Applied Algorithms, toàn bộ Xưởng, Arena và Library phong phú. Khôi phục một số module từ source July có thật; thiết kế lại contract cho các UI tháng 9 nếu owner chọn. | **Cao nhất.** Nhiều cổng runner và UI/CSS, phải đối chiếu API/module, migration, ổn định judge và test nhiều bề mặt. Thiếu source tháng 9 nên mục tiêu parity đầy đủ hiện bất khả kiểm chứng. Phù hợp nếu có người dùng cụ thể cần từng năng lực và owner chấp nhận kiểm chứng từng phần. |
| Tái xây dựng chọn lọc | Practice đầy đủ evidence, một luồng điều tra lỗi và một Xưởng C++ có yêu cầu thay đổi rõ. Home cho biết bước tiếp theo và lý do. Applied Algorithms nâng cao, game modes và Electron đứng ngoài đường mặc định. | **Vừa.** Giữ code/format có giá trị, cần repair Truth Core consumer và Workshop revision gates. Kiểm giả thuyết cầu nối bằng một vertical slice và bằng chứng học. Nếu pilot cho thấy nối Practice–Xưởng không tạo giá trị, dễ thu hẹp tiếp. |
| Tinh giản mạnh | IDE, Library, Run/Judge, History và debug evidence; Xưởng chỉ là challenge/starter riêng hoặc để ngoài sản phẩm đầu. AI/hình ảnh tùy chọn. | **Thấp hơn cho bản đầu.** Giảm execution variants và UI. Hoãn lớp kỹ năng kỹ thuật thực hành, nên sản phẩm dễ giống IDE online phổ thông. Vẫn cần containment khi nhận source public. Giữ data và ranh giới để thử lại Xưởng sau nếu có nhu cầu. |

## Vì sao ưu tiên lát cắt chọn lọc

[C] Module workspace mất API, nhưng Xưởng có đủ seed, editable file, scenario, preview, kiểm tra và arc. Đây là chỗ rẻ nhất để kiểm giả thuyết chuyển năng lực. [P] Chọn một kịch bản C++ với input và tiêu chí thay đổi hiểu được, thí dụ thích nghi BFS trước yêu cầu mới. Khi chấp nhận source từ Practice, giữ link tới attempt immutable và phân biệt ôn kỹ thuật với quyền vào Xưởng. Đo completion vòng lỗi, tỷ lệ chuyển tiếp và khả năng vượt một yêu cầu mới có verifier. Đừng suy từ lượt mở Xưởng hoặc điểm XP sang kết quả học. [Luồng C–E](PRODUCT-FLOWS.md)

[C] Moment, WA Review, AI Coach, Bug Cards và Stress Lab cùng phục vụ tìm lỗi nhưng sở hữu dữ liệu khác nhau. [P] Hợp nhất **điểm vào và tuyến thao tác**, giữ history/diff, hint theo mức, kiểm thử và counterexample như thao tác có điều kiện. Dời quiz/mistake recap sau kết luận lỗi. Giữ một đường không cần AI; yêu cầu xác nhận patch và Judge lại. Nếu cố gom stress engine với chat transport sẽ làm khó độc lập kiểm chứng hai loại kết quả. [Danh mục](FEATURE-MATRIX.md)

[C] Một số game modes có module/router và state đang tồn tại nhưng boot mặc định đóng băng Arena, Rush, Boss và Contests. CoreFill vẫn được init. [P] Giữ kịch bản/rating history và dùng chúng để đánh giá kỹ năng mục tiêu sau pilot. Streak có thể giúp nhịp tập khi đo được tác dụng; gauntlet có thể thành preset thử nghiệm. Hoãn Arena, Boss, Rush và Gauntlet trong đường mặc định. Ưu tiên bỏ hiệu ứng nặng khỏi đường học sau owner duyệt vì chi phí cascade, motion và thời gian tương tác; giữ ảnh quan sát trước khi đổi. [Kiến trúc UI](ARCHITECTURE-AUDIT.md)

[P] ForgeTransfer chỉ nên dùng làm tên tính năng khi đã chốt nghĩa. Hai cách khả thi là seed có liên kết evidence và chuyển một thành phần code có ràng buộc interface mới. Cách đầu dễ kiểm chứng với baseline. Cách sau sát nghĩa chuyển code và đòi mapping, compatibility, ownership/licensing, verification cho phần tái sử dụng. Brand toàn sản phẩm có thể chờ dữ liệu pilot. [Quyết định D2](OWNER-DECISIONS.md)

## Bảo toàn chung

- Giữ nguyên ancestry, canonical statement, immutable attempts, receipts và schema cũ. Lưu backup dữ liệu nếu một task sau có migration, xác định version, test rollback trên bản sao owned.
- Giữ fixture CSS/asset theo exact SHA và ảnh startup quan sát. Owner duyệt baseline hình trước một thay đổi làm mất tương đương.
- Dùng tài liệu tháng 7 làm nguồn để nghiên cứu contract và chọn một implementation để đối chiếu. Mở lại recovery tháng 9 khi xuất hiện backup/object/build có provenance mới.
- Dừng ở architecture/local gate cho bất kỳ phương án nào trước khi mở public submissions. [Web-first readiness](ARCHITECTURE-AUDIT.md)
