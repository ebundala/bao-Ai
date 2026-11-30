import type { ReactNode } from 'react';
import { View } from 'react-native';

interface Props {
  /** Size of the content before turning (what it lays itself out in). */
  width: number;
  height: number;
  /** Turn the content 90°; when false it is laid out as is (the screen itself is landscape). */
  rotate?: boolean;
  children: ReactNode;
}

/**
 * Lays children out in a width × height box, then turns it 90° clockwise so it
 * reads upright when the phone is turned anticlockwise (top edge to the left).
 * Takes up height × width on screen. Taps still land on the right element.
 */
export function Turned({ width, height, rotate = true, children }: Props) {
  if (!rotate) return <View style={{ width, height }}>{children}</View>;
  return (
    <View style={{ width: height, height: width }}>
      <View
        style={{
          width,
          height,
          // Rotate about its own centre, then move that centre onto the footprint's centre.
          transform: [{ translateX: (height - width) / 2 }, { translateY: (width - height) / 2 }, { rotate: '90deg' }],
        }}
      >
        {children}
      </View>
    </View>
  );
}
