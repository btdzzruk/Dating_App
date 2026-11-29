import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JOBS } from '@/constants/jobs';
import { C, R, S } from '@/constants/theme';

/** Ô chọn nghề nghiệp: chạm để mở danh sách. Chuỗi rỗng = không hiển thị nghề. */
export function JobSelect({ value, onChange }: { value: string; onChange: (job: string) => void }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();

  // Nghề đã nhập tay trước đây không có trong danh sách → vẫn cho giữ lại
  const options = ['', ...(value && !JOBS.includes(value) ? [value] : []), ...JOBS];

  return (
    <>
      <Pressable
        style={styles.field}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Nghề nghiệp: ${value || 'chưa chọn'}`}>
        <Text style={[styles.value, !value && { color: C.textMuted }]} numberOfLines={1}>
          {value || 'Chọn nghề nghiệp'}
        </Text>
        <Feather name="chevron-down" size={20} color={C.textMuted} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} accessibilityLabel="Đóng" />
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text style={styles.title}>Nghề nghiệp</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityLabel="Đóng">
                <Feather name="x" size={22} color={C.text} />
              </Pressable>
            </View>
            <FlatList
              data={options}
              keyExtractor={(job) => job || 'none'}
              initialNumToRender={options.length}
              contentContainerStyle={{ paddingBottom: insets.bottom + S.lg }}
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <Pressable
                    style={({ pressed }) => [styles.option, pressed && { backgroundColor: C.primarySoft }]}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(item);
                      setOpen(false);
                    }}>
                    <Text
                      style={[
                        styles.optionText,
                        !item && { color: C.textMuted },
                        selected && { color: C.primary, fontWeight: '600' },
                      ]}>
                      {item || 'Không hiển thị'}
                    </Text>
                    {selected && <Feather name="check" size={18} color={C.primary} />}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: S.md,
  },
  value: { flex: 1, fontSize: 16, color: C.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    height: '70%',
    backgroundColor: C.card,
    borderTopLeftRadius: R.lg,
    borderTopRightRadius: R.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: S.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  title: { fontSize: 17, fontWeight: '700', color: C.text },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: S.lg,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  optionText: { fontSize: 16, color: C.text },
});
