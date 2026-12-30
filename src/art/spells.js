// Small painted silhouettes for the three castable spells.
const art = shapes=>'<svg aria-hidden="true" viewBox="0 0 48 48">'+shapes+'</svg>'
export const spellArt=[
 art(`<path fill="#a83620" d="M8 31 14 17 15 23Q22 19 21 3L33 17 33 23 39 17Q45 34 32 43L21 46 12 40Z"/>
      <path fill="#eb6123" d="M10 32 17 21 17 28Q24 25 22 4L32 19 31 29 38 22 37 35 31 41 22 45 13 39Z"/>
      <path fill="#ffa83e" d="M14 36 15 31 19 33Q27 24 24 13L29 23 28 33 34 29 32 38 25 44 19 43Z"/>
      <path fill="#ffdf7f" d="M20 37 26 28 26 35 30 35 26 43 22 44Z"/><path fill="#fff5bd" d="M21 40 26 35 25 42 23 44Z"/>`),
 art(`<g fill="#82c8e7">${Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60} 24 24)"><path d="m24 1 2 4-.3 6 6-4-1 5-5 4 1 6-3 2-3-4 1-4-5-4-1-5 6 4V5Z"/><path d="M24 1v22l-3-3 1-4-5-4-1-5 6 6V5Z" fill="#d4f6ff"/></g>`).join('')}</g>
     <path d="m24 15 8 5v8l-8 5-8-5v-8Z" fill="#f6ffff"/><path d="m24 17 6 4v6l-6 4-6-4v-6Z" fill="#7cb5db"/><path d="m24 17 6 4-6 5-6-5Z" fill="#bbedfb"/>`),
 art(`<path d="M22 28Q21 11 43 3L40 19 32 28 25 29 21 45H18Z" fill="#578945"/>
      <path d="M23 26Q20 10 43 3L36 13 31 17Z" fill="#c5d978"/>
      <path d="m24 28 7-11 12-14-6 16-5 6Z" fill="#8fbc54"/>
      <path d="M21 34Q8 35 5 14L16 17 21 23Z" fill="#7fa94c"/><path d="M22 32 5 14 16 17 21 23Z" fill="#b7d477"/>
      <path d="M18 45Q20 28 36 12L25 28 21 45Z" fill="#dde594"/>`)
]
