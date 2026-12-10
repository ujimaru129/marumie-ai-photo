// 結果: 2枚から選ぶ・押している間は元の写真・保存・共有・もう一度・問題を報告
// 仕上げ（MARUMIE の LUT・グレイン・ロゴ）は次の段階で端末内にのせる
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Zoomable } from '@/components/zoomable';

import { Ambient } from '@/components/ambient';
import { Icon } from '@/components/icon';
import { Button, depth, RoundAction } from '@/components/ui';
import { C, f, fl } from '@/constants/theme';
import { report } from '@/lib/api';
import { lang, t } from '@/lib/i18n';
import { saveToPhotos } from '@/lib/save';
import { useStore } from '@/lib/store';

export default function Result() {
  const result = useStore((s) => s.result);
  const [sel, setSel] = useState(0);
  const [hold, setHold] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [saving, setSaving] = useState(false);
  // 写真の縦横比に合わせてカードの大きさを決める（切り取らずに全体を見せる）
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [ratio, setRatio] = useState(3 / 4);

  if (!result) return null;
  const current = result.images[sel] ?? result.images[0];

  const save = async () => {
    setSaving(true);
    try {
      Alert.alert((await saveToPhotos(current.uri)) ? t.saved : t.errPermission);
    } finally {
      setSaving(false);
    }
  };
  const share = () => Sharing.shareAsync(current.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
  const send = async (reason: string) => {
    setReporting(false);
    try {
      await report(result.id, current.variant, reason);
      Alert.alert(t.thanks);
    } catch {
      Alert.alert(t.errNetwork);
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <StatusBar style="light" />
    <Ambient uri={current.uri} veil={0.55} />
    <SafeAreaView style={s.wrap}>
      <View style={s.bar}>
        <RoundAction icon="close" onPress={() => router.dismissTo('/')} size={40} />
        <View style={{ alignItems: 'center' }}>
          <Text style={[f(700), { fontSize: 15, color: '#fff' }]}>{result.style.name[lang]}</Text>
          {result.images.length > 1 && <Text style={[f(500), { fontSize: 11, color: 'rgba(255,255,255,0.6)' }]}>{t.pickOne}</Text>}
        </View>
        {/* AI で作った写真だと分かる印は、写真の外（右上）に出す */}
        {/* 幅は閉じるボタンと同じ 40 にして題名を真ん中に保ち、文字は右寄せではみ出させる（折り返さない） */}
        <View style={{ width: 40, height: 40 }}>
          <View style={{ position: 'absolute', right: 0, top: 9, alignItems: 'flex-end' }}>
            <Text numberOfLines={1} style={[fl(700), s.ai]}>AI</Text>
            <Text numberOfLines={1} style={[fl(700), s.ai]}>MARUMIE</Text>
          </View>
        </View>
      </View>

      <View style={s.stage} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View style={[depth.far, { shadowOpacity: 0.5, borderRadius: 22, width: Math.min(box.w, box.h * ratio), height: Math.min(box.h, box.w / ratio) }]}>
        <Zoomable key={current.uri} width={Math.min(box.w, box.h * ratio)} height={Math.min(box.h, box.w / ratio)} onHold={setHold} style={s.main}>
          <Image
            source={{ uri: hold ? result.original : current.uri }}
            style={StyleSheet.absoluteFill}
            contentFit={hold ? 'cover' : 'contain'}
            transition={0}
            onLoad={(e) => !hold && setRatio(e.source.width / e.source.height)}
          />
        </Zoomable>
        {/* 印はピンチで一緒に大きくならないよう、写真の外側に重ねる */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={s.holdTag}>
            <Text style={[f(500), { fontSize: 11, color: '#fff' }]}>{t.hold}</Text>
          </View>
        </View>
      </View>
      </View>

      {result.images.length > 1 && (
        <View style={s.thumbs}>
          {result.images.map((im, i) => (
            <Pressable key={im.variant} onPress={() => setSel(i)} style={[s.thumb, i === sel && s.thumbOn]}>
              <Image source={{ uri: im.uri }} style={[StyleSheet.absoluteFill, { borderRadius: 10 }]} contentFit="cover" />
              {/* 選んでいない方は暗い膜をかぶせる（枠ごと半透明にすると、Android で写真が描かれないことがあるため） */}
              {i !== sel && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} />}
            </Pressable>
          ))}
        </View>
      )}

      <View style={s.actions}>
        <RoundAction icon="save" label={t.save} onPress={save} busy={saving} light />
        <RoundAction icon="share" label={t.share} onPress={share} light />
        <RoundAction icon="motion" label={t.motion} onPress={() => router.push({ pathname: '/motion', params: { uri: current.uri } })} light />
        <RoundAction icon="again" label={t.again} onPress={() => router.dismissTo({ pathname: '/style/[id]', params: { id: result.style.id } })} light />
      </View>
      <Pressable onPress={() => setReporting(true)} hitSlop={8} style={s.reportRow}>
        <Icon name="flag" size={12} color="rgba(255,255,255,0.6)" />
        <Text style={[f(500), s.report]}>{t.report}</Text>
      </Pressable>

      <Modal visible={reporting} transparent animationType="slide" onRequestClose={() => setReporting(false)}>
        <Pressable style={s.backdrop} onPress={() => setReporting(false)}>
          <Pressable style={s.sheet}>
            <View style={s.grabber} />
            <Text style={[f(800), { fontSize: 22, color: C.ink, letterSpacing: -0.3, marginBottom: 12 }]}>{t.reportTitle}</Text>
            <View style={{ backgroundColor: C.fill, borderRadius: 16 }}>
              {Object.entries(t.reasons).map(([k, label], i) => (
                <Pressable key={k} onPress={() => send(k)} style={[s.reason, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }]}>
                  <Text style={[f(700), { fontSize: 15, color: C.ink }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Button title={t.cancel} kind="soft" onPress={() => setReporting(false)} style={{ marginTop: 12 }} />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24, paddingBottom: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 },
  stage: { flex: 1, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  main: { borderRadius: 22, overflow: 'hidden', backgroundColor: C.fill },
  holdTag: { position: 'absolute', top: 12, right: 12, justifyContent: 'center', paddingHorizontal: 12, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)' },
  ai: { fontSize: 8, letterSpacing: 1, color: 'rgba(255,255,255,0.6)' },
  thumbs: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 16 },
  // どちらにも縁取りを付ける（選んでいない方は透明）。縁取りのない角丸の枠で切り抜くと、Android で中の写真が描かれないことがあるため
  thumb: { width: 54, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: C.fill, borderWidth: 2, borderColor: 'transparent' },
  thumbOn: { borderColor: '#fff' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 16 },
  reportRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 16, marginBottom: 4 },
  report: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.bg, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 16 },
  reason: { paddingVertical: 15, paddingHorizontal: 16 },
});
