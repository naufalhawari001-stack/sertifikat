"use client";

import { useEffect, useState } from "react";
import ScrollAnimationWrapper from "./ScrollAnimationWrapper";
import { usePublishedHomeHero } from "./CloudflareGlobalDesign";
import { homeHeroConfig, HOME_HERO_CSS, ORIGINAL_HOME_BANNER } from "~/lib/home-hero";

export default function HomeHero(){
 const hero=homeHeroConfig(usePublishedHomeHero());
 const [failed,setFailed]=useState<string[]>([]);
 const image=failed.includes(hero.image)?ORIGINAL_HOME_BANNER:hero.image;
 const mobile=hero.mobileImage&&!failed.includes(hero.mobileImage)?hero.mobileImage:"";
 useEffect(()=>setFailed([]),[hero.image,hero.mobileImage]);
 const picture=<picture className="ss-home-hero-picture">
  {mobile&&<source media="(max-width: 760px)" srcSet={mobile}/>}
  <img className="ss-home-hero-image w-full h-auto object-contain" src={image} alt={hero.alt} width={1920} height={800} loading="eager" decoding="async" onError={event=>{
   const src=event.currentTarget.currentSrc;const pathname=(()=>{try{return new URL(src,location.href).pathname}catch{return ""}})();
   if(pathname===mobile||pathname===image&&image!==ORIGINAL_HOME_BANNER)setFailed(previous=>previous.includes(pathname)?previous:[...previous,pathname]);
  }}/>
 </picture>;
 const showCopy=hero.mode==="overlay"&&(hero.title||hero.text||hero.button);
 return <section className="w-full bg-white ss-home-hero" data-home-hero>
  {/* This is a fixed stylesheet, never CMS data. Keep raw CSS identical in SSR and hydration. */}
  <style dangerouslySetInnerHTML={{__html: HOME_HERO_CSS}} />
  <ScrollAnimationWrapper className="w-full animate-fade-in flex justify-center">
   <div className="ss-home-hero-body">
    {hero.bannerLink?<a className="ss-home-hero-link" href={hero.bannerLink}>{picture}</a>:picture}
    {showCopy&&<div className="ss-home-hero-copy" data-position={hero.position} data-align={hero.align}>
      {hero.title&&<h1>{hero.title}</h1>}{hero.text&&<p>{hero.text}</p>}{hero.button&&<a className="ss-home-hero-cta" href={hero.button.href}>{hero.button.label}</a>}
    </div>}
   </div>
  </ScrollAnimationWrapper>
 </section>;
}
