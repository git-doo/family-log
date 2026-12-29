// worker.js — 조각 11 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: __KLC, _klc, lunarToSolar, icsEsc, icsDate, icsDt, icsFold, addDayStr, buildIcs, icsToken, icsPublic, extraApi, statsPayload, statsDaily, statsIngest, statsSummary, remindReady, remindCol, kstDay, kstAt, occursOn, remindAt, remindTick, smsFormatsW, SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks



// ───────── 휴대폰 달력 연동 (ICS 구독 주소, 보기 전용) ─────────
// 주소에 들어간 비밀값(_ics_token)을 아는 사람만 볼 수 있어요. 관리자가 언제든 새 주소로 바꿀 수 있어요(예전 주소는 끊겨요).
// 음력 일정은 달력 앱이 음력을 모르니, 올해 앞뒤 몇 해를 양력 날짜로 바꿔서 넣어요.
// --- korean-lunar-calendar 0.4.0 (MIT License, Copyright (c) 2022 Jinil Lee) ---
var __KLC = (() => {
  var l = Object.defineProperty;
  var f = Object.getOwnPropertyDescriptor;
  var _ = Object.getOwnPropertyNames;
  var N = Object.prototype.hasOwnProperty;
  var h = (t, x) => {
      for (var c in x) l(t, c, { get: x[c], enumerable: !0 });
    },
    D = (t, x, c, e) => {
      if ((x && typeof x == "object") || typeof x == "function")
        for (let a of _(x))
          !N.call(t, a) && a !== c && l(t, a, { get: () => x[a], enumerable: !(e = f(x, a)) || e.enumerable });
      return t;
    };
  var m = (t) => D(l({}, "__esModule", { value: !0 }), t);
  var L = {};
  h(L, { default: () => A });
  var d = {
    KOREAN_LUNAR_MIN_VALUE: 10000101,
    KOREAN_LUNAR_MAX_VALUE: 20501118,
    KOREAN_SOLAR_MIN_VALUE: 10000213,
    KOREAN_SOLAR_MAX_VALUE: 20501231,
    KOREAN_LUNAR_BASE_YEAR: 1e3,
    SOLAR_LUNAR_DAY_DIFF: 43,
    LUNAR_SMALL_MONTH_DAY: 29,
    LUNAR_BIG_MONTH_DAY: 30,
    SOLAR_SMALL_YEAR_DAY: 365,
    SOLAR_BIG_YEAR_DAY: 366,
    SOLAR_DAYS: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31, 29],
    KOREAN_CHEONGAN: [44049, 51012, 48337, 51221, 47924, 44592, 44221, 49888, 51076, 44228].map((t) =>
      String.fromCharCode(t),
    ),
    KOREAN_GANJI: [51088, 52629, 51064, 47896, 51652, 49324, 50724, 48120, 49888, 50976, 49696, 54644].map((t) =>
      String.fromCharCode(t),
    ),
    KOREAN_GAPJA_UNIT: [45380, 50900, 51068].map((t) => String.fromCharCode(t)),
    CHINESE_CHEONGAN: [30002, 20057, 19993, 19969, 25098, 24049, 24218, 36763, 22764, 30328].map((t) =>
      String.fromCharCode(t),
    ),
    CHINESE_GANJI: [23376, 19985, 23493, 21359, 36784, 24051, 21320, 26410, 30003, 37193, 25100, 20133].map((t) =>
      String.fromCharCode(t),
    ),
    CHINESE_GAPJA_UNIT: [24180, 26376, 26085].map((t) => String.fromCharCode(t)),
    INTERCALATION_STR: [50980, 38287].map((t) => String.fromCharCode(t)),
    KOREAN_LUNAR_DATA: [
      2194016855, 2197734699, 2193886506, 2194017621, 3271595437, 2193884522, 2194016621, 2197837021, 3267626157,
      2193885773, 2197827149, 2193885990, 3271600982, 2194016981, 2193883994, 2197842298, 3267758427, 2193884315,
      2197834395, 2193885771, 3271674533, 2193884842, 2194016981, 2197852893, 3267625653, 2194016599, 2197705902,
      2194017431, 3267626571, 2197759306, 2194017705, 2197857974, 3267757677, 2193883758, 2197907758, 2193885486,
      3267628182, 2197835157, 2193886538, 2197867881, 3267627864, 2194148715, 2197918315, 2193883741, 3267627307,
      2197838507, 2193885845, 2193886026, 3271696043, 2193883861, 2197927258, 2194015419, 3267625563, 2197845303,
      2193884459, 2193884821, 3271571285, 2193884842, 2198063797, 2193883765, 3267626166, 2197850718, 2193885782,
      2193886502, 3271581350, 2194017621, 2193884586, 2197822826, 3267758445, 2197861551, 2193884317, 2193885773,
      3271589165, 2193885862, 2194017109, 2197833173, 3267625818, 2194016605, 2197885299, 2193884251, 3271596623,
      2193884747, 2193885861, 2197842793, 3267757749, 2193883866, 2197826230, 2194016567, 3271476375, 2194017431,
      2193884747, 2197718698, 3267759525, 2193884596, 2198030957, 2193883822, 3267628641, 2197826862, 2193886358,
      2197855565, 2193886538, 2194017637, 2197906837, 2194015581, 3267625581, 2197826141, 2193885483, 2197858967,
      3267627669, 2193886026, 2197850970, 2194016981, 3267757403, 2197832375, 2193884247, 2193884459, 3271564587,
      2193884821, 2197853997, 2193884586, 3267758773, 2197837037, 2193884342, 2194016855, 3271504974, 2193886502,
      2197929618, 2194017621, 3267626410, 2197850554, 2194016621, 2193884334, 3271576221, 2193885773, 2193886501,
      2197827365, 3267627860, 2198056297, 2193883866, 2194016605, 3271648411, 2193884315, 2193885771, 2197834571,
      3267626661, 2197863251, 2193884852, 2194016950, 3271657814, 2194016663, 2193884311, 2197833367, 3267626315,
      2197735077, 2194017701, 2193884588, 3271797429, 2193883758, 2193885486, 2197843118, 3267628182, 2193886538,
      2197827402, 2194017621, 3271603563, 2194015579, 2193883741, 2197846333, 3267627303, 2193885845, 2197904661,
      2193886026, 3267758933, 2197885653, 2194015451, 2197721694, 3267758679, 2193884459, 2197842603, 2193884821,
      3267626666, 2197830570, 2194016949, 2197861559, 3267626158, 2194016855, 2197714222, 2193886502, 3267759763,
      2197837525, 2193884586, 2194016693, 3271566701, 2193884334, 2197924429, 2193885773, 3267628326, 2197843301,
      2193886034, 2194017642, 3271567066, 2194016605, 2197931165, 2193884315, 3267627595, 2197850795, 2193884837,
      2193886036, 3271576500, 2194016950, 2194016603, 2197824823, 3267626135, 2197853775, 2193884491, 2193884837,
      3271653061, 2193884588, 2194016950, 2197895278, 3267627310, 2197867671, 2193886358, 2193886538, 3271593386,
      2194017109, 2193884522, 2197969627, 3267625565, 2193885486, 2197826859, 2193885845, 3271597389, 2193885994,
      2194017109, 2197845365, 3267626202, 2194016859, 2197833047, 2193884459, 3271674515, 2193884819, 2193884842,
      2197850842, 3267758821, 2193884342, 2197834414, 2194016855, 3267626279, 2197759270, 2194017875, 2197857995,
      3267626410, 2194015661, 2197906605, 2193884334, 3267627598, 2197835085, 2193886502, 2197863763, 3267627858,
      2194017130, 2197919082, 2194015575, 3267626141, 2197903899, 2193885771, 2193885861, 3271564965, 2193886034,
      2197863258, 2194016950, 3267758427, 2197841079, 2193884311, 2193884747, 3271571275, 2193884837, 2197862067,
      2193884588, 3267758774, 2197914285, 2193884318, 2193885773, 3271581003, 2193885989, 2193886034, 2197892690,
      3267758938, 2197858654, 2194016603, 2193884315, 3271584343, 2193885771, 2193885861, 2197834661, 3267626708,
      2197867222, 2194016950, 2194016567, 2197849247, 2193884311, 2193884747, 2197706442, 3267759525, 2193884586,
      2197822828, 2194016878, 3271604527, 2193885486, 2193886358, 2197847381, 3267628362, 2194017621, 2197894485,
      2193884522, 3267758701, 2197822045, 2193885483, 2197850715, 3267627669, 2193885994, 2197904170, 2194016981,
      3267626202, 2197822650, 2194016855, 2197853487, 3267626279, 2193884819, 2197845683, 2193884842, 3267758773,
      2197828981, 2193884342, 2197867111, 3267627566, 2193886486, 2197851798, 2193886538, 3267759530, 2197837290,
      2194015597, 2193884334, 3271632989, 2193885741, 2197859607, 2193885861, 3267627858, 2197847412, 2194016986,
      2194015581, 3271570747, 2193884251, 2193885739, 2197887531, 3267627685, 2197855061, 2193884850, 2194016982,
      3271644470, 2194016567, 2193884247, 2197830231, 3267626283, 2197727910, 2194017685, 2193884586, 3271654060,
      2194016878, 2193884462, 2197830830, 3267627606, 2197863723, 2193886506, 2194017621, 3271595437, 2193884522,
      2194016877, 2197837149, 3267626283, 2193885837, 2197827157, 2193885994, 3271600982, 2194016981, 2193884378,
      2197842554, 3267758679, 2193884443, 2197899799, 2193884755, 3271673513, 2193884586, 2194016949, 2197852861,
      3267625654, 2194016823, 2197706030, 2193886486, 2194017867, 2197698386, 2194017706, 2197927348, 3267757421,
      2193883822, 2197846589, 2193885741, 3267628309, 2197835157, 2193886034, 2197867369, 3267758810, 2194015581,
      2197918299, 2193884251, 3267627563, 2197838507, 2193885845, 2193886034, 3271564970, 2194016950, 2197865819,
      2194015415, 3267626071, 2197845303, 2193884459, 2193884821, 3271640725, 2193884586, 2197867189, 2194016878,
      3267626158, 2197850718, 2193885782, 2193886506, 3271585450, 2194017621, 2193884522, 2197891418, 3267758429,
      2197861551, 2193884315, 2193885773, 3271589165, 2193885994, 2194017109, 2197833173, 3267625690, 2194016603,
      2197885271, 2193884315, 3271596623, 2193884747, 2193884841, 2197842666, 3267757749, 2193883830, 2197826222,
      2194016567, 3271537814, 2193886358, 2194017867, 2197714610, 3267759530, 2194015661, 2197828461, 2193883758,
      3267627310, 2197826861, 2193886357, 2197855565, 3267627850, 2194017129, 2197906778, 2194015579, 3267625565,
      2197826139, 2193885483, 2197858967, 3267626645, 2193885002, 2197850970, 2194016950, 3267757371, 2197832375,
      2193883735, 2193884459, 3271564587, 2193884821, 2197853869, 2193884586, 3267758773, 2197837037, 2193884334,
      2194016855, 3271504974, 2193886506, 2197929364, 2194017109, 2193884522, 2197846394, 2194016605, 2193884334,
      3271576219, 2193885773, 2193886501, 2197887658, 3267758933, 2197853549, 2193883866, 2194016603, 3271578807,
      2193884311, 2193885771, 2197834571, 3267626665, 2197867221, 2194015669, 2193883830, 3271592286, 2194016559,
      2193884311, 2197702294, 3267628362, 2197868197, 2194017641, 2194015597, 3271664309, 2193883758, 2193885486,
      2197843117, 3267628181, 2193886538, 2197827402, 2194017113, 3271607661, 2194015579, 2193883741, 2197846331,
      3267627307, 2193885845, 2197904149, 2193884874, 3267758805, 2197885622, 2194015419, 2197852767, 3267625559,
      2193884459, 2197711530, 2194017941, 3267626666, 2197830570, 2194016949, 2197861559, 3267626158, 2194016855,
      2197714221, 2193886502, 3267759509, 2197837269, 2193884522, 2194016621, 3271566685, 2193884334, 2197858895,
      2193885773, 3267628325, 2197843305, 2194017109, 2193883994, 3271568058, 2194016603, 2197931163, 2193884311,
      3267627595, 2197850923, 2193884837, 2193884884, 3271772853, 2193883830, 2194016567, 2197824815, 3267626135,
      2197722702, 2193886538, 2194017957, 3271648937, 2194015597, 2193883830, 2197895262, 3267627310, 2197863575,
      2193885845, 2193886538, 3271593386, 2194017101, 2194015595, 2197832411, 3267625565, 2193885485, 2197826859,
      2193885845, 3271596877, 2193884842, 2194016981, 2197841269, 3267757243, 2193883739, 2197894231, 2193884459,
      3271539348, 2194017941, 2193884842, 2197850842, 3267758517, 2193884342, 2197834414, 2194016847, 3267495206,
      2197892390, 2194017621, 2197923241, 3267626346, 2194016621, 2197906589, 2193884318, 3267627597, 2197835085,
      2193886501, 2197863763, 3267627860, 2194017114, 2197915994, 2194016603, 3267626139, 2197834391, 2193885771,
      2193885861, 3271564965, 2193884884, 2197994203, 2193883830, 3267758391, 2197841071, 2193884311, 2193884747,
      3271440202, 2194017701, 2197862069, 2194015597, 3267625646, 2197846334, 2193885486, 2193886358, 3271646485,
      2193886538, 2194017701, 2197894485, 3267626346, 2197846650, 2194016861, 2193885485, 3271584427, 2193885845,
      2193886026, 2197834666, 3267758805, 2193884506, 2197891258, 2194016859, 3271587127, 2193884459, 2193884819,
      2197903125, 3267626666, 2194016981, 2197829045, 2193884342, 3271592542, 2193885774, 2193886502, 2197843622,
      3267628370, 2194017706, 2197898858, 2194015597, 3267626158, 2197830301, 2193885773, 2197847339, 3267627813,
      2193886546, 2197904724, 2194017114, 3267757405, 2197828955, 2193884315, 2197845591, 2193885771, 2193885861,
      2197842789, 2193884882, 3267758810, 2197833142, 2194016567, 2193884311, 3271571095, 2193884749, 2197714602,
      2194017701, 3267626410, 2197838572, 2194016942, 2193885486, 3271572782, 2193886358, 2197916997, 2193886538,
      3267759445, 2197906837, 2193884522, 2194016877, 3271574877, 2193884461, 2193885845, 2197896341, 3267627850,
      2197912394, 2194016981, 2193884506, 3271645754, 2194016859, 2193884459, 2197899799, 3267626643, 2197853867,
      2193884842, 2194016949, 3271582965, 2193884342, 2194016855, 2197701934, 3267628310, 2194017939, 2197698386,
      2194017706, 3271652778, 2194015597, 2193884334, 2197903901, 3267627565, 2193886485, 2197835173, 2193886034,
      3271597418, 2194016986, 2194015581, 2197906075, 3267626075, 2193885739, 2197838635, 2193885845, 3267627858,
      2197891762, 2194016982, 2197910870, 3267757367, 2193884247, 2197837399, 2193884459, 3267626645, 2197829525,
      2193884586, 2197858998, 3267758701, 2193884334, 2197842542, 2193885782, 3267628330, 2197839530, 2194017621,
      2193884586, 3271572330, 2194016877, 2197845181, 2193884331, 3267627661, 2197839189, 2193885994, 2194017109,
      3271574997, 2193884378, 2194016605, 2197824855, 3267626139, 2197842583, 2193884747, 2193884841, 2197834666,
      2194015925, 2193883834, 2197826230, 3267758391, 2197710126, 2193886486, 2194017867, 3271448274, 2194017705,
      2194015669, 2197828461, 3267625646, 2193885742, 2197827117, 2193886357, 3271585109, 2193886034, 2194017129,
      2197833178, 3267757405, 2193883741, 2197830235, 2193885739, 3271654027, 2193885845, 2193886026, 2197904170,
      3267758805, 2194015579, 2197832375, 2193883735, 3271595311, 2193884459, 2193884821, 2197841621, 3267626410,
      2194016949, 2197833069, 2193884334, 3267758679, 2197763158, 2193886506, 2197913226, 3267759445, 2193884586,
      2197838554, 2194016605, 3267626158, 2197834411, 2193885773, 2197851435, 3267627817, 2194017109, 2197845365,
      2193883866, 3267758429, 2197837015, 2193884315, 2193885771, 3271637579, 2193884841, 2197850841, 2194015925,
      3267625654, 2197903670, 2194016567, 2193884311, 3271444118, 2193886794, 2197860006, 2194017705, 3267757485,
      2197906093, 2193883822, 2193885486, 3271580845, 2193886357, 2193886538, 2197896522, 3267758953, 2197845370,
      2194015579, 2193883741, 3271579995, 2193885483, 2193885845, 2197835157, 3267627850, 2194017109, 2197825237,
      2194015579, 3271582327, 2193883735, 2193884459, 2197707434, 3267759765, 2193884842, 2197830570, 2194016949,
      2197849277, 2193884334, 2194016855, 2197706061, 3267628326, 2194017685, 2197898837, 2193884522, 3267758509,
      2197824861, 2193884334, 2197842523, 3267627597, 2193886501, 2197839273, 2194017109, 3267626346, 2197826266,
      2194016605, 2197845179, 3267626139, 2193885771, 2197838667, 2193884841, 3267627732, 2197965749, 2193883830,
      2194016603, 3271566647, 2193884311, 2197710422, 2193886794, 3267759781, 2197903017, 2194015669, 2193883830,
      3271637166, 2193885486, 2197912717, 2193886357, 3267628362, 2197908874, 2194017129, 2194015597, 3271639643,
      2193883741, 2193885485, 2197826859, 3267627669, 2197847381, 2193886026, 2194017109, 3271644501, 2194015451,
      2193883739, 2197895255, 3267626283, 2197850779, 2193884821, 2193884842, 3271584490, 2194016949, 2193884342,
      2197834414, 3267758679, 2193884455, 2197698342, 2194017685, 3271587509, 2193884522, 2194016685, 2197837021,
      3267626158, 2193885774, 2197835085, 2193886501, 3271593305, 2193886036, 2194017642, 2197907802, 3267758427,
      2193884315, 2197834395, 2193885771, 3271600935, 2193884837, 2193884884, 2197973877, 3267625654, 2194016603,
      2197836983, 2193884311, 3267626571, 2197698378, 2194017957, 2197849817, 3267757485, 2193883830, 2197838190,
      2193885486, 3267628182, 2197835413, 2193886538, 2194017701, 3271567189, 2193884524, 2197977787, 2193883741,
      3267627309, 2197839019, 2193885845, 2193886026, 3271637834, 2194017109, 2197853533, 2193884346, 3267758683,
      2197837143, 2193884459, 2193885845, 3271576469, 2193884842, 2194016981, 2197825205, 3267626166, 2197842542,
      2194016855, 2193884455, 3271448230, 2194017683, 2193884586, 2197830506, 3267758445, 2197861551, 2193884334,
      2193885773, 3271650573, 2193886501, 2193886546, 2197839316, 3267758954, 2194016621, 2197824859, 2193884315,
      3271588439, 2193885771, 2193885989, 2197904165, 3267626708, 2194016986, 2197895350,
    ],
  };
  var i = { YEAR_CHEONGAN: 6, YEAR_GANJI: 0, MONTH_CHEONGAN: 3, MONTH_GANJI: 1, DAY_CHEONGAN: 4, DAY_GANJI: 2 },
    A = class {
      constructor() {
        this.cumulativeLunarYearDays = new Map();
        this.cumulativeSolarYearDays = new Map();
        ((this.solarCalendar = { year: 0, month: 0, day: 0 }),
          (this.lunarCalendar = { year: 0, month: 0, day: 0, intercalation: !1 }));
        let x = new Date();
        this.setSolarDate(x.getFullYear(), x.getMonth() + 1, x.getDate());
      }
      getLunarData(x) {
        return d.KOREAN_LUNAR_DATA[x - d.KOREAN_LUNAR_BASE_YEAR];
      }
      getLunarIntercalationMonth(x) {
        return (x >> 12) & 15;
      }
      getLunarYearDays(x) {
        return (this.getLunarData(x) >> 17) & 511;
      }
      getLunarMonthDays(x, c, e) {
        let a = this.getLunarData(x);
        return (e && this.getLunarIntercalationMonth(a) === c ? ((a >> 16) & 1) > 0 : ((a >> (12 - c)) & 1) > 0)
          ? d.LUNAR_BIG_MONTH_DAY
          : d.LUNAR_SMALL_MONTH_DAY;
      }
      getLunarDaysBeforeBaseYear(x) {
        return this.accumulateYearDays(x, this.cumulativeLunarYearDays, (c) => this.getLunarYearDays(c));
      }
      getLunarDaysBeforeBaseMonth(x, c, e) {
        let a = 0;
        if (x >= d.KOREAN_LUNAR_BASE_YEAR && c > 0) {
          for (let b = 1; b < c + 1; b++) a += this.getLunarMonthDays(x, b, !1);
          if (e) {
            let b = this.getLunarIntercalationMonth(this.getLunarData(x));
            b > 0 && b < c + 1 && (a += this.getLunarMonthDays(x, b, !0));
          }
        }
        return a;
      }
      getLunarAbsDays(x, c, e, a) {
        let b = this.getLunarDaysBeforeBaseYear(x - 1) + this.getLunarDaysBeforeBaseMonth(x, c - 1, !0) + e;
        return (
          a && this.getLunarIntercalationMonth(this.getLunarData(x)) === c && (b += this.getLunarMonthDays(x, c, !1)),
          b
        );
      }
      isSolarIntercalationYear(x) {
        return ((x >> 30) & 1) > 0;
      }
      getSolarYearDays(x) {
        return this.isSolarIntercalationYear(this.getLunarData(x)) ? d.SOLAR_BIG_YEAR_DAY : d.SOLAR_SMALL_YEAR_DAY;
      }
      getSolarMonthDays(x, c) {
        return c === 2 && this.isSolarIntercalationYear(this.getLunarData(x)) ? d.SOLAR_DAYS[12] : d.SOLAR_DAYS[c - 1];
      }
      getSolarDaysBeforeBaseYear(x) {
        return this.accumulateYearDays(x, this.cumulativeSolarYearDays, (c) => this.getSolarYearDays(c));
      }
      accumulateYearDays(x, c, e) {
        let a = c.get(x);
        if (a !== void 0) return a;
        let b = d.KOREAN_LUNAR_BASE_YEAR,
          r = c.get(x - 1),
          n = 0;
        if (r !== void 0 && x > b) n = r + e(x);
        else for (let s = b; s < x + 1; s++) n += e(s);
        return (c.set(x, n), n);
      }
      getSolarDaysBeforeBaseMonth(x, c) {
        let e = 0;
        for (let a = 1; a < c + 1; a++) e += this.getSolarMonthDays(x, a);
        return e;
      }
      getSolarAbsDays(x, c, e) {
        return (
          this.getSolarDaysBeforeBaseYear(x - 1) +
          this.getSolarDaysBeforeBaseMonth(x, c - 1) +
          e -
          d.SOLAR_LUNAR_DAY_DIFF
        );
      }
      setSolarDateByLunarDate(x, c, e, a) {
        let b = this.getLunarAbsDays(x, c, e, a),
          r = b < this.getSolarAbsDays(x + 1, 1, 1) ? x : x + 1,
          n = 0,
          s = 0;
        for (let o = 12; o > 0; o--) {
          let u = this.getSolarAbsDays(r, o, 1);
          if (b >= u) {
            ((n = o), (s = b - u + 1));
            break;
          }
        }
        this.solarCalendar = { year: r, month: n, day: s };
      }
      setLunarDateBySolarDate(x, c, e) {
        let a = this.getSolarAbsDays(x, c, e),
          b = a >= this.getLunarAbsDays(x, 1, 1, !1) ? x : x - 1,
          r = 0,
          n = 0,
          s = !1;
        for (let o = 12; o > 0; o--) {
          let u = this.getLunarAbsDays(b, o, 1, !1);
          if (a >= u) {
            ((r = o),
              this.getLunarIntercalationMonth(this.getLunarData(b)) === o &&
                (s = a >= this.getLunarAbsDays(b, o, 1, !0)),
              (n = a - this.getLunarAbsDays(b, r, 1, s) + 1));
            break;
          }
        }
        this.lunarCalendar = { year: b, month: r, day: n, intercalation: s };
      }
      checkValidDate(x, c, e, a, b) {
        let r = !1;
        if (!Number.isInteger(e) || !Number.isInteger(a) || !Number.isInteger(b)) return !1;
        let n = e * 1e4 + a * 100 + b;
        if (
          (x ? d.KOREAN_LUNAR_MIN_VALUE : d.KOREAN_SOLAR_MIN_VALUE) <= n &&
          (x ? d.KOREAN_LUNAR_MAX_VALUE : d.KOREAN_SOLAR_MAX_VALUE) >= n &&
          a > 0 &&
          a < 13 &&
          b > 0
        ) {
          if (x && c && this.getLunarIntercalationMonth(this.getLunarData(e)) !== a) return !1;
          let s = x ? this.getLunarMonthDays(e, a, c) : this.getSolarMonthDays(e, a);
          if (!x && e === 1582 && a === 10 && b > 4 && b < 15) return !1;
          b <= s && (r = !0);
        }
        return r;
      }
      setLunarDate(x, c, e, a) {
        let b = !1;
        return (
          this.checkValidDate(!0, a, x, c, e) &&
            ((this.lunarCalendar = {
              year: x,
              month: c,
              day: e,
              intercalation: a && this.getLunarIntercalationMonth(this.getLunarData(x)) === c,
            }),
            this.setSolarDateByLunarDate(x, c, e, a),
            (b = !0)),
          b
        );
      }
      setSolarDate(x, c, e) {
        let a = !1;
        return (
          this.checkValidDate(!1, !1, x, c, e) &&
            ((this.solarCalendar = { year: x, month: c, day: e }), this.setLunarDateBySolarDate(x, c, e), (a = !0)),
          a
        );
      }
      computeGapJa() {
        let x = this.lunarCalendar,
          c = this.getLunarAbsDays(x.year, x.month, x.day, !!x.intercalation);
        if (c <= 0) return { cheongan: { year: 0, month: 0, day: 0 }, ganji: { year: 0, month: 0, day: 0 } };
        let e = d.KOREAN_LUNAR_BASE_YEAR,
          a = d.KOREAN_CHEONGAN.length,
          b = d.KOREAN_GANJI.length,
          r = x.month + 12 * (x.year - e);
        return {
          cheongan: {
            year: (x.year + i.YEAR_CHEONGAN - e) % a,
            month: (r + i.MONTH_CHEONGAN) % a,
            day: (c + i.DAY_CHEONGAN) % a,
          },
          ganji: { year: (x.year + i.YEAR_GANJI - e) % b, month: (r + i.MONTH_GANJI) % b, day: (c + i.DAY_GANJI) % b },
        };
      }
      getGapJaIndex() {
        return this.computeGapJa();
      }
      getGapja(x) {
        let c = this.getGapJaIndex(),
          e = x ? d.CHINESE_CHEONGAN : d.KOREAN_CHEONGAN,
          a = x ? d.CHINESE_GANJI : d.KOREAN_GANJI,
          b = x ? d.CHINESE_GAPJA_UNIT : d.KOREAN_GAPJA_UNIT,
          r = x
            ? `${d.INTERCALATION_STR[1]}${d.CHINESE_GAPJA_UNIT[1]}`
            : `${d.INTERCALATION_STR[0]}${d.KOREAN_GAPJA_UNIT[1]}`;
        return {
          year: `${e[c.cheongan.year]}${a[c.ganji.year]}${b[0]}`,
          month: `${e[c.cheongan.month]}${a[c.ganji.month]}${b[1]}`,
          day: `${e[c.cheongan.day]}${a[c.ganji.day]}${b[2]}`,
          intercalation: this.lunarCalendar.intercalation ? r : "",
        };
      }
      getKoreanGapja() {
        return this.getGapja();
      }
      getChineseGapja() {
        return this.getGapja(!0);
      }
      getLunarCalendar() {
        return { ...this.lunarCalendar };
      }
      getSolarCalendar() {
        return { ...this.solarCalendar };
      }
    };
  return m(L);
})();
var _klc = null;
function lunarToSolar(y, m, d, leap) {
  _klc = _klc || new __KLC.default();
  let ok = _klc.setLunarDate(y, m, d, !!leap) || (d === 30 && _klc.setLunarDate(y, m, 29, !!leap));
  if (!ok) return "";
  let s = _klc.getSolarCalendar();
  return `${s.year}-${String(s.month).padStart(2, "0")}-${String(s.day).padStart(2, "0")}`;
}
var icsEsc = (s) =>
  String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
