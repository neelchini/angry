// Only these people get past page 1 (capitals and extra spaces don't matter).
const ALLOWED_NAMES = ["tasnim", "swadheen"];

const MIN_DODGES = 5;
const MAX_DODGES = 8;
const DODGE_MS = 340; // a touch longer than the CSS transition on .yes

const $ = (id) => document.getElementById(id);
const nameInput = $("name-input");
const yes = $("yes");
const no = $("no");

const pages = document.querySelectorAll(".page");

// Where "next" leads. Pages left out are moved on by something else:
// the name, catching "yes", finding "no", choosing an answer, or the song ending.
const NEXT = {
  "page-anger": "page-please",
  "page-please": "page-convinced",
  "page-sing": "page-play",
  "page-hope": "page-lob",
};
const FOCUS = {
  "page-hello": "name-input", "page-question": "question", "page-anger": "how-angry",
  "page-please": "please-title", "page-convinced": "convinced-title", "page-sure": "sure-title",
  "page-sing": "sing-title", "page-play": "play", "page-hope": "hope-title", "page-lob": "lob-title",
};
// Runs each time a page opens.
const ON_OPEN = {
  "page-question": resetYes,
  "page-please": startShower,
  "page-convinced": startBubbles,
  "page-hope": () => later(() => goTo("page-lob"), HOPE_MS),
  "page-lob": () => {
    $("bye").classList.remove("show");
    later(() => $("bye").classList.add("show"), BYE_MS);
  },
};
const HOPE_MS = 6500; // how long page 9 stays before page 10 follows by itself
const BYE_MS = 2200;  // pause between "I lob u!" and "bye!"

let currentPage = "page-hello";
const visited = [];
let pageTimer = 0;

function later(action, ms) { pageTimer = setTimeout(action, ms); }

function showPage(id) {
  clearTimeout(pageTimer);
  stopSong();
  currentPage = id;
  document.body.dataset.page = id;
  pages.forEach((page) => { page.hidden = page.id !== id; });
  $("back").hidden = visited.length === 0;
  $("next").hidden = !NEXT[id];
  $(FOCUS[id]).focus();
  ON_OPEN[id]?.();
}

function goTo(id) {
  visited.push(currentPage);
  showPage(id);
}

$("back").addEventListener("click", () => showPage(visited.pop()));
$("next").addEventListener("click", () => goTo(NEXT[currentPage]));

/* ---------- Page 1: only the right names ---------- */

const pill = document.querySelector(".name-pill");
pill.addEventListener("animationend", () => pill.classList.remove("shake"));
nameInput.addEventListener("input", () => { $("name-error").textContent = ""; });

$("name-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = nameInput.value.trim().toLowerCase();
  if (!ALLOWED_NAMES.includes(name)) {
    $("name-error").textContent = "Hmm, you’re not my favourite. Try again?";
    pill.classList.add("shake");
    nameInput.select();
    return;
  }
  const shown = name[0].toUpperCase() + name.slice(1);
  document.querySelectorAll(".their-name").forEach((el) => { el.textContent = shown; });
  $("question").setAttribute("aria-label", `${shown}, are you angry at me?`);
  goTo("page-question");
});

/* ---------- The runaway "yes" ---------- */

// Picked fresh on each visit, so nobody can predict when it gives up.
let dodgesNeeded = MAX_DODGES;
let dodges = 0;
let moving = false;

function sendYesHome() {
  yes.style.removeProperty("--x");
  yes.style.removeProperty("--y");
}

function resetYes() {
  dodgesNeeded = MIN_DODGES + Math.floor(Math.random() * (MAX_DODGES - MIN_DODGES + 1));
  dodges = 0;
  sendYesHome();
  cancelAnimationFrame(watching);
  watching = requestAnimationFrame(watchYes);
}

const overlaps = (a, b, gap) =>
  a.left < b.right + gap && a.right > b.left - gap &&
  a.top < b.bottom + gap && a.bottom > b.top - gap;

