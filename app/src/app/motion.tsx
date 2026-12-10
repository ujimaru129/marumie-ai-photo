// 動く写真（2.5D）の試作: 結果の写真を背景と人物に分け、ゆっくり動かす。傾けると動く。
// 画像 AI は使わない（端末内だけ・費用なし）。動画で保存は次の段階（docs/2.5D動画_検証_2026-12-10.md の案B）
import { Skia } from '@shopify/react-native-skia';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient } from '@/components/ambient';
import { RoundAction, depth } from '@/components/ui';
import { f } from '@/constants/theme';
import { personProbability } from '@/finish/segment';
import { t } from '@/lib/i18n';
import { buildLayers, usable, type Layers } from '@/parallax/core';
import { ParallaxPhoto } from '@/parallax/ParallaxPhoto';

type Phase = 'busy' | 'ok' | 'none' | 'error';

export default function Motion() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const [phase, setPhase] = useState<Phase>('busy');
  const [layers, setLayers] = useState<Layers | null>(null);
  const [ratio, setRatio] = useState(3 / 4);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [tilt, setTilt] = useState(true);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const img = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
        if (!img) throw new Error('decode');
        if (live) setRatio(img.width() / img.height());
        const prob = await personProbability(img);
        if (!prob) return live && setPhase('none');
        // 分ける処理は重い（JS で 0.5〜1秒ほど）ので、読み込み中の表示を先に出してから始める
        await new Promise((r) => setTimeout(r, 30));
        const l = buildLayers(Skia, img, prob);
        if (!live) return;
        if (!usable(l)) return setPhase('none');
        setLayers(l);
        setPhase('ok');
      } catch {
        if (live) setPhase('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [uri]);

  const w = Math.min(box.w, box.h * ratio);
  const h = Math.min(box.h, box.w / ratio);
  const message = phase === 'none' ? (Platform.OS === 'web' ? t.motionWeb : t.motionNone) : phase === 'error' ? t.motionError : null;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Ambient uri={uri} veil={0.6} />
      <SafeAreaView style={s.wrap}>
        <View style={s.bar}>
          <RoundAction icon="back" onPress={() => router.back()} size={40} />
          <Text style={[f(700), { fontSize: 15, color: '#fff' }]}>{t.motionTitle}</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={s.stage} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <View style={[depth.far, { shadowOpacity: 0.5, borderRadius: 22, width: w, height: h, alignItems: 'center', justifyContent: 'center' }]}>
            {phase === 'ok' && layers && w > 0 ? (
              <ParallaxPhoto layers={layers} width={w} height={h} tilt={tilt} />
            ) : phase === 'busy' ? (
              <View style={s.center}>
                <ActivityIndicator color="#fff" />
                <Text style={[f(700), s.msg]}>{t.motionBusy}</Text>
              </View>
            ) : (
              <Text style={[f(500), s.msg]}>{message}</Text>
            )}
          </View>
        </View>

        {phase === 'ok' && (
          <View style={{ alignItems: 'center', marginTop: 16 }}>
            <Pressable onPress={() => setTilt((v) => !v)} style={[s.pill, tilt && s.pillOn]}>
              <Text style={[f(700), { fontSize: 13, color: tilt ? '#0F0F10' : '#fff' }]}>{t.motionTilt}</Text>
            </Pressable>
            <Text style={[f(500), s.note]}>{tilt ? t.motionTiltSub : t.motionAuto}</Text>
            <Text style={[f(500), s.note]}>{t.motionNext}</Text>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24, paddingBottom: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 },
  stage: { flex: 1, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: 12 },
  msg: { fontSize: 14, color: '#fff', textAlign: 'center', paddingHorizontal: 24 },
  pill: { paddingHorizontal: 18, height: 36, borderRadius: 18, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  pillOn: { backgroundColor: '#fff', borderColor: '#fff' },
  note: { fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 8, textAlign: 'center' },
});
