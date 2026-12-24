// Arabic interface text: the core strings of i18n.ts (sale list, car analysis, shared labels).
import type { Key } from './i18n';
import type { SKey } from './i18n-site';
import type { ProKey } from './i18n-pro';
import type { AKey } from './i18n-acct';
import type { UKey } from './i18n-auth';
import type { RKey } from './i18n-real';
import type { XKey } from './i18n-fx';
import type { RpKey } from './i18n-rep';
import type { HKey } from './i18n-house';
import type { TKey } from './i18n-tender';
import type { PlKey } from './i18n-pl';
import type { RunKey } from './i18n-run';
import type { SimpleKey } from './i18n-simple';
import type { CritKey } from './i18n-crit';
import type { GdKey } from './i18n-guide';
import type { ByKey } from './i18n-buy';
import type { CmpKey } from './i18n-cmp';
import type { PayKey } from './i18n-pay';
import type { UsKey } from './i18n-usual';
import type { AvKey } from './i18n-average';
import type { FcKey } from './i18n-forecast';
import type { RmKey } from './i18n-remind';
import type { AdKey } from './i18n-ads';
import type { GaKey } from './i18n-gather';

export const AR_CORE: Record<Exclude<Key, SKey | ProKey | AKey | UKey | RKey | XKey | RpKey | HKey | TKey | PlKey | RunKey | SimpleKey | CritKey | GdKey | ByKey | CmpKey | PayKey | UsKey | AvKey | FcKey | RmKey | AdKey | GaKey>, string> = {
  skip: 'انتقل إلى المحتوى',
  house: 'الإمارات للمزادات',
  'nav.main': 'القائمة الرئيسية',
  'nav.sales': 'المزادات',
  'nav.watchlist': 'المتابعة',
  'nav.alerts': 'التنبيهات',
  'nav.pricing': 'الباقات',
  'lang.label': 'اللغة',
  'search.label': 'ابحث في هذا المزاد',
  'search.ph': 'ابحث بالماركة أو الطراز أو رقم اللوت',
  'search.open': 'بحث',
  'search.close': 'إغلاق البحث',
  'plan.pro': 'Pro',
  'plan.label': 'حسابك، الباقة: {plan}',
  soon: 'غير متوفر في هذا النموذج الأولي بعد.',
  'foot.tag': 'Car auction insights',
  'foot.legal': 'تقديرات استرشادية. خدمة مستقلة غير تابعة لشركات المزادات ولا لمواقع السيارات المستعملة.',
  'foot.proto':
    'نموذج أولي ببيانات حقيقية من الإمارات للمزادات ومرحبا للمزادات والوطنية للمزادات والقرية للمزادات وPLC Auction وCars24 وCarSwitch وok.com، جُمعت في {date}. لا تُحصَّل أي مدفوعات.',

  'sale.crumb': 'المزادات',
  'sale.name': 'مزاد سيارات إلكتروني',
  'sale.kicker': 'الإمارات للمزادات · عبر الإنترنت',
  'sale.meta': 'الإمارات للمزادات · مزاد إلكتروني · تُغلق اللوتات تباعاً',
  'sale.live': 'مباشر',
  'stat.cars': 'ما زالت معروضة',
  'stat.good': 'صفقات جيدة',
  'stat.fair': 'مقبولة',
  'stat.risky': 'مخاطرة',
  'stat.next': 'الإغلاق التالي',

  'list.count': '{n|one:سيارة واحدة|two:سيارتان|few:# سيارات|many:# سيارة|other:# سيارة}',
  'list.count1': 'سيارة واحدة',
  'list.of': '{n} من {total}',
  'list.empty': 'لا توجد سيارة تطابق هذه الفلاتر.',
  'list.clear': 'امسح الفلاتر',
  'list.bids': '{n|zero:لا مزايدات|one:مزايدة واحدة|two:مزايدتان|few:# مزايدات|many:# مزايدة|other:# مزايدة}',
  'list.lot': 'لوت {id}',
  'list.closed': 'مُغلق',

  'sort.label': 'الترتيب',
  'sort.title': 'ترتيب السيارات',
  'sort.deal': 'أفضل صفقة',
  'sort.end': 'الأقرب إغلاقاً',
  'sort.price': 'السعر',
  'sort.priceAsc': 'الأقل سعراً',
  'sort.priceDesc': 'الأعلى سعراً',

  'f.title': 'الفلاتر',
  'f.reset': 'إعادة ضبط',
  'f.show': 'اعرض {n|one:سيارة واحدة|two:سيارتين|few:# سيارات|many:# سيارة|other:# سيارة}',
  'f.show1': 'اعرض سيارة واحدة',
  'f.close': 'إغلاق',
  'f.score': 'الحكم',
  'f.make': 'الماركة',
  'f.allMakes': 'كل الماركات ({n})',
  'f.fewerMakes': 'ماركات أقل',
  'f.year': 'السنة',
  'f.from': 'من',
  'f.to': 'إلى',
  'f.any': 'الكل',
  'f.km': 'المسافة المقطوعة',
  'f.kmUpTo': 'حتى {km}',
  'f.budget': 'الميزانية (المزايدة الحالية)',
  'f.budgetUpTo': 'حتى {aed}',
  'f.specs': 'المواصفات',
  'f.remove': 'إزالة الفلتر: {label}',
  'tag.yearFrom': 'من {y}',
  'tag.yearTo': 'حتى {y}',
  'tag.yearRange': '{a}–{b}',
  'tag.km': 'حتى {km}',
  'tag.budget': 'مزايدة حتى {aed}',

  'specs.GCC': 'خليجي',
  'specs.US': 'أمريكي',
  'band.good': 'صفقة جيدة',
  'band.fair': 'مقبولة',
  'band.risky': 'مخاطرة',
  'bandShort.good': 'جيدة',
  'bandShort.fair': 'مقبولة',
  'bandShort.risky': 'مخاطرة',

  'watch.on': 'تابِع {name}',
  'watch.off': 'إلغاء متابعة {name}',
  'watch.added': 'تمت الإضافة إلى قائمة المتابعة.',
  'watch.removed': 'تمت الإزالة من قائمة المتابعة.',

  'car.back': 'العودة إلى المزاد',
  'car.lot': 'لوت {id}',
  'car.share': 'مشاركة',
  'car.copied': 'تم نسخ الرابط.',
  'car.copyFail': 'النسخ غير متاح هنا.',
  'car.watch': 'تابِع',
  'car.watching': 'قيد المتابعة',
  'car.currentBid': 'المزايدة الحالية',
  'car.endsIn': 'ينتهي خلال',
  'car.bidSteps': '{n|zero:لا مزايدات|one:مزايدة واحدة|two:مزايدتان|few:# مزايدات|many:# مزايدة|other:# مزايدة} · فارق المزايدة {aed}',
  'car.endsAt': 'يُغلق {day} الساعة {time} بتوقيت الإمارات',

  'g.label': 'الصور',

  'v.title': 'الحكم',
  'v.maxBid': 'أقصى مزايدة',
  'v.profit': 'الربح المتوقع',
  'v.confHint': '{n|one:سيارة مطابقة واحدة|two:سيارتان مطابقتان|few:# سيارات مطابقة|many:# سيارة مطابقة|other:# سيارة مطابقة}',
  'conf.high': 'عالية',
  'conf.medium': 'متوسطة',
  'conf.low': 'منخفضة',
  'adv.loss': 'حتى بسعر منخفض جداً، لا تترك التكاليف أي هامش. ننصح بتركها.',
  'act.alert': 'نبّهني قرب {aed}',
  'act.alertSet': 'تم تفعيل التنبيه: سنُعلمك عندما تقترب المزايدة من {aed}.',
  'act.alertEnd': 'أخبرني بالسعر النهائي',
  'act.alertEndSet': 'تم تفعيل التنبيه: سنُعلمك بالسعر النهائي لهذا اللوت.',

  'd.title': 'تفاصيل السيارة',
  'd.year': 'سنة الصنع',
  'd.km': 'المسافة المقطوعة',
  'd.specs': 'المواصفات',
  'd.gearbox': 'ناقل الحركة',
  'd.body': 'نوع الهيكل',
  'd.paint': 'اللون',
  'd.keys': 'عدد المفاتيح',
  'd.location': 'الموقع',
  'd.report': 'تقرير الفحص',
  'd.reportSrc': 'وفق صفحة اللوت على موقع الإمارات للمزادات.',
  'd.reportNone': 'لا يوجد تقرير فحص في صفحة اللوت.',

  'city.dubai': 'دبي',
  'city.sharjah': 'الشارقة',
  'city.abudhabi': 'أبوظبي',

  'b.title': 'كيف توصّلنا إلى هذه الأرقام',
  'b.resale': 'قيمة إعادة البيع',
  'b.resaleHow':
    'وسيط الأسعار المطلوبة لسيارات مطابقة معروضة على {sites} ({n|one:سيارة واحدة|two:سيارتان|few:# سيارات|many:# سيارة|other:# سيارة}): {name} من {y1} إلى {y2}، {kms}. يُعدَّل كل سعر حسب سنة هذه السيارة وعدادها. النطاق: من {low} إلى {high}.',
  'b.compsCap': 'سيارات مطابقة معروضة للبيع',
  'th.listing': 'الإعلان',
  'th.year': 'السنة',
  'th.km': 'المسافة',
  'th.price': 'السعر',
  'b.more': 'اعرض المزيد ({n})',
  'b.less': 'اعرض أقل',
  'b.costs': 'تكاليف يجب احتسابها',
  'fee.repairs': 'الإصلاحات',
  'fee.transfer': 'نقل الملكية',
  'fee.transferHint': 'تقديري: التسجيل والفحص واللوحات',
  'fee.transport': 'النقل',
  'fee.transportHint': 'تقديري: من ساحة {city} إلى دبي',
  'fee.transportLocal': 'تقديري: داخل دبي',
  'fee.total': 'إجمالي التكاليف',
  'b.math': 'طريقة الحساب',
  'm.resale': 'قيمة إعادة البيع',
  'm.costs': 'التكاليف',
  'm.profit': 'الربح المتوقع',
  'm.rule': 'أقصى مزايدة = أعلى سعر يُبقي هامش 10% بعد التكاليف: {aed}.',
  'b.deposit': 'تأمين المزايدة',
  'b.depositHow': 'تطلب الإمارات للمزادات {pct} من أعلى مزايدة تنوي تقديمها، بين {min} و{max}: هنا، للمزايدة حتى {aed}.',


  'w.title': 'نقاط للانتباه',
  'w.none': 'لم نجد ما يدعو للقلق.',
  'w.over.t': 'المزايدة تجاوزت أقصى مزايدة لك',
  'w.over.d': 'عند المزايدة الحالية، يقل الهامش بعد التكاليف عن 10%.',
  'w.us.t': 'وارد أمريكا',
  'w.us.d': 'مستوردة من الولايات المتحدة: سعر إعادة بيعها أقل في الإمارات، وسيطلب المشترون سجل تاريخها (حوادث، غرق).',
  'w.import.t': 'مستوردة',
  'w.import.d': 'مستوردة: عدد المشترين أقل، والعثور على بعض القطع يستغرق وقتاً أطول.',
  'w.km.t': 'مسافة مقطوعة مرتفعة',
  'w.km.d': '{km}: يتشدد المشترون في التفاوض فوق 150,000 كم.',
  'w.conf.t': 'ثقة منخفضة',
  'w.conf.d':
    'لا يتوفر للبيع سوى {c|one:سيارة مطابقة واحدة|two:سيارتين مطابقتين|few:# سيارات مطابقة|many:# سيارة مطابقة|other:# سيارة مطابقة}: تعامل مع هذه القيمة بحذر.',
  'w.conf.km': 'من 300,000 كم فأكثر يكون السعر أقل يقيناً: تعامل مع هذه القيمة بحذر.',
  'w.conf.other': 'المواصفات أو السوابق تجعل القيمة أقل يقيناً (انظر الحساب): تعامل معها بحذر.',
  'ok.title': 'لصالحها',
  'ok.gcc': 'مواصفات خليجية',
  'ok.service': 'سجل صيانة كامل',
  'ok.owner': 'مالك واحد',
  'ok.noDamage': 'لا أضرار مُبلَّغ عنها',
};
