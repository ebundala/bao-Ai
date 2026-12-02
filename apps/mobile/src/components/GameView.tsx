import type { Level } from '@bao/ai';
import { baoBoard, GameState, Move, Player, Variant } from '@bao/engine';
import * as Haptics from 'expo-haptics';
import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardDimensions, pitSizeFor } from '@/game/boardLayout';
import { useBoardSizing } from '@/game/useBoardSizing';
import type { Frame } from '@/game/playback';
import { moveLabel, moveParts, VariantInfo } from '@/game/variants';
import { playSound, useSound, useSoundStyle } from '@/game/sound';
import { useT } from '@/i18n';
import { fonts, useTheme } from '@/theme';
import { Btn } from '@/ui/Btn';
import { Backdrop } from '@/ui/Screen';
import { Icon, IconName } from '@/ui/Icon';
import type { Chat } from '@/online/useChat';
import { Board } from './Board';
import { ChatBubble, ChatButton, ChatPanel } from './Chat';
import { Avatar, DirArrow, StatusBadge, StorePit, ThinkingDots, TurnBar } from './Players';
import { Turned } from './Turned';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

interface Props {
  info: VariantInfo;
  variant: Variant<any>;
  state: GameState;
  frame: Frame;
  /** Moves the viewer may make right now (empty when it's not their turn). */
  legalMoves: Move[];
  onPlay: (move: Move) => void;
  /** Player shown at the bottom of the screen. */
  bottom: Player;
  /** Player names: only the opponent (top) is shown, as an avatar. */
  name: (p: Player) => string;
  /** Small line under the opponent's avatar (online rating). */
  detail?: (p: Player) => string | undefined;
  /** The opponent is the computer. */
  bot?: boolean;
  /** The computer's level: picks its portrait and character name. */
  botLevel?: Level;
  /** Two players on this device: whoever wins, the result is a win. */
  localPair?: boolean;
  status: string;
  /** Extra line under the status (notices, clocks, errors). */
  notice?: string | null;
  /** Buttons under the board (in the menu popup when the game is turned). */
  toolbar: ReactNode;
  /** The game has ended: a turned game opens its menu to offer what's next. */
  over?: boolean;
  /** After the game: something in the menu needs an answer (the opponent wants a rematch), so open it. */
  attention?: boolean;
  /** Seconds left to move (online). */
  clock?: number | null;
  /** Online: chat with the opponent. */
  chat?: Chat | null;
  /**
   * The turned (full-screen) game's menu offers a way out, since it has no header.
   * Off when the toolbar already has one (a finished online game's Home).
   */
  showLeave?: boolean;
}

/** Turned: width of the margins either side of the board (names; status and menu button). */
const GUTTER = 76;
/** Turned: width of the move-choice buttons on the overlay, and of the menu's buttons. */
const CHOICE_W = 150;
/** Menu buttons sit two to a row, so the popup fits the short side of a turned screen. */
const MENU_W = 150;
const MENU_GAP = 10;
/** The end of a game: badge colour, icon and ribbon for each result. */
const RESULT = {
  win: { badge: '#FFC93C', icon: 'trophy', ribbon: '#C9461F', lip: '#6E200B' },
  loss: { badge: '#B6ACCB', icon: 'flag', ribbon: '#4A3C72', lip: '#1B1238' },
  draw: { badge: '#5EE6D6', icon: 'equal', ribbon: '#1E9488', lip: '#0F5650' },
} as const satisfies Record<string, { badge: string; icon: IconName; ribbon: string; lip: string }>;

/** Every game button has the same size: this width by this height. */
const BUTTON_W = 108;
const BUTTON_H = 48;
const BUTTON_PAD = 8;
/** Button width for the current layout. */
const ButtonWidth = createContext(BUTTON_W);
/** Inside the menu popup: closes it once a button's action has run. */
const CloseMenu = createContext<(() => void) | null>(null);

/** Shrinks the font so a label fits the button: one line if it can, else two. */
function labelFont(label: string, width: number): { fontSize: number; lines: number } {
  const room = width - BUTTON_PAD * 2 - 4; // padding + border
  const fit = Math.floor(room / (0.6 * Math.max(label.length, 1))); // ~0.6em per bold char
  if (fit >= 12) return { fontSize: Math.min(16, fit), lines: 1 };
  return { fontSize: 12, lines: 2 };
}

