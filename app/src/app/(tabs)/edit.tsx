// 編集タブ: 高画質化（使える）と、フィルター（次のアップデート、今は見本だけ）
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient } from '@/components/ambient';
import { Compare } from '@/components/compare';
import { Button, Caption, Lift, Press, Title, Wordmark } from '@/components/ui';
import { C, f, fl } from '@/constants/theme';
import { API_URL } from '@/lib/api';
import { t } from '@/lib/i18n';

const FILTERS = ['MARUMIE Day', 'MARUMIE Night', 'Portra', 'Golden', 'Milky', 'Latte', 'Neon Noir', 'Moody', 'Pastel', 'HP5'];
const S = (name: string) => `${API_URL}/v1/samples/${name}`;

export default function Edit() {
  const { width } = useWindowDimensions();
  const w = width - 48;
  const [sel, setSel] = useState(0);
  const after = sel === 0 ? S('edit_after') : S(`filter_${sel}`);

  return (
    <View style={{ flex: 1 }}>
      <Ambient uri={S('enhance_after')} veil={0.62} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.bar}><Wordmark /></View>
        <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
          {/* 高画質化 */}
          <Title title={t.enhanceTitle} sub={t.enhanceSub} style={{ paddingHorizontal: 24, marginTop: 8 }} />
          <View style={{ paddingHorizontal: 24, marginTop: 20 }}>
            <Compare before={S('enhance_before')} after={S('enhance_after')} w={w} h={(w * 4) / 3} />
            <Text style={[f(500), s.body]}>{t.enhanceBody}</Text>
            <Button title={t.enhanceCta} icon="ai" onPress={() => router.push('/enhance')} style={{ marginTop: 14 }} />
          </View>

          {/* フィルター（次のアップデート） */}
          <Title title={t.editTitle} sub={t.editSub} style={{ paddingHorizontal: 24, marginTop: 44 }} />
          <View style={{ paddingHorizontal: 24, marginTop: 20 }}>
            <Compare before={S('edit_before')} after={after} w={w} h={(w * 4) / 3} />
          </View>
          <Caption style={{ marginHorizontal: 24, marginTop: 22 }}>{t.editFilters}</Caption>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12, gap: 12 }}>
            {FILTERS.map((name, i) => (
              <Press key={name} onPress={() => setSel(i)} style={{ alignItems: 'center' }}>
                <Lift radius={14} style={[{ width: 64, height: 86 }, i === sel ? s.on : {}]}>
                  <Image source={{ uri: S(`filter_${i}`) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Lift>
                <Text style={[fl(i === sel ? 800 : 600), { fontSize: 11, marginTop: 7, color: i === sel ? C.ink : C.sub }]} numberOfLines={1}>{name}</Text>
              </Press>
            ))}
          </ScrollView>
          <Text style={[f(500), { fontSize: 11, color: C.sub, textAlign: 'center', marginTop: 6 }]}>{t.filtersSoon}</Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { height: 48, paddingHorizontal: 24, justifyContent: 'center' },
  body: { fontSize: 13, lineHeight: 20, color: C.sub, marginTop: 14 },
  on: { borderWidth: 2, borderColor: C.ink },
});
