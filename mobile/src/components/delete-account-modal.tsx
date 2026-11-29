import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, R, S } from '@/constants/theme';
import { api } from '@/lib/api';

const CONFIRM_WORD = 'delete';

/** Hộp xác nhận xoá tài khoản: phải gõ đúng "delete" thì nút xoá mới bấm được. */
export function DeleteAccountModal({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) {
  const [text, setText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = text.trim() === CONFIRM_WORD && !deleting;

  async function remove() {
    if (!canDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await api('/users/me', { method: 'DELETE' });
    } catch (e) {
      setError(`Không xoá được: ${(e as Error).message}`);
      setDeleting(false);
      return;
    }
    onDeleted();
  }

  // Đang xoá thì không cho đóng
  const close = () => {
    if (!deleting) onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.box}>
          <Text style={styles.title}>Xoá tài khoản?</Text>
          <Text style={styles.text}>
            Toàn bộ hồ sơ, ảnh, tương hợp và tin nhắn sẽ bị xoá vĩnh viễn và không thể khôi phục.
          </Text>
          <Text style={styles.text}>
            Nhập <Text style={styles.word}>{CONFIRM_WORD}</Text> để xác nhận:
          </Text>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder={CONFIRM_WORD}
            placeholderTextColor={C.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            editable={!deleting}
            autoFocus
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancel]} onPress={close} disabled={deleting}>
              <Text style={styles.cancelText}>Huỷ</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.delete, !canDelete && { opacity: 0.4 }]}
              onPress={remove}
              disabled={!canDelete}>
              <Text style={styles.deleteText}>{deleting ? 'Đang xoá...' : 'Xoá'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: S.xl },
  box: { backgroundColor: C.card, borderRadius: R.lg, padding: S.xl, gap: S.md },
  title: { fontSize: 20, fontWeight: '700', color: C.text },
  text: { fontSize: 14, color: C.text, lineHeight: 20 },
  word: { fontWeight: '700', color: C.primaryDark },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: S.md,
    fontSize: 16,
    color: C.text,
    backgroundColor: C.bg,
  },
  error: { fontSize: 13, color: C.primaryDark },
  actions: { flexDirection: 'row', gap: S.md },
  btn: { flex: 1, borderRadius: R.md, paddingVertical: 14, alignItems: 'center' },
  cancel: { borderWidth: 1, borderColor: C.border },
  cancelText: { fontSize: 16, color: C.text },
  delete: { backgroundColor: C.primaryDark },
  deleteText: { fontSize: 16, fontWeight: '700', color: C.white },
});