export function GameView(props: Props) {
  const { info, variant, state, frame, legalMoves, onPlay, bottom, name, detail, bot, botLevel, localPair, status, notice, toolbar, over, attention, clock, chat, showLeave = true } = props;
  const t = useTheme();
  const tr = useT();
  const [selected, setSelected] = useState<number | null>(null);
  // Space below the header, measured so a turned game can be laid out sideways in it.
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // When the game ends, the menu offers what's next (new game, rematch…).
  useEffect(() => setMenuOpen(!!over), [over]);
  // Something needs an answer (a rematch request): open the menu once when it arrives.
  // Adjusted while rendering, as React suggests for state that follows a prop.
  const wake = !!over && !!attention;
  const [woken, setWoken] = useState(wake);
  if (wake !== woken) {
    setWoken(wake);
    if (wake) setMenuOpen(true);
  }
  const flip = bottom === 1;
  const [soundOn, toggleSound] = useSound();
  const [soundStyle, toggleStyle] = useSoundStyle();

  // Board sounds follow the animation: a scoop when seeds are taken up, a tock per seed sown.
  const prevFrame = useRef(frame);
  useEffect(() => {
    const before = prevFrame.current;
    prevFrame.current = frame;
    if (before === frame) return;
    if (frame.captured !== null) playSound('capture');
    else if (frame.hand > before.hand) playSound('pick');
    else if (frame.hand < before.hand) playSound('drop');
  }, [frame]);
  useEffect(() => {
    if (over && state.winner === bottom) playSound('win');
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tall phone screens turn the whole game 90°, to be played with the phone held sideways.
  const { turned, rotate, size: fittedSize } = useBoardSizing(info);
  // On a phone the screen turns to landscape: until it has, show only the backdrop rather than
  // the board drawn sideways. If it never turns (orientation locked by the system), draw anyway.
  const [turnTimedOut, setTurnTimedOut] = useState(false);
  useEffect(() => {
    if (!rotate || Platform.OS === 'web') return;
    const id = setTimeout(() => setTurnTimedOut(true), 1500);
    return () => clearTimeout(id);
  }, [rotate]);
  const waitingToTurn = rotate && Platform.OS !== 'web' && !turnTimedOut;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top: Player = bottom === 0 ? 1 : 0;
  const color = (p: Player) => (p === 0 ? t.south : t.north);

  // The nyumba keeps its square outline only while its owner still has it.
  const squarePits = useMemo(() => {
    const set = new Set<number>();
    if (info.id === 'bao-kiswahili') {
      for (const p of [0, 1] as const) if (state.meta[`nyumba${p}`]) set.add(baoBoard.nyumbaPit(p));
    }
    return set;
  }, [info.id, state.meta]);

  const legalPits = useMemo(() => new Set(legalMoves.map((m) => m.pit)), [legalMoves]);
  const options = selected === null ? [] : legalMoves.filter((m) => m.pit === selected);

  const play = (m: Move) => {
    tap();
    setSelected(null);
    onPlay(m);
  };

  const onPitPress = (pit: number) => {
    const moves = legalMoves.filter((m) => m.pit === pit);
    if (moves.length === 1) play(moves[0]!);
    else {
      tap();
      setSelected(pit === selected ? null : pit);
    }
  };

  const playing = state.winner === null;
  const result = playing ? null : state.winner === 'draw' ? 'draw' : state.winner === bottom || localPair ? 'win' : 'loss';
  const resultHead = result ? (
    <View style={styles.resultHead}>
      <View style={[styles.resultIcon, { backgroundColor: RESULT[result].badge }]}>
        <Icon name={RESULT[result].icon} size={52} color="#2A1846" stroke={2.4} />
      </View>
      <View style={[styles.ribbon, { backgroundColor: RESULT[result].ribbon, borderBottomColor: RESULT[result].lip }]}>
        <Text style={styles.ribbonText}>{tr(`result.${result}`)}</Text>
      </View>
    </View>
  ) : null;
  // The status badge (turned layout): a picture of the moment and a short caption.
  const sowing = frame.active !== null || frame.store !== null || frame.hand > 0;
  const glyph = (name: IconName, color = '#2A1846') => <Icon name={name} size={30} color={color} stroke={2.6} />;
  const badge = (() => {
    if (!playing) {
      const icon: IconName = state.winner === 'draw' ? 'equal' : state.winner === bottom ? 'trophy' : 'flag';
      return <StatusBadge width={GUTTER} color={t.accent} icon={glyph(icon)} caption={status} />;
    }
    if (sowing) {
      // Seeds still in the sowing hand.
      const icon =
        frame.hand > 0 ? (
          <View style={styles.inHand}>
            <Text style={styles.inHandCount}>{frame.hand}</Text>
            <View style={styles.inHandSeed} />
          </View>
        ) : (
          glyph('hand')
        );
      return <StatusBadge width={GUTTER} color={color(frame.mover)} icon={icon} caption={tr('game.sowing')} />;
    }
    if (legalMoves.length > 0) {
      return (
        <StatusBadge width={GUTTER} color={color(state.toMove)} icon={glyph('hand')} caption={status} pulse clock={clock} />
      );
    }
    return (
      <StatusBadge
        width={GUTTER}
        color={color(state.toMove)}
        icon={<ThinkingDots color="#2A1846" />}
        caption={bot ? tr('game.thinkingShort') : status}
        clock={clock}
      />
    );
  })();
  // Sound on/off, and which set plays (recorded or synthesized).
  const soundButton = (
    <>
      <GameButton label={tr(soundOn ? 'game.soundOn' : 'game.soundOff')} onPress={toggleSound} keepOpen />
      <GameButton
        label={tr(soundStyle === 'realistic' ? 'game.soundsRealistic' : 'game.soundsClassic')}
        onPress={toggleStyle}
        disabled={!soundOn}
        keepOpen
      />
    </>
  );
  const dot = playing ? (
    <View style={[styles.dot, { backgroundColor: color(state.toMove) }]} />
  ) : null;
  const statusBox = (
    <View
      style={[styles.status, { borderColor: playing ? color(state.toMove) : t.accent, backgroundColor: 'rgba(13,8,32,0.8)' }]}
    >
      {dot}
      <Text style={[styles.statusText, { color: t.text }]} accessibilityLiveRegion="polite">
        {clock !== null && clock !== undefined ? `${status} · ${clock}s` : status}
      </Text>
    </View>
  );
  const noticeLine = notice ? (
    <Text style={[styles.notice, { color: t.accent }]} accessibilityLiveRegion="polite">
      {notice}
    </Text>
  ) : null;
  const avatar = (size?: number) => (
    <Avatar
      name={name(top)}
      detail={detail?.(top)}
      bot={bot}
      botLevel={botLevel}
      color={color(top)}
      active={playing && state.toMove === top}
      size={size}
    />
  );
  // The opponent, with their latest chat message beside them.
  const opponent = (side: 'right' | 'below', size?: number) => (
    <View>
      {avatar(size)}
      {chat && <ChatBubble chat={chat} side={side} />}
    </View>
  );
  // Bao la Kiswahili: seeds still in hand during namua, as a pit at each player's right.
  const showStock = !!info.stock && (frame.stores[0] > 0 || frame.stores[1] > 0);
  const storePit = (p: Player, size: number) => (
    <StorePit
      count={frame.stores[p]}
      size={size}
      label={`${p === 0 ? 'South' : 'North'} store`}
    />
  );
  const board = (size?: number) => (
    <Board
      info={info}
      variant={variant}
      frame={frame}
      legalPits={legalPits}
      selectedPit={selected}
      squarePits={squarePits}
      flip={flip}
      size={size}
      onPitPress={onPitPress}
    />
  );
  // Several ways to play the chosen pit: a card centred on the board. Tapping beside it cancels.
  const choices =
    options.length > 1 ? (
      <View style={styles.choiceLayer}>
        <Pressable style={styles.cover} onPress={() => setSelected(null)} accessibilityLabel={tr('game.close')} />
        <View style={[styles.choiceCard, { backgroundColor: t.cardHi, borderColor: t.accent }]}>
          <Text style={[styles.choiceTitle, { color: t.text }]}>{tr('game.choose')}</Text>
          <ButtonWidth.Provider value={CHOICE_W}>
            <View style={styles.optionRow}>
              {options.map((m, i) => (
                <GameButton
                  key={i}
                  label={moveParts(m, state, flip).text}
                  arrow={moveParts(m, state, flip).arrow}
                  a11yLabel={moveLabel(m, state, flip)}
                  filled
                  onPress={() => play(m)}
                />
              ))}
            </View>
          </ButtonWidth.Provider>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('game.close')}
            hitSlop={12}
            onPress={() => setSelected(null)}
            style={styles.closeBtn}
          >
            <Icon name="close" size={20} color={t.muted} stroke={2.8} />
          </Pressable>
        </View>
      </View>
    ) : null;

  // The board with a glowing bar on the side of whoever is to move.
  const boardWithTurn = (size?: number) => (
    <View style={styles.boardWrap}>
      {board(size)}
      {playing && <TurnBar color={color(state.toMove)} edge={state.toMove === top ? 'top' : 'bottom'} />}
      {choices}
    </View>
  );

  if (!turned) {
    const boardWidth = boardDimensions(info, fittedSize).width;
    return (
      <View style={styles.flex}>
      <Backdrop sky="board" />
      <ScrollView contentContainerStyle={styles.page}>
        {statusBox}
        {noticeLine}
        {/* The opponent sits across the board; their right hand is on our left. */}
        <View style={[styles.edgeRow, styles.above, { width: boardWidth }]}>
          {showStock ? storePit(top, fittedSize) : <View />}
          <View style={styles.opponentRow}>
            {chat && <ChatButton chat={chat} />}
            {opponent('below')}
          </View>
        </View>
        {boardWithTurn()}
        {showStock && <View style={[styles.edgeRow, styles.edgeEnd, { width: boardWidth }]}>{storePit(bottom, fittedSize)}</View>}
        <View style={styles.toolbar}>
          {toolbar}
          {soundButton}
        </View>
      </ScrollView>
      {over && menuOpen && (
        <View style={styles.backdrop}>
          <Pressable style={styles.cover} onPress={() => setMenuOpen(false)} accessibilityLabel={tr('game.close')} />
          <View style={[styles.menuCard, { backgroundColor: t.cardHi, borderColor: t.accent }]}>
            <MenuX label={tr('game.close')} onPress={() => setMenuOpen(false)} />
            {resultHead}
            <Text style={[styles.menuTitle, { color: t.text }]} accessibilityLiveRegion="polite">{status}</Text>
            {notice ? <Text style={[styles.noticeSmall, { color: t.accent }]}>{notice}</Text> : null}
            <ButtonWidth.Provider value={MENU_W}>
              <CloseMenu.Provider value={() => setMenuOpen(false)}>
                <View style={styles.menuItems}>
                  {toolbar}
                </View>
              </CloseMenu.Provider>
            </ButtonWidth.Provider>
          </View>
        </View>
      )}
      {chat?.open && <ChatPanel chat={chat} width={Math.min(440, windowWidth - 24)} height={Math.min(480, windowHeight - 140)} />}
      </View>
    );
  }

  // Turned: lay out like a landscape screen. On a phone the screen itself turns to landscape
  // (so the keyboard, status bar and dialogs line up with the board); where it can't, the
  // layout is rotated 90° inside the portrait window instead. The board takes the
  // full height; names sit in the left margin, the status and menu button in the right one.
  // Move choices float over the opponent's half and the menu is a popup, so nothing else
  // takes room from the board. The stage is the measured area with width and height swapped.
  // The game is full screen (no header or status bar), so the area runs under the gesture bar
  // and display cut-out: keep the stage inside the safe area so nothing ends up off screen.
  const inset = rotate ? { top: 0, left: 0, right: 0, bottom: 0 } : insets;
  const stageW = area ? (rotate ? area.height : area.width - inset.left - inset.right) : 0;
  const stageH = area ? (rotate ? area.width : area.height - inset.top - inset.bottom) : 0;
  const pitSize = pitSizeFor(info, stageW - 2 * GUTTER - 2 * 12 - 2 * 8, stageH - 24 - 12);
  const podSize = Math.min(pitSize, GUTTER - 14);
  const close = () => setMenuOpen(false);
  return (
    <View style={styles.fill} onLayout={(e) => setArea(e.nativeEvent.layout)}>
      <Stack.Screen options={{ orientation: 'landscape', headerShown: false, statusBarHidden: true }} />
      <Backdrop sky="board" />
      {area && !waitingToTurn && (
        <View style={rotate ? undefined : [styles.safeStage, { top: inset.top, left: inset.left, width: stageW, height: stageH }]}>
        <Turned width={stageW} height={stageH} rotate={rotate}>
          <View style={styles.stage}>
            {/* Left margin: the opponent and, at their right hand, their store; the menu. */}
            <View style={[styles.gutter, styles.above]}>
              <View style={styles.gutterTop}>
                {opponent('right', 40)}
                {showStock && storePit(top, podSize)}
              </View>
              <View style={styles.gutterTop}>
                {chat && <ChatButton chat={chat} />}
                <ButtonWidth.Provider value={GUTTER}>
                  <GameButton label="" icon="menu" a11yLabel={tr('game.menu')} big onPress={() => setMenuOpen(true)} />
                </ButtonWidth.Provider>
              </View>
            </View>
            {boardWithTurn(pitSize)}
            {/* Right margin: the turn and status; the player's own store at their right hand. */}
            <View style={[styles.gutter, styles.gutterEnd]}>
              <View style={styles.gutterTop}>
                {badge}
                {notice ? (
                  <Text style={[styles.noticeSmall, { color: t.accent }]} accessibilityLiveRegion="polite">
                    {notice}
                  </Text>
                ) : null}
              </View>
              {showStock ? storePit(bottom, podSize) : <View />}
            </View>
            {menuOpen && (
              <View style={styles.backdrop}>
                {/* Tapping outside the card closes the menu (a sibling, so buttons don't nest). */}
                <Pressable style={styles.cover} onPress={close} accessibilityLabel={tr('game.close')} />
                {/* Landscape is short: after a game, the result sits beside the buttons, not above them. */}
                <View style={[styles.menuCard, over && styles.menuCardWide, { backgroundColor: t.cardHi, borderColor: t.accent }]}>
                  <MenuX label={tr('game.close')} onPress={close} />
                  {over ? (
                    <View style={styles.menuSide}>
                      {resultHead}
                      <Text style={[styles.menuTitle, styles.menuTitleSide, { color: t.text }]}>{status}</Text>
                      {notice ? <Text style={[styles.noticeSmall, { color: t.accent }]}>{notice}</Text> : null}
                    </View>
                  ) : (
                    <Text style={[styles.menuTitle, { color: t.text }]}>{tr('game.menu')}</Text>
                  )}
                  <ButtonWidth.Provider value={MENU_W}>
                    <CloseMenu.Provider value={close}>
                      <View style={styles.menuItems}>
                        {toolbar}
                        {soundButton}
                        {showLeave && (
                          <GameButton
                            label={tr('game.leave')}
                            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                          />
                        )}
                      </View>
                    </CloseMenu.Provider>
                  </ButtonWidth.Provider>
                </View>
              </View>
            )}
            {chat?.open && <ChatPanel chat={chat} width={Math.min(460, stageW - 40)} height={stageH - 24} />}
          </View>
        </Turned>
        </View>
      )}
    </View>
  );
}

export function ToolButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <GameButton label={label} onPress={onPress} disabled={disabled} />;
}

