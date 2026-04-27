import QRCode from 'https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm';

const form = document.getElementById('qr-form');
const urlInput = document.getElementById('url-input');
const canvas = document.getElementById('qr-canvas');
const canvasWrap = document.querySelector('.canvas-wrap');
const emptyState = document.getElementById('empty-state');
const message = document.getElementById('message');
const statusBadge = document.getElementById('status-badge');
const downloadButton = document.getElementById('download-button');
const downloadSvgButton = document.getElementById('download-svg-button');
const copyButton = document.getElementById('copy-button');

const FALLBACK_URL = 'https://example.com';

let currentValue = '';
let resizeObserver = null;
let resizeTimer = null;

function setStatus(kind, text) {
  if (statusBadge) {
    statusBadge.className = `status ${kind}`;
    statusBadge.textContent = text;
  }
}

function setMessage(text) {
  if (message) message.textContent = text || '';
}

function sanitizeUrl(input) {
  const value = (input || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[\w.-]+\.[a-z]{2,}/i.test(value)) return `https://${value}`;
  return value;
}

function getCssSize() {
  if (!canvasWrap) return 128;
  const rect = canvasWrap.getBoundingClientRect();
  const size = Math.min(rect.width, rect.height || rect.width);
  return Math.max(32, Math.floor(size));
}

function resizeCanvasTo(cssSize) {
  const scale = window.devicePixelRatio || 1;
  const physical = Math.max(21, Math.floor(cssSize * scale));
  canvas.width = physical;
  canvas.height = physical;
  return physical;
}

async function renderQr(rawValue) {
  const value = sanitizeUrl(rawValue);

  if (!value) {
    if (emptyState) emptyState.hidden = false;
    if (downloadButton) downloadButton.disabled = true;
    if (downloadSvgButton) downloadSvgButton.disabled = true;
    if (copyButton) copyButton.disabled = true;
    setStatus('status--idle', 'In attesa');
    setMessage('Suggerimento: usa un link corto per ottenere un QR più leggibile.');
    const ctx = canvas.getContext('2d');
    ctx && ctx.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }

  try {
    setStatus('status--ready', 'Pronto');
    setMessage('Il QR è stato generato. Puoi scaricarlo in PNG o copiare il link se vuoi ripartire da lì.');
    if (emptyState) emptyState.hidden = true;

    const cssSize = getCssSize();
    const pixelSize = resizeCanvasTo(cssSize);

    await QRCode.toCanvas(canvas, value, {
      width: pixelSize,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#08101d',
        light: '#ffffff',
      },
    });

    // QRCode imposta width/height inline sul canvas: li rimuoviamo
    // per lasciare al CSS il controllo del layout responsivo.
    canvas.style.removeProperty('width');
    canvas.style.removeProperty('height');

    if (downloadButton) downloadButton.disabled = false;
    if (downloadSvgButton) downloadSvgButton.disabled = false;
    if (copyButton) copyButton.disabled = false;
    canvas.classList.remove('fade-in');
    void canvas.offsetWidth;
    canvas.classList.add('fade-in');
  } catch (err) {
    console.error(err);
    if (downloadButton) downloadButton.disabled = true;
    if (downloadSvgButton) downloadSvgButton.disabled = true;
    if (copyButton) copyButton.disabled = true;
    if (emptyState) emptyState.hidden = false;
    setStatus('status--error', 'Errore');
    setMessage('Non sono riuscito a generare il QR. Verifica che il link sia valido e riprova.');
  }
}

function debounceRender(value, delay = 120) {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => renderQr(value), delay);
}

function startResizeObserver() {
  if (typeof ResizeObserver === 'undefined' || !canvasWrap) return;
  resizeObserver = new ResizeObserver(() => {
    debounceRender(currentValue);
  });
  resizeObserver.observe(canvasWrap);
}

async function downloadPng() {
  const link = sanitizeUrl(urlInput.value) || FALLBACK_URL;
  try {
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) return resolve(result);
        reject(new Error('Canvas export failed'));
      }, 'image/png');
    });

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    try {
      anchor.download = `qr-${new URL(link).hostname.replace(/[^a-z0-9-]+/gi, '_') || 'code'}.png`;
    } catch {
      anchor.download = 'qr.png';
    }
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
    setMessage('PNG scaricato correttamente.');
  } catch (error) {
    console.error(error);
    setStatus('status--error', 'Errore download');
    setMessage('Non riesco ad esportare il PNG in questo browser.');
  }
}

async function copyLink() {
  const value = sanitizeUrl(urlInput.value);
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    setMessage('Link copiato negli appunti.');
  } catch (error) {
    console.error(error);
    setMessage('Non riesco ad accedere agli appunti in questo browser.');
  }
}

async function downloadSvg() {
  const link = sanitizeUrl(urlInput.value) || FALLBACK_URL;
  try {
    const svg = await QRCode.toString(link, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#08101d',
        light: '#ffffff',
      },
    });

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    try {
      anchor.download = `qr-${new URL(link).hostname.replace(/[^a-z0-9-]+/gi, '_') || 'code'}.svg`;
    } catch {
      anchor.download = 'qr.svg';
    }
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
    setMessage('SVG scaricato correttamente.');
  } catch (error) {
    console.error(error);
    setStatus('status--error', 'Errore download');
    setMessage('Non riesco ad esportare l\'SVG in questo browser.');
  }
}

form && form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = urlInput.value || '';
  currentValue = sanitizeUrl(raw);
  await renderQr(currentValue);
});

downloadButton && downloadButton.addEventListener('click', downloadPng);
downloadSvgButton && downloadSvgButton.addEventListener('click', downloadSvg);
copyButton && copyButton.addEventListener('click', copyLink);

window.addEventListener('load', () => {
  startResizeObserver();
  // initial value
  urlInput.value = FALLBACK_URL;
  currentValue = FALLBACK_URL;
  renderQr(currentValue);
});

window.addEventListener('orientationchange', () => debounceRender(currentValue));