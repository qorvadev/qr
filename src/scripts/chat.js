// QORVA Assistant: Cloudflare Worker answer first, curated local answers as fallback, WhatsApp handoff.
const root = document.getElementById('chat-root');
if (root && !root.dataset.ready) {
  root.dataset.ready = '1';
  const API = root.dataset.api, PHONE = root.dataset.phone;
  const $ = s => root.querySelector(s);
  const launcher = $('.chat-launcher'), panel = $('.chat-panel'), msgs = $('.chat-msgs');
  const form = $('.chat-form'), input = form.querySelector('input'), closeBtn = $('.chat-close');
  const convo = []; let busy = false;
  const ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  const COPY = {
    en: {
      welcome: "Hi, I'm the QORVA assistant. Ask me about our services or how we work, or I can put you in touch with the team.",
      services: 'We work on websites and software, AI and automation, cybersecurity, data and analytics, SEO, and networks and infrastructure. What are you trying to do? I can point you to the right one.',
      ai: "On the AI side we build automations and AI features for specific jobs, like sorting requests or answering common questions, and connect them to the tools you already use. If you tell me the task, I can say what's usually involved.",
      security: 'We do penetration testing, web and API security checks, security reviews and infrastructure assessments, and we help fix what turns up. We only test systems you own or have permission to test. The team will need to confirm the scope for your setup.',
      web: 'We design and build company websites, web apps, dashboards and internal tools, and connect them to the systems you already use.',
      data: "We bring data from different places together and build dashboards and reports on top of it, so your team can see what's happening without asking someone to pull the numbers.",
      network: 'We plan and set up networks, servers and cloud environments, add monitoring and document the setup. For specifics, the team can look at your environment.',
      seo: 'We handle technical SEO, on-page improvements, content planning and search tracking. The team can look at your site and say where to start.',
      process: 'We start with a conversation about what you need, then write up a plan with scope, timeline and cost. After that we build in short stages and show you progress, and we hand everything over with documentation. You can send a brief on the Contact page to get started.',
      about: 'QORVA is a digital studio in Cairo, Egypt. We build software, systems and websites for businesses.',
      pricing: "It depends on the scope, how complex it is and the timeline, and we don't publish a standard price list, so I won't guess a number. The team can give you a quote once they know what you need.",
      contact: "You can message the team directly on WhatsApp with the button below. I'll include a short summary of this chat so you don't have to repeat yourself.",
      fallback: "I don't have a reliable answer to that. The team can help directly on WhatsApp.",
      long: "This chat is getting long. For anything more, it's best to talk to the team directly on WhatsApp.",
      wa: 'Message the team on WhatsApp',
    },
    ar: {
      welcome: 'أهلًا، أنا مساعد QORVA. اسألني عن خدماتنا أو طريقة شغلنا، أو أوصّلك بالفريق مباشرة.',
      services: 'بنشتغل في المواقع والبرمجيات، والذكاء الاصطناعي والأتمتة، والأمن السيبراني، وتحليل البيانات، وتحسين الظهور في البحث (SEO)، والشبكات والبنية التحتية. إنت عايز تعمل إيه؟ أقولك الأنسب.',
      ai: 'في الذكاء الاصطناعي بنبني أتمتة ومميزات AI لمهام محددة، زي ترتيب الطلبات أو الرد على الأسئلة المتكررة، وبنربطها بالأدوات اللي بتستخدمها. قولي المهمة وأقولك عادةً بيتطلب إيه.',
      security: 'بنعمل اختبار اختراق، وفحص أمان المواقع والـ API، ومراجعات أمنية، وتقييم للبنية التحتية، ونساعد في إصلاح اللي بيظهر. بنختبر بس الأنظمة اللي تملكها أو معاك إذن بفحصها، والفريق هيحدد النطاق حسب وضعك.',
      web: 'بنصمم وبنبني مواقع الشركات وتطبيقات الويب ولوحات المتابعة والأدوات الداخلية، وبنربطها بالأنظمة اللي عندك.',
      data: 'بنجمع البيانات من أماكنها المختلفة وبنبني عليها لوحات وتقارير، عشان فريقك يشوف اللي بيحصل من غير ما حد يطلّع الأرقام يدويًا.',
      network: 'بنخطط وبنجهز الشبكات والسيرفرات والبيئات السحابية، وبنضيف مراقبة وبنوثّق الإعداد. للتفاصيل الفريق يقدر يراجع بيئتك.',
      seo: 'بنشتغل على SEO التقني وتحسين الصفحات وخطة المحتوى وتتبع نتائج البحث. الفريق يقدر يشوف موقعك ويقولك نبدأ منين.',
      process: 'بنبدأ بكلام عن احتياجك، وبعدها بنكتب خطة فيها النطاق والمدة والتكلفة. بعد كده بنشتغل على مراحل قصيرة ونوريك التقدم، وبنسلّم كل حاجة بتوثيق. تقدر تبعت تفاصيل مشروعك من صفحة التواصل.',
      about: 'QORVA استوديو رقمي في القاهرة، مصر. بنبني برمجيات وأنظمة ومواقع للشركات.',
      pricing: 'بيعتمد على نطاق المشروع وتعقيده والمدة، ومفيش عندنا قائمة أسعار ثابتة، فمش هخمّن رقم. الفريق يقدر يديك عرض سعر لما يعرف احتياجك.',
      contact: 'تقدر تكلم الفريق مباشرة على واتساب من الزر اللي تحت. هضيف ملخص قصير للمحادثة عشان متكررش كلامك.',
      fallback: 'معنديش إجابة موثوقة للسؤال ده. الفريق يقدر يساعدك مباشرة على واتساب.',
      long: 'المحادثة بقت طويلة. لأي حاجة زيادة الأفضل تكلم الفريق مباشرة على واتساب.',
      wa: 'كلّم الفريق على واتساب',
    },
  };
  // Latin words match as whole words (so "ai" never matches "mail"); Arabic matches as a substring.
  const KW = {
    contact: ['human', 'real person', 'a person', 'speak to', 'talk to', 'whatsapp', 'contact', 'موظف', 'واتساب', 'اتواصل', 'تواصل', 'اكلم', 'أكلم', 'كلم'],
    pricing: ['price', 'pricing', 'cost', 'budget', 'how much', 'سعر', 'الأسعار', 'التكلفة', 'بكام', 'ميزانية'],
    security: ['cyber', 'security', 'penetration', 'pentest', 'hacking', 'سيبراني', 'اختراق', 'حماية', 'الأمن', 'أمن'],
    ai: ['ai', 'artificial intelligence', 'automation', 'agent', 'agents', 'llm', 'ذكاء اصطناعي', 'الذكاء الاصطناعي', 'أتمتة', 'اوتوميشن'],
    web: ['website', 'websites', 'web development', 'software', 'application', 'app', 'موقع', 'مواقع', 'برمجة', 'تطبيق', 'برمجيات'],
    data: ['data', 'analytics', 'dashboard', 'dashboards', 'reporting', 'بيانات', 'تحليل', 'تقارير', 'داشبورد'],
    network: ['network', 'networks', 'infrastructure', 'شبكات', 'شبكة', 'بنية تحتية', 'سيرفر'],
    seo: ['seo', 'search engine', 'digital growth', 'marketing', 'محركات البحث', 'ظهور', 'تسويق رقمي'],
    process: ['process', 'workflow', 'how do you work', 'steps', 'طريقة الشغل', 'طريقة العمل', 'بتشتغلوا', 'مراحل'],
    about: ['about qorva', 'who are you', 'company', 'studio', 'عن الشركة', 'الشركة', 'مين qorva'],
    services: ['services', 'service', 'what do you do', 'خدمات', 'بتقدموا', 'بتعملوا'],
    greeting: ['hello', 'hi', 'hey', 'مرحبا', 'مرحباً', 'اهلا', 'أهلا', 'السلام عليكم', 'صباح الخير', 'مساء الخير'],
  };
  const isAr = s => /[\u0600-\u06FF]/.test(s);
  const has = (v, list) => list.some(w => (/[a-z]/i.test(w) ? new RegExp('(^|[^a-z])' + w.replace(/ /g, '\\s+') + '([^a-z]|$)', 'i').test(v) : v.includes(w)));
  const classify = m => { const v = m.toLowerCase(); for (const k of Object.keys(KW)) if (has(v, KW[k])) return k; return 'fallback'; };

  const waUrl = () => {
    const lang = convo.some(i => isAr(i.text)) ? 'Arabic' : 'English';
    const sum = convo.slice(-8).map(i => (i.role === 'user' ? 'Visitor: ' : 'QORVA Assistant: ') + i.text).join('\n').slice(0, 1800) || 'Visitor requested support from the website.';
    return 'https://wa.me/' + PHONE + '?text=' + encodeURIComponent('Hello QORVA Team,\n\nI was chatting with QORVA Assistant and would like help.\nLanguage: ' + lang + '\n\nConversation summary:\n' + sum);
  };

  const add = (role, text, handoff) => {
    const d = document.createElement('div');
    d.className = 'msg ' + (role === 'user' ? 'me' : 'bot'); d.textContent = text;
    if (isAr(text)) d.dir = 'rtl';
    msgs.appendChild(d); convo.push({ role, text });
    if (handoff) {
      const a = document.createElement('a');
      a.className = 'handoff'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.href = waUrl();
      a.innerHTML = '<span></span>' + ARROW; a.firstChild.textContent = COPY[isAr(text) ? 'ar' : 'en'].wa;
      if (isAr(text)) a.dir = 'rtl';
      msgs.appendChild(a);
    }
    msgs.scrollTop = msgs.scrollHeight;
  };
  const typing = on => {
    root.querySelector('.typing')?.remove();
    if (!on) return;
    const t = document.createElement('div'); t.className = 'msg bot typing'; t.setAttribute('aria-label', 'QORVA Assistant is typing');
    t.innerHTML = '<i></i><i></i><i></i>'; msgs.appendChild(t); msgs.scrollTop = msgs.scrollHeight;
  };
  const local = (text, forced) => {
    const lang = isAr(text) ? 'ar' : 'en'; const intent = forced || classify(text);
    add('assistant', intent === 'greeting' ? COPY[lang].welcome : COPY[lang][intent] || COPY[lang].fallback, intent === 'contact' || intent === 'fallback');
  };

  const send = async raw => {
    const text = String(raw || '').trim().slice(0, 500);
    if (!text || busy) return;
    if (convo.length >= 50) { add('assistant', COPY[isAr(text) ? 'ar' : 'en'].long, true); return; }
    add('user', text);
    if (classify(text) === 'contact') { local(text, 'contact'); return; }
    busy = true; typing(true);
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 12000);
    try {
      const messages = convo.slice(-8).map(i => ({ role: i.role, content: i.text }));
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }), signal: ctl.signal });
      const data = await res.json();
      if (!res.ok || typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('bad reply');
      typing(false); add('assistant', data.reply.trim().slice(0, 4000));
    } catch (e) { typing(false); local(text); }
    finally { clearTimeout(to); busy = false; }
  };

  /* ----- circular launcher: drag it anywhere, it snaps to the nearest side ----- */
  const M = 16, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const size = () => launcher.offsetWidth || 64;
  const lim = () => ({ x: Math.max(0, innerWidth - size() - M * 2), y: Math.max(0, innerHeight - size() - M * 2) });
  let at = { fx: 1, fy: 1 };
  try { const sv = JSON.parse(localStorage.getItem('qv-chat')); if (sv && typeof sv.fx === 'number' && typeof sv.fy === 'number') at = { fx: clamp(sv.fx, 0, 1), fy: clamp(sv.fy, 0, 1) }; } catch (e) {}
  const save = () => { try { localStorage.setItem('qv-chat', JSON.stringify(at)); } catch (e) {} };
  const put = (x, y) => {
    launcher.style.left = x + 'px'; launcher.style.top = y + 'px';
    launcher.dataset.side = x + size() / 2 < innerWidth / 2 ? 'l' : 'r';
  };
  const fromFractions = () => { const L = lim(); put(M + at.fx * L.x, M + at.fy * L.y); };
  const toFractions = (x, y, snap) => { const L = lim(); at = { fx: snap ? (x + size() / 2 < innerWidth / 2 ? 0 : 1) : L.x ? (x - M) / L.x : 1, fy: L.y ? (y - M) / L.y : 1 }; save(); fromFractions(); };

  launcher.style.transition = 'none'; fromFractions(); void launcher.offsetWidth; launcher.style.transition = ''; launcher.dataset.ready = '1';

  let drag = null, justDragged = false;
  launcher.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = launcher.getBoundingClientRect();
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
    launcher.setPointerCapture(e.pointerId);
  });
  launcher.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved) { if (Math.hypot(dx, dy) < 6) return; drag.moved = true; launcher.classList.add('dragging'); }
    const L = lim(); put(clamp(drag.ox + dx, M, M + L.x), clamp(drag.oy + dy, M, M + L.y));
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    try { launcher.releasePointerCapture(e.pointerId); } catch (err) {}
    if (!d.moved) return;
    justDragged = true; setTimeout(() => { justDragged = false; }, 60);
    launcher.classList.remove('dragging');
    const r = launcher.getBoundingClientRect(); toFractions(r.left, r.top, true);
  };
  launcher.addEventListener('pointerup', endDrag);
  launcher.addEventListener('pointercancel', endDrag);
  launcher.addEventListener('keydown', e => {
    const k = e.shiftKey ? 64 : 24, d = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
    if (!d) return;
    e.preventDefault(); const r = launcher.getBoundingClientRect(); const L = lim();
    toFractions(clamp(r.left + d[0], M, M + L.x), clamp(r.top + d[1], M, M + L.y), false);
  });

  /* ----- the panel opens out of the circle, on whichever side has room ----- */
  const place = () => {
    const vw = innerWidth, vh = innerHeight, s = size();
    const x = parseFloat(launcher.style.left) || 0, y = parseFloat(launcher.style.top) || 0;
    const cx = x + s / 2, cy = y + s / 2;
    let w, h, left, top;
    if (vw <= 640) { w = vw; h = vh; left = 0; top = 0; }
    else {
      w = Math.min(420, vw - 32); h = Math.min(660, vh - 32);
      left = clamp(cx > vw / 2 ? x + s - w : x, 16, vw - w - 16);
      top = clamp(cy > vh / 2 ? y + s - h : y, 16, vh - h - 16);
    }
    Object.assign(panel.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
    const ox = cx - left, oy = cy - top;
    panel.style.setProperty('--ox', ox + 'px'); panel.style.setProperty('--oy', oy + 'px');
    panel.style.setProperty('--r', Math.ceil(Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy))) + 90 + 'px'); // farthest corner, so the reveal takes the whole transition
  };
  const setOpen = open => {
    if (open) {
      // set the circle's origin first, without animating it, so the reveal grows out of the button
      panel.style.transition = 'none'; place(); void panel.offsetWidth; panel.style.transition = '';
    }
    document.body.classList.toggle('chat-open', open);
    panel.inert = !open; panel.setAttribute('aria-hidden', String(!open));
    launcher.setAttribute('aria-expanded', String(open));
    if (open) { if (matchMedia('(pointer:fine)').matches) setTimeout(() => input.focus({ preventScroll: true }), 450); }
    else launcher.focus({ preventScroll: true });
  };
  panel.inert = true;
  addEventListener('resize', () => { fromFractions(); if (document.body.classList.contains('chat-open')) place(); });
  launcher.addEventListener('click', () => { if (justDragged) return; setOpen(true); });
  closeBtn.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('chat-open')) setOpen(false); });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; send(v); input.focus(); });
  root.querySelectorAll('[data-prompt]').forEach(b => b.addEventListener('click', () => send(b.dataset.prompt)));

  add('assistant', COPY[(navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en'].welcome);
}