var icsDate = (d) => d.replace(/-/g, "");
var icsDt = (d, t) => icsDate(d) + "T" + t.replace(":", "") + "00";
function icsFold(line) {
  let out = [],
    b = new TextEncoder().encode(line);
  if (b.length <= 74) return line;
  let cur = "",
    n = 0;
  for (let ch of line) {
    let l = new TextEncoder().encode(ch).length;
    if (n + l > 73) {
      out.push(cur);
      cur = " ";
      n = 1;
    }
    cur += ch;
    n += l;
  }
  out.push(cur);
  return out.join("\r\n");
}
function addDayStr(d, k) {
  let t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + k);
  return t.toISOString().slice(0, 10);
}
async function buildIcs(env) {
  let rows = (await env.DB.prepare("SELECT * FROM events ORDER BY date").all()).results,
    out = [];
  let names = new Map((await env.DB.prepare("SELECT id, name FROM members").all()).results.map((m) => [m.id, m.name]));
  let nowY = new Date().getUTCFullYear(),
    stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  let push = (uid, ev, date, rrule) => {
    let who = String(ev.members || "")
      .split(",")
      .map((x) => names.get(x.trim()))
      .filter(Boolean)
      .join("·");
    let title = `${ev.emoji ? ev.emoji + " " : ""}${ev.title}${who ? ` (${who})` : ""}`;
    let L = ["BEGIN:VEVENT", `UID:${uid}@family-log`, `DTSTAMP:${stamp}`, `SUMMARY:${icsEsc(title)}`];
    let end = ev.end_date && ev.end_date >= date && ev.cal !== "lunar" ? ev.end_date : date;
    if (ev.time) {
      L.push(`DTSTART;TZID=Asia/Seoul:${icsDt(date, ev.time)}`);
      let et = ev.end_time || ev.time;
      L.push(`DTEND;TZID=Asia/Seoul:${icsDt(end, et > ev.time || end > date ? et : ev.time)}`);
    } else {
      L.push(`DTSTART;VALUE=DATE:${icsDate(date)}`, `DTEND;VALUE=DATE:${icsDate(addDayStr(end, 1))}`);
    }
    if (rrule) L.push(rrule);
    if (ev.memo) L.push(`DESCRIPTION:${icsEsc(ev.memo)}`);
    L.push("END:VEVENT");
    out.push(...L);
  };
  for (let ev of rows) {
    if (ev.cal === "lunar") {
      let [, m, d] = ev.date.split("-").map(Number),
        y0 = Number(ev.date.slice(0, 4));
      if (ev.repeat_rule === "yearly") {
        for (let y = Math.max(y0, nowY - 1); y <= nowY + 3; y++) {
          let s = lunarToSolar(y, m, d, ev.leap);
          if (s) push(`${ev.id}-${y}`, ev, s);
        }
      } else {
        let s = lunarToSolar(y0, m, d, ev.leap);
        if (s) push(ev.id, ev, s);
      }
      continue;
    }
    let rr =
      { weekly: "RRULE:FREQ=WEEKLY", monthly: "RRULE:FREQ=MONTHLY", yearly: "RRULE:FREQ=YEARLY" }[ev.repeat_rule] || "";
    push(ev.id, ev, ev.date, rr);
  }
  let head = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//family-log//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:우리가족 기록장",
    "X-WR-TIMEZONE:Asia/Seoul",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Seoul",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0900",
    "TZOFFSETTO:+0900",
    "TZNAME:KST",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  return [...head, ...out, "END:VCALENDAR"].map(icsFold).join("\r\n") + "\r\n";
}
async function icsToken(env, reset) {
  let t = reset ? "" : await auGet(env, "_ics_token");
  if (!t) {
    t = auRand(18);
    await auPut(env, "_ics_token", t);
  }
  return t;
}
async function icsPublic(env, token) {
  let on = await auGet(env, "feat_ics"),
    want = await auGet(env, "_ics_token");
  if (on !== "1" || !want || token !== want) return new Response("Not found", { status: 404 });
  return new Response(await buildIcs(env), {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "public, max-age=1800" },
  });
}

