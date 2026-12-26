import type { Editor } from 'grapesjs';
import type { Co2Labels } from './options';

export const I18N_NS = 'co2';

export const locales: Record<string, Co2Labels> = {
  en: {
    blockLabel: 'Carbon footprint',
    variant: 'Variant',
    variantBadge: 'Badge',
    variantCard: 'Card',
    text: 'Text',
    details: 'Details',
    showRating: 'Rating',
    showIcon: 'Icon',
    model: 'Model',
    modelSwd4: 'Sustainable Web Design v4',
    modelSwd3: 'Sustainable Web Design v3',
    model1byte: 'OneByte',
    measure: 'Count',
    measureWeight: 'Page weight (first visit)',
    measureTransfer: 'Data sent in this visit (cache counted)',
    green: 'Green hosting',
    greenAuto: 'Check automatically (Green Web Foundation)',
    greenYes: 'Yes',
    greenNo: 'No',
    defaultText: '{co2} g of CO₂e per page view',
    defaultDetails: '{size} · requests: {requests}',
  },
  ru: {
    blockLabel: 'Углеродный след',
    variant: 'Вид',
    variantBadge: 'Бейдж',
    variantCard: 'Карточка',
    text: 'Текст',
    details: 'Подробности',
    showRating: 'Оценка',
    showIcon: 'Значок',
    model: 'Модель',
    modelSwd4: 'Sustainable Web Design v4',
    modelSwd3: 'Sustainable Web Design v3',
    model1byte: 'OneByte',
    measure: 'Считать',
    measureWeight: 'Вес страницы (первое посещение)',
    measureTransfer: 'Данные, переданные за это посещение (с учётом кэша)',
    green: 'Зелёный хостинг',
    greenAuto: 'Проверять автоматически (Green Web Foundation)',
    greenYes: 'Да',
    greenNo: 'Нет',
    defaultText: '{co2} г CO₂e за просмотр страницы',
    defaultDetails: '{size} · запросов: {requests}',
  },
  uk: {
    blockLabel: 'Вуглецевий слід',
    variant: 'Вигляд',
    variantBadge: 'Бейдж',
    variantCard: 'Картка',
    text: 'Текст',
    details: 'Подробиці',
    showRating: 'Оцінка',
    showIcon: 'Значок',
    model: 'Модель',
    modelSwd4: 'Sustainable Web Design v4',
    modelSwd3: 'Sustainable Web Design v3',
    model1byte: 'OneByte',
    measure: 'Рахувати',
    measureWeight: 'Вага сторінки (перше відвідування)',
    measureTransfer: 'Дані, передані за це відвідування (з урахуванням кешу)',
    green: 'Зелений хостинг',
    greenAuto: 'Перевіряти автоматично (Green Web Foundation)',
    greenYes: 'Так',
    greenNo: 'Ні',
    defaultText: '{co2} г CO₂e за перегляд сторінки',
    defaultDetails: '{size} · запитів: {requests}',
  },
};

export function registerMessages(editor: Editor): void {
  const i18n = (editor as any).I18n;
  if (!i18n?.addMessages) return;
  const msgs: Record<string, any> = {};
  Object.keys(locales).forEach((lang) => (msgs[lang] = { [I18N_NS]: locales[lang] }));
  try {
    i18n.addMessages(msgs);
  } catch {
    // ignore
  }
}

/**
 * Current labels: overrides, then editor.I18n, then English. The messages
 * are read raw — `I18n.t()` would take `{co2}` in the default texts for
 * its own parameters and drop them.
 */
export function getLabels(editor: Editor, overrides: Partial<Co2Labels>): Co2Labels {
  const out = { ...locales.en };
  const i18n = (editor as any).I18n;
  const raw = (lang: unknown): Record<string, unknown> => {
    try {
      const m = typeof lang === 'string' && lang ? i18n?.getMessages?.(lang) : null;
      return (m && m[I18N_NS]) || {};
    } catch {
      return {};
    }
  };
  let current: Record<string, unknown> = {};
  let fallback: Record<string, unknown> = {};
  try {
    current = raw(i18n?.getLocale?.());
    fallback = raw(i18n?.getLocaleFallback?.());
  } catch {
    // ignore
  }
  (Object.keys(out) as (keyof Co2Labels)[]).forEach((k) => {
    const v = overrides[k] || current[k] || fallback[k];
    if (typeof v === 'string' && v) out[k] = v;
  });
  return out;
}
