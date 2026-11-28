import { Alert } from 'react-native';
import { api } from './api';

export const REPORT_REASONS = [
  'Lừa đảo / xin tiền',
  'Nội dung khiêu dâm',
  'Quấy rối, xúc phạm',
  'Hồ sơ giả / mạo danh',
  'Chưa đủ 18 tuổi',
  'Spam / quảng cáo',
];

/** Chặn sau khi hỏi xác nhận. onDone chạy khi chặn thành công. */
export function confirmBlock(userId: string, name: string | undefined, onDone: () => void) {
  Alert.alert(`Chặn ${name ?? 'người này'}?`, 'Hai bạn sẽ không thấy nhau và không nhắn tin được nữa.', [
    { text: 'Huỷ', style: 'cancel' },
    { text: 'Chặn', style: 'destructive', onPress: () => block(userId, onDone) },
  ]);
}

function block(userId: string, onDone: () => void) {
  api(`/users/${userId}/block`, { method: 'POST' })
    .then(onDone)
    .catch((e) => Alert.alert('Lỗi', (e as Error).message));
}

/** Chọn lý do báo cáo → gửi → gợi ý chặn luôn. */
export function report(userId: string, name: string | undefined, onBlocked: () => void) {
  Alert.alert(`Báo cáo ${name ?? ''}`.trim(), 'Báo cáo được giữ bí mật. Chọn lý do:', [
    ...REPORT_REASONS.map((reason) => ({
      text: reason,
      onPress: () => {
        api(`/users/${userId}/report`, { method: 'POST', body: { reason } })
          .then(() =>
            Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn. Bạn có muốn chặn người này luôn không?', [
              { text: 'Không', style: 'cancel' },
              { text: 'Chặn', style: 'destructive', onPress: () => block(userId, onBlocked) },
            ]),
          )
          .catch((e) => Alert.alert('Lỗi', (e as Error).message));
      },
    })),
    { text: 'Huỷ', style: 'cancel' },
  ]);
}
