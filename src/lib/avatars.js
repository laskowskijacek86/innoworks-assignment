function svgToBase64(svg) {
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

function generateAvatar(bgColor, fgColor, shape) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bgColor}"/>${shape}</svg>`;
}

const shapes = [
  // 1 - Smiling face
  `<circle cx="45" cy="52" r="5" fill="FG"/><circle cx="83" cy="52" r="5" fill="FG"/><path d="M44 75 q20 15 40 0" stroke="FG" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  // 2 - Star
  `<polygon points="64,25 73,50 100,50 78,65 86,90 64,75 42,90 50,65 28,50 55,50" fill="FG"/>`,
  // 3 - Heart
  `<path d="M64 90 C30 65 20 40 40 30 Q55 22 64 40 Q73 22 88 30 C108 40 98 65 64 90Z" fill="FG"/>`,
  // 4 - Diamond
  `<polygon points="64,20 100,64 64,108 28,64" fill="FG"/>`,
  // 5 - Lightning bolt
  `<polygon points="70,20 45,65 60,65 55,108 85,55 68,55" fill="FG"/>`,
  // 6 - Music note
  `<circle cx="50" cy="85" r="12" fill="FG"/><rect x="60" y="30" width="4" height="55" fill="FG"/><path d="M64 30 Q85 25 80 45 Q75 55 64 50" fill="FG"/>`,
  // 7 - Palette
  `<circle cx="64" cy="64" r="35" fill="FG" opacity="0.3"/><circle cx="50" cy="48" r="6" fill="FG"/><circle cx="78" cy="48" r="6" fill="FG"/><circle cx="45" cy="70" r="6" fill="FG"/><circle cx="83" cy="70" r="6" fill="FG"/><circle cx="64" cy="82" r="6" fill="FG"/>`,
  // 8 - Camera
  `<rect x="30" y="45" width="68" height="48" rx="8" fill="FG"/><circle cx="64" cy="69" r="15" fill="BG"/><circle cx="64" cy="69" r="10" fill="FG"/><rect x="50" y="38" width="28" height="10" rx="3" fill="FG"/>`,
  // 9 - Pencil
  `<rect x="55" y="25" width="18" height="65" rx="2" fill="FG" transform="rotate(-15 64 64)"/><polygon points="52,88 48,100 62,92" fill="FG" transform="rotate(-15 64 64)"/>`,
  // 10 - Crown
  `<polygon points="25,80 35,45 50,65 64,35 78,65 93,45 103,80" fill="FG"/><rect x="25" y="80" width="78" height="12" rx="3" fill="FG"/>`,
  // 11 - Rocket
  `<ellipse cx="64" cy="55" rx="15" ry="30" fill="FG"/><polygon points="49,75 38,95 54,80" fill="FG"/><polygon points="79,75 90,95 74,80" fill="FG"/><circle cx="64" cy="48" r="5" fill="BG"/>`,
  // 12 - Globe
  `<circle cx="64" cy="64" r="32" fill="none" stroke="FG" stroke-width="4"/><ellipse cx="64" cy="64" rx="15" ry="32" fill="none" stroke="FG" stroke-width="3"/><line x1="32" y1="64" x2="96" y2="64" stroke="FG" stroke-width="3"/><line x1="64" y1="32" x2="64" y2="96" stroke="FG" stroke-width="3"/>`,
  // 13 - Leaf
  `<path d="M64 95 Q30 70 35 40 Q50 20 64 30 Q78 20 93 40 Q98 70 64 95Z" fill="FG"/><line x1="64" y1="95" x2="64" y2="45" stroke="BG" stroke-width="3"/>`,
  // 14 - Sun
  `<circle cx="64" cy="64" r="18" fill="FG"/><g stroke="FG" stroke-width="4" stroke-linecap="round"><line x1="64" y1="25" x2="64" y2="35"/><line x1="64" y1="93" x2="64" y2="103"/><line x1="25" y1="64" x2="35" y2="64"/><line x1="93" y1="64" x2="103" y2="64"/><line x1="36" y1="36" x2="43" y2="43"/><line x1="85" y1="85" x2="92" y2="92"/><line x1="36" y1="92" x2="43" y2="85"/><line x1="85" y1="43" x2="92" y2="36"/></g>`,
  // 15 - Moon
  `<path d="M75 30 A35 35 0 1 0 75 98 A25 25 0 1 1 75 30Z" fill="FG"/>`,
  // 16 - Code brackets
  `<text x="64" y="78" text-anchor="middle" font-size="48" font-family="monospace" fill="FG">&lt;/&gt;</text>`,
  // 17 - Mountain
  `<polygon points="20,95 50,35 80,95" fill="FG"/><polygon points="60,95 82,50 108,95" fill="FG" opacity="0.7"/>`,
  // 18 - Wave
  `<path d="M20 64 Q35 40 50 64 Q65 88 80 64 Q95 40 110 64" fill="none" stroke="FG" stroke-width="6" stroke-linecap="round"/><path d="M20 80 Q35 56 50 80 Q65 104 80 80 Q95 56 110 80" fill="none" stroke="FG" stroke-width="4" stroke-linecap="round" opacity="0.5"/>`,
  // 19 - Hexagon
  `<polygon points="64,22 98,42 98,82 64,102 30,82 30,42" fill="FG" opacity="0.8"/><polygon points="64,38 82,50 82,74 64,86 46,74 46,50" fill="BG"/>`,
  // 20 - Infinity
  `<path d="M64 64 C50 40 20 40 20 64 C20 88 50 88 64 64 C78 40 108 40 108 64 C108 88 78 88 64 64Z" fill="none" stroke="FG" stroke-width="5"/>`,
];

const colorPairs = [
  ["#3b82f6", "#ffffff"], // blue
  ["#ef4444", "#ffffff"], // red
  ["#10b981", "#ffffff"], // emerald
  ["#f59e0b", "#ffffff"], // amber
  ["#8b5cf6", "#ffffff"], // violet
  ["#ec4899", "#ffffff"], // pink
  ["#06b6d4", "#ffffff"], // cyan
  ["#f97316", "#ffffff"], // orange
  ["#6366f1", "#ffffff"], // indigo
  ["#14b8a6", "#ffffff"], // teal
  ["#e11d48", "#ffffff"], // rose
  ["#7c3aed", "#ffffff"], // purple
  ["#0ea5e9", "#ffffff"], // sky
  ["#84cc16", "#ffffff"], // lime
  ["#d946ef", "#ffffff"], // fuchsia
  ["#22c55e", "#ffffff"], // green
  ["#2563eb", "#ffffff"], // blue-dark
  ["#dc2626", "#ffffff"], // red-dark
  ["#059669", "#ffffff"], // emerald-dark
  ["#d97706", "#ffffff"], // amber-dark
];

export const AVATARS = shapes.map((shape, i) => {
  const [bg, fg] = colorPairs[i];
  const filledShape = shape.replace(/FG/g, fg).replace(/BG/g, bg);
  return svgToBase64(generateAvatar(bg, fg, filledShape));
});
