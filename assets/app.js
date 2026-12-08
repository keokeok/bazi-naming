/*!
 * app.js — 界面逻辑
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var WX_LIST = ['木', '火', '土', '金', '水'];

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // ---------- 初始化 ----------

  function init() {
    var now = new Date();
    var d = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    $('birthDate').value = d;
    $('birthTime').value = '12:00';

    $('surname').addEventListener('input', syncStroke);

    $('form').addEventListener('submit', function (e) {
      e.preventDefault();
      run();
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function syncStroke() {
    var s = $('surname').value.trim();
    var hint = $('strokeHint');
    if (!s) { hint.textContent = ''; return; }
    var st = window.SurnameDB.strokes(s);
    if (st) {
      $('stroke').value = st.reduce(function (a, b) { return a + b; }, 0);
      hint.textContent = '（' + s + ' ' + st.join('+') + ' 画）';
    } else {
      hint.textContent = '（未收录，请手填）';
    }
  }

  // ---------- 主流程 ----------

  function run() {
    var msg = $('msg');
    msg.textContent = '';

    var surname = $('surname').value.trim();
    var strokeVal = parseInt($('stroke').value, 10);
    var dateVal = $('birthDate').value;
    var timeVal = $('birthTime').value;

    if (!surname) { msg.textContent = '请填写姓氏'; return; }
    if (!dateVal || !timeVal) { msg.textContent = '请填写完整的出生日期与时间'; return; }

    var strokes = window.SurnameDB.strokes(surname);
    if (!strokes) {
      if (!strokeVal || strokeVal < 1) { msg.textContent = '该姓氏未收录，请手动填写康熙笔画'; return; }
      strokes = surname.length === 2 ? [Math.ceil(strokeVal / 2), Math.floor(strokeVal / 2)] : [strokeVal];
    }
    if (strokes.length !== surname.length) {
      msg.textContent = '姓氏字数与笔画数不匹配，请手动填写单字笔画后再试';
      return;
    }

    var dp = dateVal.split('-').map(Number);
    var tp = timeVal.split(':').map(Number);
    var lonRaw = $('longitude').value.trim();
    var longitude = lonRaw === '' ? null : parseFloat(lonRaw);
    if (longitude !== null && (isNaN(longitude) || longitude < 70 || longitude > 140)) {
      msg.textContent = '经度应在 70–140 之间';
      return;
    }

    var birth = {
      y: dp[0], m: dp[1], d: dp[2], h: tp[0], mi: tp[1],
      trueSolar: longitude !== null,
      longitude: longitude,
      dayBoundary: $('dayBoundary').value
    };

    var surnamePy = '';
    var rec = window.SurnameDB.get(surname);
    if (rec) surnamePy = rec.p;

    var result;
    try {
      result = window.Naming.suggest({
        surname: surname,
        surnameStrokes: strokes,
        surnamePy: surnamePy,
        gender: $('gender').value,
        nameCount: parseInt($('nameCount').value, 10),
        birth: birth,
        limit: 24
      });
    } catch (err) {
      msg.textContent = err.message || '排盘失败，请检查出生时间';
      return;
    }

    render(result, surname, birth);
    $('output').hidden = false;
    $('output').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- 渲染 ----------

  function render(r, surname, birth) {
    renderChart(r.analysis.chart, birth);
    renderWuxing(r.analysis, r.favorite);
    renderNames(r, surname);
  }

  function renderChart(ch, birth) {
    var roles = [['year', '年柱'], ['month', '月柱'], ['day', '日柱'], ['hour', '时柱']];
    var html = roles.map(function (pair) {
      var k = pair[0], name = pair[1];
      var p = ch.pillars[k];
      return '<div class="pillar' + (k === 'day' ? ' day' : '') + '">' +
        '<div class="role">' + name + '</div>' +
        '<div class="gz">' +
        '<span class="g wx-' + p.ganWx + '">' + p.ganName + '</span>' +
        '<span class="z wx-' + p.zhiWx + '">' + p.zhiName + '</span>' +
        '</div>' +
        '<div class="ss">' + p.shiShen + '</div>' +
        '<div class="ny">' + p.naYin + '</div>' +
        '<div class="cang">藏干 ' + p.cangGan.map(function (c) { return c.gan; }).join('') + '</div>' +
        '</div>';
    }).join('');
    $('pillars').innerHTML = html;

    var bits = [];
    bits.push('属' + ch.zodiac);
    bits.push('生于「' + ch.monthJie + '」之后');
    if (ch.nextJie) bits.push('下一节 ' + ch.nextJie.name + ' ' + ch.nextJie.m + '/' + ch.nextJie.d + ' ' +
      pad(ch.nextJie.h) + ':' + pad(ch.nextJie.mi));
    if (ch.solarTime.adj) bits.push('真太阳时 ' + pad(ch.solarTime.h) + ':' + pad(ch.solarTime.mi));
    if (birth.dayBoundary === 'zi') bits.push('子初换日');
    $('chartMeta').textContent = bits.join(' · ');
  }

  function renderWuxing(an, fav) {
    var wx = an.wuxing, st = an.strength;
    var max = Math.max.apply(null, WX_LIST.map(function (w) { return wx.pct[w]; }));

    $('wuxing').innerHTML = WX_LIST.map(function (w) {
      var p = wx.pct[w];
      var wPct = max > 0 ? (p / max) * 100 : 0;
      return '<div class="wx-row">' +
        '<span class="label wx-' + w + '">' + w + ' ' + p.toFixed(1) + '%</span>' +
        '<span class="bar"><i class="wx-bg-' + w + '" style="width:' + wPct.toFixed(1) + '%"></i></span>' +
        '<span class="val">' + wx.score[w].toFixed(2) + '</span>' +
        '</div>';
    }).join('');

    var lines = [];
    lines.push('日主 <b class="wx-' + st.dayMaster + '">' + an.chart.dayMaster.gan + '（' + st.dayMaster + '）</b>，' +
      an.chart.dayMaster.yinYang + '干，判为 <b>' + st.label + '</b>（同类占比 ' + (st.ratio * 100).toFixed(0) + '%）。');
    if (st.missing.length) {
      lines.push('八字中不见 ' + st.missing.map(function (w) { return '<b class="wx-' + w + '">' + w + '</b>'; }).join('、') + '。');
    }
    lines.push('喜用五行取 <b class="wx-' + fav[0] + '">' + fav[0] + '</b>' +
      (fav[1] ? '、<b class="wx-' + fav[1] + '">' + fav[1] + '</b>' : '') +
      '，取名优先用这两行的字。');
    lines.push('注：五行统计按「天干计权 + 地支拆藏干 + 月支加倍」估算，不同流派系数不同；喜用神也只做了强弱一途，未论调候与格局。');

    $('verdict').innerHTML = lines.join('<br>');
  }

  function renderNames(r, surname) {
    $('nameMeta').textContent = '共评估 ' + r.total + ' 组组合，按综合分排出前 ' + r.names.length + ' 个。' +
      '喜用：' + r.favorite.join('、');

    $('names').innerHTML = r.names.map(function (n, i) {
      var tags = n.chars.map(function (o) {
        return '<span class="tag wx wx-' + o.w + '">' + o.c + ' · ' + o.w + '</span>';
      }).join('');
      tags += n.chars.map(function (o) {
        return '<span class="tag tone">' + o.t + '</span>';
      }).join('');

      var w = n.wuge;
      function cell(label, s) {
        return '<span title="' + esc(s.text) + '"><i class="dot ' + s.ji + '"></i>' + label + ' ' + s.n + ' ' + s.ji + '</span>';
      }
      var wugeHtml = cell('天', w.tian) + cell('人', w.ren) + cell('地', w.di) + cell('外', w.wai) + cell('总', w.zong);

      var meaning = n.chars.map(function (o) {
        return '<i>' + o.c + '</i> ' + esc(o.m);
      }).join('　');

      var b = n.breakdown;
      return '<article class="name-card' + (i === 0 ? ' top' : '') + '">' +
        '<div class="nc-head">' +
        '<div><div class="nc-name">' + esc(n.text) + '</div>' +
        '<div class="nc-py">' + esc(n.pinyin) + '</div></div>' +
        '<div class="nc-score"><b>' + n.total.toFixed(1) + '</b><span>综合分</span></div>' +
        '</div>' +
        '<div class="tags">' + tags + '</div>' +
        '<div class="wuge">' + wugeHtml + '</div>' +
        '<div class="sancai">三才 ' + w.sancai.text + '（' + w.sancai.wx + '）' +
        '<b class="lv-' + w.sancai.level + '">' + w.sancai.level + '</b> · ' + w.sancai.comment + '</div>' +
        '<div class="meaning">' + meaning + '</div>' +
        '<details class="break"><summary>评分明细</summary>' +
        '<div class="break-grid">' +
        '<div><b>五行契合</b>' + b.wuxing.toFixed(1) + ' / 40</div>' +
        '<div><b>五格数理</b>' + b.shuli.toFixed(1) + ' / 25</div>' +
        '<div><b>音律</b>' + b.yinlv + ' / 15</div>' +
        '<div><b>字义</b>' + b.ziyi + ' / 10</div>' +
        '<div><b>字形</b>' + b.zixing + ' / 10</div>' +
        '</div></details>' +
        '</article>';
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', init);
})();