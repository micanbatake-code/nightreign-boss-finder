"""Source-to-data audit. Expects saved wiki HTML named lords, deep, raid and events."""
import json
from pathlib import Path
import re
import sys

from lxml import html

directory = Path(sys.argv[1])
pages = {name: html.parse(str(directory / name)) for name in ('lords', 'deep', 'raid', 'events')}
data = json.loads((Path(__file__).resolve().parents[1] / 'boss-data.json').read_text())
lords = {lord['id']: lord for lord in data['nightlords']}

def text(element):
    return ' '.join(element.text_content().split())

def fold(page, index):
    return pages[page].xpath(f'//*[@id="ac-{index}"]')[0]

def table(page, heading):
    return next(t for t in pages[page].xpath('//*[@id="body"]//table') if heading in text(t.xpath('.//tr')[0]))

def rows(table):
    """Expand merged cells across rows and columns, preserving line breaks as separators."""
    pending = {}
    for tr in table.xpath('.//tr'):
        row = {column: value for column, (_, value) in pending.items()}
        pending = {column: (remaining - 1, value)
                   for column, (remaining, value) in pending.items() if remaining > 1}
        column = 0
        for cell in tr.xpath('./th|./td'):
            while column in row:
                column += 1
            for br in cell.xpath('.//br'):
                br.tail = ' / ' + (br.tail or '')
            value = text(cell)
            for _ in range(int(cell.get('colspan', 1))):
                row[column] = value
                if int(cell.get('rowspan', 1)) > 1:
                    pending[column] = (int(cell.get('rowspan')) - 1, value)
                column += 1
        yield [row[column] for column in sorted(row)]

def day_ids(field, value):
    by_name = {labels[-1]: id_ for id_, labels in data[field].items()}
    by_name.update({'ティビアの呼び船': 'mariner', '神肌の貴種＆使徒': 'godskin'})
    return [by_name[re.sub(r'\(DLC導入後\)$', '', name)] for name in value.split(' / ')]

def lord_id(value):
    if 'ハルモニア' in value:
        return 'balancers'
    if 'ストラゲス' in value:
        return 'straghess'
    return next(id_ for id_, lord in lords.items() if lord['name'] in value)

def night_pairs(id_, field='nights'):
    return {(first, second) for first, seconds in lords[id_].get(field, {}).items() for second in seconds}

# The detailed schedule and Nameless witnesses are inside the collapsed markup.
regular_table = list(rows(fold('lords', 0).xpath('.//table')[0]))
regular = {(lord_id(name), first, second) for name, d1, d2 in regular_table[2:-1]
           for first in day_ids('day1', d1) for second in day_ids('day2', d2)}
base = {id_ for id_, lord in lords.items() if not lord.get('requiresDlc') and id_ != 'nameless'}
confirmed_regular = {(id_, first, second) for id_ in base for first, second in night_pairs(id_)}
nameless_table = list(rows(fold('lords', 1).xpath('.//table')[0]))
assert {(day_ids('day1', d1)[0], day_ids('day2', d2)[0])
        for d1, d2, *_ in nameless_table[2:]} == night_pairs('nameless')
assert len(night_pairs('nameless')) == 36
assert len(regular) == 85
dlc_observed = {(lord_id(name), first, second) for name, d1, d2 in regular_table[2:-1]
                for first in day_ids('day1', d1) for label in d2.split(' / ') if '(DLC導入後)' in label
                for second in day_ids('day2', label)}
assert dlc_observed == {(id_, first, second) for id_ in base for first, second in night_pairs(id_, 'dlcObservedNights')}
assert len(dlc_observed) == 4

# Reconcile positive pairs in the two secondary tables with omissions in the detailed table.
pending = {(lord_id(name), day_ids('day1', d1)[0], day_ids('day2', d2)[0])
           for d1, d2, name, _ in nameless_table[2:] if name != '－'}
for d1, d2, targets, _ in list(rows(fold('lords', 3).xpath('.//table')[0]))[2:]:
    pending.update((lord_id(name), day_ids('day1', d1)[0], day_ids('day2', d2)[0])
                   for name in targets.split('/') if name != 'ナメレス')
assert confirmed_regular == regular | pending
assert len(confirmed_regular - regular) == 6

overview = list(rows(table('lords', '選択名')))
dlc_lords = {id_ for id_, lord in lords.items() if lord.get('requiresDlc')}
for _, name, _, _, d1, d2, *_ in overview[1:]:
    id_ = lord_id(name)
    if id_ in dlc_lords:
        assert night_pairs(id_) == {(first, second) for first in day_ids('day1', d1) for second in day_ids('day2', d2)}

