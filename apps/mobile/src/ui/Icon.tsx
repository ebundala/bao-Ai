import Svg, { Path } from 'react-native-svg';

/** Circle as a path, so every icon is a list of paths. */
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** Stroke icons on a 24×24 grid. `fill` marks the few that are solid shapes. */
const ICONS = {
  back: ['M15 5l-7 7 7 7'],
  chevL: ['M15 5l-7 7 7 7'],
  chevR: ['M9 5l7 7-7 7'],
  globe: [circle(12, 12, 9), 'M3 12h18', 'M12 3c3 3.2 3 14.8 0 18', 'M12 3c-3 3.2-3 14.8 0 18'],
  friends: [circle(9, 8, 3.5), 'M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5', circle(17, 9, 2.6), 'M17 14.5c2.3.2 3.9 1.8 4.5 4.5'],
  addFriend: [circle(9, 8, 3.5), 'M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5', 'M19 8v6M16 11h6'],
  trophy: ['M7 4h10v5a5 5 0 0 1-10 0z', 'M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 20h8M9 17h6'],
  home: ['M3 11l9-7 9 7v9H3z', 'M10 20v-5h4v5'],
  board: [
    'M5.5 6h13a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z',
    circle(7.5, 10, 1.2), circle(12, 10, 1.2), circle(16.5, 10, 1.2),
    circle(7.5, 14, 1.2), circle(12, 14, 1.2), circle(16.5, 14, 1.2),
  ],
  shop: ['M5 8h14l-1.2 12H6.2z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
  ranks: ['M4 20V12h4v8M10 20V6h4v14M16 20v-6h4v6'],
  book: ['M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z', 'M12 6v14'],
  user: [circle(12, 8, 4), 'M4 21c1-4 4-6 8-6s7 2 8 6'],
  plus: ['M12 5v14M5 12h14'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  restart: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4h4'],
  sound: ['M4 9v6h4l5 4V5L8 9z', 'M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12'],
  soundOff: ['M4 9v6h4l5 4V5L8 9z', 'M16 9l5 6M21 9l-5 6'],
  music: [circle(8, 17, 3), circle(16, 15, 3), 'M11 17V6l8-2v11'],
  chat: ['M4 5h16v11H9l-5 4z'],
  close: ['M6 6l12 12M18 6L6 18'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 20.5a2 2 0 0 0 4 0'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  flag: ['M5 21V4', 'M5 4h12l-2 4 2 4H5'],
  share: ['M4 12v7h16v-7', 'M12 3v12', 'M7 8l5-5 5 5'],
  search: [circle(11, 11, 7), 'M20 20l-4-4'],
  crown: ['M3 18l2-10 5 4 2-7 2 7 5-4 2 10z'],
  equal: ['M5 9h14M5 15h14'],
  hand: [
    'M8 13V5a1.5 1.5 0 0 1 3 0v6M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L4 13.5a1.5 1.5 0 0 1 2.5-1.6L8 14',
  ],
  wifiOff: ['M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M3 3l18 18'],
  video: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M10 9l5 3-5 3z'],
  phone: ['M8.5 2.5h7a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z', 'M10 18.5h4'],
  up: ['M3 17l6-6 4 4 8-8M15 7h6v6'],
  down: ['M3 7l6 6 4-4 8 8M15 17h6v-6'],
  check: ['M5 12l5 5 9-10'],
  play: ['M7 4.5v15l13-7.5z'],
} as const;

const SOLID: Partial<Record<IconName, true>> = { play: true, crown: true };

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color = '#FFF4E0',
  stroke = 2.2,
  fill,
}: {
  name: IconName;
  size?: number;
  color?: string;
  stroke?: number;
  /** Fill colour for solid icons (play, crown); defaults to the stroke colour. */
  fill?: string;
}) {
  const solid = SOLID[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} pointerEvents="none">
      {ICONS[name].map((d, i) => (
        <Path
          key={i}
          d={d}
          fill={solid ? (fill ?? color) : 'none'}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
