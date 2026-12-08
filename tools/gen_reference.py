# -*- coding: utf-8 -*-
"""生成四柱校核样本：以 lunar_python 的计算结果为标准答案。

用法：
    pip install lunar_python
    python tools/gen_reference.py            # 写入 tests/cases.json
    node tests/check.js                      # 逐条比对 assets/bazi.js

两种晚子时流派各出一份：
    sect2 → dayBoundary = 'midnight'（日柱算当天）
    sect1 → dayBoundary = 'zi'      （日柱算次日）
"""
import json, os, random, datetime
from lunar_python import Solar

random.seed(20261208)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'tests', 'cases.json')
PER_SECT_LIMIT = 400

sect1, sect2 = [], []


def add(y, m, d, h, mi):
    if len(sect2) >= PER_SECT_LIMIT:
        return
    s = Solar.fromYmdHms(y, m, d, h, mi, 0)
    e = s.getLunar().getEightChar()
    base = {"y": y, "m": m, "d": d, "h": h, "mi": mi}

    e.setSect(2)
    sect2.append(dict(base, year=e.getYear(), month=e.getMonth(),
                      day=e.getDay(), time=e.getTime()))
    e.setSect(1)
    sect1.append(dict(base, year=e.getYear(), month=e.getMonth(),
                      day=e.getDay(), time=e.getTime()))


# 1) 随机日期，覆盖 1901–2099
for _ in range(160):
    add(random.randint(1901, 2099), random.randint(1, 12), random.randint(1, 28),
        random.randint(0, 23), random.choice([0, 5, 17, 30, 45, 59]))

# 2) 十二节前后各两天（年柱/月柱最容易出错的地方）
for y in range(1950, 2041, 9):
    for md in [(1, 5), (2, 4), (3, 5), (4, 5), (5, 5), (6, 5), (7, 7),
               (8, 7), (9, 7), (10, 8), (11, 7), (12, 7)]:
        for delta in (-2, -1, 0, 1, 2):
            dt = datetime.date(y, md[0], md[1]) + datetime.timedelta(days=delta)
            for h, mi in ((0, 0), (10, 30), (12, 0), (23, 15)):
                add(dt.year, dt.month, dt.day, h, mi)

# 3) 子时边界
for _ in range(40):
    y, m, d = random.randint(1960, 2030), random.randint(1, 12), random.randint(1, 28)
    for h, mi in ((0, 0), (0, 59), (22, 59), (23, 0), (23, 59)):
        add(y, m, d, h, mi)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({"sect2": sect2, "sect1": sect1},
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('已写入', os.path.normpath(OUT), '| sect2', len(sect2), '| sect1', len(sect1))