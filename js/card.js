/*
 * Audio Twin — share card generator.
 * Draws a 1080x1920 PNG on a canvas. Runs entirely in the browser.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('share-canvas');
  var locationInput = document.getElementById('card-location');
  var shareButton = document.getElementById('share-btn');
  var downloadButton = document.getElementById('download-btn');
  var statusLine = document.getElementById('share-status');
  if (!canvas || !locationInput || !shareButton || !downloadButton) return;

  var context = canvas.getContext('2d');
  var WIDTH = 1080;
  var HEIGHT = 1920;
  var BG = '#F4F1EA';
  var INK = '#000000';
  var ACCENT = '#C6FF00';

  var locationName = readParam('location');
  var drawFrame = 0;
  var facts = {
    age: readParam('age'),
    star_sign: readParam('star_sign'),
    listens: readParam('listens'),
    joined: readParam('joined')
  };
  locationInput.value = locationName;

  function readParam(name) {
    var hash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get(name);
    var query = new URLSearchParams(window.location.search).get(name);
    return (hash || query || '').trim();
  }

  function siteUrl() {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return new URL('.', window.location.href).href.replace(/\/$/, '');
    }
    return 'TODO_DOMAIN';
  }

  function prettySiteUrl() {
    return siteUrl().replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }

  function setStatus(text) {
    if (statusLine) statusLine.textContent = text || '';
    if (statusLine) statusLine.hidden = !text;
  }

  function syncHash() {
    var url = new URL(window.location.href);
    var params = new URLSearchParams();
    if (locationName) params.set('location', locationName);
    if (facts.age) params.set('age', facts.age);
    if (facts.star_sign) params.set('star_sign', facts.star_sign);
    if (facts.listens) params.set('listens', facts.listens);
    if (facts.joined) params.set('joined', facts.joined);
    var hash = params.toString();
    url.hash = hash ? '#' + hash : '';
    try {
      window.history.replaceState(null, '', url);
    } catch (error) {
      /* Some file:// browsers refuse history changes. The card still works. */
    }
  }

  function wrapText(text, maxWidth) {
    var words = text.split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      var test = line ? line + ' ' + word : word;
      if (!line || context.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function layoutLocation(text) {
    var maxWidth = WIDTH - 168;
    var size = 132;
    var lines = [];
    while (size >= 56) {
      context.font = '400 ' + size + 'px "Archivo Black", "Arial Black", sans-serif';
      lines = wrapText(text, maxWidth);
      var fits = lines.length <= 3 && lines.every(function (line) {
        return context.measureText(line).width <= maxWidth;
      });
      if (fits) break;
      size -= 6;
    }
    return { size: size, lines: lines };
  }

  function fitFont(text, maxWidth, startSize, weight, family) {
    var size = startSize;
    while (size > 16) {
      context.font = weight + ' ' + size + 'px ' + family;
      if (context.measureText(text).width <= maxWidth) break;
      size -= 2;
    }
    return size;
  }

  function drawFact(x, y, w, h, label, value) {
    var text = value || '—';
    context.fillStyle = BG;
    context.fillRect(x, y, w, h);
    context.strokeStyle = INK;
    context.lineWidth = 5;
    context.strokeRect(x, y, w, h);

    context.fillStyle = ACCENT;
    context.fillRect(x, y, w, 46);
    context.strokeStyle = INK;
    context.lineWidth = 5;
    context.strokeRect(x, y, w, 46);

    context.fillStyle = INK;
    context.textBaseline = 'middle';
    context.font = '700 22px "Space Mono", monospace';
    context.fillText(label, x + 18, y + 24);

    context.textBaseline = 'alphabetic';
    var size = fitFont(text, w - 44, 46, '400', '"Archivo Black", "Arial Black", sans-serif');
    context.font = '400 ' + size + 'px "Archivo Black", "Arial Black", sans-serif';
    context.fillStyle = INK;
    context.fillText(text, x + 22, y + h - 24);
  }

  function draw() {
    var location = (locationName || 'YOUR CITY').toUpperCase();

    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = BG;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    /* Heavy frame */
    context.strokeStyle = INK;
    context.lineWidth = 14;
    context.strokeRect(34, 34, WIDTH - 68, HEIGHT - 68);

    /* Top label */
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.font = '700 30px "Space Mono", monospace';
    var badge = 'AUDIO TWIN';
    var badgeWidth = context.measureText(badge).width + 40;
    context.fillStyle = INK;
    context.fillRect(72, 78, badgeWidth, 62);
    context.fillStyle = ACCENT;
    context.fillText(badge, 92, 110);

    context.fillStyle = INK;
    context.textAlign = 'right';
    context.font = '700 23px "Space Mono", monospace';
    context.fillText('FIND YOUR TWIN', WIDTH - 72, 110);
    context.textAlign = 'left';

    /* Main message */
    var layout = layoutLocation(location);
    var lineHeight = layout.size * 0.94;
    var labelSize = 40;
    var lookSize = 62;
    var firstBaseline = 322 + layout.size * 0.82;

    context.textBaseline = 'alphabetic';
    context.fillStyle = INK;
    context.font = '700 ' + labelSize + 'px "Space Mono", monospace';
    context.fillText('MY AUDIO TWIN IS IN', 84, 250);

    context.font = '400 ' + layout.size + 'px "Archivo Black", "Arial Black", sans-serif';
    layout.lines.forEach(function (line, index) {
      var baseline = firstBaseline + index * lineHeight;
      var width = context.measureText(line).width;
      context.fillStyle = ACCENT;
      context.fillRect(80, baseline - layout.size * 0.78, width + 28, layout.size * 0.96);
      context.fillStyle = INK;
      context.fillText(line, 94, baseline);
    });

    var lastBaseline = firstBaseline + Math.max(0, layout.lines.length - 1) * lineHeight;
    context.fillStyle = INK;
    context.font = '400 ' + lookSize + 'px "Archivo Black", "Arial Black", sans-serif';
    context.fillText('LOOKING FOR MINE.', 84, lastBaseline + 96);

    /* Dense facts grid. Values come from the confirmed form; missing values show an em dash. */
    var factsY = 980;
    var gap = 24;
    var cellW = (WIDTH - 120 - gap) / 2;
    var cellH = 178;
    context.fillStyle = INK;
    context.font = '700 24px "Space Mono", monospace';
    context.fillText('TWIN FACTS', 60, factsY - 26);
    drawFact(60, factsY, cellW, cellH, 'AGE', facts.age);
    drawFact(60 + cellW + gap, factsY, cellW, cellH, 'STAR SIGN', facts.star_sign);
    drawFact(60, factsY + cellH + gap, cellW, cellH, 'USUALLY LISTENS', facts.listens);
    drawFact(60 + cellW + gap, factsY + cellH + gap, cellW, cellH, 'JOINED SPOTIFY', facts.joined);

    /* Bottom black band with the site address */
    var bandY = 1450;
    var bandHeight = 330;
    context.fillStyle = INK;
    context.fillRect(34, bandY, WIDTH - 68, bandHeight);

    var url = prettySiteUrl();
    var urlSize = fitFont(url, WIDTH - 160, 44, '700', '"Space Mono", monospace');
    context.fillStyle = ACCENT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '700 ' + urlSize + 'px "Space Mono", monospace';
    context.fillText(url, WIDTH / 2, bandY + 88);
    context.font = '400 24px "Space Mono", monospace';
    context.fillText('UPLOAD YOUR CARD. FIND YOUR TWIN.', WIDTH / 2, bandY + 170);
    context.font = '700 26px "Space Mono", monospace';
    context.fillText('ONE CARD. FIVE FACTS. ONE TWIN.', WIDTH / 2, bandY + 245);

    context.fillStyle = INK;
    context.font = '400 20px "Space Mono", monospace';
    context.fillText('AN INDEPENDENT FAN PROJECT. NOT AFFILIATED WITH SPOTIFY.', WIDTH / 2, bandY + bandHeight + 42);
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
  }

  function canvasBlob() {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('The image could not be created.'));
      }, 'image/png');
    });
  }

  function fileName() {
    var slug = (locationName || 'my-audio-twin')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return 'audio-twin-' + (slug || 'card') + '.png';
  }

  function shareText() {
    var place = locationName || 'somewhere';
    return 'My audio twin is in ' + place + '. Looking for mine. ' + siteUrl();
  }

  function downloadBlob(blob) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function download() {
    canvasBlob().then(function (blob) {
      downloadBlob(blob);
      setStatus('PNG DOWNLOADED. POST IT TO YOUR STORY.');
    }).catch(function () {
      setStatus('COULD NOT MAKE THE PNG. TRY AGAIN.');
    });
  }

  function share() {
    canvasBlob().then(function (blob) {
      var file = null;
      try {
        file = new File([blob], fileName(), { type: 'image/png' });
      } catch (error) {
        file = null;
      }
      if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({
          files: [file],
          title: 'My Audio Twin',
          text: shareText()
        }).then(function () {
          setStatus('SHARED. GO FIND YOUR TWIN.');
        }).catch(function (error) {
          if (error && error.name === 'AbortError') {
            setStatus('');
            return;
          }
          downloadBlob(blob);
          setStatus('SHARING FAILED. PNG DOWNLOADED INSTEAD.');
        });
      }
      downloadBlob(blob);
      setStatus('SHARING IS NOT AVAILABLE HERE. PNG DOWNLOADED INSTEAD.');
      return null;
    }).catch(function () {
      setStatus('COULD NOT MAKE THE PNG. TRY AGAIN.');
    });
  }

  function scheduleDraw() {
    if (drawFrame) return;
    drawFrame = window.requestAnimationFrame(function () {
      drawFrame = 0;
      syncHash();
      draw();
    });
  }

  locationInput.addEventListener('input', function () {
    locationName = locationInput.value.trim();
    scheduleDraw();
  });

  shareButton.addEventListener('click', share);
  downloadButton.addEventListener('click', download);

  function boot() {
    draw();
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('400 40px "Space Mono"'),
        document.fonts.load('700 40px "Space Mono"'),
        document.fonts.load('400 120px "Archivo Black"')
      ]).then(draw).catch(function () {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
