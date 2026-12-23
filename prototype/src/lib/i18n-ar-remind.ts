// Arabic interface text: the reminder of the sales in the hall (i18n-remind.ts).
import type { RmKey } from './i18n-remind.ts';

export const AR_RM: Record<RmKey, string> = {
  'h.mhShort': 'مرحبا',
  'h.aqShort': 'القرية',
  'h.sajaa': 'الصجعة (الشارقة)',
  'h.ind2': 'الصناعية 2 (الشارقة)',
  'rm.starts': '{house}: بدأ المزاد في القاعة',
  'rm.on': '{house}: المزاد في القاعة جارٍ الآن',
  'rm.cars': '{n|one:سيارة واحدة|two:سيارتان|few:# سيارات|many:# سيارة|other:# سيارة}',
  'rm.since': 'منذ الساعة {time} بتوقيت الإمارات',
  'rm.goMh': 'انقر لفتح القاعة المباشرة، ثم اترك الصفحة مفتوحة.',
  'rm.goAq': 'انقر لفتح الموقع، ثم اختر «Auctions» و«Join Live Auction». واترك القاعة مفتوحة.',
  'rm.openMh': 'افتح القاعة',
  'rm.openAq': 'افتح الموقع',
  'rm.sampleT': 'مثال · {title}',
  'rm.t': 'تذكير بمزادات القاعة',
  'rm.d': 'إشعار عند بداية كل مزاد في القاعة لدى مرحبا والقرية.',
  'rm.next': 'التالي: {house}، {when} (بتوقيت الإمارات)',
  'rm.none': 'لا يوجد مزاد معلن في القاعة حالياً.',
  'rm.sample': 'شاهد مثالاً',
  'rm.hint': 'لا يظهر شيء؟ اسمح بإشعارات المتصفح في إعدادات حاسوبك.',
};
