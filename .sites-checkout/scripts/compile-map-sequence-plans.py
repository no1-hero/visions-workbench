import json, pathlib, re, sys
raw=pathlib.Path(sys.argv[1]); dst=pathlib.Path(sys.argv[2])
S,B=({r['iname']:r for r in json.loads((raw/(n+'.json')).read_text())} for n in ('Skill','Buff'))
excfile=raw/'SkillExc.json'
exceptions={r['iname']:r for r in json.loads(excfile.read_text())} if excfile.exists() else {}
index=json.loads(dst.read_text())
positive={21:('atk','ATK'),23:('mag','MAG'),26:('spd','AGI'),24:('mnd','SPR'),155:('hit','Accuracy'),311:('aar','Area Attack Res'),310:('uar','Unit Attack Res'),350:('reaction-block','Reaction Block Rate'),517:('physical-boost','Physical Damage Boost'),518:('magic-boost','Magic Damage Boost'),527:('physical-dr','Physical Dmg Reduction'),528:('magic-dr','Magic Dmg Reduction')}
resist={61:('asl','Slash Res'),65:('ama','Magic Res')}
def resist_rows(row):
    if not row or row.get('timing')!=2 or row.get('chktiming')!=1 or row.get('chktgt') or row.get('rate') not in (None,100) or row.get('turn')!=3 or row.get('conds') or row.get('continues'):return
    fields={}
    for col,kind in row.items():
        if not re.fullmatch(r'type\d+',col):continue
        n=col[4:]
        amount=row.get('val'+n+'1',row.get('val'+n))
        if kind not in resist or kind in fields or row.get('calc'+n)!=3 or amount!=25 or row.get('id'+n) or row.get('tag'+n):return
        fields[kind]=amount
    return fields
def split_resistance_boost(r,targetids,selfids):
    if not (r.get('target')==10 and r.get('eff_type')==4 and r.get('selfsel')==1 and
        r.get('range_s')==1 and r.get('range_l')==3 and r.get('range_h')==1 and
        not any(r.get(k) for k in ('eff_l','ct_spd','ct_spd1','dupli','selectable_target_num')) and len(targetids)==len(selfids)==1):return
    plain=resist_rows(B.get(targetids[0]))
    wrap=B.get(selfids[0],{})
    if set(plain or ())!=set(resist) or wrap.get('timing')!=2 or wrap.get('chktiming')!=1 or wrap.get('chktgt') or wrap.get('rate')!=200 or wrap.get('turn')!=3 or wrap.get('conds') or wrap.get('continues'):return
    linked={}
    for col,kind in wrap.items():
        if not re.fullmatch(r'type\d+',col):continue
        n=col[4:]
        ref=wrap.get('id'+n)
        values=resist_rows(B.get(ref))
        if kind!=559 or wrap.get('calc'+n)!=30 or wrap.get('val'+n) is not None or wrap.get('tag'+n) or len(values or {})!=1:return
        stat,amount=next(iter(values.items()))
        if stat in linked or plain[stat]!=amount:return
        linked[stat]=ref
    if set(linked)!=set(resist):return
    def step(k,recipient,ref=None):
        key,name=resist[k]
        return {'op':'apply-timed','recipient':recipient,'timing':'on-resolve','effect':{'status':'stat','key':key,
            'name':name,'amount':plain[k],'turns':3,'probability':100,'percent':False,
            **({'layer':'boost','boostSource':ref} if ref else {})}}
    return {'aim':'ally','allowSelf':True,'effects':[step(k,'affected') for k in plain]+[step(k,'caster',ref) for k,ref in linked.items()]}