// A random spot on screen, clear of the other content and away from the cursor.
function pickSpot(from) {
  const { width, height } = yes.getBoundingClientRect();
  const margin = 16;
  const obstacles = [no, $("question"), $("back")].map((el) => el.getBoundingClientRect());
  const wanted = Math.min(innerWidth, innerHeight) * 0.3;
  let best = null;

  for (let i = 0; i < 200; i++) {
    const left = margin + Math.random() * (innerWidth - width - margin * 2);
    const top = margin + Math.random() * (innerHeight - height - margin * 2);
    const box = { left, top, right: left + width, bottom: top + height };
    if (obstacles.some((o) => overlaps(box, o, 10))) continue;

    const distance = Math.hypot(left + width / 2 - from.x, top + height / 2 - from.y);
    if (distance >= wanted) return box;
    if (!best || distance > best.distance) best = { ...box, distance };
  }
  return best ?? { left: margin, top: innerHeight - height - margin };
}

function dodge(event) {
  if (moving || dodges >= dodgesNeeded) return;
  dodges++;
  moving = true;

  const now = yes.getBoundingClientRect();
  // Keyboard "clicks" have no cursor position, so run from the button itself.
  const from = event.type === "click"
    ? { x: now.left + now.width / 2, y: now.top + now.height / 2 }
    : { x: event.clientX, y: event.clientY };
  const spot = pickSpot(from);
  // Measure from the resting place, not the current one: mid-animation
  // positions would add up and push the button off-screen.
  const stage = yes.offsetParent.getBoundingClientRect();
  yes.style.setProperty("--x", `${spot.left - stage.left - yes.offsetLeft}px`);
  yes.style.setProperty("--y", `${spot.top - stage.top - yes.offsetTop}px`);

  setTimeout(() => { moving = false; }, DODGE_MS);
}

yes.addEventListener("pointerenter", dodge); // mouse gets close
yes.addEventListener("pointermove", dodge);  // mouse was already there
yes.addEventListener("pointerdown", dodge);  // finger tap

yes.addEventListener("click", (event) => {
  if (moving) return;
  if (dodges < dodgesNeeded) return dodge(event);
  onYes();
});
no.addEventListener("click", onNo);

// If the window changes size, bring "yes" home so it can't be stranded off-screen.
addEventListener("resize", sendYesHome);

function onYes() {
  poseFace(Number(anger.value));
  goTo("page-anger");
}

function onNo() {
  goTo("page-lob"); // not angry at all? straight to the happy ending
}

/* ---------- Elephants for pages 6-10 ---------- */

// size: the picture's own size. skin / ink: eyelid and lash colours.
// eyes: [x, y, half width, half height]. shut: eyes already closed, so a blink is a squeeze.
const ELEPHANTS = {
  hello:   { file: "elephant-hello.png",   size: [639, 610], skin: "#c7cee8", ink: "#232a42", eyes: [[130.5, 257.5, 19.5, 29], [287, 291.5, 30.5, 33.5]] },
  blanket: { file: "elephant-blanket.png", size: [800, 775], skin: "#c0c8da", ink: "#1d1512", eyes: [[266, 301, 42, 49], [486, 351, 46, 47]] },
  sing:    { file: "elephant-sing.png",    size: [782, 800], skin: "#c0dcf6", ink: "#000", flip: true, shut: true, eyes: [[381, 199, 36, 27], [583, 199, 38, 27]] },
  dance:   { file: "elephant-dance.png",   size: [400, 354], skin: "#b0c4de", ink: "#000", shut: true, eyes: [[148, 64, 16, 10], [215, 85, 19, 15]] },
  big:     { file: "elephant-big.png",     size: [560, 515], skin: "#b2b9d8", ink: "#2c3357", eyes: [[149, 193, 20, 28], [281, 220, 24, 30]] },
  bird:    { file: "elephant-bird.svg",    size: [226, 182], skin: "#dedbd6", ink: "#48281c", shut: true, eyes: [[80.5, 52.5, 6.5, 6.5], [124, 63.5, 8.5, 7.5]] },
  bee:     { file: "elephant-bee.svg",     size: [230, 214], skin: "#c9c9c9", ink: "#000", eyes: [[102.4, 99.5, 10.2, 10.6], [141.3, 74.8, 6, 8.3]] },
  grey:    { file: "elephant-grey.svg",    size: [300, 232], skin: "#dce1e8", ink: "#000", eyes: [[103, 94.3, 5.2, 8], [168.6, 94.3, 5.2, 8]] },
  flower:  { file: "elephant-flower.svg",  size: [256, 146], skin: "#9dc9ee", ink: "#55625c", eyes: [[146.5, 61.5, 5.8, 7], [157.5, 58, 5.4, 6.3]] },
  thumb:   { file: "elephant-thumb.svg",   size: [415, 300], skin: "#b1a591", ink: "#7a4d20", shut: true, eyes: [[212, 151, 24, 17], [297, 141, 14, 14]] },
  shy:     { file: "elephant-shy.svg",     size: [346, 346], skin: "#b1a591", ink: "#7a4d20", shut: true, eyes: [[124, 111, 15, 10], [226, 109, 10.5, 8]] },
  lines:   { file: "elephant-lines.svg",   size: [356, 330], skin: "#f9ead5", ink: "#000", eyes: [[131, 145, 19, 22.5], [223, 126.5, 19, 23.5]] },
};

