// DELTA 출제스튜디오 오프라인 사용 설명서: 이 파일은 외부와 통신하지 않고, 아무것도 저장하지 않습니다.
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  const sections = $('main section');
  const links = $('nav a');

  // 목차: 보고 있는 장 표시
  const spy = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        for (const a of links) a.classList.toggle('on', a.getAttribute('href') === `#${e.target.id}`);
      }
    },
    { rootMargin: '-10% 0px -70% 0px' }
  );
  sections.forEach((s) => spy.observe(s));

  // 따라 하기: 단계를 누르면 완료 표시
  for (const ol of $('ol.steps')) {
    const sec = ol.closest('section');
    const bar = sec.querySelector('.progress');
    const update = () => {
      const all = $('ol.steps li', sec);
      const done = all.filter((li) => li.classList.contains('done')).length;
      if (bar) {
        bar.querySelector('i').style.width = `${(done / all.length) * 100}%`;
        bar.querySelector('span').textContent = `${done} / ${all.length} 단계 완료`;
      }
      const tick = document.querySelector(`nav a[href="#${sec.id}"] .tick`);
      if (tick) tick.textContent = done === all.length ? '완료' : '';
    };
    for (const li of $('li', ol)) {
      li.tabIndex = 0;
      li.setAttribute('role', 'checkbox');
      li.setAttribute('aria-checked', 'false');
      const toggle = () => {
        li.setAttribute('aria-checked', String(li.classList.toggle('done')));
        update();
      };
      li.addEventListener('click', toggle);
      li.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle();
        }
      });
    }
    update();
  }

  // 길잡이 버튼, 맨 위로
  for (const b of $('[data-go]')) b.addEventListener('click', () => document.getElementById(b.dataset.go).scrollIntoView());
  document.querySelector('.top').addEventListener('click', () => window.scrollTo({ top: 0 }));

  // 탭 (저장 방식 비교 등)
  for (const tabs of $('.tabs')) {
    const btns = $('button', tabs);
    const panes = btns.map((b) => document.getElementById(b.dataset.tab));
    const show = (i) => {
      btns.forEach((b, k) => b.classList.toggle('on', k === i));
      panes.forEach((p, k) => (p.style.display = k === i ? '' : 'none'));
    };
    btns.forEach((b, i) => b.addEventListener('click', () => show(i)));
    show(0);
  }

  // 그림 크게 보기
  const zoom = document.getElementById('zoom');
  for (const img of $('figure img')) {
    img.addEventListener('click', () => {
      zoom.querySelector('img').src = img.src;
      zoom.classList.add('on');
    });
  }
  zoom.addEventListener('click', () => zoom.classList.remove('on'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') zoom.classList.remove('on');
  });

  // 검색: 맞는 장만 보여 주고 낱말을 표시
  const search = document.getElementById('search');
  const info = document.getElementById('searchInfo');
  const original = new Map(sections.map((s) => [s, s.innerHTML]));
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let searched = false;
  search.addEventListener('input', () => {
    const q = search.value.trim();
    if (!q) {
      // 검색을 지우면 원래 화면으로: 표시(mark)만 걷어 냅니다.
      if (searched) for (const m of $('mark')) m.replaceWith(document.createTextNode(m.textContent));
      sections.forEach((s) => s.classList.remove('hide'));
      links.forEach((a) => (a.style.display = ''));
      info.textContent = '';
      searched = false;
      return;
    }
    searched = true;
    const re = new RegExp(esc(q), 'gi');
    let hits = 0;
    for (const s of sections) {
      for (const m of $('mark', s)) m.replaceWith(document.createTextNode(m.textContent));
      s.normalize();
      const found = original.get(s).replace(/<[^>]+>/g, ' ').match(re);
      s.classList.toggle('hide', !found);
      const link = document.querySelector(`nav a[href="#${s.id}"]`);
      if (link) link.style.display = found ? '' : 'none';
      if (!found) continue;
      hits += found.length;
      if (s.querySelector('details')) for (const d of $('details', s)) if (re.test(d.textContent)) d.open = true;
      const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('textarea,script')) nodes.push(walker.currentNode);
      for (const n of nodes) {
        re.lastIndex = 0;
        if (!re.test(n.nodeValue)) continue;
        const frag = document.createDocumentFragment();
        let last = 0;
        n.nodeValue.replace(re, (m, i) => {
          frag.append(n.nodeValue.slice(last, i));
          const mk = document.createElement('mark');
          mk.textContent = m;
          frag.append(mk);
          last = i + m.length;
          return m;
        });
        frag.append(n.nodeValue.slice(last));
        n.replaceWith(frag);
      }
    }
    info.textContent = hits ? `"${q}" ${hits}곳에서 찾았습니다` : `"${q}"을(를) 찾지 못했습니다`;
  });

  // 연습: 대본의 줄 머리(W:/M:/N:)가 어떤 목소리로 읽히는지 보여 줍니다.
  const ta = document.getElementById('tryText');
  const out = document.getElementById('tryOut');
  const names = { W: '여자 목소리', M: '남자 목소리', N: '안내 목소리' };
  const render = () => {
    out.textContent = '';
    let cur = null;
    const lines = ta.value.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const l of lines) {
      const m = l.match(/^([WMN])\s*[:：]\s*(.*)$/i);
      const who = m ? m[1].toUpperCase() : cur;
      cur = who;
      const row = document.createElement('div');
      row.className = 'line';
      const tag = document.createElement('span');
      tag.className = `tag ${who || 'X'}`;
      tag.textContent = who ? names[who] : '표시 없음 · 한 목소리로 읽음';
      const text = document.createElement('span');
      text.textContent = m ? m[2] : l;
      row.append(tag, text);
      out.append(row);
    }
    if (!lines.length) out.textContent = '위 칸에 대본을 적어 보세요.';
  };
  ta.addEventListener('input', render);
  render();
})();
