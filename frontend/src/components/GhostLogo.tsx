export function GhostLogo({compact=false}:{compact?:boolean}){
 return <span style={{display:'inline-flex',alignItems:'center',gap:9,font:'700 21px Geist,Arial,sans-serif',letterSpacing:'-.055em',whiteSpace:'nowrap'}}>
 <svg viewBox="0 0 36 38" width="31" height="33" aria-hidden="true">
 <path fill="#ed4929" d="M1 18C1-4 35-4 35 18V34Q35 38 31 36L25 32L20 36Q18 38 16 36L11 32L5 36Q1 38 1 34Z"/>
 <rect x="9" y="12" width="5" height="10" rx="2.5" fill="white"/><rect x="20" y="12" width="5" height="10" rx="2.5" fill="white"/>
 </svg>{!compact&&'GhostQA'}</span>
}
