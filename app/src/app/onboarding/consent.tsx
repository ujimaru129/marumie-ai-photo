// 初回 2/2: 外部の AI に写真を送ることへの同意（App Store 審査ガイドライン 5.1.2、GDPR）→ 端末を登録
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient } from '@/components/ambient';
import { Button, Check, Title, Wordmark } from '@/components/ui';
import { C, f } from '@/constants/theme';
import { register } from '@/lib/api';
import { t } from '@/lib/i18n';
import { setState } from '@/lib/store';

export default function Consent() {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const agree = async () => {
    setBusy(true);
    try {
      setState({ balance: await register() });
      router.replace('/');
    } catch {
      Alert.alert(t.errNetwork);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <Ambient />
    <SafeAreaView style={s.wrap}>
      <Wordmark />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 32, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <Title title={t.consentTitle} sub={t.consentSub} />
        <View style={{ marginTop: 24 }}>
          {t.consentItems.map(([head, body], i) => (
            <View key={head} style={[s.item, i > 0 && s.sep]}>
              <Text style={[f(700), { fontSize: 15, color: C.ink }]}>{head}</Text>
              <Text style={[f(500), { fontSize: 13, lineHeight: 21, color: C.sub, marginTop: 4 }]}>{body}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <Check checked={ok} label={t.consentCheck} onToggle={() => setOk(!ok)} />
      <Button title={t.agree} onPress={agree} disabled={!ok} busy={busy} style={{ marginTop: 8 }} />
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 },
  item: { paddingVertical: 16 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: C.line },
});
