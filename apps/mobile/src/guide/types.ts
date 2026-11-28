import type { VariantId } from '@bao/engine';

export type GuideTopic = 'basics' | VariantId;

export interface GuideSection {
  heading: string;
  /** Each entry is shown as a bullet point. */
  points: string[];
}

export interface GuidePage {
  title: string;
  summary: string;
  sections: GuideSection[];
}

export type Guide = Record<GuideTopic, GuidePage>;

/** Order on the guide index. */
export const GUIDE_TOPICS: GuideTopic[] = ['basics', 'bao-kiswahili', 'bao-kujifunza', 'oware', 'kalah'];
