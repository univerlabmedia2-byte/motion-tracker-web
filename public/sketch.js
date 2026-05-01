// ============================================================
// Motion Interface — Reference Style
// 검은 배경 + 손으로 파티클 조종 + 우측 상단 그래프 미니맵
// ============================================================

let handPose, video, hands = [];

// ── 파티클 풀 (화면 전체에 떠다니는 입자들) ──
let orbs = [];
const ORB_COUNT = 800;

// ── 핸드 ──
const HS = {
  L: { sx:0,sy:0,pinch:0,active:false,fingers:{} },
  R: { sx:0,sy:0,pinch:0,active:false,fingers:{} },
};

// ── 그래프 미니맵 ──
let gNodes = [];
let gCenter = null;
let gCurrentPath = '';
let gParentPath = '';

// ============================================================
function preload() { handPose = ml5.handPose({ maxHands: 2 }); }

function setup() {
  createCanvas(windowWidth, windowHeight);
  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();
  handPose.detectStart(video, r => { hands = r; });
  colorMode(RGB);

  // 파티클 초기 배치 — 화면 전체에 랜덤
  for (let i = 0; i < ORB_COUNT; i++) {
    orbs.push({
      x: random(width), y: random(height),
      vx: random(-0.3, 0.3), vy: random(-0.3, 0.3),
      size: random(1.5, 4),
      baseSize: 0,
      brightness: random(0.4, 1),
    });
    orbs[i].baseSize = orbs[i].size;
  }

  loadGraph();
}

// ============================================================
// DRAW
// ============================================================
function draw() {
  background(0);

  const sx = width / 640, sy = height / 480;

  // 비디오 (매우 어둡게, 배경으로)
  push();
  translate(width, 0); scale(-1, 1);
  tint(255, 25);
  image(video, 0, 0, width, height);
  pop();

  // 손 데이터
  const sorted = classifyHands(hands, sx, sy);
  HS.L.active = false; HS.R.active = false;
  for (const { side, hand } of sorted) {
    HS[side].active = true;
    processHand(hand, HS[side], sx, sy);
  }

  // 파티클 업데이트 & 렌더
  updateOrbs();
  drawOrbs();

  // 손 스켈레톤
  for (const { side, hand } of sorted) {
    drawSkeleton(hand, sx, sy);
  }

  // 우측 상단 그래프 미니맵
  drawMiniGraph();
}

// ============================================================
// 파티클 — 손가락에 의해 밀리고 끌리는 유체
// ============================================================
function updateOrbs() {
  const fingerPositions = [];

  // 모든 활성 손가락 끝 수집
  for (const side of ['L', 'R']) {
    const st = HS[side];
    if (!st.active) continue;
    for (const key of ['THM', 'IDX', 'MID', 'RNG', 'PNK']) {
      const f = st.fingers[key];
      if (f) fingerPositions.push({ x: f.x, y: f.y, pinch: st.pinch });
    }
  }

  for (const orb of orbs) {
    // 기본 흐름 (느리게 떠다님)
    orb.x += orb.vx;
    orb.y += orb.vy;

    // 화면 밖으로 나가면 반대편으로
    if (orb.x < -10) orb.x = width + 10;
    if (orb.x > width + 10) orb.x = -10;
    if (orb.y < -10) orb.y = height + 10;
    if (orb.y > height + 10) orb.y = -10;

    // 손가락 영향
    let totalFx = 0, totalFy = 0;
    let closestDist = 9999;

    for (const fp of fingerPositions) {
      const dx = orb.x - fp.x;
      const dy = orb.y - fp.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < closestDist) closestDist = d;

      const influence = 180; // 영향 반경
      if (d < influence && d > 1) {
        // 핀치 좁으면 끌어당기고, 넓으면 밀어냄
        const force = map(d, 0, influence, 3, 0);
        if (fp.pinch < 60) {
          // 끌어당기기
          totalFx -= (dx / d) * force * 0.6;
          totalFy -= (dy / d) * force * 0.6;
        } else {
          // 밀어내기
          totalFx += (dx / d) * force * 0.4;
          totalFy += (dy / d) * force * 0.4;
        }
      }
    }

    orb.vx += totalFx * 0.02;
    orb.vy += totalFy * 0.02;
    orb.vx *= 0.95;
    orb.vy *= 0.95;

    // 손 가까이 있으면 밝아지고 커짐
    if (closestDist < 200) {
      orb.size = lerp(orb.size, orb.baseSize * map(closestDist, 0, 200, 2.5, 1), 0.1);
    } else {
      orb.size = lerp(orb.size, orb.baseSize, 0.05);
    }
  }
}

function drawOrbs() {
  noStroke();
  for (const orb of orbs) {
    // 손 가까이 있으면 밝은 시안, 멀면 어두운 파랑
    let closestDist = 9999;
    for (const side of ['L', 'R']) {
      const st = HS[side];
      if (!st.active) continue;
      const d = dist(orb.x, orb.y, st.sx, st.sy);
      if (d < closestDist) closestDist = d;
    }

    const nearHand = closestDist < 250;
    const alpha = nearHand
      ? map(closestDist, 0, 250, 220, 60) * orb.brightness
      : 40 * orb.brightness;

    if (nearHand) {
      // 밝은 시안-화이트
      const t = map(closestDist, 0, 250, 1, 0);
      fill(
        lerp(40, 200, t),
        lerp(200, 230, t),
        lerp(255, 255, t),
        alpha
      );
    } else {
      // 어두운 파란 점
      fill(30, 60, 120, alpha);
    }

    circle(orb.x, orb.y, orb.size * 2);
  }
}

