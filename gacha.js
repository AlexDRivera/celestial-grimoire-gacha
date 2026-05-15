/* ============================================================
   CELESTIAL GRIMOIRE GACHA — Lógica principal
   ============================================================
   Dependencias:
     - grimoire_data.json  (cargado via fetch en index.html)
     - styles.css

   Estructura de cada item en el JSON:
     n  → nombre del item
     c  → categoría (Adventurer, Bard, etc.)
     cp → costo en CP (número)
     r  → rareza (Common | Uncommon | Rare | Epic | Legendary | Mythic)
     s  → setting/fuente de origen
     d  → descripción
   ============================================================ */

'use strict';

/* ── Constantes de rareza ── */

// Orden numérico (para el filtro de rareza mínima)
const RARITY_ORDER = {
  Common:    0,
  Uncommon:  1,
  Rare:      2,
  Epic:      3,
  Legendary: 4,
  Mythic:    5,
};

// Pesos para el sistema de probabilidad ponderada
// Cuanto más alto el número, más probable que salga esa rareza
const RARITY_WEIGHTS = {
  Common:    40,
  Uncommon:  30,
  Rare:      18,
  Epic:       8,
  Legendary:  3,
  Mythic:     1,
};

// Color hexadecimal por rareza (para el borde del panel de resultado)
const RARITY_COLORS = {
  Common:    '#888888',
  Uncommon:  '#4ec94e',
  Rare:      '#5090e0',
  Epic:      '#a060e0',
  Legendary: '#e0a020',
  Mythic:    '#ff6080',
};

/* ── Ancho de carta + gap en px (debe coincidir con el CSS) ── */
const CARD_W = 172;

/* ── Estado global ── */
let ALL_ITEMS = [];   // todos los items cargados del JSON
let spinning  = false; // true mientras la animación está en curso
let animFrame = null;  // id del requestAnimationFrame activo

/* ── Referencias al DOM ── */
const reelOuter  = document.getElementById('reelOuter');
const reelTrack  = document.getElementById('reelTrack');
const rollBtn    = document.getElementById('rollBtn');
const resultBox  = document.getElementById('resultBox');
const catSel     = document.getElementById('catFilter');
const minRarSel  = document.getElementById('minRarity');
const poolCount  = document.getElementById('poolCount');
const filterDesc = document.getElementById('filterDesc');


/* ============================================================
   CARGA DE DATOS
   ============================================================ */

/**
 * Carga el JSON de datos y arranca la aplicación.
 * Si falla, muestra un mensaje de error en pantalla.
 */
async function loadData() {
  try {
    const res  = await fetch('grimoire_data.json');
    ALL_ITEMS  = await res.json();
    init();
  } catch (err) {
    resultBox.innerHTML = `<div class="empty-msg" style="color:#e05050;">
      Error al cargar grimoire_data.json.<br>
      Asegúrate de que el archivo está en la misma carpeta que index.html.
    </div>`;
    console.error('Error cargando datos:', err);
  }
}


/* ============================================================
   INICIALIZACIÓN
   ============================================================ */

/**
 * Rellena el selector de categorías, conecta los eventos
 * y deja el reel en su estado inicial (oscuro).
 */
function init() {
  // Construir opciones de categoría a partir de los datos
  const cats = [...new Set(ALL_ITEMS.map(i => i.c))].sort();
  cats.forEach(cat => {
    const opt = document.createElement('option');
    opt.value       = cat;
    opt.textContent = cat;
    catSel.appendChild(opt);
  });

  // Conectar eventos de los filtros
  catSel.onchange    = updatePoolInfo;
  minRarSel.onchange = updatePoolInfo;
  document.getElementById('maxCp').onchange = updatePoolInfo;

  // Mostrar info inicial del pool
  updatePoolInfo();

  // Reel vacío/oscuro hasta que se presione Roll
  initReel();
}


/* ============================================================
   FILTROS Y POOL
   ============================================================ */

/**
 * Devuelve los items que pasan los filtros actuales.
 * @returns {Array} Subconjunto de ALL_ITEMS
 */
function getPool() {
  const cat  = catSel.value;
  const minR = parseInt(minRarSel.value);
  const maxCp = parseInt(document.getElementById('maxCp').value);


  return ALL_ITEMS.filter(item =>
    (cat === 'all' || item.c === cat) &&
    RARITY_ORDER[item.r] >= minR &&
    item.cp <= maxCp
  );
}

/**
 * Actualiza el contador y la descripción del pool activo.
 */
function updatePoolInfo() {
  const pool = getPool();
  poolCount.textContent = pool.length.toLocaleString();

  const catText = catSel.value === 'all' ? 'All categories' : catSel.value;
  const rarLabels = ['Common+', 'Uncommon+', 'Rare+', 'Epic+', 'Legendary+', 'Mythic only'];
  const rarText   = rarLabels[parseInt(minRarSel.value)];

  filterDesc.textContent = `${rarText}, ${catText}`;
}


/* ============================================================
   RULETA — construcción y animación
   ============================================================ */

/**
 * Crea el reel inicial con cartas vacías/oscuras.
 * Se llama al cargar la página y en cada resize.
 */
function initReel() {
  reelTrack.innerHTML = '';

  // 7 cartas vacías para llenar el ancho visible
  for (let i = 0; i < 7; i++) {
    const card = document.createElement('div');
    card.className = 'reel-card';
    reelTrack.appendChild(card);
  }

  // Centrar visualmente en la carta 3
  const center = reelOuter.offsetWidth / 2 - CARD_W / 2 + 16;
  reelTrack.style.transform = `translateX(${center - 3 * CARD_W}px)`;
}

/**
 * Rellena el reel con 30 items aleatorios del pool dado.
 * @param {Array} pool - Lista de items disponibles
 */
