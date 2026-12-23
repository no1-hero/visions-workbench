"""Read-only regression cases from actual decoded Tactician records; no packs are written."""
import copy
import os
import runpy
import unittest
from pathlib import Path

M=runpy.run_path(str(Path(__file__).with_name('check-wotv-edit-pack.py')))
TIFA='UN_FF7_P_TIFA'
TEST=TIFA+'_TEST'
SKILL='SK_FF7_TIFA_M_2'
TEST_SKILL=SKILL+'_TEST'
TEST_UNIT='UN_PRS5_P_JOKT'


class Checker(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b=M['Baseline'](os.environ['WOTV_CHECKER_LAUNCHER'],os.environ.get('WOTV_CHECKER_ENGLISH'))
        cls.panels=cls.b.rows['UnitAbilityBoard',TIFA]['panels']

    def empty(self):
        return dict(title='Test fixture',author='Checker QA',notes='Not a proposed balance edit',
                    changes=[],new_rows=[],text=[])

    def test_pack_requires_no_author_metadata(self):
        pack=self.tifa()
        pack.pop('author')
        self.assertEqual(M['validate'](pack,self.b),[])
        pack['unexpected']=True
        self.assertTrue(any(e['code']=='format' for e in M['validate'](pack,self.b)))

    def tifa(self):
        p=self.empty()
        board=copy.deepcopy(self.panels)
        seen=0
        for panel in board:
            if panel.get('value')==SKILL:
                panel['value']=TEST_SKILL
                seen+=1
        self.assertGreater(seen,0)
        p['new_rows']=[dict(table='Unit',copy_of=TIFA,iname=TEST),
                       dict(table='UnitAbilityBoard',copy_of=TIFA,iname=TEST,panels=board),
                       dict(table='Skill',copy_of=SKILL,iname=TEST_SKILL,range_l=2)]
        return p

    def assert_code(self,p,c):
        errors=M['validate'](p,self.b)
        self.assertIn(c,{x['code'] for x in errors},errors)

    def test_hit_barrier_accepts_unobserved_values(self):
        unit='UN_FF7_P_AERT'
        skill='SK_FF7_AERT_M_3'
        copy_unit=unit+'_TEST'
        copy_skill=skill+'_TEST'
        original=self.b.rows['Skill',skill]['barrier']
        board=copy.deepcopy(self.b.rows['UnitAbilityBoard',unit]['panels'])
        slots=[row for row in board if row.get('value')==skill]
        self.assertEqual(len(slots),1)
        slots[0]['value']=copy_skill
        p=self.empty()
        p['new_rows']=[
            dict(table='Unit',copy_of=unit,iname=copy_unit),
            dict(table='UnitAbilityBoard',copy_of=unit,iname=copy_unit,panels=board),
            dict(table='Skill',copy_of=skill,iname=copy_skill,barrier=dict(original,ecut=50,val=4)),
        ]
        self.assertEqual(M['validate'](p,self.b),[])
        self.assertEqual((original['ecut'],original['val'],original['scut']),(35,3,15))
        for field,value in [('ecut',51),('val',5),('tar',2),('type',5),('scut',20)]:
            with self.subTest(field=field):
                case=copy.deepcopy(p)
                case['new_rows'][2]['barrier'][field]=value
                self.assertEqual(M['validate'](case,self.b),[])

    def test_01_real_tifa_clone(self):
        self.assertEqual(M['validate'](self.tifa(),self.b),[])
        self.assertEqual(self.b.rows['Skill',SKILL]['range_l'],1)

    def test_02_stale_before(self):
        p=self.empty()
        p['changes']=[dict(table='Unit',iname=TEST_UNIT,field='/status/0/hp',before=0,after=100)]
        self.assert_code(p,'stale_before')

    def test_03_exact_test_before(self):
        p=self.empty()
        hp=self.b.rows['Unit',TEST_UNIT]['status'][0]['hp']
        p['changes']=[dict(table='Unit',iname=TEST_UNIT,field='/status/0/hp',before=hp,after=hp+1)]
        self.assertEqual(M['validate'](p,self.b),[])

    def test_04_original_cannot_be_changed(self):
        p=self.tifa()
        p['changes']=[dict(table='Skill',iname=SKILL,field='range_l',before=1,after=2)]
        self.assert_code(p,'protected_baseline')

    def test_05_table_scope_and_delete(self):
        p=self.tifa()
        p['new_rows'].append(dict(table='Shop',iname='SHOP_TEST',copy_of='SHOP_A'))
        self.assert_code(p,'new_row')
        p=self.tifa()
        p['delete_rows']=[dict(table='Job',iname='JB_FF7_TIFA')]
        self.assert_code(p,'format')

    def test_06_dangling_link(self):
        p=self.tifa()
        for q in p['new_rows'][1]['panels']:
            if q.get('value')==TEST_SKILL:
                q['value']='SK_QA_NOT_IN_LAUNCHER'
        self.assert_code(p,'reference')

    def test_07_no_silent_cross_unit_cost(self):
        p=self.tifa()
        q=next(q for q in p['new_rows'][1]['panels'] if q.get('open_item_id','').endswith('_WIND'))
        q['open_item_id']=q['open_item_id'].replace('_WIND','_WATER')
        self.assert_code(p,'board_cost')

    def test_08_unobserved_value_is_not_illegal(self):
        p=self.tifa()
        p['new_rows'][2]['range_l']=200000
        self.assertEqual(M['validate'](p,self.b),[])

    def test_09_broken_clone_source_and_row_collision(self):
        p=self.tifa()
        p['new_rows'][2]['copy_of']='SK_QA_NOT_IN_LAUNCHER'
        self.assert_code(p,'new_row')
        p=self.tifa()
        p['new_rows'].append(copy.deepcopy(p['new_rows'][2]))
        self.assert_code(p,'new_row')

    def add_effect(self,p,name):
        for q in p['new_rows'][1]['panels']:
            v=q.get('value','')
            if isinstance(v,str) and v.startswith('BUFF_'):
                q['value']=name+'_TEST'
                break
        else:
            self.fail('Tifa baseline has no native buff panel')
        p['new_rows'].append(dict(table='Buff',iname=name+'_TEST',copy_of=name))

    def test_10_condition_pair_positive_wrong_and_missing(self):
        # Select a real condition with no unsupported reference on either copied row.
        for t,n in self.b.rows:
            if t!='BuffCustomCondition' or ('Buff',n) not in self.b.rows:
                continue
            if 'content_condtions' not in self.b.rows[t,n]:
                continue
            p=self.tifa()
            self.add_effect(p,n)
            last=dict(table=t,copy_of=n,iname=n+'_TEST')
            p['new_rows'].append(last)
            if not M['validate'](p,self.b):
                break
        else:
            self.fail('No usable real conditional fixture was found')
        p['new_rows'].pop()
        self.assert_code(p,'native_record')
        p['new_rows'].append(dict(last,iname=n+'_WRONG'))
        self.assert_code(p,'native_record')
        p['new_rows'].pop()
        buf=p['new_rows'][-1]
        buf['conds']=[21]
        # Remove or change any source continues-25 for the ordinary condition case.
        original=self.b.rows['Buff',n]
        if original.get('continues') and 25 in original['continues']:
            buf['continues']=[21]
        self.assertEqual(M['validate'](p,self.b),[])
        rows={}
        check=M['native_record_errors']
        self.assertTrue(check('Buff',{'iname':'COPY','continues':[25]},rows))
        self.assertFalse(check('Buff',{'iname':'COPY','continues':[25]},{('BuffCustomCondition','COPY'):{'iname':'COPY'}}))

    def test_11_distance_positive_and_missing(self):
        name='BUFF_FFX2_LBLN_M_01_1'
        p=self.tifa()
        self.add_effect(p,name)
        self.assertEqual(M['validate'](p,self.b),[])
        src=self.b.rows['Buff',name]
        i=next(i for i in range(1,9) if src.get(f'type{i}') in (364,365))
        p['new_rows'][-1][f'id{i}']='SKE_QA_NOT_IN_LAUNCHER'
        self.assert_code(p,'native_record')
        self.assertFalse(M['native_record_errors']('Buff',{'iname':'COPY','type1':364},{}))

    def test_12_english_before_and_known_test_name(self):
        p=self.empty()
        if not self.b.english:
            p['text']=[dict(key='UnitName:'+TEST_UNIT,before='Joker (TEST)',after='Joker QA (TEST)')]
            self.assert_code(p,'locale_unverified')
            return
        key='UnitName:'+TEST_UNIT
        self.assertIn(key,self.b.english)
        p['text']=[dict(key=key,before=self.b.english[key],after='Joker QA (TEST)')]
        self.assertEqual(M['validate'](p,self.b),[])
        p['text'][0]['before']+=' stale'
        self.assert_code(p,'stale_before')

    def test_13_duplicate_json_and_strict_equality(self):
        with self.assertRaisesRegex(ValueError,'duplicate JSON key'):
            M['decode'](b'{"before": 1, "before": 2}')
        self.assertFalse(M['exact'](True,1))
        self.assertFalse(M['exact'](1.0,1))
        self.assertTrue(M['exact']({'a':2,'b':3},{'b':3,'a':2}))

    def test_14_unattached_new_rows_remain_exportable(self):
        p=self.tifa()
        p['new_rows'].append(dict(table='Skill',copy_of=SKILL,iname='SK_QA_ORPHAN_TEST',range_l=2))
        self.assertEqual(M['validate'](p,self.b),[])

    def test_15_exact_base_board_required(self):
        p=self.tifa()
        p['new_rows'].pop(1)
        self.assert_code(p,'board_pair')

    def test_16_overlapping_paths_and_field_deletion(self):
        p=self.empty()
        s=self.b.rows['Unit',TEST_UNIT]['status'][0]
        after=dict(s,hp=s['hp']+1)
        p['changes']=[dict(table='Unit',iname=TEST_UNIT,field='/status/0',before=s,after=after),
                      dict(table='Unit',iname=TEST_UNIT,field='/status/0/hp',before=s['hp'],after=s['hp']+2)]
        self.assert_code(p,'change')
        p['changes'].pop()
        del after['hp']
        self.assert_code(p,'change')


    def test_17_two_test_units_cannot_share_a_new_edited_record(self):
        p=self.tifa()
        second=TEST+'_2'
        board=copy.deepcopy(p['new_rows'][1]['panels'])
        p['new_rows'] += [dict(table='Unit',copy_of=TIFA,iname=second),
                         dict(table='UnitAbilityBoard',copy_of=TIFA,iname=second,panels=board)]
        errors=M['validate'](p,self.b)
        self.assertEqual([(x['code'],x['at']) for x in errors],[('test_ownership','new_rows[2]')])
        self.assertIn(TEST_SKILL,errors[0]['detail'])
        self.assertIn(second,errors[0]['detail'])
        second_skill=TEST_SKILL+'_2'
        for panel in board:
            if panel.get('value')==TEST_SKILL:
                panel['value']=second_skill
        p['new_rows'].append(dict(table='Skill',copy_of=SKILL,iname=second_skill,range_l=2))
        self.assertEqual(M['validate'](p,self.b),[])
        self.assertEqual(self.b.rows['Skill',SKILL]['range_l'],1)

    def test_18_geometry_selectors_are_native_shape_codes_not_distances(self):
        p=self.tifa()
        p['new_rows'][2].pop('range_l')
        p['new_rows'][2]['range_s']=11
        self.assertTrue(any(t=='Skill' and row.get('range_s')==11 for (t,_),row in self.b.rows.items()))
        self.assertEqual(M['validate'](p,self.b),[])
        p['new_rows'][2]['range_s']=2
        self.assertEqual(M['validate'](p,self.b),[])
        self.assertEqual(self.b.rows['Skill',SKILL]['range_s'],0)

    def test_19_action_board_slot_does_not_require_donor_role(self):
        p=self.tifa()
        board=p['new_rows'][1]['panels']
        p['new_rows'].pop()
        for candidate in ('SK_FF7_TIFA_P_1','SK_FF7_TIFA_S_3','SK_FF7_TIFA_M_1'):
            for panel,source in zip(board,self.panels):
                if source.get('value')==SKILL:
                    panel['value']=candidate
            self.assertEqual(M['validate'](p,self.b),[])

    def test_20_buff_assignment_does_not_require_donor_lane(self):
        p=self.tifa()
        receiving='SK_FF7_TIFA_M_3'
        original=self.b.rows['Skill',receiving]
        board=p['new_rows'][1]['panels']
        for panel,source in zip(board,self.panels):
            if source.get('value')==SKILL:
                panel['value']=SKILL
            if source.get('value')==receiving:
                panel['value']=receiving+'_TEST'
        p['new_rows'][2]=dict(table='Skill',copy_of=receiving,iname=receiving+'_TEST')
        for donor in ('BUFF_FF7_TIFA_P_1','BUFF_FF7_TIFA_S_3','BUFF_FF7_TIFA_S_2'):
            new=copy.deepcopy(original['t_buffs']); new[0]=donor+'_TEST'
            p['new_rows'][2]['t_buffs']=new
            p['new_rows'][3:]=[dict(table='Buff',copy_of=donor,iname=donor+'_TEST')]
            self.assertEqual(M['validate'](p,self.b),[])
        self.assertNotIn('_TEST',original['t_buffs'][0])

if __name__=='__main__':
    unittest.main(verbosity=2)
