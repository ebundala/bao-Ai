import { baoBoard, getVariant } from '@bao/engine';
import { describe, expect, it } from 'vitest';
import { guideEn } from '../src/guide/en';
import { guideSw } from '../src/guide/sw';
import { GUIDE_TOPICS } from '../src/guide/types';

describe('player guide', () => {
  it('has the same topics, sections and points in English and Kiswahili', () => {
    for (const topic of GUIDE_TOPICS) {
      const en = guideEn[topic];
      const sw = guideSw[topic];
      expect(sw.sections.length, topic).toBe(en.sections.length);
      en.sections.forEach((s, i) => expect(sw.sections[i]!.points.length, `${topic} / ${s.heading}`).toBe(s.points.length));
    }
  });

  const setupText = (topic: keyof typeof guideEn) =>
    guideEn[topic].sections.find((s) => /setup/i.test(s.heading))!.points.join(' ');

  it('quotes the same starting position as the engine', () => {
    const kis = getVariant('bao-kiswahili').initialState();
    expect(setupText('bao-kiswahili')).toContain(`${kis.stores[0]} seeds in hand`);
    expect(setupText('bao-kiswahili')).toContain(`${kis.pits[baoBoard.nyumbaPit(0)]} seeds in the nyumba`);

    const kuj = getVariant('bao-kujifunza').initialState();
    expect(setupText('bao-kujifunza')).toContain(`${kuj.pits[0]} seeds in every pit`);

    for (const id of ['oware', 'kalah'] as const) {
      const s = getVariant(id).initialState();
      expect(setupText(id)).toContain(`${s.pits[0]} seeds`);
    }
  });
});