day1_table = list(rows(fold('lords', 2).xpath('.//table')[0]))
for d1, targets, _ in day1_table[1:]:
    for first in day_ids('day1', d1):
        assert {id_ for id_, lord in lords.items() if id_ != 'nameless' and first in lord['nights']} == {
            lord_id(target) for target in targets.split(' / ')
        }
assert sum(len(day_ids('day1', first)) for first, *_ in day1_table[1:]) == 18

raid_table = list(rows(table('raid', 'イベント名')))
event_table = list(rows(table('events', 'イベント名')))
raid_ids = {label: id_ for id_, label in data['raids'].items()}
event_ids = {label: id_ for id_, label in data['events'].items()}
for label, targets, _ in raid_table[1:]:
    id_ = raid_ids[label]
    if id_ not in data['nonFilteringRaids']:
        assert {lord_id(target) for target in targets.split(' / ')} == {
            lord['id'] for lord in lords.values() if id_ in lord['raids']
        }
assert {raid_ids[label] for label,*_ in list(rows(fold('raid', 0).xpath('.//table')[0]))[1:]} == set(data['nonFilteringRaids'])
for label, targets, _ in event_table[1:]:
    if label in event_ids:
        assert {lord_id(target) for target in targets.split(' / ')} == {
            lord['id'] for lord in lords.values() if event_ids[label] in lord['events']
        }

# Every cell in the combined reverse lookup is compared to the lord-origin tables.
abbreviations = {'グラディ':'gladius', 'エデレ':'edele', 'グノス':'gnoster',
                 'マリス':'maris', 'リブラ':'libra', 'フルゴ':'fulghor', 'カリゴ':'caligo'}
conditions = ['omen', 'pest', 'augur', 'beast', 'faction', 'frenzy', 'tower', 'meteor', 'mausoleum', 'threat']
matrix = list(rows(fold('lords', 4).xpath('.//table')[0]))[2:]
disagreements = set()
for d1, *cells in matrix:
    first = day_ids('day1', d1)[0]
    for index, (id_, cell) in enumerate(zip(conditions, cells[:4] + cells[5:], strict=True)):
        field = 'raids' if index < 4 else 'events'
        forward = {id2 for id2 in base if first in lords[id2]['nights'] and id_ in lords[id2][field]}
        reverse = {abbreviations[item] for item in cell.split(' / ') if item}
        assert not reverse - forward, (first, id_, reverse, forward)
        disagreements.update((id2, id_, first) for id2 in forward - reverse)
assert len(matrix) * len(conditions) == 140
assert disagreements == {(id_, raid, first) for id_, lord in lords.items()
                        for raid, cases in lord.get('raidObservations', {}).items() for first in cases}
ambiguity_rows = list(rows(fold('lords', 3).xpath('.//table')[0]))[2:]
augur_examples = {(day_ids('day1', first)[0], day_ids('day2', second)[0])
                  for first, second, _, note in ambiguity_rows
                  if any('兆し' in fragment and fragment.endswith('➡グノ') for fragment in note.split(' / '))}
assert {(first, second) for first, seconds in lords['gnoster']['raidObservations']['augur'].items()
        for second in seconds} == {(first, second) for first, second in augur_examples
                                    if ('gnoster', 'augur', first) in disagreements}

threat_table = list(rows(table('events', '追加ボス')))
observations = {}
for name, day, area, first, _ in threat_table[1:]:
    id_ = lord_id(name)
    if '深き夜限定' in area and 'threat' not in lords[id_]['events']:
        field = 'day1' if day == '1日目' else 'day2'
        first = first.replace('神肌の使徒＆神肌の貴種', '神肌の貴種＆神肌の使徒')
        observations[id_] = {field: day_ids(field, first)[0]}
assert observations == data['eventExceptions']['threat']

assert '全ての標的で発生する可能性' in text(fold('lords', 4))
assert 'マルチプレイの場合' in text(pages['deep'].xpath('//*[@id="body"]')[0])
assert '山嶺・ノクラテオ時の亜人と山嶺・腐れ森時の鈴玉はナメレス無し' in text(fold('lords', 2))
assert len(fold('deep', 0).xpath('.//a')) == 5

print(f'wiki照合 OK · 通常日程 {len(regular)}件＋別表 {len(confirmed_regular - regular)}件、ナメレス {len(night_pairs("nameless"))}件、'
      f'DLC日程 {sum(len(night_pairs(id_)) for id_ in dlc_lords)}件、DAY 01逆引き18種、'
      f'襲撃・突発の逆引き140セル（差異{len(disagreements)}）、大空洞の突発例{len(observations)}件')
