/* ติวภาค ก. — ฟังก์ชันกลางของระบบหลังบ้าน (แปลงข้อความ, markdown, กรอง HTML, YouTube, แฮช) */
(function (g) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* HTML ที่อนุญาตในโจทย์ (question_html) และบทความ */
  const ALLOWED = {
    P: [], BR: [], B: [], STRONG: [], I: [], EM: [], U: [], SUP: [], SUB: [], SPAN: [], CODE: [],
    TABLE: [], THEAD: [], TBODY: [], TR: [], TH: ['colspan', 'rowspan'], TD: ['colspan', 'rowspan'],
    DIV: ['class'], UL: [], OL: [], LI: [], H2: [], H3: [], H4: [], BLOCKQUOTE: [], HR: [], A: ['href']
  };
  const DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|NOSCRIPT|SVG|MATH|LINK|META|FORM|INPUT|BUTTON|SELECT|TEXTAREA|IMG|VIDEO|AUDIO)$/;
  function clean(node) {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { ch.remove(); return; }
      const tag = ch.tagName.toUpperCase();
      if (DROP.test(tag)) { ch.remove(); return; }
      clean(ch);
      if (!ALLOWED[tag]) { ch.replaceWith(...ch.childNodes); return; }
      [...ch.attributes].forEach(a => {
        const n = a.name.toLowerCase();
        let ok = ALLOWED[tag].includes(n);
        if (ok && n === 'class') ok = /^box$/.test(a.value.trim());
        if (ok && n === 'href') ok = /^https?:\/\//i.test(a.value.trim());
        if (ok && (n === 'colspan' || n === 'rowspan')) ok = /^\d{1,2}$/.test(a.value.trim());
        if (!ok) ch.removeAttribute(a.name);
      });
    });
  }
  function sanitize(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html || '');
    clean(t.content);
    return t.innerHTML.trim();
  }
  /* ข้อความล้วน -> HTML: เว้นบรรทัดว่าง = ย่อหน้าใหม่, ขึ้นบรรทัด = <br> */
  function textToHtml(text) {
    const s = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!s) return '';
    return s.split(/\n{2,}/).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');
  }

  /* markdown ชุดเล็ก: # หัวข้อ, **หนา**, *เอียง*, `โค้ด`, - รายการ, 1. รายการ, > อ้างอิง, ตาราง |a|b|, ---, [ลิงก์](https://...) */
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  }
  function md(src) {
    const L = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const out = []; let i = 0;
    const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    while (i < L.length) {
      const l = L[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { const n = Math.min(m[1].length + 1, 4); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^\s*\|/.test(l)) {
        const rows = [];
        while (i < L.length && /^\s*\|/.test(L[i])) rows.push(L[i++]);
        let head = null, body = rows;
        if (rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1])) { head = cells(rows[0]); body = rows.slice(2); }
        out.push('<table>' + (head ? '<tr>' + head.map(c => `<th>${inline(c)}</th>`).join('') + '</tr>' : '') +
          body.map(r => '<tr>' + cells(r).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</table>');
        continue;
      }
      if (/^\s*>/.test(l)) {
        const q = [];
        while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, ''));
        out.push('<blockquote>' + q.map(inline).join('<br>') + '</blockquote>');
        continue;
      }
      const ul = /^\s*[-*•]\s+/, ol = /^\s*\d+[.)]\s+/;
      if (ul.test(l) || ol.test(l)) {
        const isOl = ol.test(l), re = isOl ? ol : ul, items = [];
        while (i < L.length && re.test(L[i])) items.push(L[i++].replace(re, ''));
        const t = isOl ? 'ol' : 'ul';
        out.push(`<${t}>` + items.map(x => `<li>${inline(x)}</li>`).join('') + `</${t}>`);
        continue;
      }
      const p = [];
      while (i < L.length && L[i].trim() && !/^(#{1,4})\s|^\s*\||^\s*>|^\s*[-*•]\s+|^\s*\d+[.)]\s+|^\s*(-{3,}|\*{3,})\s*$/.test(L[i])) p.push(L[i++]);
      if (!p.length) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  /* ดึงรหัสคลิปจากลิงก์ YouTube ทุกแบบ */
  function ytId(u) {
    u = String(u || '').trim();
    if (/^[\w-]{11}$/.test(u)) return u;
    const m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/);
    return m ? m[1] : '';
  }
  function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); }
  const bytes = s => new TextEncoder().encode(s).length;

  /* CSV (รองรับเครื่องหมายคำพูด, ขึ้นบรรทัดในช่อง, BOM) */
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

  g.TL = { esc, sanitize, textToHtml, md, ytId, fnv, bytes, parseCSV, toCSV };
})(window);
