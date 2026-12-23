function hollowKnightWeaponPage(slug) {
  const entry=Object.entries(hollowKnightKits).find(([,kit])=>kit.weapon.slug===slug);
  if (!entry) return null;
  const [unitSlug,{name,weapon}]=entry;
  const unitLink='<a href="/pages/'+e(unitSlug)+'">'+e(name)+'</a>';
  const effects=(title,rows,scope='')=>rows.length?
    '<section class="article"><h2>'+e(title)+'</h2>'+scope+
    '<ul>'+rows.map(row=>'<li>'+e(row)+'</li>').join('')+'</ul></section>':'';
  return layout(weapon.name,'<div class="canvas"><div class="pagebar"><a href="/equipment">Equipment</a></div>'+
    workshopHero(weapon.name,'/art/hk-'+weapon.slug+'.webp')+'<section class="article"><h2>Workbook proposal</h2>'+
    '<p>'+e(weapon.type)+' · Signature weapon for '+unitLink+'. <a class="wiki-link" href="/hollow-knight/implementation#'+e(unitSlug)+'">Revised weapon spec</a>.</p>'+
    '<p>This proposal is not part of the equipment archive or selectable in the builder.</p></section>'+
    effects('General effects',weapon.general)+
    effects('Character-exclusive effects',weapon.exclusive,'<p>Applies to '+unitLink+'.</p>')+
    '</div>','/equipment');
}
