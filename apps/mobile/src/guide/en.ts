import type { Guide } from './types';

/**
 * Player's guide, English. Rules text describes exactly what the engine does
 * (packages/engine). If a rule changes there, update it here and in sw.ts.
 */
export const guideEn: Guide = {
  basics: {
    title: 'Getting started',
    summary: 'How to make moves, play online and invite friends.',
    sections: [
      {
        heading: 'Making a move',
        points: [
          'Pits you can play glow yellow. Tap one to play it.',
          'In Bao a pit can often be played more than one way. Buttons appear under the board: pick a direction (Sow → or Sow ←), or for a capture, which end of your front row the captured seeds start from.',
          'Watch the seeds move one pit at a time. The counter at the top shows how many are still in hand.',
          'Against the computer you can Undo back to your last turn.',
        ],
      },
      {
        heading: 'Ways to play',
        points: [
          'Computer: Easy, Medium or Hard. Hard thinks several moves ahead.',
          'Pass & play: two people share one phone.',
          'Play online: we find you an opponent. If nobody is free after {botSeconds} seconds you can play the computer instead.',
          'Play with a friend: create a 6-letter code and send it by WhatsApp or SMS. Your friend types the code or taps the link.',
        ],
      },
      {
        heading: 'Online games',
        points: [
          'You have {turnSeconds} seconds for each move. If time runs out, you lose the game.',
          'If your connection drops, just open the app again: the game carries on where it was.',
          'The server checks every move, so nobody can cheat.',
          'After a game you can ask for a rematch (you swap sides) or add your opponent as a friend.',
        ],
      },
      {
        heading: 'Ratings, coins and boards',
        points: [
          'Every online game changes your rating. Beating a stronger player earns more points.',
          'Play online at a table of {tables} coins: the winner takes both stakes less a {cut} house cut, and a draw refunds both. Collect the daily bonus in Profile: it grows each day you come back.',
          'Spend coins on new boards in the Shop.',
          'Bao Pro removes the ads between games, boosts the daily bonus and comes with its own board.',
        ],
      },
    ],
  },

  'bao-kiswahili': {
    title: 'Bao la Kiswahili',
    summary: 'The full Bao of Zanzibar and the Swahili coast. Two stages: namua, then mtaji.',
    sections: [
      {
        heading: 'The board',
        points: [
          'Four rows of 8 pits. Your two rows are the ones nearest you: the front row faces your opponent, the back row is behind it.',
          'Your 16 pits form a loop: seeds go along one row and come back along the other.',
          'Kichwa: the pit at each end of your front row. Kimbi: the pit next to each kichwa.',
          'Nyumba: the square pit in your front row, your "house". It has special powers while you keep it.',
        ],
      },
      {
        heading: 'Setup',
        points: [
          'Each player starts with 6 seeds in the nyumba, 2 in each of the two pits to its right, and 22 seeds in hand (the store).',
        ],
      },
      {
        heading: 'Stage 1: namua',
        points: [
          'While you still have seeds in hand, every turn starts by placing one of them into a pit in your front row.',
          'Capture (you must capture if you can): put the seed into a pit that already has seeds and whose opposite pit (in your opponent’s front row) also has seeds. Take all the opponent’s seeds from that pit.',
          'Sow the captured seeds into your front row starting at a kichwa: the left one if you captured in the two leftmost pits, the right one if in the two rightmost, otherwise you choose.',
          'The move then continues: if the last seed makes another capture, capture again; if it lands in a pit with seeds, pick them all up and keep sowing; if it lands in an empty pit, your turn ends.',
          'Takasa (when no capture is possible): put the seed into a pit with seeds (one with 2 or more if you have any), pick up everything in it and sow in either direction. A kichwa can only sow inward. No captures happen during a takasa.',
        ],
      },
      {
        heading: 'The nyumba',
        points: [
          'Your nyumba is working while you still own it and it holds 6 or more seeds.',
          'If your sowing ends in your working nyumba, the move stops there. After a capture you may instead choose safari: keep sowing from the nyumba. That empties it and it becomes an ordinary pit for good.',
          'You may not takasa from your working nyumba. If it is the only pit in your front row with seeds, you tax it: take 2 seeds out and sow them.',
          'You lose your nyumba for good if your opponent captures from it or you empty it.',
        ],
      },
      {
        heading: 'Stage 2: mtaji',
        points: [
          'When both players have used all the seeds in hand, the game continues as Bao la Kujifunza (see its guide): you play seeds already on the board.',
        ],
      },
      {
        heading: 'Winning',
        points: ['You win when your opponent’s front row is empty, or when they have no legal move.'],
      },
      {
        heading: 'Tips',
        points: [
          'Protect your nyumba: it lets you stop a move exactly where you want.',
          'Keep seeds in your front row. An empty front row loses the game.',
          'Before capturing, check where your captured seeds will land. A good capture often sets up the next one.',
        ],
      },
    ],
  },

  'bao-kujifunza': {
    title: 'Bao la Kujifunza',
    summary: 'Learner’s Bao: all seeds start on the board. The best way to learn Bao.',
    sections: [
      {
        heading: 'The board',
        points: [
          'Four rows of 8 pits. You own the two rows nearest you: your front row faces the opponent.',
          'Your 16 pits form a loop. You sow only in your own pits.',
          'Kichwa: the pit at each end of your front row. Kimbi: the pit next to each kichwa.',
        ],
      },
      {
        heading: 'Setup',
        points: ['2 seeds in every pit: 64 seeds in all.'],
      },
      {
        heading: 'A turn',
        points: [
          'Pick one of your pits with at least 2 seeds and a direction, then sow the seeds one by one around your loop.',
        ],
      },
      {
        heading: 'Capturing (you must capture if you can)',
        points: [
          'A move captures when its last seed lands in a front-row pit that already had seeds, and the opponent’s pit directly opposite has seeds.',
          'A capturing move must start from a pit with 2 to 15 seeds.',
          'Take the opponent’s seeds and sow them into your front row starting at a kichwa: left if you captured in the two leftmost pits, right if in the two rightmost, otherwise you choose. Later captures in the same turn keep going the same way.',
          'Keep going: capture again if the last seed allows it; if it lands in a pit with seeds, pick them up and keep sowing; stop when it lands in an empty pit.',
        ],
      },
      {
        heading: 'Takasa (no capture possible)',
        points: [
          'Play from your front row if any front pit has 2 or more seeds, otherwise from the back row.',
          'Keep sowing: when the last seed lands in a pit with seeds, pick them all up and continue. The turn ends in an empty pit. No captures during a takasa.',
        ],
      },
      {
        heading: 'Winning',
        points: ['You win when your opponent’s front row is empty, or when they have no legal move.'],
      },
      {
        heading: 'Tips',
        points: [
          'Count before you sow: knowing where the last seed lands is the whole game.',
          'Captures are compulsory for both players, so you can force your opponent’s moves.',
        ],
      },
    ],
  },

  oware: {
    title: 'Oware',
    summary: 'The West African classic (Abapa rules). Capture 2s and 3s.',
    sections: [
      {
        heading: 'Setup',
        points: ['Two rows of 6 pits, 4 seeds in each: 48 seeds. The row nearest you is yours.'],
      },
      {
        heading: 'A turn',
        points: [
          'Pick one of your pits and sow its seeds one by one, anticlockwise, into the following pits on both sides.',
          'With 12 or more seeds you go all the way round: skip the pit you started from.',
        ],
      },
      {
        heading: 'Capturing',
        points: [
          'If your last seed lands in an opponent’s pit and makes it 2 or 3, capture those seeds.',
          'Then look at the pit before it: if it is also the opponent’s and has 2 or 3, capture it too, and so on.',
          'Grand slam: a move that would capture every one of your opponent’s seeds is allowed, but captures nothing.',
        ],
      },
      {
        heading: 'Feeding',
        points: [
          'If your opponent has no seeds, you must play a move that gives them some.',
          'If you can’t, the game ends and you keep all the seeds on your side.',
        ],
      },
      {
        heading: 'Winning',
        points: [
          'The first player to capture 25 seeds wins. 24 each is a draw.',
          'If 100 moves pass without a capture, each player takes the seeds on their side and the game ends.',
        ],
      },
      {
        heading: 'Tips',
        points: [
          'Pits with 1 or 2 seeds on your side are targets. Try not to leave them where your opponent can reach.',
          'Saving up a big pit lets you go all the way round for a surprise capture.',
        ],
      },
    ],
  },

  kalah: {
    title: 'Kalah',
    summary: 'The worldwide favourite. Quick to learn.',
    sections: [
      {
        heading: 'Setup',
        points: [
          'Two rows of 6 pits with 4 seeds each, and a store at each end.',
          'The row nearest you and the store on your right are yours.',
        ],
      },
      {
        heading: 'A turn',
        points: [
          'Pick one of your pits and sow its seeds one by one, anticlockwise, into the following pits.',
          'Sow into your own store as you pass it, but skip your opponent’s store.',
          'If your last seed lands in your store, you play again.',
        ],
      },
      {
        heading: 'Capturing',
        points: [
          'If your last seed lands in an empty pit on your side and the opposite pit has seeds, capture both: that seed and everything opposite go into your store.',
        ],
      },
      {
        heading: 'Winning',
        points: [
          'The game ends when either side has no seeds left. Each player then adds the seeds left on their side to their store.',
          'The most seeds in the store wins.',
        ],
      },
      {
        heading: 'Tips',
        points: [
          'Look for pits whose seed count reaches exactly your store: free extra turns.',
          'An empty pit on your side, facing a full one, is a capture waiting to happen.',
        ],
      },
    ],
  },
};
