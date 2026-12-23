// Reference entries retain their own filters and content; only the entry pattern is shared.
const workshopReferenceLead={
  '/equipment':'Filter by job to see which effects apply.',
  '/espers':'Open a summon to inspect its board.',
  '/cosmetics':'Appearances do not change battle stats.',
  '/materia':'Matching stones on the same side can unlock a set bonus.',
  '/effects-guide':'Open an example for values, recipients, and timing.',
};
function workshopMenuSvg(path,size=22){
  const d=workshopMenuGlyphs[path];
  return d?'<svg class="workshop-menu-glyph" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="'+d+'"/></svg>':'';
}
const workshopCatalogHeaderArt=Object.freeze({
  '/equipment':()=>catalogIcon('equipment','AF_LW_SPE_STRN_10'),
  '/espers':()=>catalogIcon('esper-battle','UN_LW_S_BAHM'),
  '/vision-cards':()=>catalogIcon('vision-card-reference','VC_LW_FAMILY'),
});
function workshopReferenceHeading(path,title){
  const accent=workshopCatalogAccents[path], art=workshopCatalogHeaderArt[path]?.();
  const lead=path==='/equipment'?'':workshopReferenceLead[path];
  return '<header class="hero workshop-reference-heading"'+(accent?' data-catalog-accent="'+accent+'"':'')+'>'+
    (art?'<img class="workshop-catalog-header-art" src="'+e(art)+'" decoding="async" alt="" aria-hidden="true">':'')+
    '<div class="hero-inner"><div class="workshop-hero-heading"><h1>'+
    '<span class="workshop-page-emblem" aria-hidden="true">'+workshopMenuSvg(path,22)+'</span><span>'+e(title)+'</span></h1>'+
    (lead?'<p class="workshop-page-lead">'+e(lead)+'</p>':'')+'</div></div></header>';
}
function workshopAreaTile(path,title,detail,icon,primary=false){
  return '<a href="'+e(path)+'" class="workshop-workflow-tile'+(primary?' is-primary':'')+'"><img src="/art/'+e(icon)+
    '" width="30" height="30" alt=""><span><strong>'+e(title)+'</strong><small>'+e(detail)+'</small></span></a>';
}
const workshopGuideIcons={
  Poison:'ailment-poison.webp',Silence:'ailment-mute.webp',Sleep:'ailment-sleep.webp',Blind:'ailment-blinded.webp',
  Slow:'ailment-slow.webp',Charm:'ailment-charm.webp',Confusion:'ailment-confusion.webp',Petrify:'ailment-petrification.webp',
  Toad:'ailment-frog.webp',Doom:'ailment-doom.webp',Curse:'ailment-curse.webp',Stop:'ailment-stop.webp',
  Paralysis:'ailment-paralysis.webp',Stun:'ailment-stan.webp',Disable:'ailment-dontaction.webp',Immobilize:'ailment-dontmove.webp',
  Berserk:'ailment-berserk.webp',Frostbite:'ailment-frozen.webp','Unit Attack Res':'defense-unit-truststone.svg',
  'Area Attack Res':'defense-area-truststone.svg','Physical Dmg Reduction':'defense-physical-truststone.svg',
  'Magic Dmg Reduction':'defense-magic-truststone.svg'
};
function workshopGuideIcon(name){
  const icon=workshopGuideIcons[name];
  return icon?'<img class="workshop-effect-icon" src="/art/'+icon+'" width="24" height="24" alt="" loading="lazy">':'';
}
