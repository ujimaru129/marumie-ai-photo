// ピンチで拡大して細かいところを確かめる写真。拡大中は指でずらせる。ダブルタップで 2.5 倍 ⇄ 元の大きさ。
// 押し続けている間は onHold(true)（結果の画面では元の写真を見せる）
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const MAX = 5;

export function Zoomable({ width, height, children, onHold, style }: {
  width: number; height: number; children: ReactNode; onHold?: (on: boolean) => void; style?: ViewStyle;
}) {
  const scale = useSharedValue(1);
  const saved = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);

  // 写真の外が見えないよう、ずらせる範囲を拡大率に合わせて決める
  const clamp = (v: number, s: number, size: number) => {
    'worklet';
    const lim = (size * (s - 1)) / 2;
    return Math.min(lim, Math.max(-lim, v));
  };
  const settle = () => {
    'worklet';
    if (scale.value < 1) scale.value = withTiming(1);
    const s = Math.max(scale.value, 1);
    x.value = withTiming(clamp(x.value, s, width));
    y.value = withTiming(clamp(y.value, s, height));
    saved.value = s;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX, Math.max(0.8, saved.value * e.scale));
    })
    .onEnd(() => settle());

  // 拡大しているときだけ1本指でずらす（等倍のときは画面の操作を邪魔しない）
  const pan = Gesture.Pan()
    .minPointers(1)
    .averageTouches(true)
    .onStart(() => {
      sx.value = x.value;
      sy.value = y.value;
    })
    .onUpdate((e) => {
      if (scale.value <= 1.01) return;
      x.value = sx.value + e.translationX;
      y.value = sy.value + e.translationY;
    })
    .onEnd(() => settle());

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.value > 1.01) {
        scale.value = withTiming(1);
        x.value = withTiming(0);
        y.value = withTiming(0);
        saved.value = 1;
      } else {
        // 押したところを中心に拡大する
        const s = 2.5;
        scale.value = withTiming(s);
        x.value = withTiming(clamp((width / 2 - e.x) * (s - 1), s, width));
        y.value = withTiming(clamp((height / 2 - e.y) * (s - 1), s, height));
        saved.value = s;
      }
    });

  const hold = Gesture.LongPress()
    .minDuration(180)
    .maxDistance(12)
    .onStart(() => {
      if (onHold) scheduleOnRN(onHold, true);
    })
    .onFinalize(() => {
      if (onHold) scheduleOnRN(onHold, false);
    });

  const gesture = Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan, hold));

  const anim = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ width, height, overflow: 'hidden' }, style]}>
        <Animated.View style={[StyleSheet.absoluteFill, anim]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}
