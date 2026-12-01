// 高画質化の画面: 写真を選ぶ → 高画質化する（1クレジット）→ 比べる・保存・共有
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient } from '@/components/ambient';
import { Compare } from '@/components/compare';
import { Glass } from '@/components/glass';
import { Button, RoundAction, Title } from '@/components/ui';
import { C, f, fl } from '@/constants/theme';
import { ApiError, downloadResult, enhance } from '@/lib/api';
import { addToGallery, storeResult } from '@/lib/files';
import { t } from '@/lib/i18n';
import { prepareEnhance } from '@/lib/photo';
import { saveToPhotos } from '@/lib/save';
import { setState, useStore } from '@/lib/store';

type Picked = { uri: string; width: number; height: number };

export default function Enhance() {
  const balance = useStore((s) => s.balance);
  const { width } = useWindowDimensions();
  const w = width - 48;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const free = (balance?.freeLeft ?? 0) > 0;
  const h = picked ? Math.min((w * picked.height) / picked.width, w * 1.4) : (w * 4) / 3;

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert(t.errPermission);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    const a = r.assets[0];
    if (Math.min(a.width, a.height) < 64) return Alert.alert(t.enhanceTooSmall);
    setPicked({ uri: a.uri, width: a.width, height: a.height });
    setResult(null);
  };

  const run = async () => {
    if (!picked) return;
    if (balance && balance.freeLeft <= 0 && balance.credits <= 0) return Alert.alert(t.errNoCredits);
    setBusy(true);
    try {
      const jpeg = await prepareEnhance(picked.uri, picked.width, picked.height);
      const r = await enhance(jpeg);
      setState({ balance: { freeLeft: r.freeLeft, credits: r.credits } });
      const local = await storeResult(await downloadResult(r.image.url), `${r.id}_enhanced.jpg`);
      const uri = await addToGallery(local, 'enhance');
      setResult({ uri, width: r.image.width, height: r.image.height });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'failed';
      Alert.alert(code === 'no_credits' ? t.errNoCredits : code === 'network' ? t.errNetwork : t.enhanceFailed);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!result) return;
    setSaving(true);
    try {
      Alert.alert((await saveToPhotos(result.uri)) ? t.saved : t.errPermission);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Ambient uri={result?.uri ?? picked?.uri} veil={0.62} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={s.bar}>
          <RoundAction icon="back" onPress={() => router.back()} size={40} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <Title title={t.enhanceTitle} sub={t.enhanceSub} small />
          <View style={{ marginTop: 24 }}>
            {result && picked ? (
              <Compare before={picked.uri} after={result.uri} w={w} h={h} />
            ) : (
              <Glass tint="flat" radius={24} style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {picked ? (
                  <Image source={{ uri: picked.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Text style={[f(500), { fontSize: 13, color: C.sub, paddingHorizontal: 24, textAlign: 'center' }]}>{t.enhanceBody}</Text>
                )}
                {busy && (
                  <View style={s.busy}>
                    <ActivityIndicator color="#fff" />
                    <Text style={[f(800), { fontSize: 16, color: '#fff', marginTop: 12 }]}>{t.enhancing}</Text>
                    <Text style={[f(500), { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 4 }]}>{t.enhancingSub}</Text>
                  </View>
                )}
              </Glass>
            )}
            {result && <Text style={[fl(700), s.size]}>{t.enhanceDone(result.width, result.height)}</Text>}
          </View>

          {result ? (
            <View style={s.actions}>
              <RoundAction icon="save" label={t.save} onPress={save} busy={saving} light />
              <RoundAction icon="share" label={t.share} onPress={() => Sharing.shareAsync(result.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' })} light />
              <RoundAction icon="photo" label={t.pickPhoto} onPress={pick} light />
            </View>
          ) : (
            <View style={{ gap: 8, marginTop: 16 }}>
              <Button title={t.pickPhoto} icon="photo" kind="soft" onPress={pick} disabled={busy} />
              <Button
                title={free ? t.enhanceRunFree : t.enhanceRun}
                sub={free ? undefined : t.enhanceRunSub}
                icon="ai"
                onPress={run}
                disabled={!picked}
                busy={busy}
              />
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { height: 52, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'flex-start' },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  size: { fontSize: 11, color: C.sub, textAlign: 'center', marginTop: 8, letterSpacing: 0.5 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 24 },
});