// 로그인한 사람만 쓰는 추가 API (기존 route 밖에서 처리)
async function extraApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method;
  // 화면이 '서버가 새 버전으로 바뀌었나'만 가볍게 물어봐요 (D1을 거의 안 써요)
  if (p === "/api/app/server" && m === "GET") {
    await lazyRepair(env).catch((e) => console.error("lazy repair:", e && e.message));
    let s = await updState(env);
    return json3({ version: VERSION, upd: { pending: updPending(s), from: s.from || "" } });
  }
  if (p === "/api/stats/summary" && m === "GET")
    return user.admin ? json3(await statsSummary(env)) : json3({ error: "관리자만 볼 수 있어요." }, 403);
  if (p === "/api/stats/preview" && m === "GET")
    return json3({ url: PUBLIC_CFG.statsUrl || env.STATS_URL || "", payload: await statsPayload(env) });
  // 범용판: 앱 새 버전은 GitHub 릴리스에서 (R2에 app/version.json이 없을 때)
  // 범용 앱(com.familylog.app)이 물을 때는 ?app=family — 어느 서버에 붙어 있든 범용 앱 배포본만 알려 줘요
  let famApp = url.searchParams.get("app") === "family";
  if (
    (p === "/api/app/version" || p === "/api/app/apk") &&
    m === "GET" &&
    (famApp ||
      ((PUBLIC_CFG.releaseBase || PUBLIC_CFG.releaseRepo) &&
        !(await env.MEDIA.head("app/version.json").catch(() => null))))
  ) {
    let base = PUBLIC_CFG.releaseBase || (famApp && !PUBLIC_CFG.releaseRepo ? FAMILY_DL : "") || ghBase();
    if (p === "/api/app/apk")
      return Response.redirect(
        base + (url.searchParams.get("kind") === "sms" ? "FamilyLog-sms.apk" : "FamilyLog.apk"),
        302,
      );
    let cache = typeof caches < "u" ? caches.default : null,
      ck = new Request("https://cache.family-log/app-version" + (famApp ? "-fam" : ""));
    let hit = cache && (await cache.match(ck).catch(() => null));
    let v = hit ? await hit.json().catch(() => null) : null;
    if (!v) {
      let r = await fetch(base + "version.json", { headers: { "user-agent": "family-log" } }).catch(() => null);
      v = r && r.ok ? await r.json().catch(() => null) : null;
      if (v && cache)
        await cache
          .put(
            ck,
            new Response(JSON.stringify(v), {
              headers: { "content-type": "application/json", "cache-control": "max-age=3600" },
            }),
          )
          .catch(() => {});
    }
    return json3({ ...(v || {}), url: base + "FamilyLog.apk", acct: user.admin ? cfAccount(env) : void 0 });
  }
  if (p === "/api/ics" && (m === "GET" || m === "POST")) {
    if (m === "POST" && !user.admin) return json3({ error: "관리자만 주소를 바꿀 수 있어요." }, 403);
    let t = await icsToken(env, m === "POST");
    return json3({ url: `${url.origin}/ics/${t}.ics`, webcal: `webcal://${url.host}/ics/${t}.ics` });
  }
  return null;
}

