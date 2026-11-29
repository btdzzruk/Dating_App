/**
 * Điều khoản sử dụng & Chính sách quyền riêng tư của "mơ.".
 *
 * ⚠️ Đây là BẢN NHÁP do lập trình viên soạn để app có nội dung hiển thị — cần luật sư/chuyên gia pháp lý
 * rà soát trước khi phát hành chính thức (đặc biệt về Luật Bảo vệ dữ liệu cá nhân 2025 và Nghị định 13/2023/NĐ-CP).
 * TODO: điền thông tin pháp nhân, địa chỉ và email liên hệ thật.
 */

export const LEGAL_UPDATED = '28/11/2026';
export const COMPANY_NAME = 'mơ.'; // TODO: tên pháp nhân / hộ kinh doanh vận hành ứng dụng
export const CONTACT_EMAIL = 'hotro@mo.app'; // TODO: thay bằng email liên hệ thật

export interface LegalSection {
  title: string;
  body: string[];
}

export interface LegalDoc {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export const TERMS: LegalDoc = {
  title: 'Điều khoản sử dụng',
  intro: `Chào mừng bạn đến với ${COMPANY_NAME}. Khi tạo tài khoản hoặc sử dụng ứng dụng, bạn đồng ý với các điều khoản dưới đây. Vui lòng đọc kỹ trước khi tiếp tục.`,
  sections: [
    {
      title: '1. Điều kiện sử dụng',
      body: [
        'Bạn phải từ đủ 18 tuổi trở lên. Chúng tôi có thể khoá tài khoản nếu phát hiện người dùng chưa đủ tuổi.',
        'Mỗi người chỉ được có một tài khoản, đăng ký bằng số điện thoại chính chủ.',
        'Bạn không bị cấm sử dụng dịch vụ theo pháp luật Việt Nam và chưa từng bị chúng tôi khoá tài khoản vĩnh viễn.',
      ],
    },
    {
      title: '2. Tài khoản của bạn',
      body: [
        'Bạn chịu trách nhiệm về mọi hoạt động diễn ra trên tài khoản của mình và giữ bí mật mã OTP.',
        'Thông tin hồ sơ (tên, tuổi, ảnh, nghề nghiệp…) phải trung thực và là của chính bạn.',
        'Bạn có thể xoá tài khoản bất kỳ lúc nào tại Cài đặt → Xoá tài khoản.',
      ],
    },
    {
      title: '3. Quy tắc cộng đồng',
      body: [
        'Tôn trọng người khác. Nghiêm cấm quấy rối, đe doạ, xúc phạm, phân biệt đối xử hoặc bắt nạt.',
        'Không đăng ảnh khoả thân, khiêu dâm, bạo lực, ảnh của người khác hoặc ảnh có trẻ em một mình.',
        'Không lừa đảo, mạo danh, vay mượn tiền, kêu gọi đầu tư, bán hàng, quảng cáo hay spam.',
        'Không mua bán dâm, buôn bán chất cấm hoặc bất kỳ hành vi vi phạm pháp luật nào.',
        'Không dùng bot, công cụ tự động hoặc thu thập dữ liệu người dùng khác.',
      ],
    },
    {
      title: '4. Nội dung bạn đăng',
      body: [
        'Bạn giữ quyền sở hữu với ảnh và nội dung của mình. Bạn cấp cho chúng tôi quyền lưu trữ và hiển thị nội dung đó cho người dùng khác để vận hành dịch vụ.',
        'Chúng tôi có quyền gỡ nội dung vi phạm điều khoản mà không cần báo trước.',
      ],
    },
    {
      title: '5. An toàn khi gặp gỡ',
      body: [
        `${COMPANY_NAME} không kiểm tra lý lịch người dùng và không chịu trách nhiệm cho hành vi của người dùng ngoài ứng dụng.`,
        'Hãy gặp nhau ở nơi công cộng, báo cho người thân biết, không chuyển tiền cho người mới quen.',
        'Dùng tính năng Báo cáo / Chặn trong cuộc trò chuyện khi gặp hành vi đáng ngờ. Nếu gặp nguy hiểm, hãy gọi 113.',
      ],
    },
    {
      title: '6. Báo cáo và xử lý vi phạm',
      body: [
        'Mọi báo cáo được xem xét bí mật; người bị báo cáo không biết ai đã báo cáo.',
        'Tuỳ mức độ, chúng tôi có thể cảnh cáo, tạm khoá hoặc khoá vĩnh viễn tài khoản, và phối hợp với cơ quan chức năng khi pháp luật yêu cầu.',
      ],
    },
    {
      title: '7. Giới hạn trách nhiệm',
      body: [
        'Dịch vụ được cung cấp "như hiện có". Chúng tôi không đảm bảo bạn sẽ tìm được người phù hợp hay dịch vụ luôn không gián đoạn.',
        'Trong phạm vi pháp luật cho phép, chúng tôi không chịu trách nhiệm cho thiệt hại gián tiếp phát sinh từ việc sử dụng ứng dụng.',
      ],
    },
    {
      title: '8. Thay đổi điều khoản',
      body: [
        'Chúng tôi có thể cập nhật điều khoản. Khi có thay đổi quan trọng, chúng tôi sẽ thông báo trong ứng dụng. Việc tiếp tục sử dụng đồng nghĩa với việc bạn chấp nhận bản cập nhật.',
        'Điều khoản này được điều chỉnh bởi pháp luật Việt Nam.',
      ],
    },
    {
      title: '9. Liên hệ',
      body: [`Mọi thắc mắc xin gửi về ${CONTACT_EMAIL}.`],
    },
  ],
};

export const PRIVACY: LegalDoc = {
  title: 'Chính sách quyền riêng tư',
  intro: `${COMPANY_NAME} tôn trọng quyền riêng tư của bạn. Chính sách này giải thích chúng tôi thu thập dữ liệu gì, dùng vào việc gì và bạn có những quyền nào, phù hợp với pháp luật Việt Nam về bảo vệ dữ liệu cá nhân.`,
  sections: [
    {
      title: '1. Dữ liệu chúng tôi thu thập',
      body: [
        'Thông tin tài khoản: số điện thoại (để đăng nhập bằng OTP).',
        'Hồ sơ bạn cung cấp: tên, ngày sinh, giới tính, nghề nghiệp, thành phố, giới thiệu, sở thích, mục đích hẹn hò và ảnh.',
        'Vị trí: vị trí gần đúng khi bạn cho phép, để gợi ý người ở gần và hiển thị khoảng cách (không hiển thị vị trí chính xác cho người khác). Vị trí gần đúng này cũng được gửi tới dịch vụ bản đồ của hệ điều hành (Apple hoặc Google) để lấy tên thành phố hiển thị cho bạn.',
        'Hoạt động: lượt thích/bỏ qua, tương hợp, tin nhắn, báo cáo, danh sách chặn, thời gian hoạt động gần nhất.',
        'Thiết bị: loại thiết bị, hệ điều hành và nhật ký kỹ thuật phục vụ bảo mật và sửa lỗi.',
        'Ảnh selfie xác minh (nếu bạn chọn xác minh tài khoản): chỉ dùng để nhân viên đối chiếu với ảnh hồ sơ, không hiển thị cho người dùng khác và được xoá ngay sau khi có kết quả duyệt. Chúng tôi không tạo hay lưu dữ liệu sinh trắc học khuôn mặt.',
      ],
    },
    {
      title: '2. Dữ liệu nhạy cảm',
      body: [
        'Một số thông tin như xu hướng tình cảm hoặc vị trí có thể là dữ liệu cá nhân nhạy cảm. Chúng tôi chỉ xử lý khi bạn chủ động cung cấp và bạn có thể xoá bất kỳ lúc nào.',
      ],
    },
    {
      title: '3. Mục đích sử dụng',
      body: [
        'Tạo và duy trì tài khoản, xác thực đăng nhập.',
        'Hiển thị hồ sơ của bạn cho người dùng khác, gợi ý người phù hợp và tính "% đồng điệu".',
        'Truyền tin nhắn giữa những người đã tương hợp.',
        'Phát hiện gian lận, spam, xử lý báo cáo và giữ an toàn cho cộng đồng.',
        'Cải thiện ứng dụng và tuân thủ yêu cầu pháp luật.',
        'Chúng tôi KHÔNG bán dữ liệu cá nhân của bạn.',
      ],
    },
    {
      title: '4. Ai có thể thấy thông tin của bạn',
      body: [
        'Người dùng khác: thấy hồ sơ công khai (tên, tuổi, ảnh, nghề nghiệp, giới thiệu, sở thích, khoảng cách ước tính). Số điện thoại và ngày sinh chính xác không được hiển thị.',
        'Trạng thái hoạt động: người dùng khác thấy khi bạn đang hoạt động; người đã tương hợp với bạn còn thấy lần hoạt động gần nhất.',
        'Tin nhắn: chỉ bạn và người đã tương hợp với bạn đọc được.',
        'Nhà cung cấp dịch vụ: máy chủ, lưu trữ ảnh, gửi SMS — chỉ được xử lý dữ liệu theo hợp đồng và chỉ dẫn của chúng tôi. Một số máy chủ có thể đặt ở nước ngoài.',
        'Cơ quan nhà nước: khi có yêu cầu hợp lệ theo quy định pháp luật.',
      ],
    },
    {
      title: '5. Lưu trữ và xoá dữ liệu',
      body: [
        'Dữ liệu được lưu trong suốt thời gian tài khoản còn hoạt động.',
        'Khi bạn xoá tài khoản, hồ sơ, ảnh, lượt thích, tương hợp và tin nhắn của bạn bị xoá vĩnh viễn khỏi hệ thống. Một số dữ liệu tối thiểu có thể được giữ lại khi pháp luật yêu cầu hoặc để xử lý vi phạm.',
      ],
    },
    {
      title: '6. Quyền của bạn',
      body: [
        'Xem, chỉnh sửa hồ sơ của mình bất kỳ lúc nào trong mục Hồ sơ.',
        'Tạm ẩn hồ sơ khỏi mục Khám phá trong Cài đặt.',
        'Rút lại sự đồng ý và xoá tài khoản cùng toàn bộ dữ liệu trong Cài đặt → Xoá tài khoản.',
        `Yêu cầu cung cấp bản sao dữ liệu, hạn chế xử lý hoặc khiếu nại qua ${CONTACT_EMAIL}.`,
      ],
    },
    {
      title: '7. Bảo mật',
      body: [
        'Dữ liệu được truyền qua kết nối mã hoá và lưu trên máy chủ có kiểm soát truy cập. Tuy nhiên không hệ thống nào an toàn tuyệt đối — hãy cẩn trọng với thông tin bạn chia sẻ trong tin nhắn.',
      ],
    },
    {
      title: '8. Trẻ em',
      body: ['Ứng dụng chỉ dành cho người từ 18 tuổi. Chúng tôi xoá tài khoản khi phát hiện người dùng chưa đủ tuổi.'],
    },
    {
      title: '9. Liên hệ',
      body: [`Câu hỏi về quyền riêng tư xin gửi về ${CONTACT_EMAIL}. Chúng tôi sẽ phản hồi trong thời hạn luật định.`],
    },
  ],
};

export const SAFETY_TIPS = [
  'Trò chuyện trong ứng dụng cho đến khi bạn thấy đủ tin tưởng.',
  'Không chia sẻ địa chỉ nhà, thông tin ngân hàng hay mã OTP.',
  'Không bao giờ chuyển tiền cho người bạn chưa gặp — đây là chiêu lừa đảo phổ biến.',
  'Buổi hẹn đầu: gặp ở nơi công cộng, tự đi lại, báo cho bạn bè biết bạn ở đâu.',
  'Thấy không ổn? Chặn và báo cáo ngay trong cuộc trò chuyện.',
];