def plan_for(r):
    d=r.get('target'); ran=r.get('range_l',0); area=r.get('eff_l',0)
    speed=r.get('ct_spd1',r.get('ct_spd',0))
    if speed and (not isinstance(speed,int) or not 1<=speed<=1000 or r.get('ct_type')!=1 or r.get('ct_lock')!=1 or d!=10 or not ran or r.get('selfsel')!=1):return
    targeted_cleanse=r.get('eff_type')==14 and d==10 and ran and not area and r.get('selfsel')==1
    if d not in (0,2,10) or not (r.get('eff_type') in (4,10) or targeted_cleanse) or r.get('timing',0)!=0 or any(r.get(k) for k in ['strength','invtag','cost_ap','cost_mp','move','barrier','conds','chang','kback']):return
    if ran:
        if d==0 or r.get('range_s',0) not in [0,1,2] or 'range_h' not in r:return
        if d==10 and r.get('selfsel') not in (1,2):return
        if area and (d!=10 or r.get('eff_s',0) not in (0,1,2,5) or 'eff_h' not in r):return
        aim='tile' if area and not speed else 'ally'
    elif d==10 and area and r.get('eff_s',0) in (0,1,2,5) and 'eff_h' in r and r.get('selfsel') in (1,2):
        aim='caster-area'
    elif d==0 and not area:
        aim='self'
    else:return
    ops=[]
    targetids=r.get('t_buffs',[])
    selfids=r.get('s_buffs',[])
    if not targetids:return
    split=split_resistance_boost(r,targetids,selfids)
    if split:return split
    # Verified caster-area sequences keep AP recovery on the caster, not on
    # every ally the heal touches. Check distinct records before compiling.
    # Identical caster/target records and one ranged ally by the archive;
    # the owner confirmed that both shares are skipped without another ally.
    dual=(aim=='ally' and d==2 and not speed and not area and not r.get('selfsel') and
          r.get('range_s')==1 and r.get('range_h')==1 and not r.get('dupli') and
          not r.get('selectable_target_num') and targetids==selfids and
          all(isinstance(ref,str) for ref in targetids) and len(set(targetids))==len(targetids))
    if selfids and not dual and (aim!='caster-area' or r.get('eff_type')!=10 or d!=10 or
        len(selfids)!=1 or len(targetids)!=1 or selfids[0] in targetids):return
    recipients=[('affected',v) for v in targetids]+[('caster',v) for v in selfids]
    for recipient,ref in dict.fromkeys((side,ref if isinstance(ref,str) else ref.get('iname')) for side,ref in recipients):
        b=B.get(ref)
        if not b or b.get('timing')!=2 or b.get('chktgt') or b.get('rate') not in (None,100,200) or b.get('conds') or b.get('continues'):return
        typed={k:b.get('calc'+field[4:]) for field,k in b.items() if re.fullmatch(r'type\d+',field)}
        cleanse=(typed.get(142)==33 and not b.get('turn') and b.get('chktiming') in (1,2) and b.get('rate') in (None,100))
        if targeted_cleanse and (not cleanse or not set(typed).issubset({142,536,537,565,566,85,99,101})):return
        if recipient=='caster' and not dual and (typed!={3:10} or b.get('turn') or b.get('chktiming')!=1):return
        for key,k in b.items():
            ix=key[4:]
            if not re.fullmatch(r'type\d+',key):continue
            c=b.get('calc'+ix);val=b.get('val'+ix+'1',b.get('val'+ix));t=b.get('turn')
            if b.get('id'+ix) or b.get('tag'+ix):return
            out=None
            if dual and typed=={501:30} and k==501 and c==30 and t==1 and b.get('chktiming')==2 and b.get('rate')==200 and val==30 and not b.get('no_dupli'):
                out={'op':'grant-hp-absorb','amount':val,'turns':t,'sourceId':ref}
            elif dual and k in (314,319) and c==1 and b.get('chktiming')==2 and t==1 and val==40:
                out={'op':'apply-timed','effect':{'status':'stat','key':{314:'def-pen',319:'spr-pen'}[k],
                  'name':{314:'DEF Piercing Rate',319:'SPR Piercing Rate'}[k],
                  'amount':val,'percent':False,'turns':t,'probability':100}}
            elif k==112 and c==30 and t==1 and b.get('rate')==200:
                out={'op':'quicken'}
            elif k==1 and c in (11,12) and not t and isinstance(val,int) and val>0 and b.get('rate') in (None,100) and (c==12 or val<=100):
                out={'op':'restore-hp','unit':'max' if c==11 else 'mag','amount':val}
            elif k==4 and c==10 and not t and isinstance(val,int) and 0<val<=1000 and b.get('rate') in (None,100):
                out={'op':'raise-ct','amount':val/10}
            elif k in (2,3) and c==10 and not t and isinstance(val,int) and val>0 and b.get('rate') in (None,100):
                out={'op':'restore-resource','pool':'ap' if k==3 else 'tp','amount':val,'percent':False}
            elif k in positive and isinstance(t,int) and 0<t<=5 and isinstance(val,int) and val>0 and c==({21:2,23:2,26:2,517:30,518:30,527:30,528:30}.get(k,1)):
                stat,name=positive[k];out={'op':'apply-timed','effect':{'status':'stat','key':stat,'name':name,'amount':val,'percent':c==2,'turns':t,'probability':100}}
            elif cleanse and k==142 and c==33:
                out={'op':'clear-buff-layer','layer':'debuffs'}
            elif cleanse and k in (536,537,565,566) and c==31:
                continue # Separate archive lanes already covered by the same cleanse transaction.
            elif targeted_cleanse and cleanse and k in (85,99,101) and c==31:
                out={'op':'clear-status','states':[{85:('blind','Blind'),99:('immobilize','Immobilize'),101:('berserk','Berserk')}[k]]}
            elif k==50 and c==3 and isinstance(t,int) and 0<t<=5 and isinstance(val,int) and 0<val<=100:
                out={'op':'apply-timed','effect':{'status':'stat','key':'all-element-res','name':'All Element Res','amount':val,'percent':False,'turns':t,'probability':100}}
            elif k==95 and c==30 and t in (2,3) and val==42 and b.get('chktiming')==1 and b.get('rate') in (None,100):
                out={'op':'apply-timed','effect':{'status':'haste','turns':t,'probability':100}}
            elif k in (105,106) and c==30 and isinstance(t,int) and 0<t<=5 and isinstance(val,int) and 0<val<=100:
                out={'op':'apply-timed','effect':{'status':'protect' if k==105 else 'shell','rate':val,'turns':t,'probability':100}}
            if out is None:return
            ops.append({**out,'recipient':recipient,'timing':'on-resolve'})
    other_only=r['iname']=='SK_LW_EXIA_02_M_2_AD' and d==2
    if ops:return {'aim':aim,'allowSelf':not other_only and (d==0 or r.get('selfsel')==1),'effects':ops,**({'castSpeed':speed} if speed else {})}