// ───────── 익명 사용 통계 (켠 집만, 하루 한 번) ─────────
// 보내는 것: 설치 번호(무작위), 버전, 구성원 수, 오늘 쓴 사람 수, 켠 탭·기능 이름. 이름·기록·위치·금액은 절대 안 보내요.
async function statsPayload(env) {
  let id = await auGet(env, "_install_id");
  if (!id) {
    id = auRand(12);
    await auPut(env, "_install_id", id);
  }
  let today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  let members = await env.DB.prepare("SELECT COUNT(*) AS n FROM members")
    .first("n")
    .catch(() => 0);
  let linked = await env.DB.prepare("SELECT COUNT(DISTINCT member_id) AS n FROM auth_sessions")
    .first("n")
    .catch(() => 0);
  let active = await env.DB.prepare(
    "SELECT COUNT(DISTINCT member_id) AS n FROM auth_sessions WHERE substr(last_at, 1, 10) >= ?",
  )
    .bind(new Date(Date.now() - 864e5).toISOString().slice(0, 10))
    .first("n")
    .catch(() => 0);
  let s = await readSettings(env),
    feats = FEATURE_KEYS.filter((k) => s["feat_" + k] === "1");
  let hidden = [];
  try {
    hidden = JSON.parse(s.tabs_hidden || "[]");
  } catch {}
  return {
    id,
    day: today,
    ver: VERSION,
    members,
    linked,
    active,
    features: feats,
    tabs: TAB_KEYS.filter((t) => !hidden.includes(t)),
  };
}
async function statsDaily(env) {
  let url = PUBLIC_CFG.statsUrl || env.STATS_URL || "";
  if (!url || (await auGet(env, "feat_stats")) !== "1") return;
  let p = await statsPayload(env);
  if ((await auGet(env, "_stats_sent")) === p.day) return;
  let r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(p),
  }).catch(() => null);
  if (r && r.ok) await auPut(env, "_stats_sent", p.day);
}
// 통계 받는 쪽(만든 사람 서버에서만 STATS_COLLECTOR=1). 받은 값은 설치 번호별 한 줄 + 날짜별 사용 수만 남겨요.
async function statsIngest(req, env) {
  if (String(env.STATS_COLLECTOR || "") !== "1") return new Response("Not found", { status: 404 });
  let b = await req.json().catch(() => null);
  if (!b || !/^[\w-]{8,40}$/.test(String(b.id || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.day || "")))
    return new Response("bad", { status: 400 });
  let n = (v) => Math.max(0, Math.min(999, Math.round(Number(v) || 0)));
  let list = (a, ok) => (Array.isArray(a) ? a.filter((x) => ok.includes(x)) : []).join(",");
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS stats_installs (id TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, ver TEXT NOT NULL DEFAULT '', members INTEGER NOT NULL DEFAULT 0, linked INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 0, features TEXT NOT NULL DEFAULT '', tabs TEXT NOT NULL DEFAULT '')",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS stats_days (day TEXT NOT NULL, id TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, id))",
    ),
  ]);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO stats_installs (id, first_day, last_day, ver, members, linked, active, features, tabs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET last_day = excluded.last_day, ver = excluded.ver, members = excluded.members, linked = excluded.linked, active = excluded.active, features = excluded.features, tabs = excluded.tabs",
    ).bind(
      b.id,
      b.day,
      b.day,
      String(b.ver || "").slice(0, 20),
      n(b.members),
      n(b.linked),
      n(b.active),
      list(b.features, FEATURE_KEYS),
      list(b.tabs, TAB_KEYS),
    ),
    env.DB.prepare("INSERT OR REPLACE INTO stats_days (day, id, active) VALUES (?, ?, ?)").bind(
      b.day,
      b.id,
      n(b.active),
    ),
  ]);
  return new Response("ok");
}
async function statsSummary(env) {
  try {
    let ins = (await env.DB.prepare("SELECT * FROM stats_installs ORDER BY last_day DESC").all()).results;
    let days = (
      await env.DB.prepare(
        "SELECT day, COUNT(*) AS installs, SUM(active) AS people FROM stats_days GROUP BY day ORDER BY day DESC LIMIT 60",
      ).all()
    ).results;
    let cut = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    let live = ins.filter((r) => r.last_day >= cut);
    let feat = {};
    for (let r of live)
      for (let f of String(r.features || "")
        .split(",")
        .filter(Boolean))
        feat[f] = (feat[f] || 0) + 1;
    return {
      installs: ins.length,
      live7: live.length,
      members: live.reduce((a, r) => a + r.members, 0),
      linked: live.reduce((a, r) => a + r.linked, 0),
      features: feat,
      days,
    };
  } catch {
    return { installs: 0, live7: 0, members: 0, linked: 0, features: {}, days: [] };
  }
}