document.querySelectorAll("[data-elephant]").forEach((svg) => {
  const { file, size: [w, h], skin, ink, eyes, flip, shut } = ELEPHANTS[svg.dataset.elephant];
  const lids = eyes.map(([x, y, rx, ry]) => `
    <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${skin}"/>
    <path d="M${x - rx * 0.8} ${y}Q${x} ${y + ry * (shut ? 0.1 : 0.8)} ${x + rx * 0.8} ${y}"
      fill="none" stroke="${ink}" stroke-width="${rx * 0.2}" stroke-linecap="round"/>`).join("");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `<g ${flip ? `transform="translate(${w} 0) scale(-1 1)"` : ""}>
    <image href="assets/${file}" width="${w}" height="${h}"/><g class="lids">${lids}</g></g>`;
});

/* ---------- Every elephant blinks (the outline ones on pages 4 and 5 don't) ---------- */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function keepBlinking(elephant) {
  const blink = async () => {
    elephant.classList.add("blink");
    await wait(150);
    elephant.classList.remove("blink");
  };
  while (true) {
    await wait(1800 + Math.random() * 3000);
    await blink();
    if (Math.random() < 0.2) { // now and then, a double blink
      await wait(160);
      await blink();
    }
  }
}
document.querySelectorAll(".elephant").forEach(keepBlinking);

/* ---------- Page 2: eyes follow "yes" ---------- */

const irises = [...$("peek").querySelectorAll(".iris")].map((el) => ({
  el,
  x: +el.dataset.x, y: +el.dataset.y,    // middle of the eye
  rx: +el.dataset.rx, ry: +el.dataset.ry, // how far the iris may travel
}));

let watching = 0;

function watchYes() {
  if ($("page-question").hidden) return;
  const target = yes.getBoundingClientRect();
  const tx = target.left + target.width / 2;
  const ty = target.top + target.height / 2;

  for (const iris of irises) {
    const face = iris.el.parentNode.getScreenCTM();
    const eye = new DOMPoint(iris.x, iris.y).matrixTransform(face);
    const dx = tx - eye.x;
    const dy = ty - eye.y;
    const distance = Math.hypot(dx, dy) || 1;
    const reach = Math.min(1, distance / 120); // relax when "yes" is right on the face
    const x = iris.x + (dx / distance) * reach * iris.rx;
    const y = iris.y + (dy / distance) * reach * iris.ry;
    iris.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  }
  watching = requestAnimationFrame(watchYes);
}

/* ---------- Page 3: the face matches the number ---------- */

const anger = $("anger");
const sides = [...document.querySelectorAll(".side")];

// Three key expressions; anything in between is a blend of its neighbours.
//   brow*: height of the brow's outer end, middle and inner end (smaller = higher)
//   lid*:  height of the upper eyelid at the outer and inner corner
//   glance: how far the eyes slide sideways, towards the meter
const FACES = {
  normal:    { browOut: 182, browMid: 112, browIn: 132, lidOut: 255, lidIn: 255, glance: 0,  water: 0, sweat: 0, tears: 0 },
  conscious: { browOut: 168, browMid: 100, browIn: 72,  lidOut: 255, lidIn: 255, glance: 24, water: 0, sweat: 1, tears: 0 },
  sad:       { browOut: 215, browMid: 145, browIn: 70,  lidOut: 365, lidIn: 262, glance: 0,  water: 1, sweat: 0, tears: 1 },
};

