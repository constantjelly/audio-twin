/*
 * Audio Twin — screenshot scanning and text parsing.
 *
 * Everything in this file runs in the visitor's browser. The screenshot never
 * leaves the device: it is resized on a canvas, read by a self-hosted
 * Tesseract worker, and then thrown away.
 */
(function (global) {
  'use strict';

  var ZODIAC = [
    'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
    'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'
  ];
  var MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  /*
   * Turn raw OCR text from either Audio Twin card layout into the five fields.
   * It is deliberately forgiving: anything it cannot find is returned as ''
   * so the visitor can type over it. One small function, as promised.
   */
  function parseCardText(raw) {
    var lines = String(raw || '')
      .split(/\r?\n/)
      .map(function (line) { return line.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean);

    function clean(text) {
      return String(text || '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:|.\-–—]+/, '')
        .replace(/[\s,;:|.\-–—]+$/, '')
        .trim();
    }

    function isNoise(line) {
      return /spotify\.com|wrapped|share this story|^next$|^my audio twin$|^audio twin$/i.test(line);
    }

    function editDistance(a, b) {
      a = a.toLowerCase();
      b = b.toLowerCase();
      if (Math.abs(a.length - b.length) > 1) return 99;
      var row = [];
      var i;
      var j;
      for (j = 0; j <= b.length; j += 1) row.push(j);
      for (i = 1; i <= a.length; i += 1) {
        var previous = row[0];
        row[0] = i;
        for (j = 1; j <= b.length; j += 1) {
          var old = row[j];
          row[j] = Math.min(
            row[j] + 1,
            row[j - 1] + 1,
            previous + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
          );
          previous = old;
        }
      }
      return row[b.length];
    }

    function closestWord(word, list) {
      var cleaned = String(word || '').replace(/[^a-z]/gi, '');
      if (!cleaned) return null;
      var best = null;
      var bestDistance = 2;
      list.forEach(function (candidate) {
        var distance = editDistance(cleaned, candidate);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = candidate;
        }
      });
      return best;
    }

    function findMonthAndYear(line) {
      var tokens = String(line || '').match(/[A-Za-z.]+|\d{4}/g) || [];
      var i;
      for (i = 1; i < tokens.length; i += 1) {
        if (!/^(19|20)\d{2}$/.test(tokens[i])) continue;
        var month = closestWord(tokens[i - 1], MONTHS);
        if (!month) continue;
        var escaped = tokens[i - 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        var match = new RegExp(escaped + '\\s+' + tokens[i]).exec(line);
        if (match) {
          return {
            joined: month + ' ' + tokens[i],
            start: match.index,
            end: match.index + match[0].length
          };
        }
      }
      return null;
    }

    var parsed = { location: '', age: '', star_sign: '', listens: '', joined: '' };
    var closeIndex = -1;
    var ageLabelIndex = -1;
    var starLabelIndex = -1;
    var listensIndex = -1;
    var i;

    for (i = 0; i < lines.length; i += 1) {
      if (closeIndex === -1 && /close\s*to/i.test(lines[i])) closeIndex = i;
      if (ageLabelIndex === -1 && /\bage\b/i.test(lines[i]) && !/close\s*to/i.test(lines[i])) ageLabelIndex = i;
      if (starLabelIndex === -1 && /star\s*sign/i.test(lines[i])) starLabelIndex = i;
      if (listensIndex === -1 && (/usually\s*listens/i.test(lines[i]) || /\bjoined\s*spotify\b/i.test(lines[i]))) listensIndex = i;
    }

    /* Location: text after "close to", stopping at the age row. */
    if (closeIndex !== -1) {
      var labelRemainder = lines[closeIndex].replace(/^.*?close\s*to\s*:?/i, '').trim();
      var locationParts = [];
      if (labelRemainder && !/^[:\-–—]*$/.test(labelRemainder)) locationParts.push(labelRemainder);
      for (i = closeIndex + 1; i < lines.length; i += 1) {
        if (/\bage\b/i.test(lines[i]) || /star\s*sign/i.test(lines[i])) break;
        if (/usually\s*listens|joined\s*spotify/i.test(lines[i])) break;
        if (isNoise(lines[i])) continue;
        if (!/[a-z]/i.test(lines[i])) continue;
        locationParts.push(lines[i]);
      }
      parsed.location = clean(locationParts.join(' '));
    }

    /* Age and star sign: the row between the labels and "Usually listens". */
    if (ageLabelIndex !== -1 || starLabelIndex !== -1) {
      var start = Math.max(ageLabelIndex, starLabelIndex) + 1;
      var end = listensIndex > start ? listensIndex : Math.min(lines.length, start + 4);
      var block = lines.slice(start, end).filter(function (line) {
        return !/usually\s*listens|joined\s*spotify/i.test(line);
      }).join(' ');

      var ageMatch = block.match(/(?:^|\s)(\d{2})(?=\s|$)/);
      if (ageMatch) {
        var ageNumber = parseInt(ageMatch[1], 10);
        if (ageNumber >= 10 && ageNumber <= 99) parsed.age = String(ageNumber);
      }

      var words = block.match(/[A-Za-z]+/g) || [];
      for (i = 0; i < words.length; i += 1) {
        var sign = closestWord(words[i], ZODIAC);
        if (sign) {
          parsed.star_sign = sign;
          break;
        }
      }
    }

    /* Listening time and joined date: the row after "Usually listens / Joined". */
    if (listensIndex !== -1) {
      var after = lines.slice(listensIndex + 1, listensIndex + 5);
      for (i = 0; i < after.length; i += 1) {
        var line = after[i];
        if (/usually\s*listens|joined\s*spotify/i.test(line) && !findMonthAndYear(line)) continue;
        if (isNoise(line)) continue;

        var date = findMonthAndYear(line);
        if (date) {
          parsed.joined = date.joined;
          var leftover = clean(line.slice(0, date.start) + ' ' + line.slice(date.end));
          if (leftover) parsed.listens = leftover;
          break;
        }
        if (!parsed.listens) parsed.listens = clean(line);
      }
    }

    return parsed;
  }

  /*
   * Parse Card 2 ("How you're connected"). Artists are the most important data.
   * OCR wraps lines, so we collapse to one string first. Only the connection
   * sentences are trusted; player-bar text and free-text stickers are ignored.
   */
  function parseConnectionText(raw) {
    var text = String(raw || '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    var parsed = {
      artist_1: '',
      artist_2: '',
      shared_count: '',
      shared_song: '',
      shared_song_artist: '',
      shared_song_plays: '',
      shared_genre: ''
    };

    function clean(value) {
      return String(value || '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:|.\-–—'"“”]+/, '')
        .replace(/[\s,;:|.\-–—'"“”]+$/, '')
        .trim();
    }

    var hop = text.match(/(?:hop|jump)\s+from\s+(.+?)\s+to\s+(.+?)\s+without missing a beat/i);
    if (hop) {
      parsed.artist_1 = clean(hop[1]);
      parsed.artist_2 = clean(hop[2]);
    }

    var count = text.match(/(\d{1,3})\s+of\s+(?:your|our)\s+top artists are the same/i);
    if (count) parsed.shared_count = count[1];

    var song = text.match(/played\s+(.+?)\s+by\s+(.+?)\s+more than\s+(\d+)\s+times/i);
    if (song) {
      parsed.shared_song = clean(song[1]);
      parsed.shared_song_artist = clean(song[2]);
      parsed.shared_song_plays = song[3];
    }

    var genre = text.match(/(?:both have|share)\s+(.+?)\s+as\s*a?\s*top genre/i);
    if (genre) parsed.shared_genre = clean(genre[1]);

    return parsed;
  }

  function isConnectionCard(text) {
    var raw = String(text || '');
    return /without missing a beat/i.test(raw) || /top artists are the same/i.test(raw);
  }

  /* ------------------------------------------------------------------ */
  /* Browser scan flow                                                   */
  /* ------------------------------------------------------------------ */

  function initScanUI() {
    if (typeof document === 'undefined') return;

    var fileInput = document.getElementById('card-file');
    var form = document.getElementById('twin-form');
    var manual = document.getElementById('manual');
    var typeManual = document.getElementById('type-manual');
    if (!fileInput || !form || !manual) return;
    if (typeManual) typeManual.addEventListener('click', function () { openManual(); manual.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); });

    var progressBox = document.getElementById('scan-progress');
    var progressTrack = document.getElementById('progress-track');
    var progressStatus = document.getElementById('progress-status');
    var progressPct = document.getElementById('progress-pct');
    var scanMessage = document.getElementById('scan-message');
    var formError = document.getElementById('form-error');
    var consent = document.getElementById('consent');
    var ageInput = document.getElementById('age');
    var minorNote = document.getElementById('minor-note');
    var tallySection = document.getElementById('tally-section');
    var tallyEmbed = document.getElementById('tally-embed');
    var prefillText = document.getElementById('prefill-text');
    var copyButton = document.getElementById('copy-btn');
    var cardLink = document.getElementById('card-link');
    var successDialog = document.getElementById('submission-success');
    var successClose = document.getElementById('success-close');
    var successShown = false;
    var busy = false;
    var scanCanvas = null;
    var lastTallyValues = null;

    var TWIN_FIELDS = ['location', 'age', 'star_sign', 'listens', 'joined'];
    var ARTIST_FIELDS = ['artist_1', 'artist_2', 'shared_count', 'shared_song', 'shared_song_artist', 'shared_song_plays', 'shared_genre'];
    var REQUIRED_SCAN_FIELDS = TWIN_FIELDS.concat(['artist_1', 'artist_2', 'shared_count']);

    function reducedMotion() {
      return typeof global.matchMedia === 'function' &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function fieldWrap(id) {
      var input = document.getElementById(id);
      return input ? input.closest('.field') : null;
    }

    function clearMissing(input) {
      if (!input) return;
      input.classList.remove('is-missing');
      input.removeAttribute('aria-invalid');
      var wrap = input.closest('.field');
      if (wrap) wrap.classList.remove('is-missing');
    }

    function markMissing(input) {
      if (!input) return;
      input.classList.add('is-missing');
      input.setAttribute('aria-invalid', 'true');
      var wrap = input.closest('.field');
      if (wrap) wrap.classList.add('is-missing');
    }

    function showMessage(text, alert) {
      if (!scanMessage) return;
      scanMessage.textContent = text;
      scanMessage.hidden = !text;
      scanMessage.classList.toggle('is-alert', Boolean(alert));
    }

    function isTallyOrigin(origin) {
      if (!origin) return true;
      try {
        var host = new URL(origin).hostname;
        return host === 'tally.so' || host.endsWith('.tally.so');
      } catch (error) {
        return false;
      }
    }

    function isTallyMessage(data, name) {
      if (!data) return false;
      if (typeof data === 'string') return data.indexOf(name) !== -1;
      if (typeof data === 'object') {
        return data.event === name || data.type === name || data.name === name;
      }
      return false;
    }

    function showSubmitted() {
      if (successShown || !successDialog) return;
      successShown = true;
      if (typeof successDialog.showModal === 'function') successDialog.showModal();
      else successDialog.hidden = false;
    }

    function closeSubmitted() {
      successShown = false;
      if (!successDialog) return;
      if (typeof successDialog.close === 'function' && successDialog.open) successDialog.close();
      else successDialog.hidden = true;
    }

    function setProgress(progress, status) {
      var pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      if (progressTrack) {
        progressTrack.value = pct;
        progressTrack.textContent = pct + '%';
      }
      if (progressPct) progressPct.textContent = pct + '%';
      if (status && progressStatus) progressStatus.textContent = status;
    }

    function setScanning(scanning, status) {
      if (progressBox) progressBox.hidden = !scanning;
      fileInput.disabled = scanning;
      var label = document.querySelector('label[for="card-file"]');
      if (label) {
        label.textContent = scanning ? 'READING…' : 'SCAN MY CARDS';
        label.classList.toggle('is-busy', scanning);
        label.setAttribute('aria-busy', scanning ? 'true' : 'false');
      }
      if (scanning) setProgress(0, status || 'READING YOUR CARDS');
    }

    function openManual() {
      manual.open = true;
    }

    function fillFields(ids, parsed) {
      var missing = 0;
      ids.forEach(function (id) {
        var input = document.getElementById(id);
        if (!input) return;
        var value = parsed[id] || '';
        if (value) input.value = value;
        if (input.value.trim()) clearMissing(input);
        else { markMissing(input); missing += 1; }
      });
      return missing;
    }

    function clearGroup(ids) {
      ids.forEach(function (id) {
        var input = document.getElementById(id);
        if (!input) return;
        input.value = '';
        clearMissing(input);
      });
    }

    function mergeParsed(ids, first, second) {
      var merged = {};
      ids.forEach(function (id) { merged[id] = first[id] || second[id] || ''; });
      return merged;
    }

    function countFields(ids, parsed) {
      return ids.filter(function (id) { return Boolean(parsed[id]); }).length;
    }

    function loadScript(src) {
      return new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = resolve;
        script.onerror = function () { reject(new Error('Could not load the reader.')); };
        document.head.appendChild(script);
      });
    }

    function loadTesseract() {
      if (global.Tesseract) return Promise.resolve(global.Tesseract);
      var url = new URL('vendor/tesseract/tesseract.min.js', document.baseURI).href;
      return loadScript(url).then(function () {
        if (!global.Tesseract) throw new Error('The reader did not start.');
        return global.Tesseract;
      });
    }

    function readBitmap(file) {
      if (typeof global.createImageBitmap === 'function') {
        return global.createImageBitmap(file, { imageOrientation: 'from-image' })
          .catch(function () { return global.createImageBitmap(file); })
          .catch(function () { return readImageElement(file); });
      }
      return readImageElement(file);
    }

    function readImageElement(file) {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var image = new Image();
        image.decoding = 'async';
        image.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext('2d').drawImage(image, 0, 0);
          URL.revokeObjectURL(url);
          resolve(canvas);
        };
        image.onerror = function () {
          URL.revokeObjectURL(url);
          reject(new Error('Could not open that image.'));
        };
        image.src = url;
      });
    }

    /* Downscale, grayscale and boost contrast before OCR. */
    function prepareImage(source) {
      var maxSide = 1600;
      var scale = Math.min(1, maxSide / Math.max(source.width, source.height));
      var width = Math.max(1, Math.round(source.width * scale));
      var height = Math.max(1, Math.round(source.height * scale));
      var canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      var context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(source, 0, 0, width, height);
      if (typeof source.close === 'function') source.close();

      var image = context.getImageData(0, 0, width, height);
      var data = image.data;
      for (var i = 0; i < data.length; i += 4) {
        var gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        gray = (gray - 128) * 1.55 + 128;
        gray = gray < 0 ? 0 : gray > 255 ? 255 : gray;
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
      }
      context.putImageData(image, 0, 0);
      return canvas;
    }

    function invertCanvas(source) {
      var canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      var context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(source, 0, 0);
      var image = context.getImageData(0, 0, canvas.width, canvas.height);
      var data = image.data;
      for (var i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      context.putImageData(image, 0, 0);
      return canvas;
    }

    function updateProgress(message) {
      if (!message) return;
      var status = 'READING YOUR CARD';
      if (message.status === 'loading tesseract core') status = 'WAKING UP THE READER';
      else if (message.status === 'loading language traineddata') status = 'LOADING ENGLISH';
      else if (message.status === 'initializing tesseract' || message.status === 'initializing api') status = 'GETTING READY';
      setProgress(message.progress || 0, status);
    }

    async function scanFiles(files) {
      if (busy) return;
      var list = Array.prototype.slice.call(files || []).filter(Boolean);
      if (!list.length) return;
      busy = true;
      setScanning(true, 'READING YOUR CARDS');
      showMessage('');
      var foundTwin = false;
      var foundConnection = false;
      var twinMissing = 0;
      var artistMissing = 0;

      try {
        var Tesseract = await loadTesseract();
        var base = new URL('vendor/tesseract/', document.baseURI).href;
        var worker = await Tesseract.createWorker('eng', 1, {
          workerPath: base + 'worker.min.js',
          corePath: base,
          langPath: base,
          workerBlobURL: false,
          logger: function (m) {
            if (m && typeof m.progress === 'number') updateProgress(m);
          }
        });

        try {
          await worker.setParameters({
            tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
            preserve_interword_spaces: '1'
          });

          for (var i = 0; i < list.length; i += 1) {
            setProgress(i / list.length, 'READING CARD ' + (i + 1) + ' OF ' + list.length);
            var scanCanvas = await prepareImage(await readBitmap(list[i]));
            try {
              var first = await worker.recognize(scanCanvas);
              var raw = first.data.text || '';
              var connection = isConnectionCard(raw);
              var ids = connection ? ARTIST_FIELDS : TWIN_FIELDS;
              var parsed = connection ? parseConnectionText(raw) : parseCardText(raw);

              if (countFields(ids, parsed) < 3) {
                setProgress(i / list.length, 'TRYING AGAIN');
                var inverted = invertCanvas(scanCanvas);
                var second = await worker.recognize(inverted);
                inverted.width = 0;
                inverted.height = 0;
                var raw2 = second.data.text || '';
                var connection2 = isConnectionCard(raw2) || connection;
                if (connection2) {
                  parsed = mergeParsed(ARTIST_FIELDS, parsed, parseConnectionText(raw2));
                  connection = true;
                } else {
                  parsed = mergeParsed(TWIN_FIELDS, parsed, parseCardText(raw2));
                }
              }

              if (connection) {
                foundConnection = true;
                artistMissing = fillFields(ARTIST_FIELDS, parsed);
              } else {
                foundTwin = true;
                twinMissing = fillFields(TWIN_FIELDS, parsed);
              }
            } finally {
              scanCanvas.width = 0;
              scanCanvas.height = 0;
            }
          }
        } finally {
          await worker.terminate().catch(function () {});
        }

        openManual();
        updateAgeNote();

        var parts = [];
        if (foundTwin) parts.push(twinMissing === 0 ? 'AUDIO TWIN READ.' : 'AUDIO TWIN MISSING ' + twinMissing + ' FIELD' + (twinMissing === 1 ? '' : 'S') + '.');
        if (foundConnection) parts.push(artistMissing === 0 ? 'ARTISTS READ.' : 'ARTISTS MISSING ' + artistMissing + ' FIELD' + (artistMissing === 1 ? '' : 'S') + '.');
        if (!foundTwin) parts.push('NO AUDIO TWIN CARD READ. TYPE THE FIVE TWIN FACTS.');
        if (!foundConnection) parts.push('NO ARTISTS CARD READ. ARTISTS MAKE MATCHING MUCH BETTER.');
        parts.push('CHECK AND FIX EVERYTHING.');
        showMessage(parts.join(' '), !foundTwin || !foundConnection || twinMissing > 0 || artistMissing > 0);

        window.setTimeout(function () {
          manual.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        }, 80);
      } catch (error) {
        openManual();
        showMessage('THAT IMAGE WOULD NOT SCAN. TYPE THE FIELDS BELOW INSTEAD.', true);
      } finally {
        busy = false;
        setScanning(false);
        fileInput.value = '';
      }
    }

    fileInput.addEventListener('change', function () {
      var files = fileInput.files;
      if (files && files.length) scanFiles(files);
    });

    form.addEventListener('input', function (event) {
      var input = event.target;
      if (formError) formError.hidden = true;
      if (!input || input.type === 'checkbox') return;
      if (input.classList.contains('is-missing')) clearMissing(input);
      if (ageInput && input === ageInput) updateAgeNote();
    });

    form.addEventListener('change', function () {
      if (formError) formError.hidden = true;
    });

    function ageValue() {
      var age = parseInt(ageInput && ageInput.value, 10);
      return isNaN(age) ? null : age;
    }

    function updateAgeNote() {
      var age = ageValue();
      var isMinor = age !== null && age >= 10 && age < 18;
      if (minorNote) minorNote.hidden = !isMinor;
      if (isMinor && consent) {
        /* Handle sharing is off by default for under-18s. */
        consent.checked = false;
      }
    }

    function valueOf(id) {
      var input = document.getElementById(id);
      return input ? input.value.trim() : '';
    }

    function buildValues() {
      return {
        location: valueOf('location'),
        age: valueOf('age'),
        star_sign: valueOf('star_sign'),
        listens: valueOf('listens'),
        joined: valueOf('joined'),
        artist_1: valueOf('artist_1'),
        artist_2: valueOf('artist_2'),
        shared_count: valueOf('shared_count'),
        shared_song: valueOf('shared_song'),
        shared_song_artist: valueOf('shared_song_artist'),
        shared_song_plays: valueOf('shared_song_plays'),
        shared_genre: valueOf('shared_genre'),
        handle: valueOf('handle').replace(/^@+/, '')
      };
    }

    function prefillTextFor(values) {
      return [
        'LOCATION: ' + (values.location || ''),
        'AGE: ' + (values.age || ''),
        'STAR SIGN: ' + (values.star_sign || ''),
        'USUALLY LISTENS: ' + (values.listens || ''),
        'JOINED SPOTIFY: ' + (values.joined || ''),
        'ARTIST 1: ' + (values.artist_1 || ''),
        'ARTIST 2: ' + (values.artist_2 || ''),
        'SHARED TOP ARTISTS: ' + (values.shared_count || ''),
        'SHARED SONG: ' + (values.shared_song || ''),
        'SHARED SONG ARTIST: ' + (values.shared_song_artist || ''),
        'SHARED SONG PLAYS: ' + (values.shared_song_plays || ''),
        'SHARED TOP GENRE: ' + (values.shared_genre || ''),
        'INSTAGRAM: @' + (values.handle || '')
      ].join('\n');
    }

    function tallyEmbedUrl(values) {
      var configured = 'https://tally.so/r/yX91v4';
      if (!configured || configured.indexOf('TODO_') !== -1) return '';
      var url;
      try {
        url = new URL(configured);
      } catch (error) {
        return '';
      }
      /* Accept a normal share link and turn it into an embed link. */
      url.pathname = url.pathname.replace(/^\/r\//, '/embed/');
      if (url.pathname.indexOf('/embed/') === -1) {
        var parts = url.pathname.split('/').filter(Boolean);
        if (parts.length) url.pathname = '/embed/' + parts.pop();
      }
      url.searchParams.set('hideTitle', '1');
      url.searchParams.set('transparentBackground', '1');
      url.searchParams.set('dynamicHeight', '1');
      Object.keys(values).forEach(function (key) {
        url.searchParams.set(key, values[key]);
      });
      return url.href;
    }

    function loadTallyWidget() {
      if (global.Tally && typeof global.Tally.loadEmbeds === 'function') {
        global.Tally.loadEmbeds();
        return Promise.resolve();
      }
      if (global.__audioTwinTally) return global.__audioTwinTally;
      global.__audioTwinTally = loadScript('https://tally.so/widgets/embed.js')
        .then(function () {
          if (global.Tally && typeof global.Tally.loadEmbeds === 'function') {
            global.Tally.loadEmbeds();
          }
        })
        .catch(function () {
          global.__audioTwinTally = null;
          throw new Error('The form could not load.');
        });
      return global.__audioTwinTally;
    }

    function renderTally(values) {
      var embedUrl = tallyEmbedUrl(values);
      lastTallyValues = values;
      successShown = false;
      if (prefillText) prefillText.textContent = prefillTextFor(values);
      if (cardLink) {
        var cardParams = new URLSearchParams();
        cardParams.set('location', values.location || '');
        if (values.age) cardParams.set('age', values.age);
        if (values.star_sign) cardParams.set('star_sign', values.star_sign);
        if (values.listens) cardParams.set('listens', values.listens);
        if (values.joined) cardParams.set('joined', values.joined);
        cardLink.href = 'card.html#' + cardParams.toString();
      }
      if (tallySection) tallySection.hidden = false;

      if (tallyEmbed) {
        tallyEmbed.innerHTML = '';
        if (embedUrl) {
          var iframe = document.createElement('iframe');
          iframe.setAttribute('data-tally-src', embedUrl);
          iframe.setAttribute('title', 'Audio Twin form');
          iframe.setAttribute('loading', 'lazy');
          iframe.setAttribute('width', '100%');
          iframe.setAttribute('height', '500');
          iframe.setAttribute('frameborder', '0');
          iframe.setAttribute('marginheight', '0');
          iframe.setAttribute('marginwidth', '0');
          tallyEmbed.appendChild(iframe);
          loadTallyWidget().catch(function () {
            showMessage('THE FORM DID NOT LOAD. USE THE COPY BUTTON BELOW.', true);
          });
        } else {
          var notice = document.createElement('p');
          notice.className = 'form-notice';
          notice.textContent = 'THE FORM URL IS NOT CONNECTED YET. COPY YOUR DETAILS BELOW AND SEND THEM TO @findmytwinspotify.';
          tallyEmbed.appendChild(notice);
        }
      }

      if (tallySection) {
        tallySection.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
      if (formError) formError.hidden = true;
      if (embedUrl) showMessage('');
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (formError) formError.hidden = true;

      var values = buildValues();
      var handle = values.handle;
      if (!handle) {
        if (formError) {
          formError.textContent = 'ADD YOUR INSTAGRAM HANDLE SO WE CAN FIND YOU.';
          formError.hidden = false;
        }
        var handleInput = document.getElementById('handle');
        if (handleInput) handleInput.focus();
        return;
      }
      if (consent && !consent.checked) {
        if (formError) {
          formError.textContent = 'TICK THE CONSENT BOX. WE ONLY SHARE YOUR HANDLE AFTER BOTH PEOPLE SAY YES.';
          formError.hidden = false;
        }
        consent.focus();
        return;
      }

      var missingTwin = TWIN_FIELDS.filter(function (id) { return !values[id]; });
      if (missingTwin.length) {
        missingTwin.forEach(function (id) { markMissing(document.getElementById(id)); });
        if (formError) {
          formError.textContent = 'FILL THE FIVE AUDIO TWIN FIELDS. ARTISTS ARE OPTIONAL BUT HELP A LOT.';
          formError.hidden = false;
        }
        openManual();
        var first = document.getElementById(missingTwin[0]);
        if (first) first.focus();
        return;
      }

      var missingArtists = ARTIST_FIELDS.filter(function (id) { return !values[id]; });
      if (missingArtists.length) {
        showMessage('ARTISTS ARE MISSING. YOU CAN STILL CONTINUE, BUT MATCHING IS MUCH BETTER WITH THEM.', false);
      } else {
        showMessage('NICE. NOW SEND IT.', false);
      }

      renderTally(values);
    });

    if (successClose) successClose.addEventListener('click', closeSubmitted);

    window.addEventListener('message', function (event) {
      if (!isTallyOrigin(event.origin)) return;
      if (isTallyMessage(event.data, 'Tally.FormSubmitted')) showSubmitted();
    });

    copyButton.addEventListener('click', function () {
      if (!lastTallyValues) return;
      var text = prefillTextFor(lastTallyValues);
      function done() {
        copyButton.textContent = 'COPIED';
        window.setTimeout(function () { copyButton.textContent = 'COPY'; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
      function fallbackCopy() {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        try { document.execCommand('copy'); done(); } catch (error) { /* no-op */ }
        area.remove();
      }
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initScanUI);
    } else {
      initScanUI();
    }
  }

  var api = {
    parseCardText: parseCardText,
    parseConnectionText: parseConnectionText,
    isConnectionCard: isConnectionCard
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AudioTwinScan = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
