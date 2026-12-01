import type { Guide } from './types';

/**
 * Mwongozo wa mchezaji, Kiswahili. DRAFT: needs native-speaker review (with i18n/sw.ts).
 * Must describe the same rules as en.ts.
 */
export const guideSw: Guide = {
  basics: {
    title: 'Kuanza',
    summary: 'Jinsi ya kucheza, kucheza mtandaoni na kuwaalika marafiki.',
    sections: [
      {
        heading: 'Kufanya hatua',
        points: [
          'Mashimo unayoweza kucheza yanawaka rangi ya njano. Gusa moja ili kulicheza.',
          'Katika Bao, mara nyingi shimo moja linaweza kuchezwa kwa njia zaidi ya moja. Vitufe vitaonekana chini ya bao: chagua mwelekeo (Panda → au Panda ←), au kwa kula, upande wa safu ya mbele ambako kete ulizokula zitaanza kupandwa.',
          'Tazama kete zikisonga shimo moja baada ya jingine. Hesabu iliyo juu inaonyesha kete zilizobaki mkononi.',
          'Ukicheza na kompyuta unaweza Kurudisha hadi zamu yako iliyopita.',
        ],
      },
      {
        heading: 'Njia za kucheza',
        points: [
          'Kompyuta: Rahisi, Wastani au Ngumu. Ngumu hufikiria hatua kadhaa mbele.',
          'Wawili kwa simu moja: watu wawili wanatumia simu moja.',
          'Cheza mtandaoni: tunakutafutia mpinzani. Asipopatikana baada ya sekunde {botSeconds} unaweza kucheza na kompyuta.',
          'Cheza na rafiki: tengeneza namba ya herufi 6 uitume kwa WhatsApp au SMS. Rafiki yako anaandika namba au anagusa kiungo.',
        ],
      },
      {
        heading: 'Michezo ya mtandaoni',
        points: [
          'Una sekunde {turnSeconds} kwa kila hatua. Muda ukiisha, unashindwa mchezo.',
          'Mtandao ukikatika, fungua programu tena: mchezo unaendelea pale ulipokuwa.',
          'Seva inakagua kila hatua, kwa hiyo hakuna anayeweza kudanganya.',
          'Baada ya mchezo unaweza kuomba mrudiane (mnabadilishana pande) au kumwongeza mpinzani kama rafiki.',
        ],
      },
      {
        heading: 'Viwango, sarafu na mabao',
        points: [
          'Kila mchezo wa mtandaoni hubadilisha kiwango chako. Kumshinda mchezaji bora hukupa alama zaidi.',
          'Cheza mtandaoni kwenye meza ya sarafu {tables}: mshindi anachukua viingilio vyote ukiondoa {cut} ya nyumba, na sare inarudisha viingilio. Chukua zawadi ya kila siku kwenye Wasifu: inakua kila siku unaporudi.',
          'Tumia sarafu kununua mabao mapya kwenye Duka.',
          'Bao Pro huondoa matangazo kati ya michezo, huongeza zawadi ya kila siku na huja na bao lake.',
        ],
      },
    ],
  },

  'bao-kiswahili': {
    title: 'Bao la Kiswahili',
    summary: 'Bao kamili la Zanzibar na pwani ya Waswahili. Hatua mbili: namua, kisha mtaji.',
    sections: [
      {
        heading: 'Bao lenyewe',
        points: [
          'Safu nne za mashimo 8. Safu zako mbili ni zile zilizo karibu nawe: safu ya mbele inamtazama mpinzani, safu ya nyuma iko nyuma yake.',
          'Mashimo yako 16 yanaunda mzunguko: kete zinapita safu moja na kurudi kwenye nyingine.',
          'Kichwa: shimo la kila mwisho wa safu yako ya mbele. Kimbi: shimo lililo kando ya kila kichwa.',
          'Nyumba: shimo la mraba katika safu yako ya mbele. Lina nguvu maalum ukiendelea kulimiliki.',
        ],
      },
      {
        heading: 'Mpangilio wa mwanzo',
        points: [
          'Kila mchezaji anaanza na kete 6 kwenye nyumba, 2 kwenye kila moja ya mashimo mawili yaliyo kulia kwake, na kete 22 mkononi (ghalani).',
        ],
      },
      {
        heading: 'Hatua ya kwanza: namua',
        points: [
          'Ukiwa bado na kete mkononi, kila zamu inaanza kwa kuweka kete moja kwenye shimo la safu yako ya mbele.',
          'Kula (lazima ule ukiweza): weka kete kwenye shimo lenye kete ambalo shimo la mkabala wake (safu ya mbele ya mpinzani) lina kete pia. Chukua kete zote za mpinzani kutoka shimo hilo.',
          'Panda kete ulizokula kwenye safu yako ya mbele kuanzia kichwani: kichwa cha kushoto ukila kwenye mashimo mawili ya kushoto, cha kulia ukila kwenye mawili ya kulia, vinginevyo unachagua.',
          'Hatua inaendelea: kete ya mwisho ikileta kula tena, kula tena; ikiangukia shimo lenye kete, zichukue zote uendelee kupanda; ikiangukia shimo tupu, zamu yako inaisha.',
          'Takasa (pasipo kula): weka kete kwenye shimo lenye kete (lenye 2 au zaidi kama unalo), chukua zote zilizomo, kisha uzipande upande wowote. Kichwa kinapanda kuelekea ndani tu. Hakuna kula wakati wa takasa.',
        ],
      },
      {
        heading: 'Nyumba',
        points: [
          'Nyumba yako inafanya kazi ukiwa bado unaimiliki na ina kete 6 au zaidi.',
          'Upandaji wako ukiishia kwenye nyumba inayofanya kazi, hatua inasimama hapo. Baada ya kula unaweza badala yake kuchagua safari: endelea kupanda kutoka nyumbani. Hiyo inaimaliza nyumba na inakuwa shimo la kawaida milele.',
          'Huwezi kutakasa kutoka nyumba inayofanya kazi. Ikiwa ndiyo shimo pekee lenye kete katika safu yako ya mbele, unaitoza: toa kete 2 uzipande.',
          'Unapoteza nyumba yako milele mpinzani akila kutoka kwake au ukiimaliza.',
        ],
      },
      {
        heading: 'Hatua ya pili: mtaji',
        points: [
          'Wachezaji wote wakimaliza kete za mkononi, mchezo unaendelea kama Bao la Kujifunza (angalia mwongozo wake): unacheza kete zilizo tayari kwenye bao.',
        ],
      },
      {
        heading: 'Kushinda',
        points: ['Unashinda safu ya mbele ya mpinzani ikiwa tupu, au asipokuwa na hatua halali.'],
      },
      {
        heading: 'Vidokezo',
        points: [
          'Linda nyumba yako: inakuwezesha kusimamisha hatua pale unapotaka.',
          'Weka kete kwenye safu yako ya mbele. Safu ya mbele tupu inapoteza mchezo.',
          'Kabla ya kula, angalia kete ulizokula zitaishia wapi. Kula kuzuri mara nyingi huandaa kula kunakofuata.',
        ],
      },
    ],
  },

  'bao-kujifunza': {
    title: 'Bao la Kujifunza',
    summary: 'Bao la kujifunzia: kete zote zinaanzia kwenye bao. Njia bora ya kujifunza Bao.',
    sections: [
      {
        heading: 'Bao lenyewe',
        points: [
          'Safu nne za mashimo 8. Unamiliki safu mbili zilizo karibu nawe: safu yako ya mbele inamtazama mpinzani.',
          'Mashimo yako 16 yanaunda mzunguko. Unapanda kwenye mashimo yako tu.',
          'Kichwa: shimo la kila mwisho wa safu yako ya mbele. Kimbi: shimo lililo kando ya kila kichwa.',
        ],
      },
      {
        heading: 'Mpangilio wa mwanzo',
        points: ['Kete 2 kwenye kila shimo: kete 64 kwa jumla.'],
      },
      {
        heading: 'Zamu',
        points: ['Chagua shimo lako lenye kete 2 au zaidi na mwelekeo, kisha panda kete moja moja kuzunguka mzunguko wako.'],
      },
      {
        heading: 'Kula (lazima ule ukiweza)',
        points: [
          'Hatua inakula kete yake ya mwisho ikiangukia shimo la safu ya mbele lililokuwa na kete, na shimo la mpinzani lililo mkabala lina kete.',
          'Hatua ya kula lazima ianzie shimo lenye kete 2 hadi 15.',
          'Chukua kete za mpinzani uzipande kwenye safu yako ya mbele kuanzia kichwani: kushoto ukila kwenye mashimo mawili ya kushoto, kulia ukila kwenye mawili ya kulia, vinginevyo unachagua. Kula kunakofuata katika zamu hiyo kunaendelea upande uleule.',
          'Endelea: kula tena kete ya mwisho ikiruhusu; ikiangukia shimo lenye kete, zichukue uendelee kupanda; simama ikiangukia shimo tupu.',
        ],
      },
      {
        heading: 'Takasa (pasipo kula)',
        points: [
          'Cheza kutoka safu yako ya mbele kama shimo lolote la mbele lina kete 2 au zaidi, vinginevyo kutoka safu ya nyuma.',
          'Endelea kupanda: kete ya mwisho ikiangukia shimo lenye kete, zichukue zote uendelee. Zamu inaishia kwenye shimo tupu. Hakuna kula wakati wa takasa.',
        ],
      },
      {
        heading: 'Kushinda',
        points: ['Unashinda safu ya mbele ya mpinzani ikiwa tupu, au asipokuwa na hatua halali.'],
      },
      {
        heading: 'Vidokezo',
        points: [
          'Hesabu kabla ya kupanda: kujua kete ya mwisho itaangukia wapi ndio mchezo wote.',
          'Kula ni lazima kwa wachezaji wote, kwa hiyo unaweza kumlazimisha mpinzani hatua zake.',
        ],
      },
    ],
  },

  oware: {
    title: 'Oware',
    summary: 'Mchezo maarufu wa Afrika Magharibi (sheria za Abapa). Kula mbili na tatu.',
    sections: [
      {
        heading: 'Mpangilio wa mwanzo',
        points: ['Safu mbili za mashimo 6, kete 4 kila shimo: kete 48. Safu iliyo karibu nawe ni yako.'],
      },
      {
        heading: 'Zamu',
        points: [
          'Chagua shimo lako upande kete zake moja moja, kinyume cha saa, kwenye mashimo yanayofuata pande zote mbili.',
          'Ukiwa na kete 12 au zaidi unazunguka bao lote: ruka shimo ulilolianzia.',
        ],
      },
      {
        heading: 'Kula',
        points: [
          'Kete yako ya mwisho ikiangukia shimo la mpinzani na kulifanya liwe na 2 au 3, kula kete hizo.',
          'Kisha angalia shimo lililotangulia: likiwa la mpinzani pia na lina 2 au 3, kula pia, na kuendelea hivyo.',
          'Kula vyote: hatua ambayo ingekula kete zote za mpinzani inaruhusiwa, lakini haili chochote.',
        ],
      },
      {
        heading: 'Kumlisha mpinzani',
        points: [
          'Mpinzani wako akiwa hana kete, lazima ucheze hatua inayompa kete.',
          'Usipoweza, mchezo unaisha na unabaki na kete zote zilizo upande wako.',
        ],
      },
      {
        heading: 'Kushinda',
        points: [
          'Wa kwanza kula kete 25 anashinda. 24 kila mmoja ni sare.',
          'Hatua 100 zikipita bila kula, kila mchezaji anachukua kete zilizo upande wake na mchezo unaisha.',
        ],
      },
      {
        heading: 'Vidokezo',
        points: [
          'Mashimo yenye kete 1 au 2 upande wako yanalengwa. Jaribu kutoyaacha mahali mpinzani anapoweza kuyafikia.',
          'Kukusanya shimo kubwa kunakuwezesha kuzunguka bao lote na kula kwa kushtukiza.',
        ],
      },
    ],
  },

  kalah: {
    title: 'Kalah',
    summary: 'Unaopendwa duniani kote. Mwepesi kujifunza.',
    sections: [
      {
        heading: 'Mpangilio wa mwanzo',
        points: [
          'Safu mbili za mashimo 6 yenye kete 4 kila moja, na ghala kila mwisho.',
          'Safu iliyo karibu nawe na ghala la kulia kwako ni vyako.',
        ],
      },
      {
        heading: 'Zamu',
        points: [
          'Chagua shimo lako upande kete zake moja moja, kinyume cha saa, kwenye mashimo yanayofuata.',
          'Weka kete kwenye ghala lako unapolipita, lakini ruka ghala la mpinzani.',
          'Kete yako ya mwisho ikiangukia ghalani kwako, unacheza tena.',
        ],
      },
      {
        heading: 'Kula',
        points: [
          'Kete yako ya mwisho ikiangukia shimo tupu upande wako na shimo la mkabala lina kete, kula vyote: kete hiyo na zote za mkabala zinaingia ghalani kwako.',
        ],
      },
      {
        heading: 'Kushinda',
        points: [
          'Mchezo unaisha upande wowote ukikosa kete. Kila mchezaji anaongeza kete zilizobaki upande wake kwenye ghala lake.',
          'Mwenye kete nyingi zaidi ghalani anashinda.',
        ],
      },
      {
        heading: 'Vidokezo',
        points: [
          'Tafuta mashimo ambayo idadi ya kete zake inafika ghalani kwako sawasawa: zamu za ziada bure.',
          'Shimo tupu upande wako, mkabala na shimo lililojaa, ni kula kunakosubiri.',
        ],
      },
    ],
  },
};