// ───────── 일정 알림 (카톡 '나에게 보내기') ─────────
// 10분마다 돌면서, 지난번 확인 이후 ~ 지금 사이에 알림 시각이 온 일정을 보내요.
var remindReady = new WeakSet();
async function remindCol(env) {
  if (remindReady.has(env.DB)) return;
  try {
    await env.DB.prepare("ALTER TABLE events ADD COLUMN remind TEXT NOT NULL DEFAULT ''").run();
  } catch {}
  remindReady.add(env.DB);
}
var kstDay = (sec) => new Date((sec + 9 * 3600) * 1e3).toISOString().slice(0, 10);
var kstAt = (date, hm) =>
  Math.floor(
    Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), +hm.slice(0, 2) - 9, +hm.slice(3, 5)) / 1e3,
  );
function occursOn(ev, d) {
  if (ev.cal === "lunar") {
    let [, m, dd] = ev.date.split("-").map(Number),
      y = +d.slice(0, 4);
    if (ev.repeat_rule === "yearly")
      return (
        d >= ev.date.slice(0, 4) + "-01-01" &&
        (lunarToSolar(y, m, dd, ev.leap) === d || lunarToSolar(y - 1, m, dd, ev.leap) === d)
      );
    return lunarToSolar(+ev.date.slice(0, 4), m, dd, ev.leap) === d;
  }
  if (d < ev.date) return false;
  if (ev.repeat_rule === "weekly")
    return new Date(d + "T00:00:00Z").getUTCDay() === new Date(ev.date + "T00:00:00Z").getUTCDay();
  if (ev.repeat_rule === "monthly") return d.slice(8) === ev.date.slice(8);
  if (ev.repeat_rule === "yearly") return d.slice(5) === ev.date.slice(5);
  return d === ev.date;
}
function remindAt(ev, d) {
  let r = String(ev.remind || "");
  if (!r) return null;
  if (!ev.time) return r === "prev" ? kstAt(addDayStr(d, -1), "20:00") : kstAt(d, "09:00");
  let start = kstAt(d, ev.time);
  if (r === "at") return start;
  if (r === "prev") return start - 86400;
  return start - Number(r) * 60;
}
async function remindTick(env) {
  if ((await auGet(env, "feat_remind")) === "0") return;
  await remindCol(env);
  let now = Math.floor(Date.now() / 1e3),
    last = Number(await auGet(env, "_remind_last")) || now - 600;
  if (now - last > 6 * 3600) last = now - 600; // 오래 멈췄다 다시 돌면 지난 알림을 한꺼번에 보내지 않아요
  await auPut(env, "_remind_last", String(now));
  let evs = (await env.DB.prepare("SELECT * FROM events WHERE remind <> ''").all()).results;
  if (!evs.length) return;
  let due = [];
  for (let ev of evs)
    for (let k = -1; k <= 2; k++) {
      let d = addDayStr(kstDay(now), k);
      if (!occursOn(ev, d)) continue;
      let t = remindAt(ev, d);
      if (t != null && t > last && t <= now) due.push({ ev, d });
    }
  if (!due.length) return;
  await kakaoTable(env);
  let tokens = (await env.DB.prepare("SELECT * FROM kakao_tokens").all()).results;
  let mem = (await env.DB.prepare("SELECT id, name, email FROM members").all()).results;
  let mailOf = new Map(mem.map((m) => [m.id, String(m.email || "").toLowerCase()])),
    nameOf = new Map(mem.map((m) => [m.id, m.name]));
  let W = ["일", "월", "화", "수", "목", "금", "토"];
  for (let { ev, d } of due) {
    let ids = String(ev.members || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    let mails = new Set(ids.map((i) => mailOf.get(i)).filter(Boolean));
    let targets = ids.length ? tokens.filter((t) => mails.has(String(t.email).toLowerCase())) : tokens;
    if (ids.length && !targets.length) targets = tokens; // 아이 일정처럼 받을 사람이 카톡 연결이 없으면 가족 모두에게
    let when = `${+d.slice(5, 7)}/${+d.slice(8)}(${W[new Date(d + "T00:00:00Z").getUTCDay()]})${ev.time ? " " + ev.time : ""}`;
    let who = ids
      .map((i) => nameOf.get(i))
      .filter(Boolean)
      .join("·");
    let text = `🔔 일정 알림\n${ev.emoji ? ev.emoji + " " : ""}${ev.title}${who ? ` (${who})` : ""}\n${when}${ev.memo ? "\n" + String(ev.memo).slice(0, 200) : ""}`;
    for (let row of targets)
      try {
        await kakaoSend(env, row, text, `${row.origin || ""}/?date=${d}`);
      } catch (e) {
        console.error("remind kakao:", e && e.message);
      }
  }
}

// ───────── 등록한 카드·은행 형식으로 문자 읽기 (smsparse.js와 같은 코드, 빌드할 때 맞춰 넣어요) ─────────
async function smsFormatsW(env) {
  try {
    let v = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sms_formats'").first("value");
    let a = JSON.parse(v || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
/*@SMSPARSE-BEGIN@*/
// @@begin
// 고를 수 있는 카드사·은행 (match: 문자에 들어 있는 글자)
const SMS_PRESETS = [
  { id: "samsungcard", name: "삼성카드", kind: "card", match: "삼성" },
  { id: "shinhancard", name: "신한카드", kind: "card", match: "신한카드" },
  { id: "kbcard", name: "KB국민카드", kind: "card", match: "KB국민카드|국민카드" },
  { id: "hyundaicard", name: "현대카드", kind: "card", match: "현대카드" },
  { id: "lottecard", name: "롯데카드", kind: "card", match: "롯데카드" },
  { id: "hanacard", name: "하나카드", kind: "card", match: "하나카드" },
  { id: "wooricard", name: "우리카드", kind: "card", match: "우리카드" },
  { id: "bccard", name: "BC카드", kind: "card", match: "BC카드|비씨카드" },
  { id: "nhcard", name: "NH농협카드", kind: "card", match: "NH카드|농협카드|NH농협카드" },
  { id: "citicard", name: "씨티카드", kind: "card", match: "씨티카드" },
  { id: "kakaobankcard", name: "카카오뱅크카드", kind: "card", match: "카카오뱅크.*(승인|취소)" },
  { id: "mgbank", name: "새마을금고", kind: "bank", match: "새마을금고" },
  { id: "kbbank", name: "KB국민은행", kind: "bank", match: "\\[KB\\]|KB국민은행|국민은행" },
  { id: "shinhanbank", name: "신한은행", kind: "bank", match: "^신한[ \\d]|신한은행" },
  { id: "wooribank", name: "우리은행", kind: "bank", match: "우리은행" },
  { id: "hanabank", name: "하나은행", kind: "bank", match: "^하나[,\\s]|하나은행" },
  { id: "nhbank", name: "NH농협은행", kind: "bank", match: "^농협|NH농협은행|농협은행" },
  { id: "ibkbank", name: "IBK기업은행", kind: "bank", match: "\\[IBK\\]|기업은행" },
  { id: "postbank", name: "우체국", kind: "bank", match: "우체국" },
  { id: "suhyup", name: "수협", kind: "bank", match: "수협" },
  { id: "shinhyup", name: "신협", kind: "bank", match: "신협" },
];
const smsNorm = (text) =>
  String(text || "")
    .replace(/\[(Web발신|국외발신|국제발신)\]/g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean);
const smsP2 = (v) => String(v).padStart(2, "0");
// 문자 한 통을 등록한 형식들로 읽어요. 못 읽으면 null.
function parseByFormats(text, formats) {
  const lines = smsNorm(text);
  const flat = lines.join(" ");
  for (const f of formats || []) {
    let re;
    try {
      re = new RegExp(f.match);
    } catch {
      continue;
    }
    if (!re.test(flat) && !lines.some((l) => re.test(l))) continue;
    const r = smsReadOne(lines, f);
    if (r) return r;
  }
  return null;
}
function smsReadOne(lines, f) {
  const flat = lines.join(" ");
  const isCard = f.kind === "card";
  // 종류
  let kind;
  if (isCard) kind = /취소/.test(flat) ? "취소" : /승인|사용|결제|일시불|할부/.test(flat) ? "승인" : "";
  else kind = /입금/.test(flat) ? "입금" : /출금|이체|지급|결제|인출/.test(flat) ? "출금" : "";
  if (!kind) return null;
  // 날짜·시각: 12/23 14:05 · 12/23,14:05 · 12.23 14:05 · 12월23일 14:05
  const dm = flat.match(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/);
  const now = new Date(Date.now() + 9 * 3600e3);
  let year = now.getUTCFullYear();
  let mo = now.getUTCMonth() + 1,
    dd = now.getUTCDate(),
    hh = now.getUTCHours(),
    mi = now.getUTCMinutes();
  if (dm) {
    [mo, dd, hh, mi] = [+dm[1], +dm[2], +dm[3], +dm[4]];
    if (mo === 12 && now.getUTCMonth() === 0) year -= 1; // 1월에 받은 12월 문자
  }
  // 금액: 누적·잔액·한도 바로 뒤 숫자는 빼고, '원'이 붙거나 승인/출금 근처의 첫 숫자
  const nums = [];
  const numRe = /(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?/g;
  let m;
  while ((m = numRe.exec(flat))) {
    const before = flat.slice(Math.max(0, m.index - 6), m.index);
    const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 3);
    const v = Number(m[1].replace(/,/g, ""));
    if (/\d[:/.]$|[\-*]$/.test(before) || /^[:\-*]|^[/.]\d/.test(after) || /^\d/.test(after)) continue; // 시각·날짜·계좌번호 조각
    if (dm && m.index >= flat.indexOf(dm[0]) && m.index < flat.indexOf(dm[0]) + dm[0].length) continue;
    const ctx = /누적|잔액|한도|잔고|포인트/.test(before);
    nums.push({ v, won: !!m[2] || /,/.test(m[1]), ctx, i: m.index, raw: m[0] });
  }
  const cand = nums.filter((n) => !n.ctx && n.won && n.v > 0);
  const pick = cand[0];
  if (!pick) return null;
  const bal = nums.find((n) => n.ctx);
  // 카드 끝번호: (1234) · 1234승인 · 1*2* · 삼성1337
  let account = "";
  const am =
    flat.match(/\((\d[\d*]{2,5})\)/) ||
    flat.match(/(?:카드|삼성|NH|BC)\s?(\d[\d*]{2,5})(?=\s?(?:승인|취소|\s|$))/) ||
    flat.match(/(\d\*\d\*)/);
  if (am) account = am[1];
  if (!isCard) {
    const acc = flat.match(/(\d{2,6}[-*][\d*-]{3,}\d)/);
    if (acc) account = acc[1];
  }
  // 가게 이름: 알려진 조각을 지우고 남은 말
  const strip = (s) =>
    s
      .replace(new RegExp(f.match, "g"), " ")
      .replace(/\(?\d[\d*]{2,5}\)?(?=\s?(승인|취소))/g, " ")
      .replace(/(누적|총누적|잔액|한도|잔고)\s*:?\s*[\d,]+\s*원?/g, " ")
      .replace(/\d{1,3}(?:,\d{3})+\s*원?|\d+\s*원/g, " ")
      .replace(/\(?(일시불|\d+\s*개월|할부\s*\d*\s*개월?)\)?/g, " ")
      .replace(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/g, " ")
      .replace(/\d{2,6}[-*][\d*-]{3,}\d/g, " ")
      .replace(/\S*\*\S*님?/g, " ")
      .replace(/(승인취소|승인|취소|출금|입금|이체|체크|사용|결제|해외|국내|일시불|님|카드|\[|\]|<|>|\/|,)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const chunks = lines.map(strip).filter((x) => x && !/^\d+$/.test(x));
  let merchant = "";
  const rule = f.rule || {};
  if (rule.type === "line" && lines[rule.n] != null) merchant = strip(lines[rule.n]);
  else if (rule.type === "text") merchant = chunks.find((c) => c.includes(rule.text)) ? rule.text : "";
  if (!merchant) {
    // 한 줄짜리 문자는 시각 뒤에 오는 말, 여러 줄이면 시각 다음 줄
    if (dm) {
      const after = strip(flat.slice(flat.indexOf(dm[0]) + dm[0].length));
      if (after) merchant = after.split(" ").slice(0, 4).join(" ");
    }
    if (!merchant) merchant = chunks.sort((a, b) => b.length - a.length)[0] || "";
  }
  return {
    bank: f.name,
    kind,
    account,
    amount: pick.v,
    balance: bal ? bal.v : null,
    merchant: merchant.slice(0, 60),
    tx_at: `${year}-${smsP2(mo)}-${smsP2(dd)} ${smsP2(hh)}:${smsP2(mi)}`,
    fmt: f.id || "",
  };
}
// 가르치기: 문자에서 가게 이름 후보(조각)를 보여 주고, 고른 조각이 몇 번째 줄인지 기억해요
function smsTeachChunks(text, f) {
  const lines = smsNorm(text);
  const r = smsReadOne(lines, f) || {};
  const out = [];
  lines.forEach((l, n) => {
    for (const w of l.split(/\s+/))
      if (w && !/^[\d,:/.원*()-]+$/.test(w) && !new RegExp(f.match).test(w)) out.push({ n, w });
  });
  return { result: r, words: out, lines };
}