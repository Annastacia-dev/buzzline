// The first drawings in solo Draw & Guess, so there is something to guess before players have added theirs. Made from
// lines and curves here, in the same shape as a drawing from a phone (lib/sketch.tsx), with a little wobble. Server only.
type Stroke = { id: number; c: number; w: number; p: number[] };
type Pt = [number, number];
const [BLACK, RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, BROWN, PINK] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** A line through the points, with extra points along the way (drawings are smoothed, which would round off corners). */
function line(...pts: Pt[]): number[] {
  const out: number[] = [];
  const put = (x: number, y: number) => { const i = out.length; out.push(Math.round(x + Math.sin(i * 0.9 + y / 40) * 2.2), Math.round(y + Math.cos(i * 0.7 + x / 40) * 2.2)); };
  pts.forEach(([x, y], i) => {
    if (!i) { put(x, y); return; }
    const [px, py] = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(x - px, y - py) / 14));
    for (let k = 1; k <= n; k++) put(px + ((x - px) * k) / n, py + ((y - py) * k) / n);
  });
  return out;
}
/** Part of an ellipse, in degrees clockwise from the right. */
function arc(cx: number, cy: number, rx: number, ry = rx, from = 0, to = 372): number[] {
  const n = Math.max(6, Math.round((Math.abs(to - from) / 360) * Math.PI * (rx + ry) / 16));
  return line(...Array.from({ length: n + 1 }, (_, i): Pt => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }));
}
const box = (x: number, y: number, w: number, h: number) => line([x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]);
const dot = (x: number, y: number) => [x, y];
/** [colour, width (0 thin, 1 medium, 2 thick), points] */
type S = [number, number, number[]];

