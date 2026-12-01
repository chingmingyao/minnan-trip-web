/* ==========================================================================
   閩南八日旅行繪本 — Interactive App Logic
   - Auto device detection (Mobile <768 / iPad 768-1199 / Desktop >=1200)
   - Full 8-day itinerary + interactive pin maps + deep-dive guides + 48 slides
   - One-tap Amap navigation & Didi simplified Chinese address copy
   ========================================================================== */

(function () {
  const DATA = window.TRIP_DATA;
  if (!DATA) {
    document.getElementById('mainContent').innerHTML = '<p>資料載入失敗，請重新整理頁面。</p>';
    return;
  }

  const state = {
    view: 'overview',
    searchQuery: '',
    didiFilter: 'all',
    slideFilter: 'all',
    souvenirFilter: 'all',
    photoFilter: 'all',
    photoMode: 'real', // 'real' (實景照片) | 'art' (繪本插圖)
    photoOverrides: {}, // per-card toggle overrides { id: 'real' | 'art' }
    huandaoMode: 'family', // 'family' | 'cycling' | 'coffee'
    mapPref: loadMapPref(),
    largeText: loadLargeText(),
    checklist: loadChecklist(),
    photoChecked: loadPhotoChecked(),
  };

  const els = {
    sidebar: document.getElementById('sidebar'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    menuToggleBtn: document.getElementById('menuToggleBtn'),
    mainContent: document.getElementById('mainContent'),
    topbarTitle: document.getElementById('topbarTitle'),
    deviceBadge: document.getElementById('deviceBadge'),
    topbarDeviceBadge: document.getElementById('topbarDeviceBadge'),
    searchInput: document.getElementById('searchInput'),
    searchClear: document.getElementById('searchClear'),
    quickDidiBtn: document.getElementById('quickDidiBtn'),
    quickSearchBtn: document.getElementById('quickSearchBtn'),
    toast: document.getElementById('toast'),
    modal: document.getElementById('imageModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalImg: document.getElementById('modalImg'),
    modalCaption: document.getElementById('modalCaption'),
    modalActions: document.getElementById('modalActions'),
    modalClose: document.getElementById('modalClose'),
  };

  function loadMapPref() {
    try {
      const v = localStorage.getItem('minnan_trip_mappref_v1');
      return ['both', 'amap', 'google'].includes(v) ? v : 'both';
    } catch {
      return 'both';
    }
  }

  function saveMapPref() {
    try {
      localStorage.setItem('minnan_trip_mappref_v1', state.mapPref);
    } catch {}
  }

  function loadLargeText() {
    try {
      return localStorage.getItem('minnan_trip_largetext_v1') === '1';
    } catch {
      return false;
    }
  }

  function applyLargeText() {
    document.body.classList.toggle('large-text', state.largeText);
    const btn = document.getElementById('fontToggleBtn');
    if (btn) {
      btn.textContent = state.largeText ? 'A- 標準字' : 'A+ 大字';
      btn.classList.toggle('brick', state.largeText);
    }
  }

  function renderSceneCard(imgSrc, title, sub = '') {
    if (!imgSrc) return '';
    return `
      <figure class="scene-card" style="margin:0 0 22px;">
        <div class="scene-card-img-wrap">
          <img src="${esc(imgSrc)}" alt="${esc(title)}" width="1280" height="714" loading="lazy"
            data-zoom-img="${esc(imgSrc)}" data-zoom-title="${esc(title)}" />
        </div>
        <figcaption class="scene-card-caption">
          <span class="scene-card-title">🎨 ${esc(title)}</span>
          ${sub ? `<span class="scene-card-sub">${esc(sub)}</span>` : ''}
        </figcaption>
      </figure>
    `;
  }

  function getStopCategoryClass(st) {
    const t = `${st.title || ''} ${st.detail || ''}`;
    if (/鷺江夜遊|沙坡尾/.test(t)) return 'cat-night';
    if (/立榮|華信|小三通|滴滴|團車|碼頭|機場|返程|報到|出發|退房|入住/.test(t)) return 'cat-transport';
    if (/醉壹號|大排檔|海鮮|麵|菜|火鍋|鯨宴|小吃|麻糍|四果冰|仙草|早餐|午餐|晚餐|茶檔|一樹一葉|盒馬|糖巢|Olé|阿吉仔|鴨肉粥/.test(t)) return 'cat-food';
    return 'cat-spot';
  }

  function getStopCategoryLabel(catClass) {
    if (catClass === 'cat-food') return '🍽️ 美食・採買';
    if (catClass === 'cat-night') return '🌙 夜景・夜遊';
    if (catClass === 'cat-transport') return '🚕 交通・入住';
    return '📍 景點・散步';
  }

  function loadChecklist() {
    try {
      return JSON.parse(localStorage.getItem('minnan_trip_checklist_v1') || '{}');
    } catch {
      return {};
    }
  }

  function saveChecklist() {
    try {
      localStorage.setItem('minnan_trip_checklist_v1', JSON.stringify(state.checklist));
    } catch {}
  }

  function loadPhotoChecked() {
    try {
      return JSON.parse(localStorage.getItem('minnan_trip_photos_v1') || '{}');
    } catch {
      return {};
    }
  }

  function savePhotoChecked() {
    try {
      localStorage.setItem('minnan_trip_photos_v1', JSON.stringify(state.photoChecked));
    } catch {}
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  async function copyText(text, btnEl) {
    const clean = (text || '').trim();
    if (!clean) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clean);
      } else {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(`✅ 已複製滴滴／高德定位：${clean}`);
      if (btnEl) {
        const orig = btnEl.innerHTML;
        btnEl.classList.add('copied');
        btnEl.innerHTML = '✓ 已複製';
        setTimeout(() => {
          btnEl.classList.remove('copied');
          btnEl.innerHTML = orig;
        }, 1600);
      }
    } catch {
      showToast(`請手動複製：${clean}`);
    }
  }

  function makeAmapUrl(query, city = '厦门') {
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(query)}&city=${encodeURIComponent(city)}&view=map&src=minnan-travel&callnative=1`;
  }

  function makeGoogleMapUrl(query, amapUrl = '') {
    // Convert Amap directions URL into Google Maps Directions URL automatically
    if (amapUrl && amapUrl.includes('amap.com/dir')) {
      try {
        const u = new URL(amapUrl);
        const from = u.searchParams.get('from[name]');
        const to = u.searchParams.get('to[name]');
        const type = u.searchParams.get('type') === 'car' ? 'driving' : 'walking';
        if (from && to) {
          return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=${type}`;
        }
      } catch {}
    }

    let q = (query || '').trim();
    let amapCity = '';
    if (amapUrl) {
      try {
        const u = new URL(amapUrl);
        amapCity = (u.searchParams.get('city') || '').trim();
        if (!q) {
          q = (u.searchParams.get('keyword') || u.searchParams.get('to[name]') || '').trim();
        }
      } catch {}
    }
    if (!q) return '';
    // Ensure accurate city/county context for Google Maps matching
    if (!/(厦门|廈門|泉州|漳州|南靖|金门|金門|台中|臺中)/.test(q)) {
      if (/田螺坑|云水谣|雲水謠|裕昌楼|裕昌樓|塔下村|土楼|土樓/.test(q)) {
        q = `漳州 南靖 ${q}`;
      } else if (amapCity) {
        q = `${amapCity} ${q}`;
      } else {
        q = `厦门 ${q}`;
      }
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  function renderActionButtons({ amapUrl, didiQuery, googleUrl = '', extraLinks = [], showDidiLabel = '複製滴滴地點' }) {
    const parts = [];
    const showAmap = state.mapPref === 'both' || state.mapPref === 'amap';
    const showGoogle = state.mapPref === 'both' || state.mapPref === 'google';
    const gUrl = googleUrl || makeGoogleMapUrl(didiQuery, amapUrl);

    if (amapUrl && showAmap) {
      parts.push(`<a class="act-btn amap" href="${esc(amapUrl)}" target="_blank" rel="noopener">🗺️ 高德地圖</a>`);
    }
    if (gUrl && showGoogle) {
      parts.push(`<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 Google地圖</a>`);
    }
    if (didiQuery) {
      parts.push(`<button type="button" class="act-btn didi" data-copy="${esc(didiQuery)}">🚕 ${esc(showDidiLabel)}</button>`);
    }
    for (const lk of extraLinks) {
      if (lk.kind === 'phone' || (lk.url && lk.url.startsWith('tel:'))) {
        parts.push(`<a class="act-btn phone" href="${esc(lk.url)}">📞 ${esc(lk.label)}</a>`);
      } else if (lk.kind === 'amap') {
        if (showAmap) {
          parts.push(`<a class="act-btn amap" href="${esc(lk.url)}" target="_blank" rel="noopener">📍 ${esc(lk.label)}（高德）</a>`);
        }
        const extraG = makeGoogleMapUrl('', lk.url) || makeGoogleMapUrl(lk.label, lk.url);
        if (showGoogle && extraG) {
          parts.push(`<a class="act-btn gmap" href="${esc(extraG)}" target="_blank" rel="noopener">🌍 ${esc(lk.label)}（Google）</a>`);
        }
      } else {
        const icon = lk.label && lk.label.includes('美團') ? '🎟️' : '🔗';
        parts.push(`<a class="act-btn ticket" href="${esc(lk.url)}" target="_blank" rel="noopener">${icon} ${esc(lk.label)}</a>`);
      }
    }
    return parts.length ? `<div class="action-row">${parts.join('')}</div>` : '';
  }

  function renderBanner({ kicker = '', title, desc = '', wash = 'assets/img/img_62dd96ea1a.webp', stamp = '' }) {
    return `
      <section class="section-banner">
        <img class="wash-bg" src="${esc(wash)}" alt="" aria-hidden="true" />
        <div class="section-banner-content">
          ${kicker ? `<div class="section-kicker">${esc(kicker)}</div>` : ''}
          <h2 class="section-title">${esc(title)}</h2>
          ${desc ? `<p class="section-desc">${esc(desc)}</p>` : ''}
        </div>
        ${stamp ? `<img class="section-stamp" src="${esc(stamp)}" alt="" width="58" height="58" loading="lazy" />` : ''}
      </section>
    `;
  }

  function renderInteractiveMap(mapObj, uid) {
    if (!mapObj) return '';
    const hasPins = mapObj.pins && mapObj.pins.length > 0;
    const dotsHtml = (mapObj.routeDots || []).map((dt) => `
      <span style="position:absolute; left:${dt.x}%; top:${dt.y}%; width:6px; height:6px; border-radius:50%; background:#B84D2C; opacity:0.75; transform:translate(-50%,-50%); pointer-events:none; z-index:1;"></span>
    `).join('');

    const pinsHtml = (mapObj.pins || []).map((p, i) => `
      <button type="button" class="map-pin" data-map="${uid}" data-pin="${i}"
        style="left:${p.x}%; top:${p.y}%; background:${esc(p.color)};"
        title="${esc(p.label)}">
        ${esc(p.num)}
      </button>
    `).join('');

    const legendHtml = (mapObj.pins || []).map((p, i) => `
      <div class="map-pin-item" data-map="${uid}" data-pin-item="${i}">
        <div class="map-pin-item-head" data-map="${uid}" data-pin="${i}">
          <span class="pin-num-tag" style="background:${esc(p.color)}">${esc(p.num)}</span>
          <span class="map-pin-label">${esc(p.label.replace(/^\d+\s*/, ''))}</span>
        </div>
        ${renderActionButtons({ amapUrl: p.amapUrl, didiQuery: p.didiQuery, showDidiLabel: '複製滴滴' })}
      </div>
    `).join('');

    const extraLegHtml = (mapObj.extraLegend || []).map((el) => `
      <div class="map-pin-item">
        <div style="font-size:13.5px; font-weight:600; color:var(--ink);">${esc(el.text)}</div>
        ${el.url ? renderActionButtons({ amapUrl: el.url, didiQuery: el.didiQuery, showDidiLabel: '複製滴滴' }) : ''}
      </div>
    `).join('');

    const showAmap = state.mapPref === 'both' || state.mapPref === 'amap';
    const showGoogle = state.mapPref === 'both' || state.mapPref === 'google';
    const routesHtml = (mapObj.routes || []).length ? `
      <div class="map-routes-bar">
        ${mapObj.routes.map((r) => {
          const gRoute = makeGoogleMapUrl(r.didiQuery || r.label, r.url);
          const cleanLbl = r.label.replace(/｜開高德查距離與時間/g, '');
          return `
            ${showAmap ? `<a class="act-btn amap" href="${esc(r.url)}" target="_blank" rel="noopener">🧭 ${esc(cleanLbl)}（高德）</a>` : ''}
            ${showGoogle && gRoute ? `<a class="act-btn gmap" href="${esc(gRoute)}" target="_blank" rel="noopener">🌍 ${esc(cleanLbl)}（Google）</a>` : ''}
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      <div class="map-panel" id="map-${uid}">
        <div class="map-panel-header">
          <h3 class="map-panel-title">🗺️ ${esc(mapObj.title)}</h3>
          <div class="map-legend-dots">
            <span class="dot-badge"><span class="dot-circle" style="background:#123733"></span>景點</span>
            <span class="dot-badge"><span class="dot-circle" style="background:#9E4A31"></span>美食</span>
            <span class="dot-badge"><span class="dot-circle" style="background:#255B82"></span>滴滴上下車</span>
          </div>
        </div>
        ${mapObj.subtitle && !mapObj.subtitle.includes('景點 ●') ? `<p style="margin:0 0 12px; font-size:13.5px; color:var(--ink-soft);">${esc(mapObj.subtitle)}</p>` : ''}
        <div class="map-split">
          <div class="map-canvas-wrap">
            <img class="map-bg" src="${esc(mapObj.mapImg)}" alt="${esc(mapObj.title)}" ${
              mapObj.mapImg.includes('img_507c484afb') ? 'width="393" height="275" style="aspect-ratio:393/275;"' :
              mapObj.mapImg.includes('img_8d2dc105f0') ? 'width="675" height="525" style="aspect-ratio:675/525;"' :
              mapObj.mapImg.includes('img_70807287dd') ? 'width="780" height="410" style="aspect-ratio:780/410;"' :
              mapObj.mapImg.includes('img_87cb58dcd1') ? 'width="780" height="380" style="aspect-ratio:780/380;"' :
              mapObj.mapImg.includes('map_zhongshan_malls') ? 'width="1200" height="670" style="aspect-ratio:1200/670;"' : ''
            } loading="lazy" />
            ${dotsHtml}
            ${pinsHtml}
          </div>
          <div class="map-pin-list">
            ${hasPins ? legendHtml : ''}
            ${extraLegHtml}
          </div>
        </div>
        ${routesHtml}
        ${(mapObj.notes || []).length ? `<div class="map-footnote">${mapObj.notes.map((n) => `<div>• ${esc(n)}</div>`).join('')}</div>` : ''}
      </div>
    `;
  }

  function renderQrSection(qrSlide) {
    if (!qrSlide || !qrSlide.items || !qrSlide.items.length) return '';
    return `
      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:4px;">📱 ${esc(qrSlide.title)}</h3>
        <p class="info-card-sub" style="margin-bottom:14px;">${esc(qrSlide.subtitle)}（點擊 QR Code 可放大給家人掃碼）</p>
        <div class="qr-grid">
          ${qrSlide.items.map((it) => `
            <div class="qr-card ${it.isDidi ? 'didi-spot' : ''}">
              <img class="qr-img" src="${esc(it.qrImg)}" alt="${esc(it.label)}" width="126" height="126" loading="lazy"
                data-zoom-img="${esc(it.qrImg)}"
                data-zoom-title="${esc(it.label)}"
                data-zoom-url="${esc(it.url)}"
                data-zoom-didi="${esc(it.didiQuery)}" />
              <div class="qr-title">${it.isDidi ? '🚕 ' : ''}${esc(it.label)}</div>
              <div class="action-row" style="width:100%; justify-content:center;">
                ${it.url && (state.mapPref !== 'google') ? `<a class="act-btn amap" href="${esc(it.url)}" target="_blank" rel="noopener">高德</a>` : ''}
                ${(it.didiQuery || it.url) && (state.mapPref !== 'amap') ? `<a class="act-btn gmap" href="${esc(makeGoogleMapUrl(it.didiQuery, it.url))}" target="_blank" rel="noopener">Google</a>` : ''}
                ${it.didiQuery ? `<button type="button" class="act-btn didi" data-copy="${esc(it.didiQuery)}">複製</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 1: Overview (Slides 1, 4, 5)
  // =========================================================================
  function renderOverview() {
    const c = DATA.cover;
    const tcm = DATA.threeCityMap;
    const scenes = DATA.scenes || {};
    return `
      <section class="storybook-hero">
        <div class="hero-eyebrow">📖 ${esc(c.dates)}｜手繪水彩旅行繪本</div>
        <h2 class="hero-title">${esc(c.title)}</h2>
        <p class="hero-subtitle">${esc(c.tagline)}</p>
        ${scenes.hero ? `
          <div class="hero-panorama-frame">
            <img src="${esc(scenes.hero)}" alt="閩南八日旅行繪本全景水彩插畫" width="1280" height="714" data-zoom-img="${esc(scenes.hero)}" data-zoom-title="閩南八日旅行繪本・水彩全景" />
            <span class="hero-panorama-caption">🎨 廈門騎樓 ・ 金廈客輪 ・ 泉州東西塔 ・ 南靖土樓</span>
          </div>
        ` : ''}
        <div class="hero-illustrations">
          ${c.arts.map((a) => `
            <div class="hero-art-card">
              <img src="${esc(a.img)}" alt="${esc(a.label)}" width="140" height="140" />
              <div class="hero-art-label">${esc(a.label)}</div>
            </div>
          `).join('')}
        </div>
        <p style="font-size:13.5px; color:var(--ink-soft); max-width:680px; margin:0 auto;">${esc(c.subtitle)}</p>
        <div class="hero-quick-bar">
          <button type="button" class="pill-btn brick" data-nav="day-1">📅 開始看 Day 1 行程</button>
          <button type="button" class="pill-btn primary" data-nav="didi">🚕 滴滴＆雙地圖總表</button>
          <button type="button" class="pill-btn" data-nav="malls">🏬 三大商場攻略＆地圖</button>
          <button type="button" class="pill-btn" data-nav="photos">📸 網紅必拍打卡攻略</button>
          <button type="button" class="pill-btn" data-nav="food">🍜 美食與零食伴手禮</button>
          <button type="button" class="pill-btn" data-nav="prep">📋 訂票・證件・換宿</button>
          <button type="button" class="pill-btn" data-nav="budget">💰 四人預算</button>
        </div>
      </section>

      <div class="minnan-divider">❖ 八天七夜繪本路線 ❖</div>

      ${renderBanner({
        kicker: 'ROUTE OVERVIEW',
        title: '八天七夜・閩南旅行路線',
        desc: '點選任一天卡片，立即查看水彩插畫、當日時間軸、高德／Google 雙地圖與滴滴複製。',
        wash: 'assets/img/img_62dd96ea1a.webp',
        stamp: 'assets/img/img_1b087b6f58.webp'
      })}

      <div class="overview-grid">
        ${DATA.overviewDays.map((d) => `
          <div class="overview-day-card has-photo" data-nav="day-${d.day}" role="button" tabindex="0">
            ${d.coverPhoto ? `
              <div class="overview-day-cover">
                <img src="${esc(d.coverPhoto)}" alt="${esc(d.title)}" loading="lazy" />
                <span class="overview-day-date">DAY 0${d.day}｜${esc(d.date)}</span>
                ${d.highlight ? `<span class="overview-day-highlight">${esc(d.highlight)}</span>` : ''}
              </div>
            ` : `
              <span class="overview-day-date">DAY 0${d.day}｜${esc(d.date)}</span>
              <img src="${esc(d.img)}" alt="${esc(d.title)}" width="96" height="96" loading="lazy" />
            `}
            <div class="overview-day-body">
              <h3 class="overview-day-title">${esc(d.title)}</h3>
              <p class="overview-day-sub">${esc(d.sub)}</p>
              <span class="overview-day-cta">看當日逛吃攻略 →</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="minnan-divider">❖ 旅程精選實景亮點畫廊（點擊直達該日）❖</div>
      <div class="highlight-gallery-grid" style="margin-bottom:26px;">
        <article class="highlight-gallery-card" data-nav="day-2" role="button" tabindex="0">
          <div class="hg-img-wrap">
            <img src="assets/img/real_zuiyihao_seafood.webp" alt="醉壹號海鮮大排檔" loading="lazy" />
            <span class="hg-pill">🦀 Day 2 新加入</span>
          </div>
          <div class="hg-body">
            <h4>醉壹號海鮮大排檔（思北店）</h4>
            <p>現撈明碼標價！必點廈門煎蟹、蛋黃焗海蝦、沙茶海鮮鍋與烤鰻魚</p>
          </div>
        </article>
        <article class="highlight-gallery-card" data-nav="day-4" role="button" tabindex="0">
          <div class="hg-img-wrap">
            <img src="assets/img/real_d4_yefengzhai.webp" alt="環島路海岸慢遊" loading="lazy" />
            <span class="hg-pill">🌊 Day 4 重排優化</span>
          </div>
          <div class="hg-body">
            <h4>環島路東→西黃金慢遊＋鷺江夜遊</h4>
            <p>椰風寨巴士→黃厝玩月坡→溪頭下藍門避暑→曾厝垵→音樂廣場→夜遊</p>
          </div>
        </article>
        <article class="highlight-gallery-card" data-nav="day-6" role="button" tabindex="0">
          <div class="hg-img-wrap">
            <img src="assets/img/real_d6_shapowei.webp" alt="沙坡尾藝術西區夜景" loading="lazy" />
            <span class="hg-pill">🌆 Day 6 新加入夜遊</span>
          </div>
          <div class="hg-body">
            <h4>沙坡尾藝術西區・避風塢雙子塔夜景</h4>
            <p>演武大橋日落步行 5 分直達！拍老漁船與雙子塔倒影、逛大學路吃晚餐</p>
          </div>
        </article>
        <article class="highlight-gallery-card" data-nav="day-3" role="button" tabindex="0">
          <div class="hg-img-wrap">
            <img src="assets/img/real_d3_quanzhou_food.webp" alt="泉州古城美食慢遊" loading="lazy" />
            <span class="hg-pill">🏮 Day 3 世遺古城</span>
          </div>
          <div class="hg-body">
            <h4>泉州西街天台・四果冰與千年東西塔</h4>
            <p>開元寺、有鯉天台、金魚巷、八芳林、吳氏麻糍與麵線糊一次吃透</p>
          </div>
        </article>
      </div>

      <div class="minnan-divider">❖ 三地相對位置地圖 ❖</div>

      ${renderBanner({
        kicker: 'THREE-CITY MAP',
        title: '三地景點地圖（廈門・泉州・南靖）',
        desc: '快速對照跨城相對位置與廈門市區各日重點區域，點地圖標記可直接跳轉該日行程，或點下方按鈕開啟雙地圖導航。',
        wash: 'assets/img/img_49c766b8aa.webp',
        stamp: 'assets/img/img_a8355398a7.webp'
      })}

      <div class="card-grid-2">
        <div class="info-card">
          <div class="overview-map-head">
            <h3 class="info-card-title">🗺️ 跨城位置（廈門・泉州・南靖）</h3>
            <span class="overview-map-hint">點地標看當日行程</span>
          </div>
          <div class="overview-map-stage">
            <img class="overview-map-bg" src="${esc(tcm.crossCityImg)}" alt="跨城位置地圖（廈門、泉州、南靖、金門）" width="393" height="275" style="aspect-ratio:393/275;" loading="lazy" />
            <svg class="overview-map-svg" viewBox="0 0 393 275" aria-hidden="true">
              <path d="M 276 176 Q 318 122 356 84" fill="none" stroke="#B84D2C" stroke-width="2.4" stroke-dasharray="5 4" stroke-linecap="round" opacity="0.88" />
              <path d="M 276 176 Q 186 142 90 146" fill="none" stroke="#123733" stroke-width="2.4" stroke-dasharray="5 4" stroke-linecap="round" opacity="0.88" />
              <path d="M 276 176 Q 304 170 332 175" fill="none" stroke="#255B82" stroke-width="2.2" stroke-dasharray="3 3" stroke-linecap="round" opacity="0.88" />
              <text x="310" y="248" font-size="11" fill="#688C9F" opacity="0.82" font-family="Noto Serif TC, serif" letter-spacing="3">臺灣海峽</text>
            </svg>
            <button type="button" class="overview-map-pin is-city pos-top" data-nav="day-5" style="left:23.0%; top:53.1%;" title="Day 5｜南靖土樓（雲水謠・田螺坑）">
              <span class="overview-map-dot" style="background:#123733;"></span>
              <span class="overview-map-tag"><span class="tag-day" style="background:#123733;">D5</span>南靖・田螺坑</span>
            </button>
            <button type="button" class="overview-map-pin is-city pos-bottom-left" data-nav="day-1" style="left:70.3%; top:63.9%;" title="Day 1–2, 4, 6–8｜廈門住宿據點">
              <span class="overview-map-dot" style="background:#B84D2C;"></span>
              <span class="overview-map-tag"><span class="tag-day">據點</span>廈門・中山路</span>
            </button>
            <button type="button" class="overview-map-pin is-city pos-left" data-nav="day-3" style="left:90.6%; top:30.5%;" title="Day 3｜泉州古城（開元寺・西街）">
              <span class="overview-map-dot" style="background:#123733;"></span>
              <span class="overview-map-tag"><span class="tag-day" style="background:#123733;">D3</span>泉州・開元寺</span>
            </button>
            <button type="button" class="overview-map-pin is-city pos-bottom" data-nav="day-8" style="left:84.5%; top:63.5%;" title="Day 1 &amp; Day 8｜金門小三通">
              <span class="overview-map-dot" style="background:#255B82;"></span>
              <span class="overview-map-tag"><span class="tag-day" style="background:#255B82;">D1/8</span>金門</span>
            </button>
          </div>
          <div class="overview-map-legend">
            <span><span class="dot-circle" style="background:#B84D2C;"></span>廈門據點 &amp; D3 往泉州</span>
            <span><span class="dot-circle" style="background:#123733;"></span>D3 泉州 / D5 南靖土樓</span>
            <span><span class="dot-circle" style="background:#255B82;"></span>D1/D8 金廈小三通</span>
          </div>
        </div>
        <div class="info-card">
          <div class="overview-map-head">
            <h3 class="info-card-title">🗺️ 廈門市區各日分布</h3>
            <span class="overview-map-hint">數字＝第幾天行程</span>
          </div>
          <div class="overview-map-stage">
            <img class="overview-map-bg" src="${esc(tcm.xiamenImg)}" alt="廈門市區各日景點分布圖" width="675" height="525" style="aspect-ratio:675/525;" loading="lazy" />
            <button type="button" class="overview-map-pin pos-left" data-nav="day-1" style="left:41.0%; top:74.0%;" title="Day 1｜中山路騎樓、糖巢、八市">
              <span class="overview-map-dot" style="background:#9E4A31;">1</span>
              <span class="overview-map-tag">中山路・八市</span>
            </button>
            <button type="button" class="overview-map-pin pos-left" data-nav="day-2" style="left:42.5%; top:45.5%;" title="Day 2｜東渡・嶼見閩南">
              <span class="overview-map-dot" style="background:#123733;">2</span>
              <span class="overview-map-tag">東渡・嶼見閩南</span>
            </button>
            <button type="button" class="overview-map-pin pos-left" data-nav="day-2" style="left:47.4%; top:86.5%;" title="Day 2｜南普陀寺與廈大">
              <span class="overview-map-dot" style="background:#123733;">2</span>
              <span class="overview-map-tag">南普陀</span>
            </button>
            <button type="button" class="overview-map-pin pos-top" data-nav="day-6" style="left:53.5%; top:76.5%;" title="Day 6｜植物園與鐘鼓索道">
              <span class="overview-map-dot" style="background:#416F38;">6</span>
              <span class="overview-map-tag">植物園・索道</span>
            </button>
            <button type="button" class="overview-map-pin pos-right" data-nav="day-4" style="left:61.2%; top:92.0%;" title="Day 4｜曾厝垵與音樂廣場">
              <span class="overview-map-dot" style="background:#255B82;">4</span>
              <span class="overview-map-tag">曾厝垵</span>
            </button>
            <button type="button" class="overview-map-pin pos-top-left" data-nav="day-4" style="left:82.5%; top:83.0%;" title="Day 4｜環島路・椰風寨與黃厝">
              <span class="overview-map-dot" style="background:#255B82;">4</span>
              <span class="overview-map-tag">環島路海岸</span>
            </button>
            <button type="button" class="overview-map-pin pos-right" data-nav="day-7" style="left:49.6%; top:8.5%;" title="Day 7｜集美學村・龍舟池與石鼓路">
              <span class="overview-map-dot" style="background:#B84D2C;">7</span>
              <span class="overview-map-tag">集美學村</span>
            </button>
            <button type="button" class="overview-map-pin pos-left" data-nav="day-8" style="left:88.5%; top:29.5%;" title="Day 1 &amp; Day 8｜五通客運碼頭">
              <span class="overview-map-dot" style="background:#255B82;">8</span>
              <span class="overview-map-tag">五通碼頭</span>
            </button>
          </div>
          <div class="overview-map-legend">
            <span><span class="dot-circle" style="background:#9E4A31;"></span>老城・集美（D1/D7）</span>
            <span><span class="dot-circle" style="background:#123733;"></span>文化・園林（D2/D6）</span>
            <span><span class="dot-circle" style="background:#255B82;"></span>海岸・碼頭（D4/D8）</span>
          </div>
        </div>
      </div>

      <div class="info-card" style="margin-bottom:24px;">
        <ul class="info-list" style="margin-bottom:12px;">
          ${tcm.notes.map((n) => `<li>${esc(n)}</li>`).join('')}
        </ul>
        <div class="action-row">
          ${tcm.links.map((lk) => {
            const gUrl = makeGoogleMapUrl(lk.didiQuery || lk.label, lk.url);
            return `
              ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(lk.url)}" target="_blank" rel="noopener">🗺️ ${esc(lk.label)}（高德）</a>` : ''}
              ${state.mapPref !== 'amap' && gUrl ? `<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 ${esc(lk.label)}（Google）</a>` : ''}
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 2: Prep, Flights, Accommodation, Clothing (Slides 2, 3, 34, 37, 47, 48)
  // =========================================================================
  function renderPrep() {
    const checkItems = [
      { id: 'c1', title: '船班與航班', desc: '依 2027 年 2、3 月公告核對船班與船位。去程 2/24 立榮 B7-8955*（07:50 臺中→08:55 金門）；3/3 回程華信 AE768 15:20 金門起飛。' },
      { id: 'c2', title: '兩段住宿與寄放確認', desc: '2/24 輕居輪渡碼頭店（大中路 57 號）1 晚；2/25–3/3 蔦島海景潮宿（鷺江道 52-1 號）6 晚。出發前確認 2/25 早到寄放行李事宜。' },
      { id: 'c3', title: '攜程 2/28 南靖一日團', desc: '確認同一方案含雲水謠與田螺坑，並問清飯店接送點（蔦島或和平碼頭）、門票、景區車、午餐及四人含費報價。' },
      { id: 'c4', title: '景點參觀預約＆證件正本', desc: '南普陀寺用官方小程序；廈大用「廈門大學訪客預約系統」微信公眾號。四人帶齊護照、台胞證、身分證／健保卡／戶口名簿。' },
    ];

    return `
      ${renderBanner({
        kicker: 'PRE-TRIP & STAY',
        title: '行前核對・訂票證件・換宿與穿搭',
        desc: '整合原簡報第 2、3、34、37、47、48 頁，所有訂票網址、證件規定與輕居／蔦島換宿流程一次備齊。',
        wash: 'assets/img/img_1da52d2978.webp',
        stamp: 'assets/img/img_1b087b6f58.webp'
      })}

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:4px;">✅ 出發前核對這四件事（可勾選紀錄，自動存於本機）</h3>
        <p class="info-card-sub" style="margin-bottom:12px;">時刻皆為臺灣、金門與廈門當地時間（UTC+8）。</p>
        <div class="card-grid-2" style="margin-bottom:0;">
          ${checkItems.map((it) => `
            <label style="display:flex; align-items:flex-start; gap:10px; padding:12px; border-radius:12px; border:1px solid var(--border); background:${state.checklist[it.id] ? 'rgba(65,111,56,0.08)' : 'var(--bg-paper)'}; cursor:pointer;">
              <input type="checkbox" data-check="${it.id}" ${state.checklist[it.id] ? 'checked' : ''} style="margin-top:4px; width:18px; height:18px; accent-color:var(--pine-mid); flex-shrink:0;" />
              <div>
                <div style="font-weight:700; color:var(--ink); ${state.checklist[it.id] ? 'text-decoration:line-through; opacity:0.65;' : ''}">${esc(it.title)}</div>
                <div style="font-size:13px; color:var(--ink-soft); margin-top:2px;">${esc(it.desc)}</div>
              </div>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="card-grid-2">
        <div class="info-card">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_9d3fc295bc.webp" alt="" />
            <div>
              <h3 class="info-card-title">四人訂票清單</h3>
              <p class="info-card-sub">2 位一般成人・1 位 65 歲成人・1 位 6 歲兒童</p>
            </div>
          </div>
          <ul class="info-list">
            <li><strong>臺中 ↔ 金門機票：</strong>2/24 立榮 B7-8955* 07:50–08:55；3/3 華信 AE768 15:20–16:20（一般×2、敬老×1、兒童×1）。</li>
            <li><strong>水頭 ↔ 五通船票：</strong>2/24 水頭 12:30（備選 13:30）；3/3 五通 10:30（全票×2、敬老×1、兒童×1）。</li>
            <li><strong>金門計程車：</strong>2/24 約 09:30–09:40 尚義機場接；3/3 約 11:50–12:10 水頭碼頭接（先告知 4 人、行李與 6 歲兒童）。</li>
          </ul>
          <div class="action-row">
            <a class="act-btn ticket" href="https://www.uniair.com.tw/rwd/B2C/booking/ubk_search.aspx" target="_blank" rel="noopener">✈️ 立榮訂票</a>
            <a class="act-btn ticket" href="https://www.mandarin-airlines.com/b2c/BookingNPurchase" target="_blank" rel="noopener">✈️ 華信訂票</a>
            <a class="act-btn ticket" href="https://ticket.wujiangferry.com.tw/zh-TW/Home/" target="_blank" rel="noopener">⛴️ 小三通售票</a>
            <a class="act-btn ticket" href="https://www.motcmpb.gov.tw/Information?NodeId=543&SiteId=1" target="_blank" rel="noopener">📋 航港局班表</a>
            <a class="act-btn ticket" href="https://www.allen319.url.tw/custom_93940.html" target="_blank" rel="noopener">🚕 接送預約</a>
            <a class="act-btn ticket" href="https://kinmen.travel/zh-tw/information/vehicle-rental" target="_blank" rel="noopener">🚖 金門車隊</a>
          </div>
        </div>

        <div class="info-card">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_8d8bf3f82b.webp" alt="" />
            <div>
              <h3 class="info-card-title">必帶證件正本</h3>
              <p class="info-card-sub">四人的確認單、票碼及聯絡方式請先存離線</p>
            </div>
          </div>
          <ul class="info-list">
            <li><strong>搭機正本（臺中 ↔ 金門）：</strong>成人帶身分證；65 歲備身分證、健保卡；6 歲帶健保卡或護照，另備戶口名簿。</li>
            <li><strong>搭船正本（小三通出入境）：</strong>四人各帶有效護照、台胞證；敬老與兒童另備年齡證明，姓名生日須與訂單完全一致。</li>
            <li><strong>首來台胞優惠領取：</strong>2/24 五通通關後領取（五年期台胞證至「近便利」領；落地辦證於辦證處領），搭配支付寶「屿见厦门」領鷺江夜遊與嶼見閩南免費票！</li>
          </ul>
        </div>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:6px;">✈️ 去程立榮、回程華信・四人機票暫估</h3>
        <p class="info-card-sub" style="margin-bottom:12px;">2/24（三）B7-8955* 07:50 臺中→08:55 金門｜3/3（三）AE768 15:20 金門→16:20 臺中</p>
        <div class="table-wrap">
          <table class="storybook-table">
            <thead>
              <tr><th>票種與人數</th><th class="num-cell">去程估價／人</th><th class="num-cell">回程／人</th><th class="num-cell">來回暫估／人</th></tr>
            </thead>
            <tbody>
              <tr><td>一般成人 × 2</td><td class="num-cell">NT$ 2,137</td><td class="num-cell">NT$ 2,177</td><td class="num-cell">NT$ 4,314</td></tr>
              <tr><td>65 歲敬老 × 1（五折）</td><td class="num-cell">NT$ 1,069</td><td class="num-cell">NT$ 1,089</td><td class="num-cell">NT$ 2,158</td></tr>
              <tr><td>6 歲兒童 × 1（九折）</td><td class="num-cell">NT$ 1,923</td><td class="num-cell">NT$ 1,959</td><td class="num-cell">NT$ 3,882</td></tr>
              <tr class="total-row"><td colspan="3">四人來回機票暫估合計</td><td class="num-cell">NT$ 14,668</td></tr>
            </tbody>
          </table>
        </div>
        <p style="font-size:12.5px; color:var(--ink-muted); margin:0;">*B7-8955 為該時段歷史對應班號，2027/2/24 可售班次與成交價以實際開票為準。</p>
      </div>

      ${renderBanner({
        kicker: 'HOTELS & 2/25 TRANSFER',
        title: '七晚住宿・2/25 換宿寄放與滴滴導航',
        desc: '2/24 輕居輪渡碼頭店 1 晚（大中路 57 號）→ 2/25–3/3 蔦島海景潮宿 6 晚（鷺江道 52-1 號）',
        wash: 'assets/img/img_004705b7f0.webp',
        stamp: 'assets/img/img_76cd8a58c4.webp'
      })}

      <div class="card-grid-2">
        <div class="info-card">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_76cd8a58c4.webp" alt="輕居酒店" />
            <div>
              <h3 class="info-card-title">🏨 第 1 晚｜輕居酒店（輪渡碼頭店）</h3>
              <p class="info-card-sub">廈門市思明區大中路 57 號</p>
            </div>
          </div>
          <p style="margin:0 0 8px; font-size:13.5px;">2/24 五通通關後搭滴滴入住（車程估 30–45 分，¥45–80），2/25 早上 07:35 退房。</p>
          <div class="didi-copy-box">
            <span>厦门中山路步行街轮渡码头轻居酒店 大中路57号</span>
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('厦门中山路步行街轮渡码头轻居酒店 大中路57号', '厦门'),
            didiQuery: '厦门中山路步行街轮渡码头轻居酒店 大中路57号',
            showDidiLabel: '複製滴滴地址'
          })}
        </div>

        <div class="info-card">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_4391aba029.webp" alt="蔦島海景潮宿" />
            <div>
              <h3 class="info-card-title">🌊 第 2–7 晚｜蔦島海景潮宿（6 晚）</h3>
              <p class="info-card-sub">廈門市思明區鷺江道 52-1 號</p>
            </div>
          </div>
          <p style="margin:0 0 8px; font-size:13.5px;">接待樓層依訂房單；2/25 早上寄放行李後去南普陀，2/26 08:00 由此出發去泉州，2/27 晚步行對面即達和平碼頭搭鷺江夜遊！</p>
          <div class="didi-copy-box">
            <span>厦门蔦岛海景潮宿 鹭江道52-1号</span>
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('厦门蔦岛海景潮宿 鹭江道52-1号', '厦门'),
            didiQuery: '厦门蔦岛海景潮宿 鹭江道52-1号',
            showDidiLabel: '複製滴滴地址'
          })}
        </div>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:10px;">🕒 2/25（四）早上換宿與寄放時間軸</h3>
        <ul class="info-list">
          <li><strong>07:00–07:35：</strong>早餐、收拾行李；07:35–08:00 辦理輕居退房，07:50 叫車（四人＋全部行李先確認車型）。</li>
          <li><strong>08:00–08:15：</strong>滴滴轉送至蔦島大樓入口（車程估 5–15 分，車資 ¥10–20）；大中路若不便臨停可改約「大中路 × 思明西路口」。</li>
          <li><strong>08:15–08:35：</strong>蔦島寄放行李、點清件數（須行前確認可早到寄放；若不行則先寄放輕居，傍晚再取）。</li>
          <li><strong>08:35–09:15：</strong>08:45 前叫滴滴出發去南普陀（車程估 15–25 分），09:15 開始參觀。</li>
        </ul>
        <div class="action-row">
          ${DATA.didiMaster.hotelRoutes.map((r) => {
            const gUrl = makeGoogleMapUrl('', r.url);
            const lbl = r.label.replace('・高德駕車路線', '');
            return `
              ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(r.url)}" target="_blank" rel="noopener">🚗 ${esc(lbl)}（高德）</a>` : ''}
              ${state.mapPref !== 'amap' && gUrl ? `<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 ${esc(lbl)}（Google）</a>` : ''}
            `;
          }).join('')}
          <button type="button" class="act-btn didi" data-copy="厦门 大中路 思明西路 路口">🚕 複製輕居備用候車點</button>
        </div>
      </div>

      <div class="info-card">
        <h3 class="info-card-title" style="margin-bottom:6px;">🧥 二月底到三月初怎麼穿（常態 10–19°C）</h3>
        <p class="info-card-sub" style="margin-bottom:12px;">出發前 3–5 天再查廈門、泉州、南靖與金門實際預報；船班遇霧或強風當天看港務公告。</p>
        <div class="card-grid-2" style="margin-bottom:0;">
          <div style="padding:12px; background:var(--bg-paper); border-radius:10px; border:1px solid var(--border);">
            <strong>🏙️ 廈門市區與泉州古城</strong><br><span style="font-size:13.5px; color:var(--ink-soft);">長袖打底＋薄針織或刷毛中層＋薄防風外套。穿長褲和好走的鞋。</span>
          </div>
          <div style="padding:12px; background:var(--bg-paper); border-radius:10px; border:1px solid var(--border);">
            <strong>🌊 金門碼頭、海岸與索道</strong><br><span style="font-size:13.5px; color:var(--ink-soft);">加一件擋風外層，搭船與傍晚備圍巾。吊籃和海邊體感較冷。</span>
          </div>
          <div style="padding:12px; background:var(--bg-paper); border-radius:10px; border:1px solid var(--border);">
            <strong>⛰️ 南靖土樓山區</strong><br><span style="font-size:13.5px; color:var(--ink-soft);">比市區多備一層，穿防滑包鞋。石板、階梯濕滑時放慢。</span>
          </div>
          <div style="padding:12px; background:var(--bg-paper); border-radius:10px; border:1px solid var(--border);">
            <strong>👨‍👩‍👧‍👦 65 歲長輩與 6 歲兒童</strong><br><span style="font-size:13.5px; color:var(--ink-soft);">隨身帶薄保暖層、備用襪與輕雨衣。海邊風大就縮短戶外停留。</span>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // NEW FEATURE RENDERERS: Zuiyihao Seafood, Huandao Guide, Day Curated Hub
  // =========================================================================
  function renderZuiyihaoCard(compact = false) {
    const z = DATA.zuiyihao;
    if (!z) return '';
    return `
      <section class="zuiyihao-feature-card" id="zuiyihao-guide">
        <div class="zuiyihao-head">
          <div>
            <span class="new-badge" style="margin-bottom:6px;">🦀 新加入必吃・廈門排隊海鮮大排檔</span>
            <h3 class="info-card-title" style="margin:0; font-size:20px;">${esc(z.name)}</h3>
            <p class="info-card-sub" style="margin:4px 0 0;">📅 建議時段：${esc(z.date)} ｜ 💰 ${esc(z.budget)}</p>
          </div>
          ${!compact ? `<button type="button" class="pill-btn" data-nav="food">🍜 看全部美食圖鑑 →</button>` : `<button type="button" class="pill-btn brick" data-nav="day-2">📅 跳至 Day 2 行程 →</button>`}
        </div>

        <div class="zuiyihao-hero-split">
          <div class="zuiyihao-photo-wrap" data-zoom-img="${esc(z.photo)}" data-zoom-title="${esc(z.name)}（實景參考照）" data-zoom-url="${esc(z.amapUrl)}" data-zoom-didi="${esc(z.didiQuery)}">
            <img src="${esc(z.photo)}" alt="${esc(z.name)}" loading="lazy" />
            <span class="photo-mode-tag">📷 實景參考照・點圖放大</span>
          </div>
          <div class="zuiyihao-meta">
            <div class="mall-addr-box" style="margin:0 0 10px;">
              <div><strong>📍 店舖地址：</strong>${esc(z.address)}</div>
              <div><strong>🕒 營業時間：</strong>${esc(z.hours)}</div>
              <div><strong>💡 彈性排程：</strong>${esc(z.altDayNote)}</div>
            </div>
            <ul class="info-list">
              ${(z.queueTips || []).map((t) => `<li>${esc(t)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="zuiyihao-menu-title">🌟 四人老饕必點六大招牌菜</div>
        <div class="zuiyihao-menu-grid">
          ${(z.mustOrder || []).map((m) => `
            <div class="zuiyihao-dish-card">
              <div class="zuiyihao-dish-head">
                <strong>${esc(m.name)}</strong>
                <span class="product-price">${esc(m.price)}</span>
              </div>
              <p>${esc(m.desc)}</p>
            </div>
          `).join('')}
        </div>

        ${renderActionButtons({
          amapUrl: z.amapUrl,
          didiQuery: z.didiQuery,
          showDidiLabel: '複製醉壹號滴滴地址',
          extraLinks: [
            { label: '大眾點評／線上取號', url: 'https://m.dianping.com/mylist/xiamen', kind: 'ticket' },
            { label: '美團查券', url: 'https://meishi.meituan.com/i/', kind: 'ticket' },
          ]
        })}
      </section>
    `;
  }

  function renderHuandaoMasterGuide() {
    const g = DATA.huandaoGuide;
    if (!g) return '';
    const activeMode = (g.playModes || []).find((m) => m.id === state.huandaoMode) || g.playModes[0];
    return `
      <section class="huandao-guide-card" id="huandao-guide">
        <div class="huandao-guide-head">
          <span class="new-badge" style="background:var(--harbor); margin-bottom:6px;">🌊 重新優化・環島路怎麼逛最順</span>
          <h3 class="info-card-title" style="margin:0; font-size:20px;">🚲 ${esc(g.title)}</h3>
          <p class="info-card-sub" style="margin:5px 0 0; color:var(--ink-soft);">${esc(g.subtitle)}</p>
        </div>

        <div class="huandao-stepper-grid">
          ${(g.routeSegments || []).map((seg) => `
            <article class="huandao-step-card">
              <div class="huandao-step-img" data-zoom-img="${esc(seg.photo)}" data-zoom-title="環島路第 ${seg.step} 站｜${esc(seg.name)}">
                <img src="${esc(seg.photo)}" alt="${esc(seg.name)}" loading="lazy" />
                <span class="huandao-step-num">${esc(seg.step)}</span>
                <span class="huandao-step-shade">${esc(seg.shade)}</span>
              </div>
              <div class="huandao-step-body">
                <div class="huandao-step-time">${esc(seg.time)}・${esc(seg.dist)}</div>
                <h4 class="huandao-step-title">${esc(seg.name)}</h4>
                <div class="huandao-step-mode">${esc(seg.mode)}</div>
                <p class="huandao-step-note">${esc(seg.note)}</p>
              </div>
            </article>
          `).join('')}
        </div>

        <div class="huandao-mode-switcher">
          <div class="huandao-mode-label">🎯 切換三種環島路玩法攻略（點擊查看）：</div>
          <div class="huandao-mode-tabs" role="tablist">
            ${(g.playModes || []).map((m) => `
              <button type="button" class="huandao-mode-tab ${m.id === activeMode.id ? 'active' : ''}" data-huandao-mode="${esc(m.id)}" role="tab" aria-selected="${m.id === activeMode.id}">
                ${esc(m.label)}
              </button>
            `).join('')}
          </div>
          ${activeMode ? `
            <div class="huandao-mode-panel">
              <div class="huandao-mode-panel-head">
                <strong>${esc(activeMode.label)}</strong>
                <span class="snack-store-pill">${esc(activeMode.badge)}</span>
              </div>
              <p class="huandao-mode-summary">${esc(activeMode.summary)}</p>
              <ul class="info-list">
                ${(activeMode.steps || []).map((st) => `<li>${esc(st)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      </section>
    `;
  }

  function renderDayCuratedSection(dayNum) {
    const c = (DATA.dayCurated || {})[dayNum];
    if (!c) return '';
    return `
      <div class="minnan-divider" id="day-curated">❖ Day ${dayNum} 推薦必吃 ＆ 順逛亮點指南 ❖</div>
      <section class="curated-day-card">
        <div class="curated-day-hero">
          <div class="curated-day-hero-text">
            <span class="curated-kicker">EAT &amp; EXPLORE GUIDE</span>
            <h3 class="info-card-title" style="margin:0; font-size:19px;">🍜 Day ${dayNum} 這樣吃、這樣逛更精彩！</h3>
            <p class="info-card-sub" style="margin:5px 0 0; color:var(--ink-soft);">${esc(c.subtitle)}</p>
          </div>
          ${c.photo ? `
            <div class="curated-day-thumb" data-zoom-img="${esc(c.photo)}" data-zoom-title="Day ${dayNum} 精選實景參考照">
              <img src="${esc(c.photo)}" alt="Day ${dayNum} 逛吃亮點實景照" loading="lazy" />
              <span>📷 點圖放大</span>
            </div>
          ` : ''}
        </div>

        <div class="curated-cols">
          <div class="curated-col is-eat">
            <div class="curated-col-head">🍜 本日推薦必吃美食</div>
            <div class="curated-item-list">
              ${(c.eatList || []).map((it) => `
                <article class="curated-item">
                  <div class="curated-item-top">
                    <h4 class="curated-item-title">${esc(it.name)}</h4>
                    <span class="curated-badge eat">${esc(it.badge)}</span>
                  </div>
                  ${it.price ? `<div class="curated-price">💵 ${esc(it.price)}</div>` : ''}
                  <p class="curated-item-tip">${esc(it.tip)}</p>
                  ${renderActionButtons({ amapUrl: it.amapUrl, didiQuery: it.didiQuery, showDidiLabel: '複製店名' })}
                </article>
              `).join('')}
            </div>
          </div>

          <div class="curated-col is-explore">
            <div class="curated-col-head">🛍️ 本日推薦順逛與玩法亮點</div>
            <div class="curated-item-list">
              ${(c.exploreList || []).map((it) => `
                <article class="curated-item">
                  <div class="curated-item-top">
                    <h4 class="curated-item-title">${esc(it.name)}</h4>
                    <span class="curated-badge explore">${esc(it.badge)}</span>
                  </div>
                  <p class="curated-item-tip">${esc(it.tip)}</p>
                  ${renderActionButtons({ amapUrl: it.amapUrl, didiQuery: it.didiQuery, showDidiLabel: '複製定位' })}
                </article>
              `).join('')}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // VIEW 3: Day 1 .. Day 8 (Schedule + Map + Day-specific Guides + QR)
  // =========================================================================
  function renderDayGuides(dayNum) {
    if (dayNum === 1) {
      // Interactive Mall District Map + Tiger City / Zhonghua City quick guide + Slide 45 Hema
      const malls = DATA.malls || {};
      return `
        ${malls.zhongshanMap ? renderInteractiveMap(malls.zhongshanMap, 'day1-malls') : ''}

        <div class="info-card" style="margin-bottom:22px; border-left:4px solid var(--brick);">
          <h3 class="info-card-title" style="margin-bottom:6px;">🏬 老虎城 ＆ 中華城：吃完朱富貴還能逛／吃什麼？</h3>
          <p class="info-card-sub" style="margin-bottom:12px;">老虎城與中華城步行僅約 5–10 分鐘，晚上吃飽散步剛剛好！（註：鯨宴海鮮自助是在 Day 7 3/2 萬象城二期 4 樓喔）</p>
          <div class="card-grid-2" style="margin-bottom:10px;">
            <div style="background:var(--bg-paper); padding:12px; border-radius:11px; border:1px solid var(--border);">
              <strong style="color:var(--brick-dark);">🐯 老虎城歡樂購物中心（思明南路 118 號）</strong>
              <ul class="info-list" style="margin-top:6px;">
                <li><strong>B1 層：</strong>朱富貴海鮮火鍋（活鮮現撈彩盤計價）＋平價茶飲小吃。</li>
                <li><strong>1F–6F：</strong>年輕潮服、飾品雜貨吹冷氣逛街，樓上有抓娃娃與親子休閒。</li>
                <li><strong>後巷局口街（步行 2 分）：</strong>必試「蓮歡海蠣煎」、「局口拌麵」、「思西沙茶烤肉」！</li>
              </ul>
            </div>
            <div style="background:var(--bg-paper); padding:12px; border-radius:11px; border:1px solid var(--border);">
              <strong style="color:var(--pine);">🏛️ 中華城南區＋北區（思明南路 189–195 號）</strong>
              <ul class="info-list" style="margin-top:6px;">
                <li><strong>南區 B1：</strong>盒馬鮮生福建首店（3,400㎡）＋清山森短保零食＋老鄉雞。</li>
                <li><strong>南區 2F：</strong><strong>泡泡瑪特 POP MART（中華城店）</strong>、老塞咖啡與潮牌旗艦店！</li>
                <li><strong>北區中庭必拍：</strong>百年紅磚古蹟「中華第一聖堂」＆「黃氏老宅」、嘟賀沙茶火鍋。</li>
              </ul>
            </div>
          </div>
          <div class="action-row">
            <button type="button" class="pill-btn brick" data-nav="malls">🏬 看完整三大商場樓層攻略與地圖 →</button>
            <button type="button" class="pill-btn" data-nav="food">🎁 看完整零食伴手禮實拍清單 →</button>
          </div>
        </div>

        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🛒 2/24・中華城盒馬鮮生日常採買（19:25–20:05）</h3>
          <p class="info-card-sub" style="margin-bottom:12px;">朱富貴晚餐後留 40 分鐘逛超市，先買旅途中吃的份量（糖巢＋盒馬合留 ¥80–150／四人）。</p>
          <div class="card-grid-2" style="margin-bottom:10px;">
            <ul class="info-list">
              <li><strong>路線：</strong>老虎城 → 中華城南區 B1，步行估 5–15 分鐘，搭電梯下 B1 依「盒馬鮮生」指示入店。</li>
              <li><strong>回旅宿：</strong>採買完回大中路 57 號輕居酒店，步行或搭短程滴滴（估 ¥10–20）。</li>
            </ul>
            <ul class="info-list">
              <li><strong>建議採買：</strong>海鹽蘇打餅乾、凍乾草莓、原味瑞士捲、脆海苔、優格飲與飲水（3/2 Olé 再買盒裝伴手禮）。</li>
              <li><strong>營業備註：</strong>2026/10/23 已正式開業；2027 年營業時間行前再確認。</li>
            </ul>
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('盒马鲜生 中华城南区B1', '厦门'),
            didiQuery: '盒马鲜生 中华城南区B1 厦门',
            extraLinks: [
              { label: '老虎城→盒馬步行', url: 'https://www.amap.com/dir?from%5Bname%5D=%E5%8E%A6%E9%97%A8%20%E8%80%81%E8%99%8E%E5%9F%8E%E6%AC%A2%E4%B9%90%E8%B4%AD%E7%89%A9%E4%B8%AD%E5%BF%83&to%5Bname%5D=%E5%8E%A6%E9%97%A8%20%E7%9B%92%E9%A9%AC%E9%B2%9C%E7%94%9F%20%E4%B8%AD%E5%8D%8E%E5%9F%8E%E5%8D%97%E5%8C%BA&type=walk', kind: 'amap' }
            ]
          })}
        </div>
      `;
    }

    if (dayNum === 2) {
      // Zuiyihao Seafood Feature + Slide 46 Yujian Route + Slide 32 Shows + Slide 33 Tickets
      return `
        ${renderZuiyihaoCard(false)}

        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🎭 2/25・嶼見閩南觀演路線與必看主秀（Slide 32 & 46）</h3>
          <p class="info-card-sub" style="margin-bottom:14px;">以下為遊玩預留時段，2027/2/25 開演時間入園後請先至服務台拿官方節目表調整，兩場主秀建議提前 15–20 分候場。</p>
          <div class="card-grid-3" style="margin-bottom:12px;">
            ${DATA.yujianRoute.map((st) => `
              <div style="background:var(--bg-paper); border:1px solid var(--border); border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between;">
                  <span class="stop-num">${st.num}</span>
                  <span class="stop-time">${esc(st.time)}</span>
                </div>
                <div style="text-align:center;"><img src="${esc(st.img)}" alt="" width="74" height="74" style="width:74px; height:74px; margin:0 auto; object-fit:contain;" loading="lazy" /></div>
                <div style="font-family:var(--font-serif); font-weight:700; font-size:15.5px;">${esc(st.title)}</div>
                <div style="font-size:12.5px; color:var(--ink-soft);">${esc(st.detail)}</div>
              </div>
            `).join('')}
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('屿见闽南 时光幻境 东渡', '厦门'),
            didiQuery: '屿见闽南 时光幻境 东渡 厦门',
            extraLinks: [
              { label: '園區劇目報導', url: 'https://news.xmnn.cn/bwkb/202611/t20261112_461249.html', kind: 'ticket' }
            ]
          })}
        </div>

        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🎫 2/25・嶼見閩南四人購票與核驗（Slide 33）</h3>
          <p class="info-card-sub" style="margin-bottom:10px;">依四人資格：三人領首來台胞免費票（¥0），65 歲長輩單買一張長者優待票（歷史價 ¥68），不需加購親子套票。</p>
          <ul class="info-list">
            <li><strong>兩位成人＋6 歲兒童：</strong>支付寶搜「屿见厦门」→ 首來台胞免費票，各領一張（合計 ¥0），備妥台胞證正本與票碼。</li>
            <li><strong>65 歲長輩：</strong>選 60 歲以上長者優待票（歷史價 ¥68），帶台胞證正本核驗。另售劇目不含在門票內，先問再買。</li>
          </ul>
          <div class="action-row">
            <a class="act-btn ticket" href="https://www.fj.gov.cn/zwgk/ztzl/sxzygwzxsgzx/flsxkmh/202604/t20260416_7125204.htm" target="_blank" rel="noopener">🏛️ 福建省政府｜台胞優惠</a>
            <a class="act-btn ticket" href="https://tw.trip.com/travel-guide/attraction/xiamen/time-meets-island-150107038/" target="_blank" rel="noopener">🎫 Trip.com 查長者票</a>
            <button type="button" class="act-btn didi" data-nav="prep">🏨 查看 2/25 換宿流程</button>
          </div>
        </div>
      `;
    }

    if (dayNum === 3) {
      return `
        <div class="info-card" style="margin-bottom:22px; background:linear-gradient(135deg, #FBF6EC 0%, #FFFDF8 100%);">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_4a24c76493.webp" alt="鷺江夜遊" />
            <div>
              <h3 class="info-card-title">🌙 行程調整提醒：鷺江夜遊已改至 2/27（Day 4）晚上</h3>
              <p class="info-card-sub">考量泉州跨城返程可能遇塞車超過時間，今晚回到廈門輕鬆吃晚餐休息即可！</p>
            </div>
          </div>
          <div class="action-row">
            <button type="button" class="act-btn didi" data-nav="day-4">🌊 查看 Day 4（2/27）鷺江夜遊與台胞禮包攻略 →</button>
          </div>
        </div>
      `;
    }

    if (dayNum === 4) {
      // Slide 16 Huandao Road 5 photo spots + Moved Slide 44 Lujiang Night Cruise
      const scenes = DATA.scenes || {};
      const spots16 = [
        { num: '01', name: '椰風寨｜OFF WORK', drop: '椰风寨停车场', tip: '下車沿海濱步道找復古巴士、木牌。' },
        { num: '02', name: '黃厝海灘｜玩月坡', drop: '黄厝海滩 玩月坡入口', tip: '從入口走到草坡，先拍草地再下沙灘。' },
        { num: '03', name: '溪頭下｜藍色窄門', drop: '溪头下停车场', tip: '往海邊走找藍白門框，可順走海邊木道。' },
        { num: '04', name: '中國國家地理・不在書店', drop: '不在书店 溪头下', tip: '拍紅色門框、海邊白牆，門店開放依當天。' },
        { num: '05', name: '曾厝垵與音樂廣場', drop: '曾厝垵主入口', tip: '午餐後到海濱平台，想縮短步行就分段叫車。備選打卡：環島南路 2696-3「HI 廈門」牆。' },
      ];
      return `
        ${renderHuandaoMasterGuide()}

        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">📍 環島路五站精準滴滴下車點速查</h3>
          <p class="info-card-sub" style="margin-bottom:12px;">先到東側椰風寨，再沿海岸往曾厝垵走。點按鈕開高德／Google 地圖或複製給滴滴司機！</p>
          <div class="card-grid-2" style="margin-bottom:0;">
            ${spots16.map((sp) => `
              <div class="didi-spot-card">
                <div style="font-weight:700; color:var(--ink);">${sp.num}｜${esc(sp.name)}</div>
                <div style="font-size:13px; color:var(--ink-soft);">${esc(sp.tip)}</div>
                <div class="didi-copy-box"><span>下車定位：${esc(sp.drop)}</span></div>
                ${renderActionButtons({ amapUrl: makeAmapUrl(sp.drop, '厦门'), didiQuery: sp.drop, showDidiLabel: '複製下車點' })}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="minnan-divider">❖ 晚間重頭戲・鷺江夜遊（由 2/26 調整至此晚）❖</div>

        ${scenes.lujiangNight ? renderSceneCard(scenes.lujiangNight, '2/27 晚間｜鷺江夜遊・賞鼓浪嶼與雙子塔夜景', '環島路下午 15:35 即返回蔦島休息，傍晚簡餐後步行對面和平碼頭登船，完全不趕時間！') : ''}

        <div class="info-card" style="margin-bottom:22px; border-left:4px solid var(--harbor);">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_4a24c76493.webp" alt="鷺江夜遊" />
            <div>
              <h3 class="info-card-title">🚢 首來台胞禮包・鷺江夜遊攻略（2/27 晚）</h3>
              <p class="info-card-sub">2/24 入境領禮包｜2/27（六）晚搭船（目標 19:30–20:00 開航，提前 30 分抵和平碼頭）</p>
            </div>
          </div>
          <ul class="info-list">
            <li><strong>適用資格：</strong>首次入境中國大陸且從廈門口岸入境，逐人核驗（公告至 2027/12/31）。</li>
            <li><strong>領取方式：</strong>五年期台胞證於五通通關後到「近便利」領；口岸落地辦證則在辦證時領取。</li>
            <li><strong>線上預約：</strong>支付寶搜「屿见厦门」→ 實名認證 → 首來台胞免費票 → 鷺江夜遊，選 <strong>2/27（六）</strong> 船班（若額滿可改查 3/1 晚）。</li>
            <li><strong>登船必帶：</strong>台胞證正本、預約碼與紅色憑證。三位符合資格者查免費名額，65 歲同行者查同班自費票。</li>
          </ul>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('厦门和平码头', '厦门'),
            didiQuery: '厦门和平码头 鹭江道',
            extraLinks: [
              { label: '福建省政府｜首來服務包', url: 'https://www.fj.gov.cn/zwgk/ztzl/sxzygwzxsgzx/flsxkmh/202604/t20260416_7125204.htm', kind: 'ticket' }
            ]
          })}
        </div>
      `;
    }

    if (dayNum === 5) {
      // Slide 41 Tulou tour verification
      return `
        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🏯 2/28｜雲水謠＋田螺坑訂團核對清單（Slide 41）</h3>
          <p class="info-card-sub" style="margin-bottom:10px;">2027/2/28 可售與團位尚未確認，公開頁請用微信小程序查日期並先問客服。</p>
          <ul class="info-list">
            <li><strong>首選方案：</strong>攜程私家團 B 線（雙景區、市區免費上門接送，公開起價 ¥386）。</li>
            <li><strong>備選方案：</strong>攜程 8 人小團（選雲水謠＋田螺坑雙景區，公開起價 ¥318）。</li>
            <li><strong>飯店接送點：</strong>蔦島海景潮宿（鷺江道 52-1 號）；備用會合點為對面的<strong>和平碼頭入口</strong>（請商家確認定位）。</li>
            <li><strong>費用核對：</strong>四人暫留 ¥1,280–2,000。付款前核對兩景區門票、景區接駁車、12:30 午飯是否含、6 歲兒童座位及台胞證優惠。</li>
          </ul>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('厦门和平码头', '厦门'),
            didiQuery: '厦门和平码头入口',
            extraLinks: [
              { label: '攜程私家團 B 線', url: 'https://huodong.ctrip.com/ottd-activity/dest/t56857059.html', kind: 'ticket' },
              { label: '攜程 8 人團備選', url: 'https://huodong.ctrip.com/ottd-activity/dest/t48781966.html', kind: 'ticket' },
              { label: '撥打商家 4008663333', url: 'tel:4008663333', kind: 'phone' },
            ]
          })}
          <p style="font-size:12.5px; color:var(--ink-muted); margin:8px 0 0;">商家電話：4008663333 轉 0606862（也可於攜程小程序詢問四人含費總價）。</p>
        </div>
      `;
    }

    if (dayNum === 6) {
      // Slide 21 Cable car & sunset with watercolor illustration
      return `
        <div class="info-card" style="margin-bottom:22px;">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_1889da74e1.webp" alt="鐘鼓索道" style="width:62px; height:62px;" />
            <div>
              <h3 class="info-card-title">🌅 3/1｜鐘鼓索道與演武海上日落時間軸（Slide 21）</h3>
              <p class="info-card-sub">☀️ 廈門 3/1 天文日落估計 18:09–18:10 ｜ 📞 索道服務中心 0592-3372020</p>
            </div>
          </div>
          <ul class="info-list">
            <li><strong>16:00 到下站：</strong>從植物園西門步行約 3–5 分鐘，先確認末班檢票時間。</li>
            <li><strong>16:40 左右上車：</strong>往返約 40 分鐘，這班主要看高空夕照。</li>
            <li><strong>17:45 前到演武：</strong>下索道後叫滴滴到世茂海峽大廈旁「演武大橋觀景平台西入口」，看 18:09 日落！</li>
            <li><strong>彈性備案：</strong>若營運方確認可 17:35–17:45 上車才搭晚班看落日；若僅開至 17:00 左右，保留演武平台看日落方案。</li>
          </ul>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('厦门钟鼓索道售票处', '厦门'),
            didiQuery: '厦门演武大桥观景平台 西入口',
            showDidiLabel: '複製演武西入口',
            extraLinks: [
              { label: '演武平台', url: makeAmapUrl('演武大桥观景平台 西入口', '厦门'), kind: 'amap' },
              { label: '致電 0592-3372020', url: 'tel:+865923372020', kind: 'phone' },
            ]
          })}
        </div>
      `;
    }

    if (dayNum === 7) {
      // Slide 42 Tea + NEW POP MART MixC B2 + Slide 24 Olé Souvenirs
      const scenes = DATA.scenes || {};
      return `
        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🍵 3/2 下午｜一樹一葉・福建茶檔（集美石鼓路 60-1）（Slide 42）</h3>
          <p class="info-card-sub" style="margin-bottom:12px;">逛完石鼓路時買，喝完 15:50 叫滴滴回市區萬象城！四人試味道推薦茉莉青烏龍＋芭樂冰茶各一杯分喝（預留 ¥33–48）。</p>
          <div class="card-grid-3" style="margin-bottom:10px;">
            ${DATA.drinks.teaCards.map((tc) => `
              <div style="background:var(--bg-paper); border:1px solid var(--border); border-radius:12px; padding:12px;">
                <div style="font-family:var(--font-serif); font-weight:700; font-size:16px; color:var(--pine);">${esc(tc.name)}</div>
                <div style="font-size:13px; color:var(--ink-soft); margin:4px 0 6px;">${esc(tc.desc)}</div>
                <span class="product-price">${esc(tc.price)}</span>
              </div>
            `).join('')}
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('一树一叶 福建茶档 集美 石鼓路60-1', '厦门'),
            didiQuery: '一树一叶 福建茶档 集美 石鼓路60-1号',
            extraLinks: [
              { label: '美團查券', url: 'https://meishi.meituan.com/i/', kind: 'ticket' },
              { label: '大眾點評菜單照片', url: 'https://www.dianping.com/shop/k5nW1DUmWIA6fM5a/photos', kind: 'ticket' },
            ]
          })}
        </div>

        <div class="popmart-feature-card">
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
            <div>
              <span class="new-badge" style="margin-bottom:5px;">🎁 新加入行程・萬象城必逛</span>
              <h3 class="info-card-title" style="margin:0;">泡泡瑪特 POP MART（廈門萬象城店）＆ 萬象城逛吃動線</h3>
            </div>
            <button type="button" class="pill-btn" data-nav="malls">🏬 查看三大商場攻略 →</button>
          </div>
          ${scenes.popmart ? renderSceneCard(scenes.popmart, '泡泡瑪特 POP MART｜萬象城一期 B2 層 B204 鋪', 'LABUBU、MOLLY、DIMOO、SKULLPANDA 盲盒牆與公仔展示，買完直接搭手扶梯上 B1 逛 Olé！') : ''}
          <div class="mall-addr-box">
            <div><strong>📍 精準地址：</strong>福建省廈門市思明區湖濱東路 99 號 <strong>廈門萬象城一期 B2 層 B204 號鋪</strong></div>
            <div><strong>🚇 交通定位：</strong>地鐵 1 / 3 號線「湖濱東路站」6 號口步行約 60 公尺即達；滴滴請下「廈門萬象城湖濱東路入口」搭手扶梯下 B2。</div>
            <div><strong>💡 Bonus 分店：</strong>Day 1 逛中華城時，<strong>中華城南區 2F</strong> 也有泡泡瑪特門市（思明南路 189 號），可先逛逛！</div>
          </div>
          <div class="popmart-route-steps">
            <div class="popmart-route-step"><strong>① 16:40 一期 B2（B204）</strong>泡泡瑪特 POP MART 挑盲盒、拍巨型公仔</div>
            <div class="popmart-route-step"><strong>② 17:15 一期 B1（B125）</strong>手扶梯上 1 層即抵 Olé 精品超市買盒裝伴手禮</div>
            <div class="popmart-route-step"><strong>③ 17:50 2F 空中連廊</strong>走 94.4m「漂浮的轉角」透明連廊到二期看中庭</div>
            <div class="popmart-route-step"><strong>④ 18:00 二期 4 樓</strong>準時入場「鯨宴海鮮自助」吃藍龍蝦、生蠔！</div>
          </div>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('泡泡玛特 厦门万象城B2层 湖滨东路99号', '厦门'),
            didiQuery: '泡泡玛特 厦门万象城B2层B204 湖滨东路99号',
            showDidiLabel: '複製泡泡瑪特滴滴地址',
            extraLinks: [
              { label: '鯨宴二期4F', url: makeAmapUrl('鲸宴海鲜自助 厦门万象城二期 湖滨南路399号', '厦门'), kind: 'amap' }
            ]
          })}
        </div>

        <div class="info-card" style="margin-bottom:22px;">
          <h3 class="info-card-title" style="margin-bottom:6px;">🛍️ 3/2 17:15–17:50｜萬象城 B1 Olé 伴手禮採買（Slide 24）</h3>
          <p class="info-card-sub" style="margin-bottom:12px;">逛完 B2 泡泡瑪特上 1 層即達（B125 鋪）！四款網路參考價合計約 ¥103，採買完 18:00 走空中連廊到二期 4 樓吃鯨宴！</p>
          <div class="card-grid-4" style="margin-bottom:12px;">
            ${DATA.ole.products.map((p) => `
              <div class="product-card">
                <img src="${esc(p.img)}" alt="${esc(p.brand + ' ' + p.name)}" width="130" height="130" loading="lazy"
                  data-zoom-img="${esc(p.img)}" data-zoom-title="${esc(p.brand + '・' + p.name)}" />
                <div style="font-weight:700; font-size:14.5px;">${esc(p.brand)}</div>
                <div style="font-size:12.5px; color:var(--ink-soft);">${esc(p.name)}</div>
                <span class="product-price">${esc(p.price)}</span>
              </div>
            `).join('')}
          </div>
          <p style="font-size:12.5px; color:var(--ink-muted); margin:0 0 8px;">提醒：綠豆款在合照左下；海苔照片為 4.5 g 內袋，36 g 為 8 袋裝。請把肉乾、肉鬆、肉粽與含肉糕餅留在廈門，不可帶回臺灣！</p>
          ${renderActionButtons({
            amapUrl: 'https://map.gaode.com/place/B0FFHKDAAG',
            didiQuery: '厦门万象城 B1 Ole精品超市 湖滨东路99号',
          })}
        </div>
      `;
    }

    return '';
  }

  function renderPhotoSpotCard(sp, showDayPill = false) {
    const checked = !!state.photoChecked[sp.id];
    const mode = state.photoOverrides[sp.id] || state.photoMode || 'real';
    const activeImg = mode === 'art' ? (sp.artImg || sp.img) : (sp.realImg || sp.img);
    const isContain = mode === 'art' && activeImg && /assets\/img\/img_/.test(activeImg);
    const modeLabel = mode === 'art' ? '🎨 水彩插圖' : '📷 實景參考照';
    const switchLabel = mode === 'art' ? '📷 切至實景照' : '🎨 切至水彩圖';
    return `
      <article class="photo-spot-card ${checked ? 'is-checked' : ''}">
        <div class="photo-spot-img-wrap ${isContain ? 'is-contain' : ''}"
          data-zoom-img="${esc(activeImg)}" data-zoom-title="${esc(sp.title)}（${modeLabel}）"
          data-zoom-url="${esc(sp.amapUrl)}" data-zoom-didi="${esc(sp.didiQuery)}">
          <img src="${esc(activeImg)}" alt="${esc(sp.title)}" loading="lazy" />
          <span class="photo-spot-badge">${esc(sp.badge)}</span>
          ${showDayPill ? `<span class="photo-spot-day-pill">Day ${sp.day}｜${esc(sp.area)}</span>` : `<span class="photo-spot-day-pill">📍 ${esc(sp.area)}</span>`}
          <span class="photo-mode-tag">${modeLabel}</span>
          ${sp.realImg && sp.artImg ? `<button type="button" class="photo-mode-pill" data-photo-card-toggle="${esc(sp.id)}">${switchLabel}</button>` : ''}
        </div>
        <div class="photo-spot-body">
          <div class="photo-spot-head">
            <h4 class="photo-spot-title">${esc(sp.title)}</h4>
            <button type="button" class="photo-check-btn ${checked ? 'checked' : ''}" data-photo-check="${esc(sp.id)}">
              ${checked ? '✅ 已打卡' : '☐ 標記已拍'}
            </button>
          </div>
          <div class="photo-meta-box">
            <div><strong>📍 精準位置：</strong>${esc(sp.location)}</div>
            <div><strong>⏰ 最佳時間：</strong>${esc(sp.bestTime)}</div>
          </div>
          <p class="photo-angle-tip"><strong>📸 機位拍法：</strong>${esc(sp.angleTip)}</p>
          ${renderActionButtons({
            amapUrl: sp.amapUrl,
            didiQuery: sp.didiQuery,
            showDidiLabel: '複製打卡定位'
          })}
        </div>
      </article>
    `;
  }

  function renderPhotoModeSwitch() {
    return `
      <div class="map-pref-group" role="group" aria-label="切換實景照片或水彩插圖">
        <button type="button" class="map-pref-btn ${state.photoMode === 'real' ? 'active' : ''}" data-photo-mode="real">📷 實景照片</button>
        <button type="button" class="map-pref-btn ${state.photoMode === 'art' ? 'active' : ''}" data-photo-mode="art">🎨 水彩插圖</button>
      </div>
    `;
  }

  function renderDayPhotoSpots(dayNum) {
    const list = (DATA.photoSpots || []).filter((p) => p.day === dayNum);
    if (!list.length) return '';
    const doneCount = list.filter((p) => state.photoChecked[p.id]).length;
    return `
      <div class="minnan-divider" id="day-photos">❖ 本日網紅必拍打卡機位（已拍 ${doneCount}/${list.length}）❖</div>
      <div class="info-card" style="margin-bottom:22px; background:linear-gradient(135deg, #FFFDF8 0%, #FAF0E2 100%);">
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px;">
          <div>
            <h3 class="info-card-title" style="margin:0;">📸 Day ${dayNum} 必拍網紅打卡點（實景照＋專屬插圖）</h3>
            <p class="info-card-sub" style="margin:2px 0 0;">每站皆附不重複實景照與專屬水彩插圖，點圖片可放大、右下角可單張切換！</p>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            ${renderPhotoModeSwitch()}
            <button type="button" class="pill-btn" data-nav="photos">📸 全行程 ${(DATA.photoSpots || []).length} 點 →</button>
          </div>
        </div>
        <div class="photo-spot-grid" style="margin-bottom:0;">
          ${list.map((sp) => renderPhotoSpotCard(sp, false)).join('')}
        </div>
      </div>
    `;
  }

  function renderDaySceneHeader(dayNum, sched) {
    const scenes = DATA.scenes || {};
    if (dayNum === 1 && scenes.photoZhongshan) {
      return renderSceneCard(scenes.photoZhongshan, 'Day 1｜中山路南洋騎樓夜市 ＆ 中華城百年古教堂', '傍晚點燈後的粉紅騎樓拱廊，與現代商場包圍的「中華第一聖堂」古今同框打卡！');
    }
    if (dayNum === 2 && scenes.photoNanputuo) {
      return renderSceneCard(scenes.photoNanputuo, 'Day 2｜南普陀古寺、嶼見閩南 ＆ 醉壹號海鮮大排檔', '上午拍古寺雙子塔＆吃四里沙茶麵，下午全室內看大秀，晚上吃爆紅「醉壹號海鮮大排檔」！');
    }
    if (dayNum === 3 && scenes.quanzhouStreet) {
      return renderSceneCard(scenes.quanzhouStreet, '泉州西街・開元寺東西塔水彩繪本', '千年古塔、天台紅磚屋脊、小西埕網紅牆、金魚巷與四果冰，傍晚輕鬆返廈門免趕船');
    }
    if (dayNum === 4 && scenes.huandaoCoast) {
      return renderSceneCard(scenes.huandaoCoast, 'Day 4｜環島路東→西黃金慢遊 ＆ 鷺江夜遊', '椰風寨巴士 → 黃厝玩月坡 → 溪頭下藍門避暑 → 曾厝垵 → 音樂廣場，晚間和平碼頭鷺江夜遊！');
    }
    if (dayNum === 5 && scenes.tulouValley) {
      return renderSceneCard(scenes.tulouValley, '南靖土樓山村・雲水謠古道與田螺坑四菜一湯', '百年大榕樹、古溪水車、客家風味餐與翠綠梯田環抱的客家土樓群');
    }
    if (dayNum === 6 && scenes.photoBotanical) {
      return renderSceneCard(scenes.photoBotanical, 'Day 6｜植物園巨型仙人掌、雨林霧森、演武日落＆沙坡尾夜逛', '多肉沙漠大片 ＋ 霧森丁達爾光 ＋ 高空索道 ＋ 演武海上日落 ＋ 步行 5 分直逛沙坡尾避風塢夜景！');
    }
    if (dayNum === 7 && scenes.photoJimeiTrain) {
      return renderSceneCard(scenes.photoJimeiTrain, 'Day 7｜集美學村龍舟池、石鼓路美食 ＆ 萬象城泡泡瑪特・鯨宴', '十里長堤海上列車 → 龍舟池倒影 → 石鼓路狂吃 → 下午萬象城 B2 泡泡瑪特＆Olé＆鯨宴！');
    }
    if (dayNum === 8 && scenes.d8KinmenFerry) {
      return renderSceneCard(scenes.d8KinmenFerry, 'Day 8｜金廈小三通海景快船 ＆ 金門廣東粥・貢糖收尾', '上午五通客運碼頭搭船返金門，空檔順吃金門廣東粥與採買貢糖伴手禮，平安飛回臺中！');
    }
    // Rich illustrated watercolor highlight strip for Days 1, 2, 6, 7, 8
    const uniqueArts = [];
    const seen = new Set();
    for (const st of sched.stops) {
      const a = st.arts && st.arts[0];
      if (a && !seen.has(a)) {
        seen.add(a);
        uniqueArts.push({ img: a, label: st.title.split('・')[0].slice(0, 8) });
      }
      if (uniqueArts.length >= 5) break;
    }
    if (!uniqueArts.length) return '';
    return `
      <div class="day-art-strip" aria-label="當日手繪水彩亮點">
        ${uniqueArts.map((it) => `
          <div class="day-art-strip-item">
            <img src="${esc(it.img)}" alt="${esc(it.label)}" width="72" height="72" loading="lazy" />
            <span>${esc(it.label)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderDayView(dayNum) {
    const d = DATA.days.find((x) => x.day === dayNum);
    if (!d) return '<p>找不到該天行程。</p>';
    const sched = d.schedule;
    const prevDay = dayNum > 1 ? dayNum - 1 : null;
    const nextDay = dayNum < 8 ? dayNum + 1 : null;

    return `
      ${renderBanner({
        kicker: `DAY 0${d.day} / ${d.date}`,
        title: sched.title || d.shortTitle,
        desc: sched.budget,
        wash: dayNum % 2 === 1 ? 'assets/img/img_62dd96ea1a.webp' : 'assets/img/img_1da52d2978.webp',
        stamp: d.map && d.map.stamp ? d.map.stamp : 'assets/img/img_1b087b6f58.webp'
      })}

      ${renderDaySceneHeader(dayNum, sched)}

      <div class="sub-nav-pills">
        ${prevDay ? `<button class="sub-pill" data-nav="day-${prevDay}">← Day ${prevDay}</button>` : ''}
        <a class="sub-pill" href="#day-stops">🕒 行程卡片 (${sched.stops.length} 站)</a>
        ${(DATA.dayCurated || {})[dayNum] ? `<a class="sub-pill" href="#day-curated">🍜 推薦必吃＆順逛</a>` : ''}
        ${dayNum === 2 ? `<a class="sub-pill" href="#zuiyihao-guide">🦀 醉壹號大排檔</a>` : ''}
        ${dayNum === 4 ? `<a class="sub-pill" href="#huandao-guide">🚲 環島路怎麼逛</a>` : ''}
        ${(DATA.photoSpots || []).some((p) => p.day === dayNum) ? `<a class="sub-pill" href="#day-photos">📸 必拍打卡 (${(DATA.photoSpots || []).filter((p) => p.day === dayNum).length} 點)</a>` : ''}
        ${d.map ? `<a class="sub-pill" href="#map-day${d.day}-main">🗺️ 當日互動地圖</a>` : ''}
        <button class="sub-pill" data-nav="didi">🚕 全部滴滴點</button>
        ${nextDay ? `<button class="sub-pill" data-nav="day-${nextDay}">Day ${nextDay} →</button>` : ''}
      </div>

      <div class="day-budget-strip" id="day-stops">
        <span>💰 ${esc(sched.budget)}</span>
        <span style="font-size:12.5px; color:var(--ink-soft);">支援高德地圖／Google 地圖雙導航，及一鍵複製滴滴地點</span>
      </div>

      <div class="stops-grid">
        ${sched.stops.map((st) => {
          const catClass = getStopCategoryClass(st);
          const catLabel = getStopCategoryLabel(catClass);
          const hasHeroPhoto = !!st.photo;
          const isSpecialNew = st.title.includes('醉壹號') || st.title.includes('沙坡尾') || st.title.includes('泡泡瑪特') || st.title.includes('鷺江夜遊');
          return `
          <article class="stop-card ${catClass} ${hasHeroPhoto ? 'has-hero-photo' : ''}">
            ${hasHeroPhoto ? `
              <div class="stop-photo-hero" data-zoom-img="${esc(st.photo)}" data-zoom-title="${esc(st.title)}" data-zoom-url="${esc(st.amapUrl || '')}" data-zoom-didi="${esc(st.didiQuery || '')}">
                <img src="${esc(st.photo)}" alt="${esc(st.title)}" loading="lazy" />
                <div class="stop-photo-overlay">
                  <span class="stop-num">${st.num}</span>
                  <span class="stop-time">${esc(st.time)}</span>
                </div>
                <span class="stop-photo-zoom-hint">📷 實景照・放大</span>
              </div>
            ` : `
              <div class="stop-card-top">
                <span class="stop-num">${st.num}</span>
                <span class="stop-time">${esc(st.time)}</span>
              </div>
              <div class="stop-art-wrap">
                ${(st.arts || []).map((a) => {
                  const isPhoto = a.includes('scene_') || a.includes('snack_') || a.includes('real_');
                  return `<img class="stop-art ${isPhoto ? 'is-photo' : ''}" src="${esc(a)}" alt="${esc(st.title)}" width="${isPhoto ? 190 : 86}" height="${isPhoto ? 104 : 86}" loading="lazy" ${isPhoto ? `data-zoom-img="${esc(a)}" data-zoom-title="${esc(st.title)}"` : ''} />`;
                }).join('')}
              </div>
            `}
            <div class="stop-card-body">
              <div class="stop-tags-row">
                <span class="stop-cat-pill ${catClass}">${catLabel}</span>
                ${(st.tags || []).map((tg) => `<span class="stop-tag-chip">${esc(tg)}</span>`).join('')}
              </div>
              <h3 class="stop-title">${esc(st.title)} ${st.title.includes('醉壹號') ? '<span class="new-badge">🦀 新加入大排檔</span>' : ''}${st.title.includes('沙坡尾') ? '<span class="new-badge">🌆 新加入夜逛</span>' : ''}${st.title.includes('鷺江夜遊') ? '<span class="new-badge">✨ 2/27 晚新排程</span>' : ''}${st.title.includes('泡泡瑪特') ? '<span class="new-badge">🎁 新加入行程</span>' : ''}</h3>
              <p class="stop-detail">${esc(st.detail)}</p>
              ${st.eat ? `<div class="stop-tip-box is-eat"><strong>🍜 建議必吃：</strong>${esc(st.eat)}</div>` : ''}
              ${st.explore ? `<div class="stop-tip-box is-explore"><strong>🛍️ 怎麼逛／亮點：</strong>${esc(st.explore)}</div>` : ''}
              ${st.cost ? `<div class="stop-cost">💵 ${esc(st.cost)}</div>` : ''}
              ${renderActionButtons({
                amapUrl: st.amapUrl,
                didiQuery: st.didiQuery,
                extraLinks: st.extraLinks,
                showDidiLabel: '複製滴滴'
              })}
            </div>
          </article>
        `;
        }).join('')}
      </div>

      ${sched.note ? `<div class="day-note-box">📝 <strong>當日提醒：</strong>${esc(sched.note)}</div>` : ''}

      ${renderDayCuratedSection(dayNum)}
      ${renderDayGuides(dayNum)}
      ${d.map ? renderInteractiveMap(d.map, `day${d.day}-main`) : ''}
      ${(d.extraMaps || []).map((m, idx) => renderInteractiveMap(m, `day${d.day}-extra-${idx}`)).join('')}
      ${renderDayPhotoSpots(dayNum)}
      ${(d.qrs || []).map((q) => renderQrSection(q)).join('')}

      <div style="display:flex; justify-content:space-between; gap:10px; margin-top:24px;">
        ${prevDay ? `<button class="pill-btn" data-nav="day-${prevDay}">← 上一天（Day ${prevDay}）</button>` : '<span></span>'}
        ${nextDay ? `<button class="pill-btn brick" data-nav="day-${nextDay}">下一天（Day ${nextDay}）→</button>` : `<button class="pill-btn brick" data-nav="budget">查看四人預算總表 →</button>`}
      </div>
    `;
  }

  // =========================================================================
  // VIEW 4: Didi Taxi & Amap Navigation Hub (Slides 38, 39, 40, 48 + All Days)
  // =========================================================================
  function renderDidiHub() {
    const spots = DATA.didiMaster.allSpots;
    const tags = ['all', ...Array.from(new Set(spots.map((s) => s.tag)))];
    const filtered = state.didiFilter === 'all' ? spots : spots.filter((s) => s.tag === state.didiFilter);

    return `
      ${renderBanner({
        kicker: 'DIDI, AMAP & GOOGLE MAPS',
        title: '滴滴叫車一鍵複製＆雙地圖導航總表',
        desc: '支援高德地圖與 Google 地圖自由切換或同時顯示，彙整 8 天飯店接送、上下車候選點與離線 QR Code。',
        wash: 'assets/img/img_1da52d2978.webp',
        stamp: 'assets/img/img_a8355398a7.webp'
      })}

      <div class="info-card" style="margin-bottom:20px; background:linear-gradient(135deg, #F3F8FB 0%, #FFFDF8 100%); border-color:rgba(37,91,130,0.28);">
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
          <h3 class="info-card-title" style="color:var(--harbor); margin:0;">🚕 滴滴叫車＆雙地圖操作說明</h3>
          <div class="map-pref-group" role="group" aria-label="切換顯示地圖">
            <button type="button" class="map-pref-btn ${state.mapPref === 'both' ? 'active' : ''}" data-map-pref="both">雙地圖顯示</button>
            <button type="button" class="map-pref-btn ${state.mapPref === 'amap' ? 'active' : ''}" data-map-pref="amap">僅顯示高德</button>
            <button type="button" class="map-pref-btn ${state.mapPref === 'google' ? 'active' : ''}" data-map-pref="google">僅顯示Google</button>
          </div>
        </div>
        <ol style="margin:0 0 12px; padding-left:20px; font-size:13.5px; color:var(--ink);">
          <li>每個景點皆提供<strong>「🗺️ 高德地圖」</strong>與<strong>「🌍 Google地圖」</strong>兩種導航連結，可依習慣點選（中國大陸實地步行建議以高德定位最準，Google 地圖方便行前瀏覽與台灣端習慣操作）。</li>
          <li>點<strong>「🚕 複製滴滴地點」</strong>即複製精準簡體 POI 與門牌，直接貼入 <strong>滴滴出行 App</strong> 或 <strong>微信滴滴小程序</strong>即可叫車。</li>
          <li><strong>四人＋行李提醒：</strong>2/24 五通→輕居、2/25 輕居→蔦島、3/3 蔦島→五通，請確認車型並與司機核對<strong>同側候車位置</strong>。</li>
        </ol>
        <div class="action-row">
          <a class="act-btn amap" href="https://uri.amap.com/nearby?src=minnan-travel&callnative=1" target="_blank" rel="noopener">🗺️ 啟動高德地圖</a>
          <a class="act-btn gmap" href="https://www.google.com/maps/search/?api=1&query=%E5%8E%A6%E9%97%A8%E4%B8%AD%E5%B1%B1%E8%B7%AF" target="_blank" rel="noopener">🌍 啟動 Google 地圖</a>
          <a class="act-btn didi" href="https://common.diditaxi.com.cn/general/webEntry" target="_blank" rel="noopener">🚕 開啟滴滴網頁入口</a>
          ${DATA.didiMaster.hotelRoutes.map((r) => {
            const gUrl = makeGoogleMapUrl('', r.url);
            const lbl = r.label.replace('・高德駕車路線', '');
            return `
              ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(r.url)}" target="_blank" rel="noopener">🚗 ${esc(lbl)}（高德）</a>` : ''}
              ${state.mapPref !== 'amap' && gUrl ? `<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 ${esc(lbl)}（Google）</a>` : ''}
            `;
          }).join('')}
        </div>
      </div>

      <div class="sub-nav-pills" id="didiFilterBar">
        ${tags.map((tg) => `
          <button type="button" class="ribbon-chip ${state.didiFilter === tg ? 'active' : ''}" data-didi-filter="${esc(tg)}">
            ${tg === 'all' ? `全部地點 (${spots.length})` : esc(tg)}
          </button>
        `).join('')}
      </div>

      <div class="card-grid-2" style="margin-bottom:26px;">
        ${filtered.map((sp) => `
          <div class="didi-spot-card">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <span style="font-size:11.5px; font-weight:700; color:var(--harbor); background:var(--harbor-bg); padding:2px 9px; border-radius:999px;">${esc(sp.tag)}</span>
            </div>
            <div style="font-family:var(--font-serif); font-size:16.5px; font-weight:700; color:var(--ink);">${esc(sp.title)}</div>
            ${sp.desc ? `<div style="font-size:13px; color:var(--ink-soft);">${esc(sp.desc)}</div>` : ''}
            <div class="didi-copy-box">
              <span>${esc(sp.didiQuery)}</span>
            </div>
            ${renderActionButtons({
              amapUrl: sp.amapUrl || makeAmapUrl(sp.didiQuery),
              didiQuery: sp.didiQuery,
              showDidiLabel: '複製滴滴地點'
            })}
          </div>
        `).join('')}
      </div>

      ${renderBanner({
        kicker: 'OFFLINE QR CODES (SLIDES 38–40)',
        title: '手機導航離線 QR Code 總表',
        desc: '點文字開高德，或點擊 QR Code 放大讓同行家人用另一部手機掃碼。藍框為滴滴上下車候選位置。',
        wash: 'assets/img/img_49c766b8aa.webp',
      })}

      ${DATA.didiMaster.qrSlides.map((q) => renderQrSection(q)).join('')}
    `;
  }

  // =========================================================================
  // VIEW 4B: Three Major Malls Guide, Interactive Map & POP MART Addresses
  // =========================================================================
  function renderMallsView() {
    const malls = DATA.malls || {};
    const scenes = DATA.scenes || {};
    const guides = malls.guides || [];
    const popBranches = malls.popmartBranches || [];

    return `
      ${renderBanner({
        kicker: 'MALL MAPS, FLOORS & POP MART',
        title: '三大商場逛街地圖＆必逛必吃攻略',
        desc: '老虎城、中華城（南區＋北區）與廈門萬象城樓層速查、相對步行地圖，以及泡泡瑪特 POP MART 精準地址！',
        wash: 'assets/img/img_62dd96ea1a.webp',
        stamp: 'assets/img/img_bd75f4e8bf.webp'
      })}

      <div class="day-note-box" style="margin-bottom:20px;">${esc(malls.clarification || '')}</div>

      ${malls.zhongshanMap ? renderInteractiveMap(malls.zhongshanMap, 'malls-zhongshan') : ''}

      <div class="minnan-divider">❖ 泡泡瑪特 POP MART・廈門雙門市地址 ❖</div>

      <div class="popmart-feature-card">
        <h3 class="info-card-title" style="margin-bottom:8px;">🎁 泡泡瑪特 POP MART 精準門市與導航（萬象城主行程＋中華城順路）</h3>
        ${scenes.popmart ? renderSceneCard(scenes.popmart, '泡泡瑪特 POP MART｜廈門萬象城 B2 層 B204 鋪（已加入 Day 7 16:40 行程）', 'LABUBU、MOLLY、DIMOO、SKULLPANDA 盲盒旗艦牆；逛完搭手扶梯上 B1 逛 Olé、走連廊上二期 4F 吃鯨宴！') : ''}
        <div class="card-grid-2" style="margin-bottom:0;">
          ${popBranches.map((br, idx) => `
            <div class="didi-spot-card">
              <span style="font-size:11.5px; font-weight:700; color:${idx === 0 ? 'var(--brick-dark)' : 'var(--pine)'}; background:${idx === 0 ? 'var(--brick-bg)' : 'var(--pine-bg)'}; padding:2px 9px; border-radius:999px; align-self:flex-start;">
                ${idx === 0 ? '⭐ Day 7 3/2 主行程（16:40–17:15）' : '✨ Day 1 2/24 順路可先逛'}
              </span>
              <div style="font-family:var(--font-serif); font-size:16.5px; font-weight:700; color:var(--ink);">${esc(br.name)}</div>
              <div style="font-size:13px; color:var(--ink);"><strong>📍 地址：</strong>${esc(br.address)}</div>
              <div style="font-size:12.5px; color:var(--ink-soft);">${esc(br.transport)}</div>
              <div class="didi-copy-box"><span>${esc(br.didiQuery)}</span></div>
              ${renderActionButtons({ amapUrl: br.amapUrl, didiQuery: br.didiQuery, showDidiLabel: '複製滴滴地址' })}
            </div>
          `).join('')}
        </div>
      </div>

      <div class="minnan-divider">❖ 老虎城・中華城・萬象城 樓層與必逛必吃 ❖</div>

      ${guides.map((g) => `
        <article class="mall-guide-card ${g.id === 'mixc' ? 'is-mixc' : g.id === 'zhonghuacheng' ? 'is-zhonghua' : ''}">
          <span class="mall-badge">${esc(g.badge)}</span>
          <h3 class="info-card-title" style="font-size:20px; margin:0 0 6px;">${esc(g.name)}</h3>
          <p style="font-size:13.8px; color:var(--ink-soft); margin:0 0 10px;">${esc(g.summary)}</p>
          <div class="mall-addr-box">
            <div><strong>📍 地址：</strong>${esc(g.address)}</div>
            <div><strong>🚇 交通：</strong>${esc(g.metro)}</div>
          </div>
          <div style="font-weight:700; font-size:14px; color:var(--ink); margin-bottom:6px;">🗺️ 樓層重點導覽</div>
          <div class="mall-floor-list">
            ${(g.floors || []).map((fl) => `
              <div class="mall-floor-item">
                <span class="mall-floor-tag">${esc(fl.floor)}</span>
                <div class="mall-floor-desc">${esc(fl.desc)}</div>
              </div>
            `).join('')}
          </div>
          <div style="font-weight:700; font-size:14px; color:var(--ink); margin:8px 0 6px;">🌟 必逛必吃與順遊推薦</div>
          <ul class="info-list" style="margin-bottom:12px;">
            ${(g.mustDo || []).map((m) => `<li>${esc(m)}</li>`).join('')}
          </ul>
          ${renderActionButtons({
            amapUrl: g.amapUrl,
            didiQuery: g.didiQuery,
            showDidiLabel: '複製商場滴滴地址'
          })}
        </article>
      `).join('')}

      <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:center; margin-top:16px;">
        <button type="button" class="pill-btn brick" data-nav="food">🎁 查看完整零食＆伴手禮圖鑑 →</button>
        <button type="button" class="pill-btn" data-nav="day-1">📅 回到 Day 1（老虎城＆中華城）</button>
        <button type="button" class="pill-btn" data-nav="day-7">📅 回到 Day 7（萬象城＆泡泡瑪特）</button>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 4C: Viral & Must-Shoot Photo Check-in Spots Hub (20 Spots, Day 1-7)
  // =========================================================================
  function renderPhotosView() {
    const spots = DATA.photoSpots || [];
    const total = spots.length;
    const done = spots.filter((s) => state.photoChecked[s.id]).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const filters = [
      { id: 'all', label: `全部必拍 (${total})` },
      { id: 'todo', label: `尚未打卡 (${total - done})` },
      { id: '1', label: 'D1 中山路' },
      { id: '2', label: 'D2 南普陀＆醉壹號' },
      { id: '3', label: 'D3 泉州' },
      { id: '4', label: 'D4 環島路' },
      { id: '5', label: 'D5 土樓' },
      { id: '6', label: 'D6 植物園＆沙坡尾' },
      { id: '7', label: 'D7 集美萬象城' },
    ];

    const filtered = spots.filter((s) => {
      if (state.photoFilter === 'all') return true;
      if (state.photoFilter === 'todo') return !state.photoChecked[s.id];
      return String(s.day) === state.photoFilter;
    });

    return `
      ${renderBanner({
        kicker: 'MUST-SHOOT VIRAL PHOTO SPOTS',
        title: `網紅必拍打卡機位總覽（${total} 個實景＋插圖機位）`,
        desc: `彙整 Day 1 至 Day 7 共 ${total} 個小紅書／IG 必拍爆紅機位、美食大排檔與沙坡尾夜景、最佳光線與噴霧時間，每站可勾選打卡並一鍵導航！`,
        wash: 'assets/img/img_1da52d2978.webp',
        stamp: 'assets/img/img_a8355398a7.webp'
      })}

      <div class="photo-progress-bar">
        <div style="font-weight:700; color:var(--ink); font-size:14px;">📸 旅途打卡進度：已收集 <span style="color:var(--brick);">${done}</span> / ${total} 個必拍點（${pct}%）</div>
        <div class="photo-progress-track" aria-hidden="true">
          <div class="photo-progress-fill" style="width:${pct}%;"></div>
        </div>
        ${renderPhotoModeSwitch()}
      </div>

      <div class="sub-nav-pills">
        ${filters.map((f) => `
          <button type="button" class="ribbon-chip ${state.photoFilter === f.id ? 'active' : ''}" data-photo-filter="${f.id}">
            ${esc(f.label)}
          </button>
        `).join('')}
      </div>

      ${filtered.length ? `
        <div class="photo-spot-grid">
          ${filtered.map((sp) => renderPhotoSpotCard(sp, true)).join('')}
        </div>
      ` : `
        <div class="info-card" style="text-align:center; padding:32px;">
          🎉 太強了！此分類的所有必拍打卡點都已收集完成！
        </div>
      `}
    `;
  }

  function renderSouvenirCatalogSection() {
    const items = DATA.souvenirs || [];
    const filters = [
      { id: 'all', label: `全部清單 (${items.length})` },
      { id: 'tw_ok', label: '✅ 可帶回臺灣' },
      { id: 'classic', label: '🎁 經典閩南伴手禮' },
      { id: 'supermarket', label: '🛒 盒馬＆糖巢＆Olé' },
      { id: 'local_only', label: '⚠️ 限廈門當地吃完' },
    ];
    const filtered = items.filter((it) => {
      if (state.souvenirFilter === 'all') return true;
      if (state.souvenirFilter === 'tw_ok') return it.canBringTW;
      return it.category === state.souvenirFilter;
    });

    return `
      <div class="info-card" id="souvenirs-catalog">
        <h3 class="info-card-title" style="margin-bottom:6px;">🎁 廈門必買零食＆伴手禮圖鑑清單（附商品照與入境檢疫標示）</h3>
        <p class="info-card-sub" style="margin-bottom:12px;">涵蓋中山路阿吉仔、蘇小糖、南普陀素餅、盒馬鮮生、糖巢零食與萬象城 Olé 實拍推薦！點擊圖片可放大檢視，底下提供雙地圖與滴滴複製。</p>

        <div class="sub-nav-pills" style="margin-bottom:8px;">
          ${filters.map((f) => `
            <button type="button" class="ribbon-chip ${state.souvenirFilter === f.id ? 'active' : ''}" data-souvenir-filter="${f.id}">
              ${esc(f.label)}
            </button>
          `).join('')}
        </div>

        <div class="snack-catalog-grid">
          ${filtered.map((it) => {
            const isContain = it.img.includes('img_600429d0f1') || it.img.includes('img_d59f6a30bf') || it.img.includes('img_0482e054f4') || it.img.includes('img_9999dd6e24');
            return `
              <article class="snack-photo-card ${it.canBringTW ? '' : 'is-local-only'}">
                <div class="snack-photo-wrap ${isContain ? 'is-contain' : ''}" data-zoom-img="${esc(it.img)}" data-zoom-title="${esc(it.name)}" data-zoom-url="${esc(it.amapUrl)}" data-zoom-didi="${esc(it.didiQuery)}">
                  <img src="${esc(it.img)}" alt="${esc(it.name)}" loading="lazy" />
                  <span class="customs-badge ${it.canBringTW ? 'badge-tw-ok' : 'badge-local-only'}">${esc(it.customsLabel)}</span>
                </div>
                <div class="snack-card-body">
                  <h4 class="snack-card-title">${esc(it.name)}</h4>
                  <p class="snack-card-sub">${esc(it.subtitle)}</p>
                  <div class="snack-meta-row">
                    <span class="product-price">${esc(it.price)}</span>
                    <span class="snack-store-pill">📍 ${esc(it.where)}</span>
                  </div>
                  <p class="snack-card-tip">${esc(it.tip)}</p>
                  ${renderActionButtons({
                    amapUrl: it.amapUrl,
                    didiQuery: it.didiQuery,
                    showDidiLabel: '複製店址'
                  })}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 5: Food, Group-Buy, Drinks & Souvenirs (Slides 24, 28, 29, 30, 31, 42, 43)
  // =========================================================================
  function renderFoodView() {
    const scenes = DATA.scenes || {};
    return `
      ${renderBanner({
        kicker: 'FOOD, DAPAIDANG & SOUVENIRS',
        title: '三大必吃正餐・醉壹號大排檔・零食伴手禮圖鑑',
        desc: '整合朱富貴火鍋、醉壹號海鮮大排檔與鯨宴自助攻略、美團領券、五站廈門茶飲，以及附商品照與入境檢疫標示的 10 大必買零食伴手禮！',
        wash: 'assets/img/img_62dd96ea1a.webp',
        stamp: 'assets/img/img_665c70ff43.webp'
      })}

      <div class="sub-nav-pills">
        <a class="sub-pill" href="#zuiyihao-guide">🦀 醉壹號海鮮大排檔</a>
        <a class="sub-pill" href="#souvenirs-catalog">🎁 直跳零食＆伴手禮商品圖鑑 (10款)</a>
        <button type="button" class="sub-pill" data-nav="malls">🏬 三大商場逛街攻略＆地圖</button>
      </div>

      ${renderZuiyihaoCard(true)}

      ${scenes.minnanFeast ? renderSceneCard(scenes.minnanFeast, '閩南美食與茶飲繪本盛宴', '沙茶麵、海鮮火鍋、熱花生湯、燒仙草、綠豆餡餅與福建果茶，花磚邊框手繪水彩') : ''}

      <div class="card-grid-2">
        <div class="info-card">
          <div class="info-card-header">
            <img class="info-card-icon" src="assets/img/img_fcea7f4a85.webp" alt="朱富貴火鍋" />
            <div>
              <h3 class="info-card-title">🍲 2/24 17:45｜朱富貴火鍋・老虎城店</h3>
              <p class="info-card-sub">思明南路 118 號｜四人預留 ¥300–460</p>
            </div>
          </div>
          <ul class="info-list">
            <li><strong>取號方式：</strong>當天先用微信搜「朱富貴火鍋」定位廈門老虎城店；有線上排隊就選四人桌，沒開放則直接到店取號。</li>
            <li><strong>6 歲兒童收費：</strong>以盤計價為主，共鍋、鍋底及調料是否另收先問店員。</li>
            <li><strong>團購比較：</strong>先問會員折扣及代金券限制，比較整桌會員價與「券價＋補差額」挑較低者。</li>
            <li><strong>預算估計：</strong>四人預留 <strong>¥300–460</strong>（成人 ¥90–130×3＋兒童 ¥30–70）。</li>
          </ul>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('朱富贵火锅 老虎城欢乐购物中心店 思明南路118号', '厦门'),
            didiQuery: '朱富贵火锅 老虎城欢乐购物中心店 思明南路118号',
            extraLinks: [{ label: '美團查券', url: 'https://meishi.meituan.com/i/', kind: 'ticket' }]
          })}
        </div>

        <div class="info-card">
          <h3 class="info-card-title" style="margin-bottom:6px;">🦞 3/2 18:00｜鯨宴海鮮自助・萬象城二期 4 樓</h3>
          <ul class="info-list">
            <li><strong>訂位方式：</strong>先打公開電話 <strong>0592-5812118</strong> 問能否留四人桌、何時開始取號、團購是否須預約。</li>
            <li><strong>6 歲兒童收費：</strong>量好孩子實際身高公分數，直接致電問晚市免收、兒童半價或成人價。</li>
            <li><strong>團購比較：</strong>公開參考約 ¥248–258／人；比三張單人券 vs 雙人＋單人券，四人券須低於各買總和才省。</li>
            <li><strong>預算估計：</strong>成人 3 位 <strong>¥600–900</strong>；加朱富貴兩餐合計 ¥900–1,660（建議備 ¥1,700）。</li>
          </ul>
          ${renderActionButtons({
            amapUrl: makeAmapUrl('鲸宴海鲜自助 厦门万象城二期 湖滨南路399号', '厦门'),
            didiQuery: '鲸宴海鲜自助 厦门万象城二期 湖滨南路399号',
            extraLinks: [
              { label: '撥號 +86 592 5812118', url: 'tel:+865925812118', kind: 'phone' },
              { label: '美團查券', url: 'https://meishi.meituan.com/i/', kind: 'ticket' }
            ]
          })}
        </div>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:8px;">🎟️ 美團領券三步驟＆廈門必吃榜備選（Slides 30–31）</h3>
        <div class="card-grid-3" style="margin-bottom:12px;">
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border);">
            <strong>01 切換廈門，搜完整分店</strong><br><span style="font-size:13px; color:var(--ink-soft);">美團選到店美食／團購，進店頁看「團購」「代金券」或「領券」。</span>
          </div>
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border);">
            <strong>02 確認座位與用券規則</strong><br><span style="font-size:13px; color:var(--ink-soft);">選對分店、晚市與日期；核對兒童價、是否須預約、能否疊券與退款。</span>
          </div>
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border);">
            <strong>03 比結帳實付再下單</strong><br><span style="font-size:13px; color:var(--ink-soft);">順路必吃榜備選：烏糖沙茶麵（民族路店）、臨家閩南菜（環島路店，茶油薑母鴨）。</span>
          </div>
        </div>
        <div class="action-row">
          <a class="act-btn ticket" href="https://meishi.meituan.com/i/" target="_blank" rel="noopener">🎟️ 美團｜到店美食入口</a>
          <a class="act-btn ticket" href="https://m.dianping.com/mylist/xiamen" target="_blank" rel="noopener">⭐ 大眾點評｜廈門必吃榜</a>
          ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(makeAmapUrl('乌糖沙茶面 民族路店', '厦门'))}" target="_blank" rel="noopener">🗺️ 烏糖沙茶麵（高德）</a>` : ''}
          ${state.mapPref !== 'amap' ? `<a class="act-btn gmap" href="${esc(makeGoogleMapUrl('厦门 乌糖沙茶面 民族路店'))}" target="_blank" rel="noopener">🌍 烏糖沙茶麵（Google）</a>` : ''}
          ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(makeAmapUrl('临家闽南菜 环岛路店', '厦门'))}" target="_blank" rel="noopener">🗺️ 臨家閩南菜（高德）</a>` : ''}
          ${state.mapPref !== 'amap' ? `<a class="act-btn gmap" href="${esc(makeGoogleMapUrl('厦门 临家闽南菜 环岛路店'))}" target="_blank" rel="noopener">🌍 臨家閩南菜（Google）</a>` : ''}
        </div>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:6px;">🧋 跟著行程喝廈門・五站甜湯與茶飲（Slide 43）</h3>
        <p class="info-card-sub" style="margin-bottom:12px;">每次選一站！2/26 泉州保留四果冰；2/28 土樓團車日、3/3 返程不加飲料店。</p>
        <div class="card-grid-2" style="margin-bottom:0;">
          ${DATA.drinks.stops.map((st) => `
            <div style="background:var(--bg-paper); border:1px solid var(--border); border-radius:12px; padding:13px; display:flex; flex-direction:column; gap:6px;">
              <span style="font-size:12px; font-weight:700; color:var(--brick);">${esc(st.when)}</span>
              <div style="font-family:var(--font-serif); font-size:16.5px; font-weight:700;">${esc(st.name)}</div>
              <div style="font-size:13px; color:var(--ink-soft);">${esc(st.tip)}</div>
              <div style="font-size:12px; color:var(--ink-muted);">美團搜尋詞：<code>${esc(st.searchKw)}</code></div>
              ${renderActionButtons({
                amapUrl: st.amapUrl,
                didiQuery: st.searchKw || st.didiQuery,
                showDidiLabel: '複製店名／滴滴',
                extraLinks: st.meituanUrl ? [{ label: '美團查券', url: st.meituanUrl, kind: 'ticket' }] : []
              })}
            </div>
          `).join('')}
        </div>
      </div>

      <div class="minnan-divider">❖ 零食與伴手禮完整圖鑑 ❖</div>

      ${renderSouvenirCatalogSection()}
    `;
  }

  // =========================================================================
  // VIEW 6: Budget Breakdown (Slides 29, 35, 36)
  // =========================================================================
  function renderBudgetView() {
    return `
      ${renderBanner({
        kicker: 'BUDGET SUMMARY (SLIDES 29, 35, 36)',
        title: '四人八天七夜・臺幣與人民幣預算總表',
        desc: '2 位一般成人・1 位 65 歲長輩・1 位 6 歲兒童｜輕居 1 晚＋蔦島 6 晚（四人兩房分攤）。',
        wash: 'assets/img/img_004705b7f0.webp',
        stamp: 'assets/img/img_7677d3a5af.webp'
      })}

      <div class="budget-kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">🇹🇼 臺幣四人合計（機票＋去程船＋金門車）</div>
          <div class="kpi-val">NT$ 17,858</div>
          <div class="kpi-sub">平均約 NT$ 4,465／人</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🇨🇳 人民幣四人合計（兩房 7 晚＋吃住行玩）</div>
          <div class="kpi-val">¥ 12,622–19,742</div>
          <div class="kpi-sub">全團建議備妥約 ¥ 20,000</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🦀 三大正餐（朱富貴＋醉壹號＋鯨宴）</div>
          <div class="kpi-val">¥ 1,280–2,180</div>
          <div class="kpi-sub">含新加入醉壹號大排檔 ¥380–520／四人</div>
        </div>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:10px;">✈️ 臺幣暫估預算・機票與金門接駁（Slide 35）</h3>
        <div class="table-wrap">
          <table class="storybook-table">
            <thead>
              <tr><th>票種</th><th class="num-cell">來回機票</th><th class="num-cell">去程船票</th><th class="num-cell">金門車分攤</th><th class="num-cell">臺幣小計</th></tr>
            </thead>
            <tbody>
              <tr><td>一般成人 × 2（每人）</td><td class="num-cell">4,314</td><td class="num-cell">810</td><td class="num-cell">150</td><td class="num-cell"><strong>5,274</strong></td></tr>
              <tr><td>65 歲成人 × 1</td><td class="num-cell">2,158</td><td class="num-cell">485</td><td class="num-cell">150</td><td class="num-cell"><strong>2,793</strong></td></tr>
              <tr><td>6 歲兒童 × 1</td><td class="num-cell">3,882</td><td class="num-cell">485</td><td class="num-cell">150</td><td class="num-cell"><strong>4,517</strong></td></tr>
              <tr class="total-row"><td>四人合計</td><td class="num-cell">14,668</td><td class="num-cell">2,590</td><td class="num-cell">600</td><td class="num-cell">NT$ 17,858</td></tr>
            </tbody>
          </table>
        </div>
        <p style="font-size:12.5px; color:var(--ink-muted); margin:0;">金門車資按單趟 NT$300、來回 NT$600 估算；四人與行李若須兩車，多留 NT$600。</p>
      </div>

      <div class="info-card" style="margin-bottom:22px;">
        <h3 class="info-card-title" style="margin-bottom:10px;">💴 人民幣預算明細・四人兩房分攤（Slide 36）</h3>
        <div class="card-grid-3" style="margin-bottom:14px;">
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border); text-align:center;">
            <div style="font-size:12.5px; color:var(--ink-soft);">一般成人（每人）</div>
            <div style="font-family:var(--font-serif); font-size:20px; font-weight:700; color:var(--brick-dark);">¥ 3,171–4,951</div>
          </div>
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border); text-align:center;">
            <div style="font-size:12.5px; color:var(--ink-soft);">65 歲長輩</div>
            <div style="font-family:var(--font-serif); font-size:20px; font-weight:700; color:var(--brick-dark);">¥ 3,174–4,954</div>
          </div>
          <div style="background:var(--bg-paper); padding:12px; border-radius:10px; border:1px solid var(--border); text-align:center;">
            <div style="font-size:12.5px; color:var(--ink-soft);">6 歲兒童</div>
            <div style="font-family:var(--font-serif); font-size:20px; font-weight:700; color:var(--brick-dark);">¥ 3,106–4,886</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="storybook-table">
            <thead><tr><th>預算項目（每人分攤）</th><th class="num-cell">預留金額（人民幣）</th></tr></thead>
            <tbody>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_1b087b6f58.webp" alt="" />滴滴、園內車</span></td><td class="num-cell">¥ 391–641</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_4391aba029.webp" alt="" />輕居 1 晚＋蔦島 6 晚（兩人一間）</span></td><td class="num-cell">¥ 1,050–1,575</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_665c70ff43.webp" alt="" />八天一般餐費</span></td><td class="num-cell">¥ 640–960</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_8d8bf3f82b.webp" alt="" />門票、鐘鼓索道、原土樓團</span></td><td class="num-cell">¥ 430–715</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_e9d26a30b5.webp" alt="" />雙景區土樓團差額</span></td><td class="num-cell">¥ 100–200</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_15d22a310f.webp" alt="" />嶼見閩南門票</span></td><td class="num-cell">三人 ¥ 0，長輩 ¥ 68</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_9d3fc295bc.webp" alt="" />五通 → 水頭返程船票</span></td><td class="num-cell">全票 ¥ 160／半票 ¥ 95</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_b891d16412.webp" alt="" />伴手禮</span></td><td class="num-cell">¥ 100–250</td></tr>
              <tr><td><span class="budget-item-cell"><img class="budget-item-ico" src="assets/img/img_fcea7f4a85.webp" alt="" />海鮮大餐（朱富貴／鯨宴）與接駁加預留</span></td><td class="num-cell">¥ 300–450</td></tr>
              <tr class="total-row"><td>四人合計（建議備約 ¥ 20,000）</td><td class="num-cell">¥ 12,622–19,742</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="info-card">
        <h3 class="info-card-title" style="margin-bottom:10px;">🦞 朱富貴＋鯨宴兩餐兒童計價試算（Slide 29）</h3>
        <div class="card-grid-3" style="margin-bottom:0;">
          <div class="kpi-card"><div class="kpi-label">情境 A｜兒童免收</div><div class="kpi-val">¥ 900–1,360</div><div class="kpi-sub">朱富貴 ¥300–460 + 鯨宴成人 ¥600–900</div></div>
          <div class="kpi-card"><div class="kpi-label">情境 B｜兒童半價</div><div class="kpi-val">¥ 1,000–1,510</div><div class="kpi-sub">依 6 歲身高現場認定</div></div>
          <div class="kpi-card"><div class="kpi-label">情境 C｜兒童全價</div><div class="kpi-val">¥ 1,100–1,660</div><div class="kpi-sub">全團兩餐建議備 ¥1,700</div></div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 7: Faithful 48-Slide Reference Archive
  // =========================================================================
  function renderSlidesArchive() {
    const groups = [
      { id: 'all', label: '全部 48 頁' },
      { id: '1-5', label: 'P01–05 封面總覽' },
      { id: '6-13', label: 'P06–13 Day 1–3' },
      { id: '14-27', label: 'P14–27 Day 4–8' },
      { id: '28-37', label: 'P28–37 美食預算' },
      { id: '38-48', label: 'P38–48 QR與換宿' },
    ];

    const list = DATA.allSlides.filter((s) => {
      if (state.slideFilter === 'all') return true;
      const [a, b] = state.slideFilter.split('-').map(Number);
      return s.slide >= a && s.slide <= b;
    });

    return `
      ${renderBanner({
        kicker: 'FULL 48-SLIDE ARCHIVE',
        title: '原始 48 頁簡報逐頁完整對照',
        desc: '保留原本每一頁的完整文字、連結與插圖，確保 100% 無遺漏。',
        wash: 'assets/img/img_49c766b8aa.webp',
      })}

      <div class="sub-nav-pills">
        ${groups.map((g) => `
          <button type="button" class="ribbon-chip ${state.slideFilter === g.id ? 'active' : ''}" data-slide-filter="${g.id}">${g.label}</button>
        `).join('')}
      </div>

      <div class="slide-card-list">
        ${list.map((s) => {
          const textBlocks = s.blocks.filter((b) => b.text).map((b) => {
            if (b.url) {
              return `<div style="margin-bottom:4px;"><a href="${esc(b.url)}" target="_blank" rel="noopener" style="text-decoration:underline;">${esc(b.text)}</a></div>`;
            }
            return `<div style="margin-bottom:4px; ${b.bold ? 'font-weight:700;' : ''}">${esc(b.text)}</div>`;
          }).join('');
          const amapLinks = s.links.filter((l) => l.isAmap).slice(0, 6);
          return `
            <article class="raw-slide-card">
              <div class="raw-slide-head">
                <span class="slide-num-pill">Slide ${String(s.slide).padStart(2, '0')}</span>
                <span style="font-size:12px; color:var(--ink-muted);">${s.links.length} 個超連結</span>
              </div>
              <h3 style="font-family:var(--font-serif); font-size:17px; margin:0; color:var(--ink);">${esc(s.title || s.kicker || `第 ${s.slide} 頁`)}</h3>
              ${s.subtitle ? `<div style="font-size:13px; color:var(--brick-soft);">${esc(s.subtitle)}</div>` : ''}
              <div style="font-size:13px; color:var(--ink-soft); max-height:220px; overflow-y:auto; padding-right:4px;">${textBlocks}</div>
              ${amapLinks.length ? `
                <div class="action-row">
                  ${amapLinks.slice(0, 2).map((lk) => {
                    const gUrl = makeGoogleMapUrl(lk.didiQuery || lk.label, lk.url);
                    return `
                      ${state.mapPref !== 'google' ? `<a class="act-btn amap" href="${esc(lk.url)}" target="_blank" rel="noopener">🗺️ ${esc((lk.label || '高德').slice(0, 12))}</a>` : ''}
                      ${state.mapPref !== 'amap' && gUrl ? `<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 ${esc((lk.label || 'Google').slice(0, 12))}</a>` : ''}
                    `;
                  }).join('')}
                  ${amapLinks[0] && amapLinks[0].didiQuery ? `<button type="button" class="act-btn didi" data-copy="${esc(amapLinks[0].didiQuery)}">🚕 複製定位</button>` : ''}
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  // =========================================================================
  // Global Search View
  // =========================================================================
  function renderSearchResults(q) {
    const kw = q.trim().toLowerCase();
    const stopHits = [];
    for (const d of DATA.days) {
      for (const st of d.schedule.stops) {
        const hay = `${d.date} ${d.shortTitle} ${st.title} ${st.detail} ${st.eat || ''} ${st.explore || ''} ${(st.tags || []).join(' ')} ${st.cost} ${st.didiQuery}`.toLowerCase();
        if (hay.includes(kw)) {
          stopHits.push({ day: d.day, date: d.date, stop: st });
        }
      }
    }

    const slideHits = DATA.allSlides.filter((s) => {
      const hay = `${s.title} ${s.subtitle} ${s.blocks.map((b) => b.text).join(' ')}`.toLowerCase();
      return hay.includes(kw);
    });

    const souvenirHits = (DATA.souvenirs || []).filter((it) => {
      const hay = `${it.name} ${it.subtitle} ${it.where} ${it.tip} ${it.customsLabel}`.toLowerCase();
      return hay.includes(kw);
    });

    const mallHits = ((DATA.malls && DATA.malls.guides) || []).filter((g) => {
      const hay = `${g.name} ${g.address} ${g.summary} ${(g.floors || []).map((f) => f.floor + ' ' + f.desc).join(' ')} ${(g.mustDo || []).join(' ')}`.toLowerCase();
      return hay.includes(kw);
    });

    const photoHits = (DATA.photoSpots || []).filter((p) => {
      const hay = `${p.title} ${p.area} ${p.location} ${p.bestTime} ${p.angleTip} ${p.badge}`.toLowerCase();
      return hay.includes(kw);
    });

    return `
      <div class="search-banner">
        <div>
          <strong>🔍 搜尋「${esc(q)}」</strong>
          <span style="font-size:13px; color:var(--ink-soft); margin-left:8px;">找到 ${stopHits.length} 個行程、${photoHits.length} 個打卡點、${mallHits.length} 個商場、${souvenirHits.length} 款伴手禮、${slideHits.length} 頁簡報</span>
        </div>
        <button type="button" class="pill-btn" id="clearSearchInline">返回檢視</button>
      </div>

      ${photoHits.length ? `
        <h3 style="font-family:var(--font-serif); margin:0 0 12px;">📸 符合的網紅必拍打卡點</h3>
        <div class="photo-spot-grid">
          ${photoHits.map((p) => renderPhotoSpotCard(p, true)).join('')}
        </div>
      ` : ''}

      ${mallHits.length ? `
        <h3 style="font-family:var(--font-serif); margin:0 0 12px;">🏬 符合的商場攻略</h3>
        <div class="card-grid-2">
          ${mallHits.map((g) => `
            <div class="stop-card">
              <div class="stop-card-top">
                <button type="button" class="pill-btn brick" style="padding:3px 10px; font-size:11.5px;" data-nav="malls">查看商場攻略</button>
                <span class="stop-time">${esc(g.badge)}</span>
              </div>
              <h4 class="stop-title">${esc(g.name)}</h4>
              <p class="stop-detail">${esc(g.address)}<br>${esc(g.summary)}</p>
              ${renderActionButtons({ amapUrl: g.amapUrl, didiQuery: g.didiQuery })}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${souvenirHits.length ? `
        <h3 style="font-family:var(--font-serif); margin:14px 0 12px;">🎁 符合的零食＆伴手禮</h3>
        <div class="card-grid-2">
          ${souvenirHits.map((it) => `
            <div class="stop-card">
              <div class="stop-card-top">
                <button type="button" class="pill-btn" style="padding:3px 10px; font-size:11.5px;" data-nav="food">查看伴手禮圖鑑</button>
                <span class="stop-time">${esc(it.price)}</span>
              </div>
              <h4 class="stop-title">${esc(it.name)}</h4>
              <p class="stop-detail">${esc(it.customsLabel)}｜${esc(it.where)}<br>${esc(it.tip)}</p>
              ${renderActionButtons({ amapUrl: it.amapUrl, didiQuery: it.didiQuery })}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${stopHits.length ? `
        <h3 style="font-family:var(--font-serif); margin:0 0 12px;">📅 符合的每日行程站點</h3>
        <div class="card-grid-2">
          ${stopHits.map(({ day, date, stop }) => `
            <div class="stop-card">
              <div class="stop-card-top">
                <button type="button" class="pill-btn brick" style="padding:3px 10px; font-size:11.5px;" data-nav="day-${day}">Day ${day}｜${esc(date)}</button>
                <span class="stop-time">${esc(stop.time)}</span>
              </div>
              <h4 class="stop-title">${esc(stop.title)}</h4>
              <p class="stop-detail">${esc(stop.detail)}</p>
              ${stop.cost ? `<div class="stop-cost">💵 ${esc(stop.cost)}</div>` : ''}
              ${renderActionButtons({ amapUrl: stop.amapUrl, didiQuery: stop.didiQuery, extraLinks: stop.extraLinks })}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${slideHits.length ? `
        <h3 style="font-family:var(--font-serif); margin:16px 0 12px;">📖 符合的簡報頁面</h3>
        <div class="slide-card-list">
          ${slideHits.slice(0, 16).map((s) => `
            <div class="raw-slide-card">
              <div class="raw-slide-head">
                <span class="slide-num-pill">Slide ${String(s.slide).padStart(2, '0')}</span>
              </div>
              <div style="font-family:var(--font-serif); font-weight:700;">${esc(s.title || s.kicker)}</div>
              <div style="font-size:13px; color:var(--ink-soft);">${esc(s.blocks.map((b) => b.text).join(' · ').slice(0, 180))}…</div>
              ${s.links.length ? `
                <div class="action-row">
                  ${s.links.slice(0, 2).map((lk) => `<a class="act-btn ${lk.isAmap ? 'amap' : 'ticket'}" href="${esc(lk.url)}" target="_blank" rel="noopener">${lk.isAmap ? '🗺️' : '🔗'} ${esc((lk.label || '開啟').slice(0, 14))}</a>`).join('')}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${!stopHits.length && !photoHits.length && !mallHits.length && !souvenirHits.length && !slideHits.length ? `<div class="info-card" style="text-align:center; padding:36px;">找不到與「${esc(q)}」相關的內容，試試搜尋「仙人掌」「天台」「藍色窄門」「海上列車」「泡泡瑪特」「老虎城」「阿吉仔」。</div>` : ''}
    `;
  }

  // =========================================================================
  // Core Render & Navigation
  // =========================================================================
  function getTitleForView(view) {
    if (view === 'overview') return '閩南八日旅行繪本';
    if (view === 'prep') return '行前清單・機票・換宿';
    if (view === 'didi') return '滴滴叫車＆雙地圖導航總表';
    if (view === 'malls') return '三大商場攻略・地圖・泡泡瑪特';
    if (view === 'photos') return `網紅必拍打卡攻略（${(DATA.photoSpots || []).length}個機位）`;
    if (view === 'food') return '美食・零食・伴手禮圖鑑';
    if (view === 'budget') return '四人預算總表';
    if (view === 'slides') return '原始 48 頁逐頁對照';
    if (view.startsWith('day-')) {
      const n = Number(view.split('-')[1]);
      const d = DATA.days.find((x) => x.day === n);
      return d ? `Day ${d.day}（${d.date}）${d.shortTitle}` : '每日行程';
    }
    return '閩南八日旅行繪本';
  }

  function render() {
    if (state.searchQuery.trim()) {
      els.mainContent.innerHTML = renderSearchResults(state.searchQuery);
      els.topbarTitle.textContent = `搜尋：${state.searchQuery}`;
    } else {
      let html = '';
      if (state.view === 'overview') html = renderOverview();
      else if (state.view === 'prep') html = renderPrep();
      else if (state.view === 'didi') html = renderDidiHub();
      else if (state.view === 'malls') html = renderMallsView();
      else if (state.view === 'photos') html = renderPhotosView();
      else if (state.view === 'food') html = renderFoodView();
      else if (state.view === 'budget') html = renderBudgetView();
      else if (state.view === 'slides') html = renderSlidesArchive();
      else if (state.view.startsWith('day-')) html = renderDayView(Number(state.view.split('-')[1]));
      els.mainContent.innerHTML = html;
      els.topbarTitle.textContent = getTitleForView(state.view);
    }

    // Sync active states
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', !state.searchQuery && btn.dataset.view === state.view);
    });
    document.querySelectorAll('.ribbon-chip[data-view]').forEach((btn) => {
      const active = !state.searchQuery && btn.dataset.view === state.view;
      btn.classList.toggle('active', active);
      if (active) btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    document.querySelectorAll('.bottom-tab').forEach((btn) => {
      const b = btn.dataset.bottom;
      const isActive =
        (b === 'overview' && state.view === 'overview') ||
        (b === 'day-1' && (state.view.startsWith('day-') || state.view === 'photos')) ||
        (b === 'didi' && state.view === 'didi') ||
        (b === 'food' && (state.view === 'food' || state.view === 'malls' || state.view === 'budget')) ||
        (b === 'prep' && (state.view === 'prep' || state.view === 'slides'));
      btn.classList.toggle('active', isActive);
    });
    document.querySelectorAll('.map-pref-btn[data-map-pref]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mapPref === state.mapPref);
    });
  }

  function navigate(view) {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.searchClear.classList.remove('visible');
    state.view = view;
    if (history.replaceState) {
      history.replaceState(null, '', '#' + view);
    }
    closeDrawer();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openDrawer() {
    els.sidebar.classList.add('open');
    els.drawerBackdrop.classList.add('open');
  }

  function closeDrawer() {
    els.sidebar.classList.remove('open');
    els.drawerBackdrop.classList.remove('open');
  }

  function openZoomModal({ img, title, url, didi }) {
    els.modalTitle.textContent = title || '放大檢視';
    els.modalImg.src = img;
    els.modalImg.alt = title || '';
    els.modalCaption.textContent = didi ? `滴滴／地圖定位詞：${didi}` : '';
    const acts = [];
    if (url && state.mapPref !== 'google') acts.push(`<a class="act-btn amap" href="${esc(url)}" target="_blank" rel="noopener">🗺️ 高德地圖</a>`);
    const gUrl = makeGoogleMapUrl(didi, url);
    if (gUrl && state.mapPref !== 'amap') acts.push(`<a class="act-btn gmap" href="${esc(gUrl)}" target="_blank" rel="noopener">🌍 Google地圖</a>`);
    if (didi) acts.push(`<button type="button" class="act-btn didi" data-copy="${esc(didi)}">🚕 複製滴滴地點</button>`);
    els.modalActions.innerHTML = acts.join('');
    els.modal.classList.add('open');
  }

  function closeZoomModal() {
    els.modal.classList.remove('open');
  }

  function updateDeviceBadge() {
    const w = window.innerWidth;
    let label = '💻 電腦寬螢幕版';
    if (w < 768) label = '📱 手機閱讀版';
    else if (w < 1200) label = '📲 iPad 平板版';
    els.deviceBadge.textContent = label;
    els.topbarDeviceBadge.textContent = label;
  }

  // Event Delegation
  document.addEventListener('click', (e) => {
    const navEl = e.target.closest('[data-view], [data-nav]');
    if (navEl) {
      const targetView = navEl.dataset.view || navEl.dataset.nav;
      navigate(targetView);
      return;
    }

    const bottomEl = e.target.closest('[data-bottom]');
    if (bottomEl) {
      const target = bottomEl.dataset.bottom;
      if (target === 'day-1' && state.view.startsWith('day-')) {
        // Cycle or open menu if already on a day
        openDrawer();
      } else {
        navigate(target);
      }
      return;
    }

    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      copyText(copyBtn.dataset.copy, copyBtn);
      return;
    }

    const pinBtn = e.target.closest('[data-pin]');
    if (pinBtn) {
      const mapId = pinBtn.dataset.map;
      const pinIdx = pinBtn.dataset.pin;
      document.querySelectorAll(`[data-map="${mapId}"][data-pin]`).forEach((el) => el.classList.remove('active'));
      document.querySelectorAll(`[data-map="${mapId}"][data-pin-item]`).forEach((el) => el.classList.remove('active'));
      const marker = document.querySelector(`.map-pin[data-map="${mapId}"][data-pin="${pinIdx}"]`);
      const item = document.querySelector(`.map-pin-item[data-map="${mapId}"][data-pin-item="${pinIdx}"]`);
      if (marker) marker.classList.add('active');
      if (item) {
        item.classList.add('active');
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    const huandaoModeBtn = e.target.closest('[data-huandao-mode]');
    if (huandaoModeBtn) {
      state.huandaoMode = huandaoModeBtn.dataset.huandaoMode;
      render();
      const el = document.getElementById('huandao-guide');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    const photoCardToggleBtn = e.target.closest('[data-photo-card-toggle]');
    if (photoCardToggleBtn) {
      e.stopPropagation();
      const pid = photoCardToggleBtn.dataset.photoCardToggle;
      const cur = state.photoOverrides[pid] || state.photoMode || 'real';
      state.photoOverrides[pid] = cur === 'real' ? 'art' : 'real';
      render();
      return;
    }

    const photoModeBtn = e.target.closest('[data-photo-mode]');
    if (photoModeBtn) {
      state.photoMode = photoModeBtn.dataset.photoMode;
      state.photoOverrides = {};
      showToast(state.photoMode === 'real' ? '📷 已切換為全部實景照片' : '🎨 已切換為全部水彩插圖');
      render();
      return;
    }

    const zoomEl = e.target.closest('[data-zoom-img]');
    if (zoomEl) {
      openZoomModal({
        img: zoomEl.dataset.zoomImg,
        title: zoomEl.dataset.zoomTitle,
        url: zoomEl.dataset.zoomUrl,
        didi: zoomEl.dataset.zoomDidi,
      });
      return;
    }

    const didiFilterBtn = e.target.closest('[data-didi-filter]');
    if (didiFilterBtn) {
      state.didiFilter = didiFilterBtn.dataset.didiFilter;
      render();
      return;
    }

    const mapPrefBtn = e.target.closest('[data-map-pref]');
    if (mapPrefBtn) {
      state.mapPref = mapPrefBtn.dataset.mapPref;
      saveMapPref();
      const labelMap = { both: '雙地圖（高德＋Google）', amap: '僅顯示高德地圖', google: '僅顯示 Google 地圖' };
      showToast(`🗺️ 已切換：${labelMap[state.mapPref] || state.mapPref}`);
      render();
      return;
    }

    const slideFilterBtn = e.target.closest('[data-slide-filter]');
    if (slideFilterBtn) {
      state.slideFilter = slideFilterBtn.dataset.slideFilter;
      render();
      return;
    }

    const souvenirFilterBtn = e.target.closest('[data-souvenir-filter]');
    if (souvenirFilterBtn) {
      state.souvenirFilter = souvenirFilterBtn.dataset.souvenirFilter;
      render();
      const el = document.getElementById('souvenirs-catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const photoFilterBtn = e.target.closest('[data-photo-filter]');
    if (photoFilterBtn) {
      state.photoFilter = photoFilterBtn.dataset.photoFilter;
      render();
      return;
    }

    const photoCheckBtn = e.target.closest('[data-photo-check]');
    if (photoCheckBtn) {
      const pid = photoCheckBtn.dataset.photoCheck;
      state.photoChecked[pid] = !state.photoChecked[pid];
      savePhotoChecked();
      showToast(state.photoChecked[pid] ? '📸 已標記打卡成功！' : '已取消打卡標記');
      render();
      return;
    }

    if (e.target.id === 'clearSearchInline') {
      state.searchQuery = '';
      els.searchInput.value = '';
      els.searchClear.classList.remove('visible');
      render();
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-check]')) {
      state.checklist[e.target.dataset.check] = e.target.checked;
      saveChecklist();
      render();
    }
  });

  els.menuToggleBtn.addEventListener('click', openDrawer);
  els.drawerBackdrop.addEventListener('click', closeDrawer);
  els.quickDidiBtn.addEventListener('click', () => navigate('didi'));
  els.quickSearchBtn.addEventListener('click', () => {
    if (window.innerWidth < 1200) openDrawer();
    setTimeout(() => els.searchInput.focus(), 160);
  });

  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    els.searchClear.classList.toggle('visible', !!state.searchQuery);
    render();
  });

  els.searchClear.addEventListener('click', () => {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.searchClear.classList.remove('visible');
    render();
  });

  els.modalClose.addEventListener('click', closeZoomModal);
  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal) closeZoomModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeZoomModal();
      closeDrawer();
    }
  });

  const fontToggleBtn = document.getElementById('fontToggleBtn');
  if (fontToggleBtn) {
    fontToggleBtn.addEventListener('click', () => {
      state.largeText = !state.largeText;
      try {
        localStorage.setItem('minnan_trip_largetext_v1', state.largeText ? '1' : '0');
      } catch {}
      applyLargeText();
      showToast(state.largeText ? '🔍 已切換為大字閱讀模式' : '已恢復標準字體大小');
    });
  }

  window.addEventListener('resize', updateDeviceBadge);

  // Initial route from URL hash
  const initHash = (location.hash || '').replace('#', '');
  const validViews = ['overview', 'prep', 'didi', 'malls', 'photos', 'food', 'budget', 'slides', 'day-1', 'day-2', 'day-3', 'day-4', 'day-5', 'day-6', 'day-7', 'day-8'];
  if (validViews.includes(initHash)) {
    state.view = initHash;
  }

  applyLargeText();
  updateDeviceBadge();
  render();
})();
