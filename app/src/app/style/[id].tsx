// スタイルの画面: 見本と説明 → 枠の色などを選ぶ → 写真を選ぶ／撮る →「本人の写真です」を確認 → 作成
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ambient } from '@/components/ambient';
import { Glass } from '@/components/glass';
import { Button, Caption, Check, depth, Lift, Pill, RoundAction } from '@/components/ui';
import { C, f, fl } from '@/constants/theme';
import { AD_COLORS, AD_DEFAULT, AD_FONTS, AD_TITLE_MAX, adColor, adFont, cleanAdTitle, cleanTitle, TITLE_MAX } from '@/finish/core';
import { API_URL } from '@/lib/api';
import { lang, t } from '@/lib/i18n';
import { setState, useStore } from '@/lib/store';

export default function StyleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const style = useStore((s) => s.styles.find((x) => x.id === id));
  const picked = useStore((s) => s.picked);
  const balance = useStore((s) => s.balance);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [options, setOptions] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(style?.options ?? {}).map(([k, o]) => [k, o.default])),
  );
  const [own, setOwn] = useState(false);

  if (!style) return null;
  const free = (balance?.freeLeft ?? 0) > 0;
  const sample = API_URL + style.sample;

  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert(t.errPermission);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, cameraType: ImagePicker.CameraType.front };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled) return;
    const a = r.assets[0];
    setState({ picked: { uri: a.uri, width: a.width, height: a.height } });
  };

  const create = () => {
    if (balance && balance.freeLeft <= 0 && balance.credits <= 0) return Alert.alert(t.errNoCredits);
    router.push({ pathname: '/generating', params: { style: style.id, options: JSON.stringify(options) } });
  };

  return (
    <View style={{ flex: 1 }}>
      <Ambient uri={sample} veil={0.5} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.bar}>
          <RoundAction icon="back" onPress={() => router.back()} size={40} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 230 + insets.bottom }} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', marginTop: 4 }}>
            <Lift radius={24} style={{ width: width * 0.62, height: width * 0.62 * 4 / 3 }}>
              <Image source={{ uri: sample }} style={StyleSheet.absoluteFill} contentFit="cover" />
            </Lift>
            <Text style={[f(700), s.name]}>{style.name[lang]}</Text>
            {lang === 'ja' && <Text style={[fl(500), { fontSize: 12, color: C.sub, marginTop: 4, letterSpacing: 0.5 }]}>{style.name.en}</Text>}
            {style.desc && <Text style={[f(500), s.desc]}>{style.desc[lang]}</Text>}
          </View>

          {Object.entries(style.options ?? {}).map(([key, opt]) => (
            <View key={key} style={{ paddingHorizontal: 24, marginTop: 24 }}>
              <Caption>{opt.label[lang]}</Caption>
              <View style={s.row}>
                {Object.entries(opt.choices).map(([cid, c]) => (
                  <Pill key={cid} label={c.label[lang]} on={options[key] === cid} onPress={() => setOptions({ ...options, [key]: cid })} />
                ))}
              </View>
            </View>
          ))}

          {/* 雑誌（モード・Y2K）は表紙のタイトルを自分で入れられる。英数字のみ（題字の字体に日本語がないため） */}
          {(style.post === 'masthead' || style.post === 'closeup') && (
            <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
              <Caption>{t.titleLabel}</Caption>
              {/* 入力中は打ったとおりに残す（途中で書き換えると、Android のキーボードが同じ文字を何度も入れてしまう）。大文字にする・使えない字を外すのは表紙を作るとき */}
              <TextInput
                value={options.title ?? ''}
                onChangeText={(v) => setOptions({ ...options, title: v })}
                // 予測変換を出さない（変換中の文字が二重に入るのを防ぐ）
                keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
                autoComplete="off"
                spellCheck={false}
                placeholder="MARUMIE"
                placeholderTextColor={C.faint}
                maxLength={TITLE_MAX}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="done"
                style={[fl(700), s.titleInput]}
              />
              <Text style={[f(500), { fontSize: 11, color: C.sub, marginTop: 8 }]}>
                {cleanTitle(options.title ?? '') ? `${t.titlePreview} ${cleanTitle(options.title ?? '')}` : t.titleNote}
              </Text>
            </View>
          )}

          {/* 広告ビジュアルはコピーを自分で入れられる。日本語も使える */}
          {(style.post === 'adBurst' || style.post === 'adCapsule') && (
            <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
              <Caption>{t.adTitleLabel}</Caption>
              <TextInput
                value={options.title ?? ''}
                onChangeText={(v) => setOptions({ ...options, title: v })}
                autoComplete="off"
                spellCheck={false}
                placeholder={AD_DEFAULT[style.post]}
                placeholderTextColor={C.faint}
                maxLength={AD_TITLE_MAX + 8}
                autoCorrect={false}
                returnKeyType="done"
                style={[fl(700), s.titleInput]}
              />
              <Text style={[f(500), { fontSize: 11, color: C.sub, marginTop: 8 }]}>
                {cleanAdTitle(options.title ?? '') ? `${t.adTitlePreview} ${cleanAdTitle(options.title ?? '')}` : t.adTitleNote}
                {style.post === 'adBurst' ? `\n${t.adTitleSplit}` : ''}
              </Text>
              <View style={{ marginTop: 20 }}>
                <Caption>{t.adFontLabel}</Caption>
                <View style={s.row}>
                  {AD_FONTS.map((k) => (
                    <Pill key={k} label={t.adFonts[k]} on={adFont(style.post as 'adBurst', options.adFont) === k} onPress={() => setOptions({ ...options, adFont: k })} />
                  ))}
                </View>
              </View>
              <View style={{ marginTop: 20 }}>
                <Caption>{t.adColorLabel}</Caption>
                <View style={s.row}>
                  {Object.entries(AD_COLORS[style.post]).map(([k, hex]) => (
                    <Pill key={k} label={`● ${t.adColors[k as keyof typeof t.adColors]}`} on={adColor(style.post as 'adBurst', options.adColor) === hex} onPress={() => setOptions({ ...options, adColor: k })} />
                  ))}
                </View>
              </View>
            </View>
          )}

          <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
            <Caption>{t.yourPhoto}</Caption>
            {/* 選んだ写真は切り取らずに全体を見せる（縦長の写真で顔が切れないように）。枠の形は写真の縦横比に合わせる（極端な比率は 3:4〜3:2 に収める） */}
            <Glass tint="flat" radius={22} style={[s.photo, picked?.width && picked?.height ? { aspectRatio: Math.min(Math.max(picked.width / picked.height, 3 / 4), 3 / 2) } : {}]}>
              {picked ? (
                <Image source={{ uri: picked.uri }} style={StyleSheet.absoluteFill} contentFit="contain" />
              ) : (
                <Text style={[f(500), { fontSize: 13, color: C.sub }]}>{t.photoHint}</Text>
              )}
            </Glass>
            <View style={[s.row, { marginTop: 12 }]}>
              <Button title={t.pickPhoto} icon="photo" kind="soft" onPress={() => pick(false)} style={{ flex: 1, flexBasis: 0 }} />
              <Button title={t.takePhoto} icon="camera" kind="soft" onPress={() => pick(true)} style={{ flex: 1, flexBasis: 0 }} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* 下に浮かぶ作成パネル（下の内容が透けないよう不透明に） */}
      <View style={[s.footerWrap, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <View style={[depth.far, { borderRadius: 28 }]}>
          <View style={s.footer}>
            <Check checked={own} label={t.ownPhoto} onToggle={() => setOwn(!own)} />
            <Button title={free ? t.createFree : t.createCredit} sub={free ? t.createFreeSub : t.createCreditSub} icon="ai" onPress={create} disabled={!picked || !own} />
            <Text style={[f(500), s.note]}>{t.sendNote}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { height: 52, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'flex-start' },
  name: { fontSize: 24, lineHeight: 34, letterSpacing: 0.5, color: C.ink, marginTop: 24 },
  titleInput: { marginTop: 8, height: 48, borderRadius: 16, paddingHorizontal: 16, fontSize: 18, letterSpacing: 2, color: C.ink, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: C.line },
  desc: { fontSize: 13, lineHeight: 19, color: C.sub, marginTop: 8, textAlign: 'center', paddingHorizontal: 40 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photo: { marginTop: 8, aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center' },
  footerWrap: { position: 'absolute', left: 12, right: 12, bottom: 0 },
  footer: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, borderRadius: 28, backgroundColor: '#26262A', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: C.line },
  note: { fontSize: 10, lineHeight: 15, color: C.sub, textAlign: 'center', marginTop: 8 },
});
