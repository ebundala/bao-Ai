import type { Lang } from '@/i18n';
import { guideEn } from './en';
import { guideSw } from './sw';
import type { Guide } from './types';

export * from './types';

export const guideFor = (lang: Lang): Guide => (lang === 'sw' ? guideSw : guideEn);
