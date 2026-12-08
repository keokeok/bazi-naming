/*!
 * bazi.js — 四柱排盘 / 五行统计 / 十神 / 纳音（纯前端，零依赖）
 *
 * 排盘口径：
 *   年柱 —— 以「立春」交接时刻为界（不是正月初一，也不是元旦）；
 *   月柱 —— 以十二「节」交接时刻为界，与节气黄经 30° 划分等价；
 *   日柱 —— 以儒略日数连续推算，无断点；
 *   时柱 —— 两小时一时辰，五鼠遁定时干；23:00 起属次日子时。
 *
 * 节气时刻直接查 solarterms.js（1900–2100，北京时间），
 * 保证与主流排盘工具一致，不做天文近似。
 *
 * 晚子时（23:00–23:59）有两种流派：
 *   dayBoundary='midnight'（默认，流派二）：日柱仍算当天，时干按次日日干起；
 *   dayBoundary='zi'      （流派一）：日柱直接进到次日。
 */
(function (global) {
  'use strict';

  var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var GAN_WX = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
  var ZHI_WX = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
  var WX = ['木', '火', '土', '金', '水'];
  var SHENGXIAO = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];

  // 十二「节」：顺序自 立春 起，sector i 对应月支 (i+2)%12
  var JIE = ['立春', '惊蛰', '清明', '立夏', '芒种', '小暑',
    '立秋', '白露', '寒露', '立冬', '大雪', '小寒'];

  // 地支藏干：本气 / 中气 / 余气
  var ZHI_CANG = [
    [['癸']], [['己'], ['癸'], ['辛']], [['甲'], ['丙'], ['戊']], [['乙']],
    [['戊'], ['乙'], ['癸']], [['丙'], ['戊'], ['庚']], [['丁'], ['己']],
    [['己'], ['丁'], ['乙']], [['庚'], ['壬'], ['戊']], [['辛']],
    [['戊'], ['辛'], ['丁']], [['壬'], ['甲']]
  ];
  var CANG_W = [1.0, 0.35, 0.15];

  var SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  var KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

  var NAYIN = ['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火',
    '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
    '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
    '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
    '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'];

  var SHISHEN = {
    '同我同': '比肩', '同我异': '劫财',
    '我生同': '食神', '我生异': '伤官',
    '我克同': '偏财', '我克异': '正财',
    '克我同': '七杀', '克我异': '正官',
    '生我同': '偏印', '生我异': '正印'
  };

  // ---------- 基础换算 ----------

  function toJDN(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy +
      Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }

  /** 均时差（分钟）：真太阳时 − 平太阳时，年内误差约 ±0.5 分钟 */
  function equationOfTime(y, m, d) {
    var N = toJDN(y, m, d) - toJDN(y, 1, 1) + 1;
    var B = Math.PI * 2 * (N - 81) / 364;
    return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /** 时间 → 可比较的整数键 yyyymmddhhmmss */
  function tkey(y, m, d, h, mi, s) {
    return y * 10000000000 + m * 100000000 + d * 1000000 +
      h * 10000 + mi * 100 + (s || 0);
  }

  /** 十二节清单（含所属干支年），按时间升序 */
  function jieList(year) {
    var ST = global.BaziSolarTerms;
    var out = [];
    for (var Y = year - 1; Y <= year + 1; Y++) {
      if (Y < ST.FROM || Y > ST.TO) continue;
      JIE.forEach(function (name, sector) {
        var idx = ST.NAMES.indexOf(name);
        var t = ST.term(Y, idx);
        if (!t) return;
        // 小寒在一月，属上一个干支年
        var cycleYear = (name === '小寒') ? Y - 1 : Y;
        out.push({
          name: name, sector: sector, cycleYear: cycleYear,
          y: t.y, m: t.m, d: t.d, h: t.h, mi: t.mi, s: t.s,
          key: tkey(t.y, t.m, t.d, t.h, t.mi, t.s)
        });
      });
    }
    out.sort(function (a, b) { return a.key - b.key; });
    return out;
  }

  function ganZhiIndex(g, z) {
    for (var i = 0; i < 60; i++) if (i % 10 === g && i % 12 === z) return i;
    return 0;
  }

  function shiShen(myGan, myWx, otherGan, otherWx) {
    var yy = (myGan % 2) === (otherGan % 2) ? '同' : '异';
    var rel;
    if (otherWx === myWx) rel = '同我';
    else if (SHENG[myWx] === otherWx) rel = '我生';
    else if (KE[myWx] === otherWx) rel = '我克';
    else if (KE[otherWx] === myWx) rel = '克我';
    else rel = '生我';
    return SHISHEN[rel + yy];
  }

  // ---------- 排盘 ----------

  /**
   * @param {Object} birth
   *   y,m,d,h,mi   公历出生时间（当地钟表时间）
   *   tz           时区，默认 8
   *   trueSolar    是否换算真太阳时
   *   longitude    出生地经度（东经正），trueSolar 时需要
   *   dayBoundary  'midnight'（默认）| 'zi'
   */
  function chart(birth) {
    var ST = global.BaziSolarTerms;
    if (!ST) throw new Error('缺少 solarterms.js（节气数据）');
    var tz = typeof birth.tz === 'number' ? birth.tz : 8;
    var y = birth.y, m = birth.m, d = birth.d;
    var hh = birth.h || 0, mi = birth.mi || 0;
    if (y < ST.FROM + 1 || y > ST.TO - 1) {
      throw new Error('仅支持 ' + (ST.FROM + 1) + '–' + (ST.TO - 1) + ' 年的出生时间');
    }

    var notes = [];
    var adj = 0;
    if (birth.trueSolar && typeof birth.longitude === 'number') {
      adj = (birth.longitude - tz * 15) * 4 + equationOfTime(y, m, d);
      notes.push('真太阳时修正 ' + (adj >= 0 ? '+' : '') + adj.toFixed(0) + ' 分钟（经度 ' +
        birth.longitude + '°E，含均时差）');
    }

    var minutes = hh * 60 + mi + adj;
    var shift = 0;
    while (minutes < 0) { minutes += 1440; shift -= 1; }
    while (minutes >= 1440) { minutes -= 1440; shift += 1; }
    var sH = Math.floor(minutes / 60);
    var sM = Math.round(minutes % 60);
    if (sM === 60) { sM = 0; sH = (sH + 1) % 24; }
    var jdn = toJDN(y, m, d) + shift;

    // ---- 年柱 / 月柱：查节气 ----
    var jies = jieList(y);
    var bk = tkey(y, m, d, sH, sM);
    var cur = null, next = null;
    for (var i = 0; i < jies.length; i++) {
      if (jies[i].key <= bk) cur = jies[i];
      else { next = jies[i]; break; }
    }
    if (!cur) throw new Error('节气数据不足，请检查出生日期');

    var gzYear = cur.cycleYear;
    var yGan = ((gzYear - 4) % 10 + 10) % 10;
    var yZhi = ((gzYear - 4) % 12 + 12) % 12;
    var sector = cur.sector;
    var mZhi = (sector + 2) % 12;
    var mGan = ((yGan % 5) * 2 + 2 + sector) % 10;

    // ---- 日柱 ----
    var dJDN = jdn;
    if (birth.dayBoundary === 'zi' && sH >= 23) dJDN += 1;
    var dGan = ((dJDN + 49) % 10 + 10) % 10;
    var dZhi = ((dJDN + 49) % 12 + 12) % 12;

    // ---- 时柱 ----
    var hZhi = Math.floor(((sH + 1) % 24) / 2);
    var baseGan = dGan;
    if (sH >= 23) baseGan = (birth.dayBoundary === 'zi') ? dGan : (dGan + 1) % 10;
    var hGan = ((baseGan % 5) * 2 + hZhi) % 10;

    var P = { year: [yGan, yZhi], month: [mGan, mZhi], day: [dGan, dZhi], hour: [hGan, hZhi] };
    var pillars = {};
    ['year', 'month', 'day', 'hour'].forEach(function (k) {
      var g = P[k][0], z = P[k][1];
      pillars[k] = {
        gan: g, zhi: z,
        ganName: GAN[g], zhiName: ZHI[z],
        text: GAN[g] + ZHI[z],
        ganWx: GAN_WX[g], zhiWx: ZHI_WX[z],
        naYin: NAYIN[Math.floor(ganZhiIndex(g, z) / 2)],
        shiShen: k === 'day' ? '日元' : shiShen(dGan, GAN_WX[dGan], g, GAN_WX[g]),
        cangGan: ZHI_CANG[z].map(function (cg) {
          return { gan: cg, wx: GAN_WX[GAN.indexOf(cg)] };
        })
      };
    });

    return {
      input: {
        y: y, m: m, d: d, h: hh, mi: mi, tz: tz,
        trueSolar: !!birth.trueSolar, longitude: birth.longitude,
        dayBoundary: birth.dayBoundary === 'zi' ? 'zi' : 'midnight'
      },
      solarTime: { h: sH, mi: sM, adj: adj, jdn: jdn },
      pillars: pillars,
      texts: ['year', 'month', 'day', 'hour'].map(function (k) { return pillars[k].text; }),
      dayMaster: { gan: GAN[dGan], wx: GAN_WX[dGan], yinYang: dGan % 2 === 0 ? '阳' : '阴' },
      zodiac: SHENGXIAO[yZhi],
      monthJie: cur.name,
      jie: cur,
      nextJie: next,
      notes: notes
    };
  }

  // ---------- 五行统计 ----------

  /**
   * 天干按柱位加权，地支拆藏干，月支加倍（得令最重）。
   * 权重是常见简化方案，不同流派系数不同，只用于内部横向比较。
   */
  function wuxing(ch) {
    var score = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    var ganW = { year: 1.0, month: 1.2, day: 1.2, hour: 1.0 };
    var zhiW = { year: 1.0, month: 2.0, day: 1.2, hour: 1.0 };

    ['year', 'month', 'day', 'hour'].forEach(function (k) {
      var p = ch.pillars[k];
      score[p.ganWx] += ganW[k];
      p.cangGan.forEach(function (cg, i) {
        score[cg.wx] += zhiW[k] * (CANG_W[i] || 0.1);
      });
    });

    var total = 0;
    WX.forEach(function (w) { total += score[w]; });
    var pct = {};
    WX.forEach(function (w) { pct[w] = total ? score[w] / total * 100 : 0; });
    return { score: score, pct: pct, total: total };
  }

  /**
   * 日主强弱与喜用五行（入门级简化判法）
   *   同类 = 比劫（同我）+ 印（生我）
   *   异类 = 食伤（我生）+ 财（我克）+ 官杀（克我）
   * 偏强取「克我→我克→我生」中八字最缺的一两项；偏弱取「生我→同我」。
   * 真正的用神还要看调候、格局、通关，本函数只给一个可解释的起点。
   */
  function strength(ch, wx) {
    var me = ch.dayMaster.wx;
    var shengMe = null, keMe = null, woSheng = SHENG[me], woKe = KE[me];
    WX.forEach(function (w) { if (SHENG[w] === me) shengMe = w; });
    WX.forEach(function (w) { if (KE[w] === me) keMe = w; });

    var same = wx.score[me] + wx.score[shengMe];
    var other = wx.score[woSheng] + wx.score[woKe] + wx.score[keMe];
    var ratio = (same + other) > 0 ? same / (same + other) : 0.5;
    var strong = ratio >= 0.5;

    var label;
    if (ratio >= 0.62) label = '偏强';
    else if (ratio >= 0.5) label = '中和偏强';
    else if (ratio >= 0.38) label = '中和偏弱';
    else label = '偏弱';

    var pool = strong ? [keMe, woKe, woSheng] : [shengMe, me];
    var favorite = pool.slice().sort(function (a, b) { return wx.pct[a] - wx.pct[b]; });

    return {
      dayMaster: me,
      same: same, other: other, ratio: ratio, strong: strong, label: label,
      missing: WX.filter(function (w) { return wx.score[w] < 0.01; }),
      weak: WX.filter(function (w) { return wx.pct[w] < 8; }),
      yin: shengMe, biJie: me, shiShang: woSheng, cai: woKe, guanSha: keMe,
      pool: pool, favorite: favorite.slice(0, 2)
    };
  }

  global.Bazi = {
    GAN: GAN, ZHI: ZHI, GAN_WX: GAN_WX, ZHI_WX: ZHI_WX, WX: WX,
    SHENG: SHENG, KE: KE, JIE: JIE, NAYIN: NAYIN, ZHI_CANG: ZHI_CANG,
    toJDN: toJDN, equationOfTime: equationOfTime, tkey: tkey,
    chart: chart, wuxing: wuxing, strength: strength,
    shiShen: shiShen, ganZhiIndex: ganZhiIndex
  };
})(typeof window !== 'undefined' ? window : globalThis);