const DRAWINGS: [string, S[]][] = [
  ['sun', [[ORANGE, 1, arc(500, 375, 130)], ...[0, 45, 90, 135, 180, 225, 270, 315].map((d): S => {
    const a = (d * Math.PI) / 180; return [ORANGE, 1, line([500 + 170 * Math.cos(a), 375 + 170 * Math.sin(a)], [500 + 260 * Math.cos(a), 375 + 260 * Math.sin(a)])];
  })]],
  ['house', [[BLACK, 1, box(320, 340, 360, 280)], [RED, 1, line([280, 350], [500, 150], [720, 350])], [BROWN, 1, box(460, 470, 85, 150)], [BLUE, 0, box(360, 390, 75, 75)], [BLUE, 0, box(570, 390, 75, 75)], [BLACK, 1, line([610, 240], [610, 150], [655, 150], [655, 285])]]],
  ['tree', [[BROWN, 1, line([460, 640], [470, 430])], [BROWN, 1, line([540, 640], [530, 430])], [GREEN, 1, arc(400, 340, 120, 105, 60, 300)], [GREEN, 1, arc(500, 250, 135, 115, 180, 365)], [GREEN, 1, arc(605, 345, 115, 100, 250, 480)], [GREEN, 1, line([455, 430], [545, 432])]]],
  ['fish', [[BLUE, 1, arc(450, 375, 210, 120)], [BLUE, 1, line([655, 375], [790, 270], [770, 375], [790, 480], [655, 375])], [BLACK, 1, dot(320, 345)], [ORANGE, 0, arc(470, 375, 50, 80, -70, 70)], [ORANGE, 0, arc(540, 375, 45, 70, -70, 70)], [BLACK, 0, arc(290, 400, 35, 20, 10, 100)]]],
  ['star', [[YELLOW, 2, line([500, 130], [565, 310], [755, 315], [605, 430], [660, 615], [500, 505], [340, 615], [395, 430], [245, 315], [435, 310], [500, 130])]]],
  ['boat', [[BROWN, 1, line([240, 480], [760, 480], [670, 600], [330, 600], [240, 480])], [BLACK, 1, line([500, 480], [500, 150])], [RED, 1, line([515, 170], [700, 420], [515, 420])], [BLUE, 1, line([485, 220], [350, 420], [485, 420])], [BLUE, 0, line([150, 640], [230, 615], [310, 645], [390, 615], [470, 645], [550, 615], [630, 645], [710, 615], [800, 645]) ]]],
  ['flower', [[GREEN, 1, line([500, 350], [505, 500], [495, 660])], [YELLOW, 2, arc(500, 260, 35)], ...[0, 72, 144, 216, 288].map((d): S => { const a = ((d - 90) * Math.PI) / 180; return [PINK, 1, arc(500 + 95 * Math.cos(a), 260 + 95 * Math.sin(a), 52)]; }), [GREEN, 1, line([500, 560], [590, 500], [620, 530], [500, 580])]]],
  ['moon', [[YELLOW, 1, arc(500, 375, 210, 210, 50, 310)], [YELLOW, 1, arc(610, 375, 165, 170, 100, 262)], [YELLOW, 0, line([760, 200], [760, 250])], [YELLOW, 0, line([735, 225], [785, 225])]]],
  ['cat', [[BLACK, 1, arc(500, 400, 170, 145)], [BLACK, 1, line([360, 320], [350, 190], [440, 262])], [BLACK, 1, line([560, 262], [650, 190], [640, 320])], [GREEN, 1, dot(435, 370)], [GREEN, 1, dot(565, 370)], [PINK, 1, line([485, 425], [515, 425], [500, 442], [485, 425])], [BLACK, 0, arc(470, 450, 30, 22, 0, 150)], [BLACK, 0, arc(530, 450, 30, 22, 30, 180)], [BLACK, 0, line([390, 420], [250, 395])], [BLACK, 0, line([390, 440], [250, 455])], [BLACK, 0, line([610, 420], [750, 395])], [BLACK, 0, line([610, 440], [750, 455])]]],
  ['snowman', [[BLACK, 1, arc(500, 560, 135, 120)], [BLACK, 1, arc(500, 370, 95, 88)], [BLACK, 1, arc(500, 225, 68)], [BLACK, 1, dot(478, 210)], [BLACK, 1, dot(522, 210)], [ORANGE, 1, line([500, 228], [565, 242], [500, 246])], [BLACK, 1, line([430, 160], [570, 160])], [BLACK, 1, line([455, 158], [455, 80], [545, 80], [545, 158])], [BROWN, 1, line([408, 360], [290, 290])], [BROWN, 1, line([592, 360], [710, 290])], [BLACK, 1, dot(500, 350)], [BLACK, 1, dot(500, 400)]]],
  ['umbrella', [[PURPLE, 1, arc(500, 370, 250, 220, 180, 360)], [PURPLE, 1, arc(417, 370, 83, 40, 180, 360)], [PURPLE, 1, arc(583, 370, 83, 40, 180, 360)], [PURPLE, 1, line([250, 370], [334, 372])], [PURPLE, 1, line([666, 372], [750, 370])], [BLACK, 1, line([500, 150], [500, 600])], [BLACK, 1, arc(465, 600, 35, 40, 0, 170)], [BLUE, 0, line([200, 120], [185, 165])], [BLUE, 0, line([800, 130], [785, 175])], [BLUE, 0, line([850, 260], [835, 305])]]],
  ['key', [[ORANGE, 1, arc(320, 375, 95)], [ORANGE, 1, arc(320, 375, 40)], [ORANGE, 1, line([415, 360], [760, 360], [760, 395], [415, 395])], [ORANGE, 1, line([700, 395], [700, 460], [670, 460], [670, 395])], [ORANGE, 1, line([630, 395], [630, 440], [600, 440], [600, 395])]]],
  ['glasses', [[BLACK, 1, arc(360, 390, 110)], [BLACK, 1, arc(640, 390, 110)], [BLACK, 1, arc(500, 385, 32, 25, 190, 350)], [BLACK, 1, line([252, 370], [170, 310])], [BLACK, 1, line([748, 370], [830, 310])], [BLUE, 0, line([320, 360], [355, 320])], [BLUE, 0, line([600, 360], [635, 320])]]],
  ['heart', [[RED, 2, [...arc(400, 300, 105, 100, 155, 355), ...arc(600, 300, 105, 100, 185, 385), ...line([695, 345], [500, 600], [305, 345])]]]],
  ['kite', [[RED, 1, line([560, 110], [720, 280], [560, 500], [400, 280], [560, 110])], [BLUE, 0, line([560, 110], [560, 500])], [BLUE, 0, line([400, 280], [720, 280])], [BLACK, 0, line([560, 500], [500, 570], [540, 620], [440, 690])], [PURPLE, 1, line([495, 555], [470, 590], [525, 575], [505, 600])]]],
  ['balloon', [[RED, 1, arc(500, 270, 130, 160)], [RED, 1, line([500, 430], [480, 460], [520, 460], [500, 430])], [BLACK, 0, line([500, 460], [520, 530], [480, 600], [510, 690])], [PINK, 1, arc(455, 220, 40, 55, 180, 270)]]],
  ['cup', [[BLUE, 1, line([330, 270], [355, 600], [605, 600], [630, 270])], [BLUE, 1, arc(480, 270, 150, 32)], [BLUE, 1, arc(630, 420, 95, 85, -85, 100)], [BLACK, 0, line([420, 200], [440, 165], [415, 130], [435, 95])], [BLACK, 0, line([520, 200], [540, 165], [515, 130], [535, 95])]]],
  ['ice cream', [[BROWN, 1, line([380, 360], [500, 670], [620, 360], [380, 360])], [PINK, 1, arc(500, 260, 130, 120, 140, 400)], [BROWN, 0, line([430, 365], [545, 550])], [BROWN, 0, line([510, 365], [575, 470])], [BROWN, 0, line([570, 365], [455, 550])], [BROWN, 0, line([490, 365], [425, 470])], [RED, 2, dot(500, 125)]]],
  ['ladder', [[BROWN, 1, line([400, 100], [370, 670])], [BROWN, 1, line([600, 100], [630, 670])], ...[170, 260, 350, 440, 530, 620].map((y): S => [BROWN, 1, line([397 - (y - 100) / 19, y], [603 + (y - 100) / 19, y])])]],
  ['clock', [[BLACK, 1, arc(500, 375, 230)], [BLACK, 1, line([500, 375], [500, 215])], [RED, 1, line([500, 375], [610, 430])], ...[0, 90, 180, 270].map((d): S => { const a = (d * Math.PI) / 180; return [BLACK, 1, line([500 + 190 * Math.cos(a), 375 + 190 * Math.sin(a)], [500 + 215 * Math.cos(a), 375 + 215 * Math.sin(a)])]; }), ...[30, 60, 120, 150, 210, 240, 300, 330].map((d): S => { const a = (d * Math.PI) / 180; return [BLACK, 0, line([500 + 200 * Math.cos(a), 375 + 200 * Math.sin(a)], [500 + 215 * Math.cos(a), 375 + 215 * Math.sin(a)])]; })]],
  ['spider', [[BLACK, 1, arc(500, 420, 100, 85)], [BLACK, 1, arc(500, 300, 52, 45)], [RED, 1, dot(482, 292)], [RED, 1, dot(518, 292)], ...[0, 1, 2, 3].flatMap((i): S[] => [[BLACK, 1, line([415, 370 + i * 30], [310, 300 + i * 55], [235, 370 + i * 70])], [BLACK, 1, line([585, 370 + i * 30], [690, 300 + i * 55], [765, 370 + i * 70])]]), [BLACK, 0, line([500, 255], [500, 20])]]],
  ['pizza', [[ORANGE, 2, arc(500, 230, 250, 70, 180, 360)], [ORANGE, 1, line([255, 240], [500, 680], [745, 240])], [RED, 1, arc(440, 320, 42)], [RED, 1, arc(580, 330, 42)], [RED, 1, arc(505, 480, 38)], [GREEN, 1, line([500, 250], [520, 270])], [GREEN, 1, line([480, 400], [500, 390])]]],
  ['rainbow', [[RED, 2, arc(500, 560, 360, 360, 180, 360)], [ORANGE, 2, arc(500, 560, 325, 325, 180, 360)], [YELLOW, 2, arc(500, 560, 290, 290, 180, 360)], [GREEN, 2, arc(500, 560, 255, 255, 180, 360)], [BLUE, 2, arc(500, 560, 220, 220, 180, 360)], [PURPLE, 2, arc(500, 560, 185, 185, 180, 360)]]],
  ['snail', [[BROWN, 1, arc(460, 400, 150, 145)], [BROWN, 1, arc(465, 410, 95, 90, 0, 340)], [BROWN, 1, arc(470, 415, 45, 42, 20, 330)], [GREEN, 1, line([250, 560], [330, 535], [620, 540], [690, 480], [700, 380], [760, 360], [790, 410], [770, 500], [700, 570], [250, 565])], [GREEN, 0, line([730, 362], [710, 270])], [GREEN, 0, line([765, 362], [800, 275])], [BLACK, 1, dot(708, 262)], [BLACK, 1, dot(803, 266)]]],
  ['rocket', [[BLACK, 1, line([420, 520], [420, 270], [500, 100], [580, 270], [580, 520], [420, 520])], [BLUE, 1, arc(500, 300, 42)], [RED, 1, line([420, 420], [330, 560], [420, 520])], [RED, 1, line([580, 420], [670, 560], [580, 520])], [ORANGE, 1, line([445, 530], [465, 640], [490, 570], [505, 690], [525, 570], [545, 640], [560, 530])]]],
];

export interface StarterDrawing { id: string; word: string; strokes: Stroke[] }
/** Numbered ids, as a drawing's id reaches the phone before its word may. */
export const STARTERS: StarterDrawing[] = DRAWINGS.map(([word, strokes], i) => ({
  id: `starter${String(i + 1).padStart(5, '0')}`, word, strokes: strokes.map(([c, w, p], k) => ({ id: k + 1, c, w, p })),
}));
export const starterById = (id: string) => STARTERS.find(s => s.id === id);
