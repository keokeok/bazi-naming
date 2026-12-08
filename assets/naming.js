/*!
 * naming.js — 取名引擎
 *
 * 输入：姓氏 + 性别 + 出生时间（可选真太阳时）+ 名字字数
 * 输出：四柱、五行分布、日主强弱、喜用五行，以及按可解释评分排序的候选名字
 *
 * 评分口径（满分 100），每一项都能在界面上追溯：
 *   五行契合 40：名字用字离喜用神有多近（首字权重略高于次字）
 *   五格数理 25：人格/地格/总格/天格的数理吉凶 + 三才生克
 *   音律　   15：声调是否有起伏、声母是否撞车、两字是否同韵
 *   字义　   10：用字是否雅驯（字库标了降权字）、两字气质是否重复
 *   字形　   10：笔画落差不过大、不出现极简或极繁字
 *
 * 引擎只做筛选与排序，不代替人的判断：家族辈分、方言读音、长辈名讳、
 * 生僻字上户口的麻烦，这些它都不知道。
 */
(function (global) {
  'use strict';

  var Bazi = global.Bazi;
  var CharDB = global.CharDB;
  var Shuli = global.Shuli;

  // ---------- 拼音工具 ----------

  var TONE_MAP = {
    'ā': 1, 'ē': 1, 'ī': 1, 'ō': 1, 'ū': 1, 'ǖ': 1,
    'á': 2, 'é': 2, 'í': 2, 'ó': 2, 'ú': 2, 'ǘ': 2,
    'ǎ': 3, 'ě': 3, 'ǐ': 3, 'ǒ': 3, 'ǔ': 3, 'ǚ': 3,
    'à': 4, 'è': 4, 'ì': 4, 'ò': 4, 'ù': 4, 'ǜ': 4
  };
  var TONE_VOWELS = 'āēīōūǖáéíóúǘǎěǐǒǔǚàèìòùǜ';
  var INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
    'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];

  /** 带调拼音 → 无调拼音 */
  function plain(py) {
    var s = '';
    for (var i = 0; i < py.length; i++) {
      var v = TONE_VOWELS.indexOf(py[i]);
      s += v < 0 ? py[i] : 'aeiouü'[v % 6];
    }
    return s;
  }

  function toneOf(py) {
    for (var i = 0; i < py.length; i++) if (TONE_MAP[py[i]]) return TONE_MAP[py[i]];
    return 0; // 轻声
  }

  function initialOf(py) {
    var p = plain(py);
    for (var j = 0; j < INITIALS.length; j++) {
      if (p.indexOf(INITIALS[j]) === 0) return INITIALS[j];
    }
    return '';
  }

  function finalOf(py) {
    var p = plain(py);
    var ini = initialOf(py);
    return ini ? p.slice(ini.length) : p;
  }

  // ---------- 八字分析 ----------

  function analyze(birth) {
    var ch = Bazi.chart(birth);
    var wx = Bazi.wuxing(ch);
    var st = Bazi.strength(ch, wx);
    return { chart: ch, wuxing: wx, strength: st };
  }

  // ---------- 候选字 ----------

  function pool(gender, elements) {
    var seen = {}, out = [];
    elements.forEach(function (w, rank) {
      CharDB.byWuxing(w, gender === 'a' ? null : gender).forEach(function (o) {
        if (seen[o.c]) return;
        // q < 1 的字（偏生僻或不宜入名）留在字库供查询，但不参与组合
        if (typeof o.q === 'number' && o.q < 1) return;
        seen[o.c] = 1;
        out.push({ o: o, rank: rank });
      });
    });
    return out;
  }

  // ---------- 评分 ----------

  /** 单字离喜用神的贴合度，0–1 */
  function closeness(o, fav, elements) {
    if (o.w === fav[0]) return 1;
    if (fav[1] && o.w === fav[1]) return 0.78;
    var i = elements.indexOf(o.w);
    if (i >= 0) return Math.max(0.25, 0.62 - i * 0.08);
    return 0.08;
  }

  function scoreWuxing(cands, fav, elements) {
    var a = cands.map(function (o) { return closeness(o, fav, elements); });
    if (a.length === 1) return 40 * a[0];
    return 40 * (0.55 * a[0] + 0.45 * a[1]);
  }

  function qOf(o) { return typeof o.q === 'number' ? o.q : 1; }

  function scoreShuli(w) {
    var m = { '吉': 1, '半吉': 0.5, '凶': 0 };
    var core = m[w.ren.ji] * 0.4 + m[w.di.ji] * 0.3 + m[w.zong.ji] * 0.2 + m[w.tian.ji] * 0.1;
    var sc = { '大吉': 1, '吉': 0.8, '中平': 0.5, '不利': 0.1 }[w.sancai.level] || 0.5;
    return 25 * (core * 0.85 + sc * 0.15);
  }

  function scoreYinlv(surnamePy, cands) {
    var pys = [surnamePy].concat(cands.map(function (o) { return o.p; }));
    var tones = pys.map(toneOf);
    var s = 12;

    var distinct = {};
    tones.forEach(function (t) { distinct[t] = 1; });
    s += Math.min(3, (Object.keys(distinct).length - 1) * 1.5);

    for (var i = 1; i < tones.length; i++) if (tones[i] === tones[i - 1]) s -= 3;

    var inis = pys.map(initialOf);
    for (var j = 1; j < inis.length; j++) {
      if (inis[j] && inis[j] === inis[j - 1]) s -= 2.5;
    }
    if (cands.length === 2 && finalOf(cands[0].p) === finalOf(cands[1].p)) s -= 2.5;

    return Math.max(0, Math.min(15, s));
  }

  function scoreZiyi(cands) {
    var q = cands.reduce(function (a, o) { return a + qOf(o); }, 0) / cands.length;
    var s = 10 * q;
    if (cands.length === 2 && cands[0].t === cands[1].t) s *= 0.85;
    return Math.max(0, Math.min(10, s));
  }

  function scoreZixing(cands) {
    var s = 10;
    var bs = cands.map(function (o) { return o.b; });
    if (bs.length === 2) s -= Math.min(4, Math.abs(bs[0] - bs[1]) * 0.3);
    if (bs.some(function (b) { return b <= 4; })) s -= 1.5;
    if (bs.some(function (b) { return b >= 24; })) s -= 1.5;
    return Math.max(0, Math.min(10, s));
  }

  /**
   * 生成候选名字
   * @param {Object} opts
   *   surname        姓氏（1–2 字）
   *   surnameStrokes 姓氏康熙笔画数组
   *   surnamePy      姓氏拼音（可空）
   *   gender         'm' | 'f' | 'a'
   *   birth          {y,m,d,h,mi,trueSolar,longitude,dayBoundary}
   *   nameCount      1 | 2
   *   limit          返回条数，默认 24
   *   forceElements  手动指定用神，覆盖自动判断
   */
  function suggest(opts) {
    var an = analyze(opts.birth);
    var st = an.strength;
    var fav = (opts.forceElements && opts.forceElements.length) ? opts.forceElements.slice() : st.favorite.slice();
    if (fav.length < 2) fav = [fav[0], st.pool[1] || fav[0]];

    var elements = [fav[0], fav[1]].concat(st.pool).filter(function (w, i, a) {
      return w && a.indexOf(w) === i;
    });

    var cands = pool(opts.gender || 'a', elements);
    if (cands.length < 4) {
      CharDB.list.forEach(function (o) {
        if (!cands.some(function (c) { return c.o.c === o.c; })) cands.push({ o: o, rank: 9 });
      });
    }

    var surname = opts.surname;
    var surnamePy = opts.surnamePy || '';
    var nameCount = opts.nameCount === 1 ? 1 : 2;
    var out = [], seenText = {};

    function evaluate(chars) {
      var text = surname + chars.map(function (o) { return o.c; }).join('');
      if (seenText[text]) return;
      seenText[text] = 1;

      var strokes = opts.surnameStrokes.concat(chars.map(function (o) { return o.b; }));
      var w = Shuli.wuge(strokes, nameCount);
      var b = {
        wuxing: scoreWuxing(chars, fav, elements),
        shuli: scoreShuli(w),
        yinlv: scoreYinlv(surnamePy, chars),
        ziyi: scoreZiyi(chars),
        zixing: scoreZixing(chars)
      };
      var total = b.wuxing + b.shuli + b.yinlv + b.ziyi + b.zixing;

      out.push({
        text: text,
        chars: chars,
        pinyin: (surnamePy ? surnamePy + ' ' : '') + chars.map(function (o) { return o.p; }).join(' '),
        wuge: w,
        total: Math.round(total * 10) / 10,
        breakdown: {
          wuxing: Math.round(b.wuxing * 10) / 10,
          shuli: Math.round(b.shuli * 10) / 10,
          yinlv: Math.round(b.yinlv * 10) / 10,
          ziyi: Math.round(b.ziyi * 10) / 10,
          zixing: Math.round(b.zixing * 10) / 10
        }
      });
    }

    if (nameCount === 1) {
      cands.forEach(function (c) { evaluate([c.o]); });
    } else {
      for (var i = 0; i < cands.length; i++) {
        for (var j = 0; j < cands.length; j++) {
          if (cands[i].o.c === cands[j].o.c) continue;
          evaluate([cands[i].o, cands[j].o]);
        }
      }
    }

    out.sort(function (a, b) { return b.total - a.total; });

    // 去重取样：同一首字最多 2 条，同一五行组合最多 3 条，避免整页雷同
    var perFirst = {}, perWx = {}, picked = [], limit = opts.limit || 24;
    for (var k = 0; k < out.length && picked.length < limit; k++) {
      var n = out[k];
      var f1 = n.chars[0].c;
      var wk = n.chars.map(function (o) { return o.w; }).join('');
      if ((perFirst[f1] || 0) >= 2) continue;
      if ((perWx[wk] || 0) >= 3) continue;
      perFirst[f1] = (perFirst[f1] || 0) + 1;
      perWx[wk] = (perWx[wk] || 0) + 1;
      picked.push(n);
    }

    return {
      analysis: an, favorite: fav, elements: elements,
      names: picked, total: out.length
    };
  }

  global.Naming = {
    analyze: analyze, suggest: suggest,
    toneOf: toneOf, initialOf: initialOf, finalOf: finalOf, plain: plain
  };
})(typeof window !== 'undefined' ? window : globalThis);