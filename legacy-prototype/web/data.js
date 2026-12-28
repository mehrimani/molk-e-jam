(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MolkData = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLOR_GROUPS = {
    brown: { name: 'مرزهای هامون', color: '#7a4b2a', textColor: '#fff', size: 2 },
    lightblue: { name: 'خاستگاه پهلوانان', color: '#5fa8d3', textColor: '#0c1b2a', size: 3 },
    magenta: { name: 'دژهای اساطیری', color: '#9c356c', textColor: '#fff', size: 3 },
    orange: { name: 'سرزمین‌های آزمون', color: '#d97724', textColor: '#fff', size: 3 },
    red: { name: 'پایتخت‌های کیانی', color: '#b52d2d', textColor: '#fff', size: 3 },
    yellow: { name: 'آسمان و حیات', color: '#d4a017', textColor: '#1b1404', size: 3 },
    green: { name: 'مقدسات ایران‌زمین', color: '#24734d', textColor: '#fff', size: 3 },
    darkblue: { name: 'اوجِ فرّه', color: '#1b3b6f', textColor: '#fff', size: 2 },
    railroad: { name: 'راه‌های شاهی', color: '#3b4252', textColor: '#f3d27a', size: 4 },
    utility: { name: 'منابع ایزدی', color: '#1e9e9a', textColor: '#fff', size: 2 }
  };

  const TILES = [
    {
      id: 0,
      type: 'go',
      name: 'درگاهِ نوروز',
      subtitle: 'آغاز بهار',
      lore: 'با دمیدن سپیدهٔ نوروز و برپایی تخت جمشید، پهلوانان از خزانهٔ کیانی ۲۰۰ زر توشهٔ راه می‌گیرند.'
    },
    {
      id: 1,
      type: 'property',
      group: 'brown',
      name: 'بیشهٔ نَیزارِ هامون',
      price: 60,
      buildCost: 50,
      rents: [2, 10, 30, 90, 160, 250],
      mortgage: 30,
      lore: 'نیزارهای پهناور سیستان در کنار دریاچهٔ هامون؛ نخستین منزل مرزی زابلستان.'
    },
    {
      id: 2,
      type: 'chest',
      name: 'گنج‌نامه و داد',
      lore: 'احکام دادگری، گنج‌های نیاکان و جشن‌های ایران باستان.'
    },
    {
      id: 3,
      type: 'property',
      group: 'brown',
      name: 'دشتِ سَمنگان',
      price: 60,
      buildCost: 50,
      rents: [4, 20, 60, 180, 320, 450],
      mortgage: 30,
      lore: 'سرزمینِ پیوند رستم و تهمینه؛ دشتی سرسبز بر سر راه شکارگاه توران.'
    },
    {
      id: 4,
      type: 'tax',
      name: 'خَراجِ دیوان',
      amount: 200,
      lore: 'باج و خراج سالانهٔ دیوان سالار برای نگهداری سپاه مرزداران.'
    },
    {
      id: 5,
      type: 'railroad',
      group: 'railroad',
      name: 'چاپارخانهٔ بلخ',
      price: 200,
      mortgage: 100,
      lore: 'تندروترین ایستگاه چاپاری شرق ایران که خبرهای رزم و بزم را به پایتخت می‌رساند.'
    },
    {
      id: 6,
      type: 'property',
      group: 'lightblue',
      name: 'زابلستان',
      price: 100,
      buildCost: 50,
      rents: [6, 30, 90, 270, 400, 550],
      mortgage: 50,
      lore: 'مهد دلیران و خاندان سام و زال و رستم؛ دژ تسخیرناپذیرِ پهلوانی.'
    },
    {
      id: 7,
      type: 'chance',
      name: 'پیکِ سروش',
      lore: 'پیام‌آور غیبی و چرخش ناگهانی گردون سپهر.'
    },
    {
      id: 8,
      type: 'property',
      group: 'lightblue',
      name: 'کابلستان',
      price: 100,
      buildCost: 50,
      rents: [6, 30, 90, 270, 400, 550],
      mortgage: 50,
      lore: 'دیار رودابه و باغ‌های پرشکوفه بر دامنهٔ هندوکش.'
    },
    {
      id: 9,
      type: 'property',
      group: 'lightblue',
      name: 'شهرِ کهن مَرو',
      price: 120,
      buildCost: 50,
      rents: [8, 40, 100, 300, 450, 600],
      mortgage: 60,
      lore: 'نگین خراسان و شاهراه کاروان‌های ابریشم در روزگار کیانیان.'
    },
    {
      id: 10,
      type: 'jail',
      name: 'چاهِ بیژن',
      lore: 'چاه تاریکی که افراسیاب بیژن را در آن افکند تا رستم سنگِ اکوان را از سر آن برگیرد.'
    },
    {
      id: 11,
      type: 'property',
      group: 'magenta',
      name: 'دژِ سِپند',
      price: 140,
      buildCost: 100,
      rents: [10, 50, 150, 450, 625, 750],
      mortgage: 70,
      lore: 'کوهستانِ استواری که رستم در جامهٔ نمک‌فروشان بر آن چیره شد.'
    },
    {
      id: 12,
      type: 'utility',
      group: 'utility',
      name: 'کاریزِ آناهیتا',
      price: 150,
      mortgage: 75,
      lore: 'سرچشمهٔ آب‌های پاک و ایزدبانوی فراوانی و برکت.'
    },
    {
      id: 13,
      type: 'property',
      group: 'magenta',
      name: 'دژِ بهمن',
      price: 140,
      buildCost: 100,
      rents: [10, 50, 150, 450, 625, 750],
      mortgage: 70,
      lore: 'دژِ آتشینِ جادوان که به نام کیخسرو و فرّه ایزدی گشوده شد.'
    },
    {
      id: 14,
      type: 'property',
      group: 'magenta',
      name: 'گَنگ‌دژ',
      price: 160,
      buildCost: 100,
      rents: [12, 60, 180, 500, 700, 900],
      mortgage: 80,
      lore: 'شهر آرمانی سیاوش؛ پر از باغ و چشمه و دور از گزند اهریمن.'
    },
    {
      id: 15,
      type: 'railroad',
      group: 'railroad',
      name: 'کاروانسرای تیسفون',
      price: 200,
      mortgage: 100,
      lore: 'منزلگاه شاهانهٔ بازرگانان در کنار رود دجله.'
    },
    {
      id: 16,
      type: 'property',
      group: 'orange',
      name: 'بیشهٔ مازندران',
      price: 180,
      buildCost: 100,
      rents: [14, 70, 200, 550, 750, 950],
      mortgage: 90,
      isMazandaran: true,
      lore: 'میدان هفت‌خوانِ رستم! ورود به این بیشهٔ پررمزوراز، یک پله شما را در هفت‌خوان پیش می‌برد.'
    },
    {
      id: 17,
      type: 'chest',
      name: 'گنج‌نامه و داد',
      lore: 'احکام دادگری، گنج‌های نیاکان و جشن‌های ایران باستان.'
    },
    {
      id: 18,
      type: 'property',
      group: 'orange',
      name: 'هاماوران',
      price: 180,
      buildCost: 100,
      rents: [14, 70, 200, 550, 750, 950],
      mortgage: 90,
      lore: 'سرزمین سودابه و نبرد سرنوشت‌ساز کاووس و سپاهیان تهمتن.'
    },
    {
      id: 19,
      type: 'property',
      group: 'orange',
      name: 'دیارِ توران',
      price: 200,
      buildCost: 100,
      rents: [16, 80, 220, 600, 800, 1000],
      mortgage: 100,
      lore: 'قلمرو افراسیاب و پیران ویسه در آن سوی رود جیحون.'
    },
    {
      id: 20,
      type: 'free',
      name: 'خوانِ رستم',
      lore: 'بزم و آرامش پهلوانی؛ در اینجا هیچ خراجی گرفته نمی‌شود و سپاه می‌آساید.'
    },
    {
      id: 21,
      type: 'property',
      group: 'red',
      name: 'بلخِ بامی',
      price: 220,
      buildCost: 150,
      rents: [18, 90, 250, 700, 875, 1050],
      mortgage: 110,
      lore: 'ام‌البلاد و تختگاه گشتاسپ و لُهراسپ؛ کانون خرد و آیین مزدایی.'
    },
    {
      id: 22,
      type: 'chance',
      name: 'پیکِ سروش',
      lore: 'پیام‌آور غیبی و چرخش ناگهانی گردون سپهر.'
    },
    {
      id: 23,
      type: 'property',
      group: 'red',
      name: 'سیاوش‌گِرد',
      price: 220,
      buildCost: 150,
      rents: [18, 90, 250, 700, 875, 1050],
      mortgage: 110,
      lore: 'شهر بهشتی که سیاوش با دستان پاک خود پی افکند.'
    },
    {
      id: 24,
      type: 'property',
      group: 'red',
      name: 'استخرِ پارس',
      price: 240,
      buildCost: 150,
      rents: [20, 100, 300, 750, 925, 1100],
      mortgage: 120,
      lore: 'پایتخت پرشکوه کیانی و خزانهٔ سنگ‌نبشته‌های کهن.'
    },
    {
      id: 25,
      type: 'railroad',
      group: 'railroad',
      name: 'بندرگاه سیراف',
      price: 200,
      mortgage: 100,
      lore: 'بندر طلایی خلیج فارس که کشتی‌های گوهر و ادویه در آن لنگر می‌اندازند.'
    },
    {
      id: 26,
      type: 'property',
      group: 'yellow',
      name: 'چشمهٔ آب حیات',
      price: 260,
      buildCost: 150,
      rents: [22, 110, 330, 800, 975, 1150],
      mortgage: 130,
      lore: 'چشمهٔ جاودانگی در دل ظلمات که تنها دل‌های پاک راه آن را می‌یابند.'
    },
    {
      id: 27,
      type: 'property',
      group: 'yellow',
      name: 'آشیانهٔ سیمرغ',
      price: 260,
      buildCost: 150,
      rents: [22, 110, 330, 800, 975, 1150],
      mortgage: 130,
      lore: 'فراز کوه قاف؛ پناهگاه زال و سرچشمهٔ پرِ جادویی رهایی.'
    },
    {
      id: 28,
      type: 'utility',
      group: 'utility',
      name: 'آذرگاهِ مِهر',
      price: 150,
      mortgage: 75,
      lore: 'آتشِ جاویدانِ ایزد مهر، نگهبانِ راستی و پیمان.'
    },
    {
      id: 29,
      type: 'property',
      group: 'yellow',
      name: 'باغِ تَمیشه',
      price: 280,
      buildCost: 150,
      rents: [24, 120, 360, 850, 1025, 1200],
      mortgage: 140,
      lore: 'کاخ تابستانی فریدون فرخ در کرانهٔ سرسبز مازندران.'
    },
    {
      id: 30,
      type: 'go_jail',
      name: 'کمینگاهِ شَغاد',
      lore: 'چاه پرنیرنگِ شغاد! بدون دریافت توشهٔ نوروزی به چاه بیژن می‌افتید.'
    },
    {
      id: 31,
      type: 'property',
      group: 'green',
      name: 'شهرِ توس',
      price: 300,
      buildCost: 200,
      rents: [26, 130, 390, 900, 1100, 1275],
      mortgage: 150,
      lore: 'خاستگاه فردوسیِ پاک‌زاد؛ جایی که سخن به کاخِ بلند بی‌گزند بدل شد.'
    },
    {
      id: 32,
      type: 'property',
      group: 'green',
      name: 'کوهِ البرز',
      price: 300,
      buildCost: 200,
      rents: [26, 130, 390, 900, 1100, 1275],
      mortgage: 150,
      lore: 'مأمن کیقباد و تختگاه سیمرغ؛ مرز آسمان و زمین.'
    },
    {
      id: 33,
      type: 'chest',
      name: 'گنج‌نامه و داد',
      lore: 'احکام دادگری، گنج‌های نیاکان و جشن‌های ایران باستان.'
    },
    {
      id: 34,
      type: 'property',
      group: 'green',
      name: 'آتشکدهٔ آذرگُشَسب',
      price: 320,
      buildCost: 200,
      rents: [28, 150, 450, 1000, 1200, 1400],
      mortgage: 160,
      lore: 'آتشکدهٔ شاهان و جنگاوران که کیخسرو پیش از نبرد بزرگ در آن نیایش کرد.'
    },
    {
      id: 35,
      type: 'railroad',
      group: 'railroad',
      name: 'گذرگاهِ جیحون',
      price: 200,
      mortgage: 100,
      lore: 'پل و معبر بزرگ بین ایران و توران؛ نقطهٔ تلاقی سپاهیان.'
    },
    {
      id: 36,
      type: 'chance',
      name: 'پیکِ سروش',
      lore: 'پیام‌آور غیبی و چرخش ناگهانی گردون سپهر.'
    },
    {
      id: 37,
      type: 'property',
      group: 'darkblue',
      name: 'کوهِ دماوند',
      price: 350,
      buildCost: 200,
      rents: [35, 175, 500, 1100, 1300, 1500],
      mortgage: 175,
      lore: 'بندگاهِ ضحاکِ ماردوش به دست فریدون؛ نماد پایداری و پیروزی نور.'
    },
    {
      id: 38,
      type: 'tax',
      name: 'نذرِ جشنِ سَده',
      amount: 100,
      lore: 'هزینهٔ برافروختن آتش سده در سراسر شهرها و دهکده‌ها.'
    },
    {
      id: 39,
      type: 'property',
      group: 'darkblue',
      name: 'تختِ جمشید',
      price: 400,
      buildCost: 200,
      rents: [50, 200, 600, 1400, 1700, 2000],
      mortgage: 200,
      lore: 'ایران‌ویج و اوج شکوه شاهنشاهی جمشید؛ گرامی‌ترین نگین سراسر صفحه.'
    }
  ];

  const TOKENS = [
    {
      id: 'gorz',
      name: 'گُرزِ گاوسار',
      symbol: '🔨',
      color: '#c97a2b',
      myth: 'سلاح مقدس فریدون و رستم در نبرد با ضحاک و دیوان',
      powerName: 'ضربهٔ پهلوانی',
      powerDesc: 'یک‌بار در هر دور، هنگام پرداخت اجاره روی زمین بدون دژ شاهی، تنها نصف اجاره را بپردازید.',
      triggerType: 'rent_discount'
    },
    {
      id: 'simurgh',
      name: 'پَرِ سیمرغ',
      symbol: '🪶',
      color: '#d4a843',
      myth: 'هدیهٔ سیمرغ به زال و رستم برای رهایی از مهلکه',
      powerName: 'بالِ رهایی',
      powerDesc: 'یک‌بار در هر دور، بی‌هزینه از چاه بیژن آزاد شوید یا کارت «پیک سروش» را تعویض کنید.',
      triggerType: 'jail_or_swap'
    },
    {
      id: 'derafsh',
      name: 'درفشِ کاویانی',
      symbol: '🚩',
      color: '#b52d2d',
      myth: 'نماد همبستگی و قیام کاوه علیه ستم',
      powerName: 'فراخوانِ ملت',
      powerDesc: 'یک‌بار در هر دور، هنگام خرید زمین از بانک ۲۰ زر تخفیف بگیرید.',
      triggerType: 'buy_discount'
    },
    {
      id: 'jam',
      name: 'جامِ جَم',
      symbol: '🏆',
      color: '#1e9e9a',
      myth: 'آینهٔ جهان‌نمای کیخسرو برای دیدن سرنوشت',
      powerName: 'پیش‌بینی سپهر',
      powerDesc: 'یک‌بار در هر دور، پیش از پرتاب تاس ۳ کارت بالای پیک سروش یا گنج‌نامه را ببینید و بچینید.',
      triggerType: 'peek_deck'
    },
    {
      id: 'rakhsh',
      name: 'تندیسِ رَخش',
      symbol: '🐎',
      color: '#b85c38',
      myth: 'اسب وفادار و تیزتک رستم در هفت‌خوان',
      powerName: 'تاختِ بی‌امان',
      powerDesc: 'یک‌بار در هر دور، پس از پرتاب تاس عدد حرکت خود را ۱ خانه جلو یا عقب ببرید.',
      triggerType: 'adjust_move'
    },
    {
      id: 'arash',
      name: 'کمانِ آرش',
      symbol: '🏹',
      color: '#5fa8d3',
      myth: 'مرزآفرینی با پرتاب تیر از البرز تا جیحون',
      powerName: 'تیرِ مرزبان',
      powerDesc: 'یک‌بار در هر دور، وقتی روی یکی از ۴ راه شاهی هستید مستقیماً به هر راه شاهی دیگری پرواز کنید.',
      triggerType: 'fly_railroad'
    },
    {
      id: 'kaveh',
      name: 'پُتکِ کاوه',
      symbol: '⚒️',
      color: '#6b7280',
      myth: 'ابزار کار و دادخواهی کاوه آهنگر',
      powerName: 'معمارِ کاربلد',
      powerDesc: 'یک‌بار در هر دور، هنگام ساخت کاروانسرا یا دژ شاهی ۲۵ زر تخفیف بگیرید.',
      triggerType: 'build_discount'
    },
    {
      id: 'taj',
      name: 'تاجِ کیانی',
      symbol: '👑',
      color: '#7c3aed',
      myth: 'نماد پادشاهی و فرّه ایزدی ایران باستان',
      powerName: 'خراجِ بهاری',
      powerDesc: 'همیشگی: هنگام عبور از درگاه نوروز، به جای ۲۰۰ زر، ۲۴۰ زر دریافت می‌کنید.',
      triggerType: 'passive_go'
    }
  ];

  const CHANCE_CARDS = [
    { id: 'c1', title: 'سوارِ چاپار به تخت جمشید', text: 'مستقیماً به خانهٔ «تخت جمشید» بروید.', action: 'move_to', target: 39, collectGo: true },
    { id: 'c2', title: 'فراخوانِ نوروز', text: 'مستقیماً به «درگاه نوروز» بازگردید و ۲۰۰ زر برکت بهاری بگیرید.', action: 'move_to', target: 0, collectGo: true },
    { id: 'c3', title: 'لشکرکشی به توران', text: 'به خانهٔ «دیارِ توران» بروید. اگر از درگاه نوروز عبور کردید، ۲۰۰ زر بگیرید.', action: 'move_to', target: 19, collectGo: true },
    { id: 'c4', title: 'زیارت دژ سپند', text: 'به خانهٔ «دژِ سپند» بروید. اگر از درگاه نوروز عبور کردید، ۲۰۰ زر بگیرید.', action: 'move_to', target: 11, collectGo: true },
    { id: 'c5', title: 'نزدیک‌ترین راه شاهی', text: 'به نزدیک‌ترین راه شاهی پیش رو بروید. اگر مالکی دارد دو برابر اجاره بپردازید؛ اگر آزاد است می‌توانید بخرید.', action: 'nearest_railroad', rentMult: 2 },
    { id: 'c6', title: 'پیکِ تیزتک راه شاهی', text: 'به نزدیک‌ترین راه شاهی پیش رو بروید. اگر مالکی دارد دو برابر اجاره بپردازید؛ اگر آزاد است می‌توانید بخرید.', action: 'nearest_railroad', rentMult: 2 },
    { id: 'c7', title: 'چشمه و آتش (منبع ایزدی)', text: 'به نزدیک‌ترین منبع ایزدی پیش رو بروید. اگر آزاد است بخرید؛ اگر مالکی دارد تاس بیندازید و ۱۰ برابر آن را بپردازید.', action: 'nearest_utility', diceMult: 10 },
    { id: 'c8', title: 'بخششِ شاهنشاه', text: 'سود کاروان‌های ابریشم رسید؛ ۵۰ زر از خزانه بگیرید.', action: 'gain', amount: 50 },
    { id: 'c9', title: 'پَرِ سیمرغ (آزادی از چاه)', text: 'این کارت را نگه دارید. هر زمان در «چاه بیژن» اسیر شدید، فوراً آزاد می‌شوید.', action: 'keep_jail_free' },
    { id: 'c10', title: 'طوفانِ شن در کویر لوت', text: '۳ خانه به عقب برگردید و اثر خانهٔ مقصد را اجرا کنید.', action: 'move_back', steps: 3 },
    { id: 'c11', title: 'توطئهٔ گَرسیوز!', text: 'مستقیماً به «چاه بیژن» بروید. از درگاه نوروز عبور نمی‌کنید و ۲۰۰ زر نمی‌گیرید.', action: 'go_to_jail' },
    { id: 'c12', title: 'مالیاتِ مرمّتِ برج و بارو', text: 'سیل به راه‌ها آسیب زده؛ برای هر کاروانسرا ۲۵ زر و برای هر دژ شاهی ۱۰۰ زر بپردازید.', action: 'repairs', perHouse: 25, perHotel: 100 },
    { id: 'c13', title: 'آتش‌سوزی در بازار', text: 'جریمهٔ بی‌احتیاطی؛ ۱۵ زر به خزانه بپردازید.', action: 'pay', amount: 15 },
    { id: 'c14', title: 'سفری به چاپارخانهٔ بلخ', text: 'به «چاپارخانهٔ بلخ» بروید. اگر از درگاه نوروز عبور کردید، ۲۰۰ زر بگیرید.', action: 'move_to', target: 5, collectGo: true },
    { id: 'c15', title: 'انتخاب به عنوان جهان‌پهلوان', text: 'به پاس رشادت‌ها سپه‌سالار شدید؛ به هر بازیکن دیگر ۵۰ زر عیدی بدهید!', action: 'pay_each_player', amount: 50 },
    { id: 'c16', title: 'بازگشتِ غنیمتِ کاروان', text: 'سرمایه‌گذاری شما در بندر سیراف به ثمر نشست؛ ۱۵۰ زر از خزانه دریافت کنید.', action: 'gain', amount: 150 }
  ];

  const CHEST_CARDS = [
    { id: 'g1', title: 'نویدِ بهار', text: 'به «درگاه نوروز» بروید و ۲۰۰ زر دریافت کنید.', action: 'move_to', target: 0, collectGo: true },
    { id: 'g2', title: 'اشتباهِ حسابدارِ دیوان', text: 'مستوفی در جمع مالیات‌ها اشتباه کرده است؛ ۲۰۰ زر از خزانه پس بگیرید!', action: 'gain', amount: 200 },
    { id: 'g3', title: 'هزینهٔ درمانِ زخمِ نبرد', text: 'نوشدارو گران است؛ ۵۰ زر بابت مداوا به خزانه بپردازید.', action: 'pay', amount: 50 },
    { id: 'g4', title: 'فروشِ عتیقه‌جاتِ بلخ', text: 'از فروش شمشیرهای قدیمی ۵۰ زر به دست آوردید.', action: 'gain', amount: 50 },
    { id: 'g5', title: 'شفاعتِ زال (آزادی از چاه)', text: 'این کارت را نگه دارید. برای رهایی فوری از «چاه بیژن» استفاده کنید.', action: 'keep_jail_free' },
    { id: 'g6', title: 'خشمِ کیخسرو!', text: 'مستقیماً به «چاه بیژن» بروید و ۲۰۰ زر نگیرید.', action: 'go_to_jail' },
    { id: 'g7', title: 'ضیافتِ جشنِ مهرگان', text: 'از هر بازیکن دیگر ۵۰ زر بابت تدارک جشن و میهمانی بگیرید!', action: 'collect_from_players', amount: 50 },
    { id: 'g8', title: 'ارثیهٔ خاندانِ سام', text: 'میراث کهن نیاکان به شما رسید؛ ۱۰۰ زر دریافت کنید.', action: 'gain', amount: 100 },
    { id: 'g9', title: 'بازپرداختِ مالیاتِ نوروزی', text: 'مبلغ ۲۰ زر از خزانه پس بگیرید.', action: 'gain', amount: 20 },
    { id: 'g10', title: 'زادروزِ ولیعهد', text: 'جشن ملی برپاست؛ از هر بازیکن ۱۰ زر هدیه بگیرید.', action: 'collect_from_players', amount: 10 },
    { id: 'g11', title: 'تکمیلِ کاروانسرای جاده ابریشم', text: '۱۰۰ زر حقّ‌الزحمه از خزانه بگیرید.', action: 'gain', amount: 100 },
    { id: 'g12', title: 'نذرِ آتشکده', text: '۱۰۰ زر برای نگهداری آتش جاویدان به خزانه بپردازید.', action: 'pay', amount: 100 },
    { id: 'g13', title: 'پشتیبانیِ مکتب‌خانهٔ توس', text: 'برای آموزش شاهنامه‌خوانی ۵۰ زر به خزانه بپردازید.', action: 'pay', amount: 50 },
    { id: 'g14', title: 'حقّ‌المشاورهٔ وزیرِ اعظم', text: 'به عنوان مشاورِ خردمند، ۲۵ زر دریافت کنید.', action: 'gain', amount: 25 },
    { id: 'g15', title: 'ترمیمِ دژهای مرزی', text: 'به ازای هر کاروانسرا ۴۰ زر و به ازای هر دژ شاهی ۱۱۵ زر به خزانه بپردازید.', action: 'repairs', perHouse: 40, perHotel: 115 },
    { id: 'g16', title: 'جایزهٔ چوگان و تیراندازی', text: 'جایزهٔ اول مسابقات پهلوانی؛ ۱۰ زر از خزانه بگیرید.', action: 'gain', amount: 10 }
  ];

  const HAFT_KHAN_NAMES = [
    'آغاز سفر',
    'خوان اول: نبرد رخش و شیر',
    'خوان دوم: گذر از بیابان بی‌آب',
    'خوان سوم: کشتن اژدها',
    'خوان چهارم: زن جادو (+۱۰۰ زر و مصونیت مالیات)',
    'خوان پنجم: گرفتن اولاد مرزبان',
    'خوان ششم: نبرد با ارژنگ دیو',
    'خوان هفتم: دیو سپید (+۱ نشان فَرّه و کاروانسرای رایگان)'
  ];

  return {
    COLOR_GROUPS,
    TILES,
    TOKENS,
    CHANCE_CARDS,
    CHEST_CARDS,
    HAFT_KHAN_NAMES
  };
});
