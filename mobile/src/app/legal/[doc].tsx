import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ui';
import { LEGAL_UPDATED, PRIVACY, TERMS } from '@/constants/legal';
import { C, S } from '@/constants/theme';

/** /legal/terms hoặc /legal/privacy */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const content = doc === 'privacy' ? PRIVACY : TERMS;

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader title={content.title} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.updated}>Cập nhật lần cuối: {LEGAL_UPDATED}</Text>
        <Text style={styles.paragraph}>{content.intro}</Text>
        {content.sections.map((s) => (
          <View key={s.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{s.title}</Text>
            {s.body.map((line) => (
              <View key={line} style={styles.bulletRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.paragraph}>{line}</Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  body: { padding: S.xl, gap: S.md, paddingBottom: S.xxl * 2 },
  updated: { fontSize: 12, color: C.textMuted },
  section: { gap: S.sm, marginTop: S.sm },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: C.text },
  bulletRow: { flexDirection: 'row', gap: S.sm },
  bullet: { color: C.primary, fontSize: 15, lineHeight: 22 },
  paragraph: { flex: 1, fontSize: 15, lineHeight: 22, color: C.text },
});
