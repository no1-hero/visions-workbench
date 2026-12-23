import os
import unittest

from wotv_record_relationships import Index


class Relationships(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index=Index(os.environ['WOTV_CHECKER_LAUNCHER'])

    def test_exact_healing_wind_direction_and_lane(self):
        skill='SK_LB_FF7_AERT'; heal='BUFF_LB_FF7_AERT_1'
        report=self.index.query('Skill',skill)
        self.assertEqual([(e['role'],e['target_id']) for e in report['outgoing']],
                         [('Target effect',heal),('Target effect','BUFF_LB_FF7_AERT_2')])
        self.assertEqual([(e['source_id'],e['role']) for e in report['used_by']],
                         [('UN_FF7_P_AERT','Limit Burst')])
        self.assertTrue(any(e['source_id']==skill and e['path']=='t_buffs/0'
                            for e in self.index.query('Buff',heal)['used_by']))
        with self.assertRaises(KeyError):
            self.index.query('Skill',heal)
        with self.assertRaises(KeyError):
            self.index.query('Skill','SK_LB_FF7_AER')

    def test_tmr_tiers_do_not_infer_other_unit_users(self):
        tmr='AF_CLT_FF7_AERT_1'; skill='SK_CLT_FF7_AERT_1'
        report=self.index.query('Artifact',tmr)
        self.assertEqual([(e['path'],e['target_id']) for e in report['outgoing']],
                         [(f'skl{i}/0',skill) for i in range(1,6)])
        self.assertEqual([(e['source_table'],e['source_id'],e['role']) for e in report['used_by']],
                         [('Unit','UN_FF7_P_AERT','Trust Master Reward')])
        self.assertFalse(any(e['source_id']=='UN_FF7_P_TIFA' for e in report['used_by']))
        self.assertEqual(sum(e['source_id']==tmr for e in self.index.query('Skill',skill)['used_by']),5)

    def test_job_and_board_are_distinct_native_paths(self):
        uid='UN_FF7_P_AERT'; job='JB_LW_MKN_WATER'
        report=self.index.query('Unit',uid)
        self.assertIn(('jobsets/2','Job',job),[(e['path'],e['target_table'],e['target_id']) for e in report['outgoing']])
        board=self.index.query('UnitAbilityBoard',uid)
        self.assertEqual([(e['source_id'],e['role']) for e in board['used_by']],[(uid,'native board')])
        self.assertFalse(any(e['source_table']=='Job' for e in board['used_by']))
        self.assertTrue(any(e['source_id']==uid and e['path']=='jobsets/2' for e in self.index.query('Job',job)['used_by']))

    def test_upgrade_source_keeps_link_and_actual_action_separate(self):
        link='SK_LW_EC_GLMS_C_02'; base='SK_LW_GLMS_S_4'; after='SK_LW_EC_GLMS_C_02B'
        report=self.index.query('Skill',link)
        upgrades=[(e['role'],e['target_id']) for e in report['outgoing'] if e['path'].startswith('replace/')]
        self.assertEqual(dict(upgrades),{'upgrade base':base,'upgraded action':after})
        self.assertTrue(any(e['source_id']==link and e['role']=='upgraded action' for e in self.index.query('Skill',after)['used_by']))

    def test_companion_and_distance_lanes(self):
        source='BUFF_FFX2_LBLN_M_01_1'
        report=self.index.query('Buff',source)
        extensions=[e for e in report['outgoing'] if e['role']=='distance extension']
        self.assertTrue(extensions)
        for e in extensions:
            self.assertEqual(e['target_table'],'SkillExc')
            self.assertIn(e,self.index.query('SkillExc',e['target_id'])['used_by'])
        paired=next((e for values in self.index.from_key.values() for e in values if e.role=='paired condition'),None)
        self.assertIsNotNone(paired)
        self.assertEqual(paired.source_id,paired.target_id)
        self.assertIn(paired,self.index.to_key['BuffCustomCondition',paired.target_id])
        self.assertFalse(any(self.index.conflicting.values()))


    def test_all_indexed_edges_are_directionally_exact(self):
        forward={e for edges in self.index.from_key.values() for e in edges}
        reverse={e for edges in self.index.to_key.values() for e in edges}
        self.assertGreater(len(forward),10000)
        self.assertEqual(forward,reverse)
        for edge in forward:
            self.assertIn(edge.source_id,self.index.rows[edge.source_table])
            self.assertIn(edge.target_id,self.index.rows[edge.target_table])
        print(f'{len(forward):,} exact edges; {sum(self.index.held.values()):,} unresolved or ambiguous lanes excluded')

if __name__=='__main__':
    unittest.main(verbosity=2)