// ============================================================
// 손 스켈레톤 — 깔끔한 선 + 관절
// ============================================================
function drawSkeleton(hand, sx, sy) {
  const kp = hand.keypoints;
  const conns = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],
    [0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],
    [5,9],[9,13],[13,17],
  ];

  // 글로우 뼈대
  for (let l = 2; l >= 0; l--) {
    strokeWeight([1.5, 4, 8][l]);
    stroke(0, 200, 255, [50, 15, 5][l]);
    noFill();
    for (const [i, j] of conns) {
      line(width - kp[i].x*sx, kp[i].y*sy, width - kp[j].x*sx, kp[j].y*sy);
    }
  }

  // 관절
  noStroke();
  for (let i = 0; i < kp.length; i++) {
    const px = width - kp[i].x * sx;
    const py = kp[i].y * sy;
    const tip = [4, 8, 12, 16, 20].includes(i);

    if (tip) {
      // 손가락 끝: 밝은 점 + 글로우
      for (let r = 14; r > 0; r -= 2) {
        fill(0, 220, 255, map(r, 0, 14, 50, 0));
        circle(px, py, r * 2);
      }
      fill(200, 240, 255, 180);
      circle(px, py, 5);
    } else {
      fill(0, 150, 200, 40);
      circle(px, py, 3);
    }
  }
}

// ============================================================
// 손 데이터
// ============================================================
function classifyHands(det, sx, sy) {
  if (!det.length) return [];
  const m = det.map(h => ({ hand: h, x: width - h.keypoints[0].x * sx }));
  if (m.length === 1) return [{ side: m[0].x < width / 2 ? 'L' : 'R', hand: m[0].hand }];
  m.sort((a, b) => a.x - b.x);
  return [{ side: 'L', hand: m[0].hand }, { side: 'R', hand: m[1].hand }];
}

function processHand(hand, st, sx, sy) {
  const kp = hand.keypoints;
  const rawX = width - kp[8].x * sx, rawY = kp[8].y * sy;
  const thmX = width - kp[4].x * sx, thmY = kp[4].y * sy;
  st.sx = lerp(st.sx, rawX, 0.3);
  st.sy = lerp(st.sy, rawY, 0.3);
  st.pinch = lerp(st.pinch, dist(rawX, rawY, thmX, thmY), 0.2);
  const tips = [4, 8, 12, 16, 20];
  const names = ['THM', 'IDX', 'MID', 'RNG', 'PNK'];
  for (let i = 0; i < 5; i++) {
    st.fingers[names[i]] = {
      x: width - kp[tips[i]].x * sx,
      y: kp[tips[i]].y * sy,
    };
  }
}

// ============================================================
// 그래프 미니맵 — 우측 상단, 고정, 안 움직임
// ============================================================
async function loadGraph(dirPath) {
  const url = dirPath ? `/api/files?path=${encodeURIComponent(dirPath)}` : '/api/files';
  try {
    const d = await (await fetch(url)).json();
    gCurrentPath = d.path || '';
    gParentPath = d.parent || '';
    buildMiniGraph(d.items || [], d.path);
  } catch (e) { console.error(e); }
}

function buildMiniGraph(items, centerPath) {
  gNodes = [];
  const dirName = centerPath ? centerPath.split('/').filter(Boolean).pop() || '~' : '~';

  // 센터
  gCenter = { name: dirName, isDir: true, path: centerPath, x: 0, y: 0, size: 4, isCenter: true };
  gNodes.push(gCenter);

  // parent
  if (gParentPath && gParentPath !== centerPath) {
    gNodes.push({ name: '..', isDir: true, path: gParentPath, x: -40, y: -20, size: 3, isParent: true });
  }

  // children — 고정 위치, 원형 배치
  const count = max(items.length, 1);
  const r = 30 + min(count, 30) * 1.5;
  for (let i = 0; i < min(items.length, 50); i++) {
    const it = items[i];
    const ang = (TWO_PI / min(count, 50)) * i - HALF_PI;
    gNodes.push({
      name: it.name, isDir: it.isDir, path: it.path,
      x: cos(ang) * r, y: sin(ang) * r,
      size: it.isDir ? 2.5 : 1.5,
    });
  }
}

function drawMiniGraph() {
  if (gNodes.length === 0) return;

  // 우측 상단 영역
  const gx = width - 160;
  const gy = 100;
  const graphSize = 130;

  push();
  translate(gx, gy);

  // 엣지
  for (const n of gNodes) {
    if (n.isCenter) continue;
    stroke(0, 180, 230, 20);
    strokeWeight(0.3);
    line(gCenter.x, gCenter.y, n.x, n.y);
  }

  // 노드
  noStroke();
  for (const n of gNodes) {
    if (n.isCenter) {
      fill(0, 220, 255, 150);
      circle(n.x, n.y, n.size * 2);
    } else if (n.isDir) {
      fill(0, 200, 240, 80);
      circle(n.x, n.y, n.size * 2);
    } else {
      fill(60, 130, 180, 40);
      circle(n.x, n.y, n.size * 2);
    }
  }

  // 라벨 — 센터 이름만
  fill(0, 200, 240, 60);
  noStroke();
  textSize(9);
  textAlign(CENTER, TOP);
  textFont('sans-serif');
  text(gCenter.name, 0, gCenter.size + 6);

  pop();
}

// ============================================================
// 마우스 → 그래프 클릭
// ============================================================
function mouseClicked() {
  const gx = width - 160, gy = 100;
  const mx = mouseX - gx, my = mouseY - gy;

  for (const n of gNodes) {
    if (n.isCenter) continue;
    if (dist(mx, my, n.x, n.y) < 10 && (n.isDir || n.isParent)) {
      loadGraph(n.path);
      return;
    }
  }
}

// ============================================================
function windowResized() { resizeCanvas(windowWidth, windowHeight); }
