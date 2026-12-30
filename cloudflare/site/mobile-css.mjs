// Public-only responsive enhancements shared by original and CMS-rendered pages.
export const MOBILE_CSS=`
@media(max-width:767px){
  main,main section,main article,main form,main fieldset,footer,footer section{min-width:0}
  main h1,main h2,main h3,main p,main label,footer a{overflow-wrap:break-word}
  main img,main video,main iframe{max-width:100%}
  main input:not([type=checkbox]):not([type=radio]),main select,main textarea{max-width:100%;min-width:0;font-size:16px}
  main table{display:block;overflow-x:auto;max-width:100%}
  main .animate-fade-in-left,main .animate-fade-in-right{animation-name:none}
  a[href^="https://wa.me/"].fixed{bottom:max(12px,env(safe-area-inset-bottom));right:max(12px,env(safe-area-inset-right));padding:10px;min-width:44px;min-height:44px}
  a[href^="https://wa.me/"].fixed>span.font-bold{font-size:12px}
  footer{padding-bottom:72px}
  header .nav{width:100%;gap:8px;align-items:stretch}
  header .nav>a,header .nav details summary{display:flex;min-height:44px;align-items:center;overflow-wrap:anywhere}
  header .nav details{min-width:0;max-width:100%}
  header .nav details div{max-width:100%;min-width:0}
}
@media(max-width:1023px){
  .ss-home-stats .ss-home-stat-number{font-size:clamp(1.5rem,8vw,3.75rem);min-width:0;gap:0;line-height:1.15;white-space:nowrap;font-variant-numeric:tabular-nums}
  .ss-home-stats .ss-home-stat-number>span{margin-inline:0}
}
`;
