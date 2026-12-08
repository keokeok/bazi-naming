# -*- coding: utf-8 -*-
"""编译节气数据：把 lunar_python 的 24 节气时刻（北京时间）压成前端可查表的 JS 文件。

输出 assets/solarterms.js：
  BaziSolarTerms = { from: 1900, to: 2100, data: { 1900: "DDHHMM,DDHHMM,..." } }
  每年 24 段，顺序固定为：
  小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至
  小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至
  月份由序号推出（第 i 段属于 floor(i/2)+1 月）。
"""
import json
from lunar_python import Solar

NAMES = ['小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
         '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑',
         '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至']

Y0, Y1 = 1900, 2100


def table_for(year):
    """返回 {节气名: Solar}，只保留落在 year 公历年内的时刻"""
    got = {}
    for probe in (year - 1, year, year + 1):
        for m in (1, 6, 12):
            try:
                t = Solar.fromYmdHms(probe, m, 15, 12, 0, 0).getLunar().getJieQiTable()
            except Exception:
                continue
            for k, v in t.items():
                name = k[-2:] if not k.isascii() else None
                if k in NAMES:
                    name = k
                elif k.isascii():
                    # pinyin key 形如 LI_CHUN，结尾前一个词
                    continue
                else:
                    continue
                if v.getYear() == year and name in NAMES:
                    got[name] = v
    return got


lines = []
missing = []
for y in range(Y0, Y1 + 1):
    t = table_for(y)
    if len(t) != 24:
        missing.append((y, len(t)))
    seg = []
    for i, name in enumerate(NAMES):
        v = t.get(name)
        if v is None:
            seg.append('000000')
            continue
        seg.append('%02d%02d%02d%02d' % (v.getDay(), v.getHour(), v.getMinute(), v.getSecond()))
    lines.append('    %d: "%s"' % (y, ','.join(seg)))

out = []
out.append('/*!')
out.append(' * solarterms.js — 二十四节气时刻表（北京时间 UTC+8），' + str(Y0) + '–' + str(Y1))
out.append(' *')
out.append(' * 数据来源：由 lunar_python（寿星天文历算法）批量导出后压缩，')
out.append(' * 生成脚本见 tools/build_solarterms.py。每段格式 DDHHMMSSSS，24 段固定顺序：')
out.append(' * 小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至')
out.append(' * 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至')
out.append(' * 第 i 段所属月份 = floor(i/2)+1。')
out.append(' */')
out.append('(function (global) {')
out.append("  'use strict';")
out.append('  var FROM = %d, TO = %d;' % (Y0, Y1))
out.append('  var NAMES = ' + json.dumps(NAMES, ensure_ascii=False) + ';')
out.append('  var DATA = {')
out.append(',\n'.join(lines))
out.append('  };')
out.append('')
out.append('  function pad2(n) { return (n < 10 ? \'0\' : \'\') + n; }')
out.append('')
out.append('  /**')
out.append('   * 取某年某节气（0=小寒 … 23=冬至）的发生时刻')
out.append('   * @returns {{y:number,m:number,d:number,h:number,mi:number,name:string}|null}')
out.append('   */')
out.append('  function term(year, index) {')
out.append('    var row = DATA[year];')
out.append('    if (!row) return null;')
out.append('    var seg = row.split(\',\')[index];')
out.append('    if (!seg || seg === \'000000\') return null;')
out.append('    return {')
out.append('      y: year, m: Math.floor(index / 2) + 1,')
out.append('      d: parseInt(seg.substr(0, 2), 10),')
out.append('      h: parseInt(seg.substr(2, 2), 10),')
out.append('      mi: parseInt(seg.substr(4, 2), 10),')
out.append('      name: NAMES[index]')
out.append('    };')
out.append('  }')
out.append('')
out.append('  /** 某年全部 24 个节气 */')
out.append('  function yearTerms(year) {')
out.append('    var list = [];')
out.append('    for (var i = 0; i < 24; i++) { var t = term(year, i); if (t) list.push(t); }')
out.append('    return list;')
out.append('  }')
out.append('')
out.append('  function key(t) {')
out.append('    return t.y * 100000000 + t.m * 1000000 + t.d * 10000 + t.h * 100 + t.mi;')
out.append('  }')
out.append('')
out.append('  global.BaziSolarTerms = {')
out.append('    FROM: FROM, TO: TO, NAMES: NAMES,')
out.append('    term: term, yearTerms: yearTerms, key: key, pad2: pad2')
out.append('  };')
out.append('})(typeof window !== \'undefined\' ? window : globalThis);')
out.append('')

open('../assets/solarterms.js', 'w', encoding='utf-8').write('\n'.join(out))
print('写入完成，年份', Y0, '-', Y1, '缺项年份:', missing[:10], '共', len(missing))