function buildReel(pool) {
  reelTrack.innerHTML = '';

  for (let i = 0; i < 30; i++) {
    const item = weightedRandom(pool);
    const card = document.createElement('div');
    card.className = `reel-card rarity-${item.r}`;
    card.innerHTML = `
      <div class="card-name">${escapeHtml(item.n)}</div>
      <div class="card-cat">${escapeHtml(item.c)}</div>
    `;
    reelTrack.appendChild(card);
  }
}

/**
 * Elige un item al azar con probabilidad ponderada por rareza.
 * @param {Array} pool - Lista de items disponibles
 * @returns {Object} Item ganador
 */
function weightedRandom(pool) {
  const weights = pool.map(i => RARITY_WEIGHTS[i.r] || 1);
  const total   = weights.reduce((a, b) => a + b, 0);
  let rand      = Math.random() * total;

  for (let i = 0; i < pool.length; i++) {
    rand -= weights[i];
    if (rand <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * Función de ease-out cuártica.
 * Arranca rápido y desacelera suavemente al final.
 * @param {number} t - Progreso entre 0 y 1
 * @returns {number} Valor de ease
 */
function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}


/* ============================================================
   TIRADA PRINCIPAL
   ============================================================ */

/**
 * Inicia la animación de tirada.
 * Llamado por el botón Roll en el HTML.
 */
function startRoll() {
  const pool = getPool();

  if (pool.length === 0) {
    alert('¡No hay items que coincidan con los filtros!');
    return;
  }
  if (spinning) return;

  spinning = true;
  rollBtn.disabled = true;
  reelOuter.classList.add('spinning');

  resultBox.className = 'result-box empty';
  resultBox.innerHTML = '<div class="empty-msg">Rolling...</div>';

  // 1. Elegir ganador UNA vez
  const winner = weightedRandom(pool);

  // 2. Construir reel y colocar al ganador en posición 22
  buildReel(pool);
  const cards = reelTrack.children;
  cards[22].className = `reel-card rarity-${winner.r}`;
  cards[22].innerHTML = `
    <div class="card-name">${escapeHtml(winner.n)}</div>
    <div class="card-cat">${escapeHtml(winner.c)}</div>
  `;

  // 3. La línea dorada está en el centro exacto del contenedor
  const lineX = reelOuter.offsetWidth / 2;

  // 4. startX: el track empieza con la carta 0 bajo la línea
  const startX = lineX;

  // 5. endX: el track termina con el CENTRO de la carta 22 bajo la línea
  //    centro de carta 22 = startX - 22*CARD_W - CARD_W/2... no
  //    cuando el track está en posición X, la carta N empieza en: X + N*CARD_W
  //    queremos que el centro de carta 22 == lineX
  //    X + 22*CARD_W + CARD_W/2 = lineX  →  X = lineX - 22*CARD_W - CARD_W/2
  const endX = lineX - 22 * CARD_W - CARD_W / 2;

  const DURATION = 4000;
  let startTime = null;

  function animate(timestamp) {
    if (!startTime) startTime = timestamp;

    const elapsed  = timestamp - startTime;
    const t        = Math.min(elapsed / DURATION, 1);
    const eased    = easeOutQuart(t);
    const currentX = startX + (endX - startX) * eased;

    reelTrack.style.transform = `translateX(${currentX}px)`;

    if (t < 1) {
      animFrame = requestAnimationFrame(animate);
    } else {
      // Asegurar posición exacta al terminar
      reelTrack.style.transform = `translateX(${endX}px)`;
      cards[22].classList.add('selected');

      spinning = false;
      reelOuter.classList.remove('spinning');
      rollBtn.disabled = false;
      showResult(winner);
    }
  }

  reelTrack.style.transform = `translateX(${startX}px)`;
  animFrame = requestAnimationFrame(animate);
}

/* ============================================================
   PANEL DE RESULTADO
   ============================================================ */

/**
 * Muestra la información completa del item ganador.
 * @param {Object} item - El item obtenido
 */
function showResult(item) {
  const rColor = RARITY_COLORS[item.r] || '#c8a44e';
  const cpText = item.cp === 0 ? 'Free (0 CP)' : `${item.cp} CP`;

  resultBox.style.setProperty('--result-color', rColor);
  resultBox.className = 'result-box has-result';

  resultBox.innerHTML = `
    <div class="result-header">
      <div>
        <div class="result-name">${escapeHtml(item.n)}</div>
        <div class="result-badges">
          <span class="badge badge-cat">⚔ ${escapeHtml(item.c)}</span>
          <span class="badge badge-rarity br-${item.r}">${item.r}</span>
          <span class="badge badge-cp">✦ ${cpText}</span>
        </div>
      </div>
      <button class="copy-btn" onclick="copyResult()">Copy</button>
    </div>
    <div class="result-source">From: <span>${escapeHtml(item.s)}</span></div>
    <div class="result-desc" id="resultDesc">${escapeHtml(item.d || '')}</div>
  `;
}

/**
 * Copia la descripción del resultado al portapapeles.
 */
function copyResult() {
  const desc = document.getElementById('resultDesc');
  if (!desc) return;

  navigator.clipboard.writeText(desc.textContent).then(() => {
    const btn = document.querySelector('.copy-btn');
    if (btn) {
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
    }
  });
}


/* ============================================================
   UTILIDADES
   ============================================================ */

/**
 * Escapa caracteres HTML especiales para evitar XSS.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;');
}


/* ============================================================
   EVENTOS GLOBALES
   ============================================================ */

// Recentrar el reel al cambiar el tamaño de la ventana
window.addEventListener('resize', () => {
  if (!spinning) initReel();
});

// Arrancar todo al cargar la página
loadData();
