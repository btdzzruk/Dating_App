import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

export interface PickedPhoto {
  uri: string;
}

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [3, 4],
  quality: 0.7, // nén JPEG cho nhẹ (~200–500KB)
};

async function fromLibrary(): Promise<PickedPhoto | null> {
  const res = await ImagePicker.launchImageLibraryAsync(OPTIONS);
  return toPicked(res);
}

async function fromCamera(): Promise<PickedPhoto | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Chưa có quyền camera', 'Vào Cài đặt của iPhone để cho phép mơ. dùng camera.', [
      { text: 'Để sau', style: 'cancel' },
      { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
    ]);
    return null;
  }
  return toPicked(await ImagePicker.launchCameraAsync(OPTIONS));
}

function toPicked(res: ImagePicker.ImagePickerResult): PickedPhoto | null {
  const a = res.canceled ? null : res.assets[0];
  return a ? { uri: a.uri } : null;
}

/** Hỏi người dùng chọn từ thư viện hay chụp mới. */
export function pickPhoto(): Promise<PickedPhoto | null> {
  return new Promise((resolve) => {
    const failed = (e: unknown) => {
      Alert.alert('Không mở được ảnh', (e as Error).message);
      resolve(null);
    };
    Alert.alert('Thêm ảnh', undefined, [
      { text: 'Chọn từ thư viện', onPress: () => fromLibrary().then(resolve, failed) },
      { text: 'Chụp ảnh mới', onPress: () => fromCamera().then(resolve, failed) },
      { text: 'Huỷ', style: 'cancel', onPress: () => resolve(null) },
    ]);
  });
}
