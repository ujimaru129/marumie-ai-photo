// 動く写真の表示: 背景と人物の2枚を、近さに合わせてずらして描く（Skia。毎コマの計算は UI スレッドで）
// ・何もしなくても、8秒で1周するゆっくりした動き
// ・tilt が true なら、端末の傾き（重力センサー）でも動く。持ち方の角度はゆっくり追いかけて「今の角度」を真ん中にする
import { Canvas, Group, Image, rect, rrect } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { SensorType, useAnimatedSensor, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { DEPTH, layerTransform, LOOP_MS, type Layers } from './core';

const G = 9.81;
const TILT_GAIN = 3; // 傾き 1/3 G（約20度）で動きの端まで
const RECENTER = 0.01; // 持ち方の角度に追いつく速さ（1コマあたり。60fps で約1.5秒）
const SMOOTH = 0.15; // 傾きの動きをなめらかにする

export function ParallaxPhoto({ layers, width, height, tilt, radius = 22 }: { layers: Layers; width: number; height: number; tilt: boolean; radius?: number }) {
  const t = useSharedValue(0);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const baseX = useSharedValue(0);
  const baseY = useSharedValue(0);
  const started = useSharedValue(0);
  const tiltOn = useSharedValue(tilt ? 1 : 0);
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 'auto', adjustToInterfaceOrientation: true });

  useEffect(() => {
    tiltOn.value = tilt ? 1 : 0;
  }, [tilt, tiltOn]);

  useFrameCallback((f) => {
    t.value = (f.timeSinceFirstFrame % LOOP_MS) / LOOP_MS;
    const g = gravity.sensor.value;
    const gx = g.x / G;
    const gy = g.y / G;
    if (!started.value) {
      baseX.value = gx;
      baseY.value = gy;
      started.value = 1;
    }
    baseX.value += (gx - baseX.value) * RECENTER;
    baseY.value += (gy - baseY.value) * RECENTER;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const targetX = tiltOn.value ? clamp((gx - baseX.value) * TILT_GAIN) : 0;
    const targetY = tiltOn.value ? clamp((gy - baseY.value) * TILT_GAIN) : 0;
    tx.value += (targetX - tx.value) * SMOOTH;
    ty.value += (targetY - ty.value) * SMOOTH;
  });

  const bg = useDerivedValue(() => layerTransform(t.value, tx.value, ty.value, DEPTH.background, width, height));
  const person = useDerivedValue(() => layerTransform(t.value, tx.value, ty.value, DEPTH.person, width, height));

  return (
    <Canvas style={{ width, height }}>
      <Group clip={rrect(rect(0, 0, width, height), radius, radius)}>
        <Group transform={bg}>
          <Image image={layers.background} x={0} y={0} width={width} height={height} fit="fill" />
        </Group>
        <Group transform={person}>
          <Image image={layers.person} x={0} y={0} width={width} height={height} fit="fill" />
        </Group>
      </Group>
    </Canvas>
  );
}