function faceFor(percent) {
  if (percent < 50) return FACES.normal;
  const [from, to, t] = percent <= 75
    ? [FACES.normal, FACES.conscious, (percent - 50) / 25]
    : [FACES.conscious, FACES.sad, (percent - 75) / 25];
  return Object.fromEntries(Object.keys(from).map((k) => [k, from[k] + (to[k] - from[k]) * t]));
}

for (const side of sides) {
  side.innerHTML = `
    <ellipse cx="198" cy="549" rx="67" ry="48" fill="#dccbe6"/>
    <g class="eye"><g clip-path="url(#sit-eye)">
      <g class="ball">
        <ellipse cx="284" cy="406" rx="103" ry="129" fill="#2a3b57"/>
        <ellipse class="water" cx="284" cy="520" rx="92" ry="52" fill="#7fb0ee"/>
        <g class="shine">
          <circle cx="${side.dataset.side > 0 ? 313 : 312}" cy="360" r="42" fill="#fff"/>
          <ellipse cx="265" cy="487" rx="33" ry="27" fill="#4d6284" transform="rotate(30 265 487)"/>
          <circle class="water" cx="238" cy="425" r="21" fill="#fff"/>
        </g>
      </g>
      <path class="droop" fill="#c5dafc" stroke="#2a3b57" stroke-width="12"/>
    </g></g>
    <path class="brow" fill="none" stroke="#2a3b57" stroke-width="19" stroke-linecap="round"/>`;
}

function poseFace(percent) {
  const f = faceFor(percent);
  for (const side of sides) {
    const dir = Number(side.dataset.side); // the mirrored side must glance the other way
    const part = (name) => side.querySelector(name);
    part(".ball").setAttribute("transform", `translate(${dir * f.glance * 0.35} 0)`);
    part(".shine").setAttribute("transform", `translate(${dir * f.glance} ${f.glance * 0.5})`);
    part(".droop").setAttribute("d",
      `M150 200V${f.lidOut}Q284 ${(f.lidOut + f.lidIn) / 2 - 24} 418 ${f.lidIn}V200Z`);
    part(".brow").setAttribute("d", `M238 ${f.browOut}Q262 ${f.browMid} 324 ${f.browIn}`);
    side.querySelectorAll(".water").forEach((el) => el.setAttribute("opacity", f.water));
  }
  $("sweat").setAttribute("opacity", f.sweat);
  $("tears").setAttribute("opacity", f.tears);
}

anger.addEventListener("input", () => {
  $("meter").style.setProperty("--pct", anger.value);
  $("meter-value").textContent = `${anger.value}%`;
  poseFace(Number(anger.value));
});

/* ---------- Page 4: it's raining pls ---------- */

const random = (min, max) => min + Math.random() * (max - min);

function startShower() {
  const drops = innerWidth < 700 ? 20 : 34;
  $("shower").replaceChildren(...Array.from({ length: drops }, (_, i) => {
    const drop = new Image();
    drop.src = "assets/text-plsssss.svg";
    drop.alt = "";
    const size = random(110, 230);
    const style = {
      left: `${random(-3, 88)}vw`,
      size: `${size}px`,
      hue: `${(i * 47) % 360}deg`,
      tilt: `${random(-25, 25)}deg`,
      time: `${random(3.2, 5.5)}s`,
      delay: `${random(0, 4.5)}s`,
    };
    for (const [name, value] of Object.entries(style)) drop.style.setProperty(`--${name}`, value);
    drop.addEventListener("animationend", () => drop.remove());
    return drop;
  }));
}

/* ---------- Page 5: many yes, one no ---------- */

const YES_COUNT = 26;
const YES_COLOURS = ["#72a2e6", "#fac7cb", "#e2a9f0", "#a5b4e0", "#fde8a4", "#b0b4cc", "#a2d1bb"];
const YES_SIZES = [[58, 42], [82, 66], [56, 62], [130, 66], [160, 78]];
let bubbles = [];
let bubbling = 0;

