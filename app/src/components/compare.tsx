// 比べる: 左が元の写真、右が仕上がり。境目を左右にドラッグする
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import { Lift } from '@/components/ui';
import { fl } from '@/constants/theme';
import { t } from '@/lib/i18n';

export function Compare({ before, after, w, h }: { before: string; after: string; w: number; h: number }) {
  const [split, setSplit] = useState(w * 0.5);
  const pan = useMemo(() => {
    const move = (x: number) => setSplit(Math.min(w - 8, Math.max(8, x)));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => move(e.nativeEvent.locationX),
      onPanResponderMove: (e) => move(e.nativeEvent.locationX),
    });
  }, [w]);
  return (
    <Lift radius={24} style={{ width: w, height: h }}>
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        <Image source={{ uri: before }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={[StyleSheet.absoluteFill, { left: split, overflow: 'hidden' }]} pointerEvents="none">
          <Image source={{ uri: after }} style={{ position: 'absolute', left: -split, top: 0, width: w, height: h }} contentFit="cover" transition={150} />
        </View>
        <View pointerEvents="none" style={[s.divider, { left: split - 1 }]} />
        <View pointerEvents="none" style={[s.knobWrap, { left: split - 22, top: h / 2 - 22 }]}>
          <View style={s.knob}>
            <Text style={[fl(700), { fontSize: 13, color: '#111', letterSpacing: -1 }]}>‹ ›</Text>
          </View>
        </View>
        <View style={[s.tag, { left: 12 }]}><Text style={[fl(600), s.tagText]}>{t.before}</Text></View>
        <View style={[s.tag, { right: 12 }]}><Text style={[fl(600), s.tagText]}>{t.after}</Text></View>
      </View>
    </Lift>
  );
}

const s = StyleSheet.create({
  divider: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(255,255,255,0.9)' },
  knobWrap: { position: 'absolute', width: 44, height: 44, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  knob: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', top: 12, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center' },
  tagText: { fontSize: 10, letterSpacing: 1.4, color: '#fff' },
});
