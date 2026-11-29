import { Alert } from 'react-native';

/** Hỏi xác nhận trước khi đăng xuất. */
export function confirmSignOut(onConfirm: () => void) {
  Alert.alert('Đăng xuất?', 'Bạn có chắc chắn muốn đăng xuất?', [
    { text: 'Huỷ', style: 'cancel' },
    { text: 'Đăng xuất', style: 'destructive', onPress: onConfirm },
  ]);
}