function startBubbles() {
  cancelAnimationFrame(bubbling);
  const shrink = innerWidth < 700 ? 0.75 : 1;
  const makeBubble = (word, width, height, colour) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `bubble bubble-${word}`;
    el.textContent = word;
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    if (colour) el.style.background = colour;
    const angle = random(0, Math.PI * 2);
    const speed = random(45, 110); // pixels per second
    return {
      el, width, height,
      x: random(0, innerWidth - width), y: random(0, innerHeight - height),
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      wobble: random(0, 6),
    };
  };

  bubbles = Array.from({ length: YES_COUNT }, (_, i) => {
    const [w, h] = YES_SIZES[i % YES_SIZES.length];
    return makeBubble("yes", w * shrink, h * shrink, YES_COLOURS[i % YES_COLOURS.length]);
  });
  const no = makeBubble("no", 46, 46);
  bubbles.splice(Math.floor(YES_COUNT / 2), 0, no); // in the middle of the pile

  for (const bubble of bubbles) {
    bubble.el.addEventListener("click", () => {
      if (bubble === no) return goTo("page-sure");
      bubble.el.classList.add("popped"); // wrong one: it pops, then floats back in
      setTimeout(() => bubble.el.classList.remove("popped"), 3500);
    });
  }
  $("bubbles").replaceChildren(...bubbles.map((b) => b.el));

  let last = performance.now();
  const step = (now) => {
    if (currentPage !== "page-convinced") return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    for (const b of bubbles) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const maxX = innerWidth - b.width;
      const maxY = innerHeight - b.height;
      if (b.x < 0 || b.x > maxX) { b.vx = Math.abs(b.vx) * (b.x < 0 ? 1 : -1); b.x = Math.max(0, Math.min(maxX, b.x)); }
      if (b.y < 0 || b.y > maxY) { b.vy = Math.abs(b.vy) * (b.y < 0 ? 1 : -1); b.y = Math.max(0, Math.min(maxY, b.y)); }
      const bob = Math.sin(now / 600 + b.wobble) * 5;
      b.el.style.transform = `translate(${b.x}px, ${b.y + bob}px)`;
    }
    bubbling = requestAnimationFrame(step);
  };
  bubbling = requestAnimationFrame(step);
}

/* ---------- Page 6 ---------- */

$("sure-yes").addEventListener("click", () => goTo("page-sing"));
$("sure-no").addEventListener("click", () => goTo("page-sing"));

/* ---------- Page 8: play the voice, everyone dances ---------- */

// Save the recording as assets/voice.mp3 (or voice.m4a) and it is used automatically.
// Until then a little made-up music-box tune plays instead.
const VOICE_FILES = ["assets/voice.mp3", "assets/voice.m4a"];
let song = null; // { stop } while something is playing

function stopSong() {
  song?.stop();
  song = null;
  $("dance-floor").classList.remove("dancing");
}

$("play").addEventListener("click", async () => {
  if (song) return;
  const thisSong = song = { stop() {} };
  const finished = () => { if (song === thisSong) goTo("page-hope"); };
  const context = new AudioContext(); // must be made during the click
  thisSong.stop = () => context.close();

  for (const file of VOICE_FILES) {
    const audio = new Audio(file);
    audio.addEventListener("ended", finished);
    try {
      await audio.play();
    } catch {
      continue; // not there (yet)
    }
    if (song !== thisSong) return audio.pause(); // they left while it was loading
    context.close();
    thisSong.stop = () => audio.pause();
    $("dance-floor").classList.add("dancing");
    return;
  }
  if (song !== thisSong) return;
  playPlaceholder(context, finished);
  $("dance-floor").classList.add("dancing");
});

function playPlaceholder(context, finished) {
  const beat = 0.42;
  const notes = [60, 64, 67, 72, 71, 67, 64, 67, 65, 69, 72, 69, 67, 64, 62, 0,
                 60, 64, 67, 72, 74, 72, 69, 67, 65, 64, 62, 67, 60, 0, 60, 0];
  notes.forEach((note, i) => {
    if (!note) return;
    const start = context.currentTime + 0.05 + i * beat;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "triangle";
    tone.frequency.value = 440 * 2 ** ((note + 12 - 69) / 12);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.16, start + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, start + beat * 1.9);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + beat * 2);
  });
  setTimeout(finished, notes.length * beat * 1000 + 300);
}