unique={}
for entries in index['active'].values():
    for row in entries:
        if row['kind']!='sequence':continue
        proc=plan_for(S[row['id']])
        if proc: unique[row['id']]=proc
print('Supported deterministic children:', len(unique))
for parent,entries in index['active'].items():
    for row in entries:
        row.pop('plan',None)
        row.pop('serialOnlyPrimaryRef',None)
        row.pop('verifiedSerialDispatchRef',None)
        if row['id'] in unique:row['plan']=unique[row['id']]
        child=S.get(row['id'],{})
        dispatch=[rule for rule in S.get(parent,{}).get('strength',[]) if rule.get('type')==104]
        # Archive target 42 and damage basis 104 must be linked together.
        # This is not an ordinary second attack, and has no new payment/roll.
        if row['kind']=='additional' and len(dispatch)==1 and set(dispatch[0])=={'type','exc'}:
            ref=dispatch[0]['exc']
            ex=exceptions.get(ref,{})
            if (set(ex)=={'iname','add_skill'} and ex.get('add_skill')==row['id']
                and all(child.get(k)==v for k,v in {'target':42,'atk_base':104,'eff_s':1,'eff_h':1,
                    'type':1,'eff_type':2,'timing':0,'atk_type':1,'elem':[0]}.items())
                and isinstance(child.get('eff_l'),int) and 1<=child['eff_l']<=4
                and isinstance(child.get('eff_val'),int) and -100<child['eff_val']<0
                and not any(child.get(k) for k in ('cost_ap','cost_mp','hp_cost','ct_spd','ct_spd1',
                    't_buffs','s_buffs','strength','move','kback','barrier','combo_num'))):
                row['plan']={'aim':'primary-impact-area','confirmedPrimaryDamagePercent':100+child['eff_val'],
                    'sourceRef':ref,'unmodeled':['Extrastrike interactions with overlapping capacity shields, timed barriers, or simultaneous Courage and Reraise']}
    # An exact serial-only exception is the dispatch, not a second damage
    # condition. Don't attest primary effects or exceptions with extra keys.
    p=S.get(parent,{})
    strength=p.get('strength',[])
    dispatches=[r for r in strength if r.get('type')==103]
    if len(entries)!=1 or not entries[0].get('plan') or len(dispatches)!=1:continue
    dispatch=dispatches[0]
    if set(dispatch)!={'type','exc'}:continue
    exc=exceptions.get(dispatch['exc'])
    if not exc or set(exc)!={'iname','serialSkill'} or exc['serialSkill']!=[entries[0]['id']]:continue
    entries[0]['verifiedSerialDispatchRef']=dispatch['exc']
    if len(strength)!=1:continue
    if p.get('type')!=1 or p.get('eff_type')!=2 or p.get('timing')!=0 or any(p.get(k) for k in [
        't_buffs','s_buffs','ct_spd','ct_spd1','conds','move','kback','barrier','bbrk','hp_cost','eff_dst',
        'combo_num','hp_bonus','pierce','range_w','invtag','selectable_target_num','crt_hit','crit_hit']):continue
    entries[0]['serialOnlyPrimaryRef']=dispatch['exc']
dst.write_text(json.dumps(index,ensure_ascii=False,separators=(',',':'))+'\n')