/** Closes the menu: an ✕ in the card's top-right corner, apart from the game's own buttons. */
function MenuX({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      style={({ pressed }) => [styles.menuX, { borderColor: t.accent, opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name="close" size={22} color={t.accent} stroke={3} />
    </Pressable>
  );
}

/** A game-screen button. All of them share one size so rows and columns line up. */
function GameButton({
  label,
  onPress,
  disabled,
  filled,
  a11yLabel,
  big,
  keepOpen,
  arrow,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Filled in gold (move choices) rather than the plain button colour. */
  filled?: boolean;
  /** Spoken label when `label` is only an icon. */
  a11yLabel?: string;
  /** Large text, for an icon label. */
  big?: boolean;
  /** In the menu: stay open after pressing (toggles). */
  keepOpen?: boolean;
  /** Move choices: a large direction arrow above the words. */
  arrow?: string | null;
  /** An icon in place of the words. */
  icon?: IconName;
}) {
  const width = useContext(ButtonWidth);
  const closeMenu = useContext(CloseMenu);
  const fitted = labelFont(label, width);
  const { fontSize, lines } = big
    ? { fontSize: 24, lines: 1 }
    : arrow
      ? { fontSize: Math.min(14, fitted.fontSize), lines: 2 }
      : fitted;
  const ink = filled ? '#4A2300' : '#FFF4E0';
  return (
    <Btn
      tone={filled ? 'gold' : 'plum'}
      size="sm"
      a11yLabel={a11yLabel ?? label}
      disabled={disabled}
      onPress={() => {
        onPress();
        if (!keepOpen) closeMenu?.();
      }}
      style={{ width }}
      faceStyle={[styles.button, arrow ? styles.arrowButton : null]}
    >
      {arrow ? <DirArrow arrow={arrow} color={ink} size={44} /> : null}
      {icon ? <Icon name={icon} size={26} color="#FFC93C" stroke={2.8} /> : null}
      {label ? (
        <Text
          numberOfLines={lines}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ color: ink, fontFamily: fonts.black, fontSize, textAlign: 'center' }}
        >
          {label}
        </Text>
      ) : null}
    </Btn>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { padding: 16, gap: 12, alignItems: 'center' },
  // Lets the opponent's chat bubble float over the board.
  above: { zIndex: 10 },
  opponentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  status: {
    borderWidth: 2,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 18,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  edgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', maxWidth: '100%' },
  edgeEnd: { justifyContent: 'flex-end' },
  statusText: { fontSize: 19, fontFamily: fonts.display },
  notice: { fontSize: 14, fontFamily: fonts.black, textAlign: 'center' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  safeStage: { position: 'absolute' },
  stage: { flex: 1, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', padding: 12, gap: 8 },
  // Centred across the board's short side, whatever the variant's shape.
  boardWrap: { alignSelf: 'center' },
  gutter: { width: GUTTER, justifyContent: 'space-between', paddingVertical: 4 },
  gutterEnd: { alignItems: 'stretch' },
  gutterTop: { gap: 10, alignItems: 'center' },
  inHand: { alignItems: 'center', gap: 1 },
  inHandCount: { color: '#2A1846', fontSize: 22, fontFamily: fonts.display, lineHeight: 24 },
  inHandSeed: { width: 12, height: 10, borderRadius: 6, backgroundColor: '#FFF4E0', borderColor: '#8E713E', borderBottomWidth: 2 },
  noticeSmall: { fontSize: 12, fontFamily: fonts.black, textAlign: 'center' },
  choiceLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 18,
  },
  choiceCard: {
    borderWidth: 3,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 18,
    gap: 12,
    alignItems: 'center',
    maxWidth: '92%',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  choiceTitle: { fontSize: 18, fontFamily: fonts.display, textAlign: 'center', paddingHorizontal: 26 },
  closeBtn: { position: 'absolute', top: 8, right: 10 },
  backdrop: {
    position: 'absolute',
    zIndex: 20, // over the raised margin (chat bubble), under the chat panel
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  resultHead: { alignItems: 'center', marginTop: -4 },
  resultIcon: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 4,
    borderColor: '#5A2E00',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFC93C',
    shadowOpacity: 0.6,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
  },
  ribbon: { marginTop: -12, paddingVertical: 6, paddingHorizontal: 26, borderRadius: 8, borderWidth: 3, borderColor: '#3A0F04', borderBottomWidth: 6 },
  ribbonText: { fontFamily: fonts.display, fontSize: 32, color: '#FFF4E0', letterSpacing: 2, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  menuCard: { borderWidth: 3, borderRadius: 22, padding: 16, gap: 10, alignItems: 'center', maxHeight: '100%' },
  menuX: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  // Room under the title keeps the corner ✕ clear of the first row of buttons.
  menuTitle: { fontSize: 20, fontFamily: fonts.display, textAlign: 'center', marginTop: 4, marginBottom: 12, maxWidth: MENU_W * 2 + MENU_GAP },
  menuItems: { flexDirection: 'row', flexWrap: 'wrap', gap: MENU_GAP, width: MENU_W * 2 + MENU_GAP },
  // A finished turned game: result on the left, buttons on the right (clear of the ✕).
  menuCardWide: { flexDirection: 'row', gap: 20, paddingTop: 52 },
  menuSide: { alignItems: 'center', gap: 6, width: 260, marginTop: -36 },
  menuTitleSide: { marginBottom: 0, maxWidth: 260 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 8 },
  // Move choices: the direction is what matters, so the arrow is big and the words small.
  arrowButton: { height: 88, minHeight: 88, gap: 4, paddingVertical: 8 },
  button: {
    height: BUTTON_H,
    minHeight: BUTTON_H,
    paddingHorizontal: BUTTON_PAD,
    flexDirection: 'column',
    gap: 2,
  },
});
