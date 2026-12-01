/* ==========================================================================
   TOEFL Bel Arabi — Interactive Educational Tools Engine (2026 Edition)
   Pure Vanilla JS • Modular • LocalStorage Persistent • Responsive • Accessible
   ========================================================================== */

(function () {
	'use strict';
	var D = window.TBAT_DATA || {};

	/* ---------- Core Helpers ---------- */
	function h(tag, attrs, children) {
		var el = document.createElement(tag);
		if (attrs) {
			Object.keys(attrs).forEach(function (k) {
				var v = attrs[k];
				if (v === null || v === undefined || v === false) return;
				if (k === 'class') el.className = v;
				else if (k === 'text') el.textContent = v;
				else if (k === 'html') el.innerHTML = v;
				else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
				else el.setAttribute(k, v === true ? '' : v);
			});
		}
		(children || []).forEach(function (c) {
			if (c === null || c === undefined) return;
			el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
		});
		return el;
	}

	function store(key, val) {
		try {
			if (val === undefined) {
				var v = localStorage.getItem('tbat_' + key);
				return v ? JSON.parse(v) : null;
			}
			localStorage.setItem('tbat_' + key, JSON.stringify(val));
		} catch (e) {
			if (window.console) console.warn('LocalStorage error:', e);
			return null;
		}
	}

	function shuffle(a) {
		a = a.slice();
		for (var i = a.length - 1; i > 0; i--) {
			var j = Math.floor(Math.random() * (i + 1));
			var t = a[i]; a[i] = a[j]; a[j] = t;
		}
		return a;
	}

	function fmtTime(s) {
		s = Math.max(0, s);
		var m = Math.floor(s / 60), r = s % 60;
		return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
	}

	function countWords(t) {
		if (!t) return 0;
		var m = t.trim().match(/[A-Za-z0-9'’-]+/g);
		return m ? m.length : 0;
	}

	function en(text, tag) {
		return h(tag || 'span', { lang: 'en', dir: 'ltr', text: text });
	}

	/* ==========================================================================
	   TOOL 1: ACADEMIC VOCABULARY TRAINER (SM-2 Spaced Repetition)
	   ========================================================================== */
	function toolVocab(root) {
		// Flatten all 150 words from categories
		var allWords = [];
		(D.vocab || []).forEach(function (cat, catIdx) {
			(cat.words || []).forEach(function (w) {
				allWords.push({
					w: w.w,
					pos: w.pos || 'n.',
					ar: w.ar || '',
					def: w.def || '',
					ex: w.ex || '',
					syn: w.syn || '',
					cat: cat.cat_name,
					catIdx: catIdx
				});
			});
		});

		// LocalStorage data structure for SM-2
		// tbat_vocab_cards = { "word": { interval: 1, rep: 0, ef: 2.5, due: timestamp, fav: bool } }
		var cardData = store('vocab_cards') || {};
		function getCardMeta(w) {
			if (!cardData[w]) {
				cardData[w] = { interval: 0, rep: 0, ef: 2.5, due: 0, fav: false, state: 'new' };
			}
			return cardData[w];
		}
		function saveCardMeta(w, meta) {
			cardData[w] = meta;
			store('vocab_cards', cardData);
		}

		// State
		var currentFilter = 'all'; // all, due, fav, hard, new
		var selectedCat = -1;
		var searchQuery = '';
		var deck = [];
		var currentIndex = 0;
		var isFlipped = false;

		root.innerHTML = '';
		var card = h('div', { class: 'tbat-card' });
		root.appendChild(card);

		// Toolbar & Filters
		var searchInput = h('input', {
			class: 'tbat-input',
			type: 'text',
			placeholder: 'ابحث عن كلمة بالإنجليزية أو العربية…',
			oninput: function () { searchQuery = this.value.trim().toLowerCase(); buildDeck(); }
		});

		var catSelect = h('select', { class: 'tbat-input', onchange: function () { selectedCat = parseInt(this.value, 10); buildDeck(); } }, [
			h('option', { value: -1, text: 'جميع التصنيفات (150 كلمة)' })
		].concat((D.vocab || []).map(function (c, idx) {
			return h('option', { value: idx, text: c.cat_name });
		})));

		var filterTabs = h('div', { class: 'tbat-tabs', style: 'margin-top:10px;' }, [
			createFilterTab('all', 'جميع الكلمات'),
			createFilterTab('due', 'مستحقة للمراجعة اليوم'),
			createFilterTab('new', 'كلمات جديدة'),
			createFilterTab('fav', 'المفضلة ⭐'),
			createFilterTab('hard', 'كلمات صعبة')
		]);

		function createFilterTab(id, label) {
			return h('button', {
				class: 'tbat-tab' + (currentFilter === id ? ' is-active' : ''),
				type: 'button',
				text: label,
				onclick: function () {
					currentFilter = id;
					filterTabs.querySelectorAll('.tbat-tab').forEach(function (btn) { btn.classList.remove('is-active'); });
					this.classList.add('is-active');
					buildDeck();
				}
			});
		}

		// Stats Bar
		var statsBox = h('div', { class: 'tbat-stats-grid' });
		var stage = h('div');

		card.appendChild(h('div', { class: 'tbat-toolbar' }, [
			h('div', { style: 'flex:1;min-width:220px;' }, [h('label', { class: 'tbat-label' }, ['التصنيف الأكاديمي', catSelect])]),
			h('div', { style: 'flex:1;min-width:220px;' }, [h('label', { class: 'tbat-label' }, ['بحث فوري', searchInput])])
		]));
		card.appendChild(filterTabs);
		card.appendChild(statsBox);
		card.appendChild(stage);

		buildDeck();

		function updateStats() {
			var now = Date.now();
			var total = allWords.length;
			var mastered = 0, due = 0, hard = 0, newWords = 0, favs = 0;

			allWords.forEach(function (item) {
				var meta = getCardMeta(item.w);
				if (meta.fav) favs++;
				if (meta.state === 'new' || meta.rep === 0) newWords++;
				else if (meta.interval >= 6) mastered++;
				else if (meta.state === 'hard' || meta.ef < 2.0) hard++;

				if (meta.due && meta.due <= now && meta.state !== 'new') due++;
			});

			statsBox.innerHTML = '';
			statsBox.appendChild(createStatBox(total, 'إجمالي الكلمات'));
			statsBox.appendChild(createStatBox(mastered, 'كلمات أتقنتها'));
			statsBox.appendChild(createStatBox(due, 'مستحقة اليوم'));
			statsBox.appendChild(createStatBox(hard, 'تحتاج تركيز'));
			statsBox.appendChild(createStatBox(favs, 'المفضلة ⭐'));
		}

		function createStatBox(num, lbl) {
			return h('div', { class: 'tbat-stat-box' }, [
				h('div', { class: 'tbat-stat-box__num', text: String(num) }),
				h('div', { class: 'tbat-stat-box__lbl', text: lbl })
			]);
		}

		function buildDeck() {
			var now = Date.now();
			deck = allWords.filter(function (item) {
				var meta = getCardMeta(item.w);
				// Category filter
				if (selectedCat >= 0 && item.catIdx !== selectedCat) return false;
				// Search filter
				if (searchQuery) {
					var matchW = item.w.toLowerCase().indexOf(searchQuery) !== -1;
					var matchAr = item.ar.toLowerCase().indexOf(searchQuery) !== -1;
					var matchDef = item.def.toLowerCase().indexOf(searchQuery) !== -1;
					if (!matchW && !matchAr && !matchDef) return false;
				}
				// Tab filter
				if (currentFilter === 'due') return meta.due && meta.due <= now;
				if (currentFilter === 'new') return meta.state === 'new' || meta.rep === 0;
				if (currentFilter === 'fav') return Boolean(meta.fav);
				if (currentFilter === 'hard') return meta.state === 'hard' || meta.ef < 2.0;
				return true;
			});

			currentIndex = 0;
			isFlipped = false;
			updateStats();
			renderCard();
		}

		function renderCard() {
			stage.innerHTML = '';
			if (!deck.length) {
				stage.appendChild(h('div', { style: 'text-align:center;padding:40px 10px;color:var(--t-muted);' }, [
					h('p', { style: 'font-size:1.2rem;font-weight:700;', text: '🎉 لا توجد بطاقات في هذا القسم حالياً!' }),
					h('p', { text: 'اختر قسماً آخر أو اختر «جميع الكلمات» لمواصلة التدريب.' })
				]));
				return;
			}

			if (currentIndex >= deck.length) currentIndex = 0;
			var wordItem = deck[currentIndex];
			var meta = getCardMeta(wordItem.w);

			// Progress bar
			var progressPct = Math.round(((currentIndex + 1) / deck.length) * 100);
			var progWrap = h('div', { style: 'margin-bottom:12px;' }, [
				h('div', { style: 'display:flex;justify-content:space-between;font-size:0.88rem;color:var(--t-muted);font-weight:700;' }, [
					h('span', { text: 'البطاقة ' + (currentIndex + 1) + ' من ' + deck.length }),
					h('span', { text: progressPct + '%' })
				]),
				h('div', { class: 'tbat-progress-bar' }, [h('div', { class: 'tbat-progress-bar__fill', style: 'width:' + progressPct + '%' })])
			]);
			stage.appendChild(progWrap);

			// 3D Card
			var scene = h('div', { class: 'tbat-flashcard-scene' });
			var cardEl = h('div', { class: 'tbat-flashcard' + (isFlipped ? ' is-flipped' : '') });

			// Front Face
			var frontFace = h('div', { class: 'tbat-flashcard__face tbat-flashcard__front' }, [
				h('div', { class: 'tbat-flashcard__head' }, [
					h('span', { class: 'tbat-flashcard__pos', text: wordItem.pos }),
					h('span', { text: wordItem.cat }),
					h('button', {
						type: 'button',
						style: 'background:none;border:none;cursor:pointer;font-size:1.3rem;color:' + (meta.fav ? '#F59E0B' : '#94A3B8') + ';',
						title: 'إضافة للمفضلة',
						onclick: function (e) {
							e.stopPropagation();
							meta.fav = !meta.fav;
							saveCardMeta(wordItem.w, meta);
							updateStats();
							renderCard();
						}
					}, [meta.fav ? '★' : '☆'])
				]),
				h('div', { style: 'margin:auto;' }, [
					h('div', { class: 'tbat-flashcard__word', text: wordItem.w })
				]),
				h('div', { class: 'tbat-flashcard__hint', text: '💡 اضغط على البطاقة أو انقر مسافة لرؤية المعنى والأمثلة' })
			]);

			// Back Face
			var backFace = h('div', { class: 'tbat-flashcard__face tbat-flashcard__back' }, [
				h('div', { class: 'tbat-flashcard__head' }, [
					h('span', { style: 'font-weight:700;color:var(--t-teal-d);', text: wordItem.w + ' (' + wordItem.pos + ')' }),
					h('span', { style: 'font-size:0.85rem;color:var(--t-muted);', text: wordItem.cat })
				]),
				h('div', { style: 'overflow-y:auto;padding-right:4px;' }, [
					h('div', { class: 'tbat-flashcard__trans', text: wordItem.ar }),
					h('div', { class: 'tbat-flashcard__def' }, [h('b', { text: 'Definition: ' }), wordItem.def]),
					h('div', { class: 'tbat-flashcard__ex' }, ['“', wordItem.ex, '”']),
					wordItem.syn ? h('div', { class: 'tbat-flashcard__syn' }, [h('b', { text: 'Synonyms: ' }), wordItem.syn]) : null
				]),
				h('div', { class: 'tbat-flashcard__hint', style: 'color:var(--t-muted);', text: 'قيّم مستوى تذكرك لهذه الكلمة بالأسفل لجدولة مراجعتها:' })
			]);

			cardEl.appendChild(frontFace);
			cardEl.appendChild(backFace);
			scene.appendChild(cardEl);
			stage.appendChild(scene);

			// Flip toggle on click
			scene.addEventListener('click', function () {
				isFlipped = !isFlipped;
				cardEl.classList.toggle('is-flipped', isFlipped);
				if (isFlipped) ratingContainer.style.display = 'grid';
			});

			// SM-2 Rating Buttons (Shown when card is flipped)
			var ratingContainer = h('div', {
				class: 'tbat-rating-btns',
				style: isFlipped ? 'display:grid;' : 'display:none;'
			}, [
				h('button', {
					class: 'tbat-btn tbat-btn--again',
					type: 'button',
					onclick: function () { processSM2(1); }
				}, ['إعادة (Again)', h('span', { style: 'font-size:0.75rem;display:block;opacity:0.8;', text: 'اليوم' })]),
				h('button', {
					class: 'tbat-btn tbat-btn--hard',
					type: 'button',
					onclick: function () { processSM2(3); }
				}, ['صعب (Hard)', h('span', { style: 'font-size:0.75rem;display:block;opacity:0.8;', text: 'بعد يوم' })]),
				h('button', {
					class: 'tbat-btn tbat-btn--good',
					type: 'button',
					onclick: function () { processSM2(4); }
				}, ['جيد (Good)', h('span', { style: 'font-size:0.75rem;display:block;opacity:0.8;', text: 'بعد 3 أيام' })]),
				h('button', {
					class: 'tbat-btn tbat-btn--easy',
					type: 'button',
					onclick: function () { processSM2(5); }
				}, ['سهل (Easy)', h('span', { style: 'font-size:0.75rem;display:block;opacity:0.8;', text: 'بعد 5+ أيام' })])
			]);
			stage.appendChild(ratingContainer);

			// Navigation Controls
			var navRow = h('div', { class: 'tbat-actions tbat-actions--center', style: 'margin-top:14px;' }, [
				h('button', {
					class: 'tbat-btn tbat-btn--ghost',
					type: 'button',
					text: '← الكلمة السابقة',
					disabled: currentIndex === 0,
					onclick: function () { if (currentIndex > 0) { currentIndex--; isFlipped = false; renderCard(); } }
				}),
				h('button', {
					class: 'tbat-btn tbat-btn--ghost',
					type: 'button',
					text: isFlipped ? 'إخفاء الشرح' : 'أظهر الشرح والمعنى',
					onclick: function () {
						isFlipped = !isFlipped;
						cardEl.classList.toggle('is-flipped', isFlipped);
						ratingContainer.style.display = isFlipped ? 'grid' : 'none';
					}
				}),
				h('button', {
					class: 'tbat-btn tbat-btn--ghost',
					type: 'button',
					text: 'الكلمة التالية →',
					onclick: function () { nextCard(); }
				})
			]);
			stage.appendChild(navRow);

			function processSM2(grade) {
				// SM-2 Implementation
				var now = Date.now();
				var ef = meta.ef || 2.5;
				var rep = meta.rep || 0;
				var interval = meta.interval || 0;

				if (grade < 3) {
					// Failed recall
					rep = 0;
					interval = 1;
					meta.state = 'hard';
				} else {
					// Successful recall
					if (rep === 0) interval = 1;
					else if (rep === 1) interval = 3;
					else interval = Math.round(interval * ef);

					if (grade === 5) interval = Math.round(interval * 1.3);
					rep++;
					meta.state = interval >= 6 ? 'mastered' : 'learning';
				}

				// Update Ease Factor (EF' = EF + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)))
				ef = ef + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
				if (ef < 1.3) ef = 1.3;

				meta.ef = ef;
				meta.rep = rep;
				meta.interval = interval;
				meta.due = now + (interval * 86400000); // interval in milliseconds

				saveCardMeta(wordItem.w, meta);
				updateStats();
				nextCard();
			}

			function nextCard() {
				currentIndex++;
				if (currentIndex >= deck.length) currentIndex = 0;
				isFlipped = false;
				renderCard();
			}
		}
	}

	/* ==========================================================================
	   TOOL 2: TOEFL WRITING SIMULATOR (Email 7m & Academic Discussion 10m)
	   ========================================================================== */
	function toolWriting(root) {
		root.innerHTML = '';
		var card = h('div', { class: 'tbat-card' });
		root.appendChild(card);

		// State
		var currentTask = 'email'; // email (420s) or discussion (600s)
		var currentMode = 'exam'; // exam (strict countdown) or practice (with pause)
		var totalSeconds = 420;
		var remainingSeconds = 420;
		var timerInterval = null;
		var isRunning = false;
		var targetEndTime = null;
		var promptData = null;

		// Task selector
		var taskSel = h('select', { class: 'tbat-input', onchange: function () { switchTask(this.value); } }, [
			h('option', { value: 'email', text: '1. كتابة بريد إلكتروني — Write an Email (7 دقائق)' }),
			h('option', { value: 'discussion', text: '2. نقاش أكاديمي — Academic Discussion (10 دقائق)' })
		]);

		// Mode selector
		var modeSel = h('select', { class: 'tbat-input', onchange: function () { currentMode = this.value; resetSimulator(); } }, [
			h('option', { value: 'exam', text: 'وضع الاختبار الرسمي (مؤقت متواصل دون إيقاف)' }),
			h('option', { value: 'practice', text: 'وضع التدريب الحر (مع إمكانية الإيقاف المؤقت)' })
		]);

		var toolbar = h('div', { class: 'tbat-toolbar' }, [
			h('div', { style: 'flex:1;min-width:220px;' }, [h('label', { class: 'tbat-label' }, ['نوع مهمة الكتابة', taskSel])]),
			h('div', { style: 'flex:1;min-width:220px;' }, [h('label', { class: 'tbat-label' }, ['نظام التوقيت', modeSel])])
		]);
		card.appendChild(toolbar);

		// Container for Prompt and Editor
		var appArea = h('div');
		card.appendChild(appArea);

		// History drawer container
		var historyDrawer = h('div', { style: 'margin-top:28px;border-top:1px solid var(--t-line);padding-top:18px;' });
		card.appendChild(historyDrawer);

		switchTask('email');
		renderHistory();

		function switchTask(task) {
			currentTask = task;
			totalSeconds = task === 'email' ? 420 : 600;
			resetSimulator();
		}

		function resetSimulator() {
			clearInterval(timerInterval);
			isRunning = false;
			remainingSeconds = totalSeconds;
			targetEndTime = null;

			// Pick prompt
			var prompts = (D.writing && D.writing[currentTask]) || [];
			promptData = prompts[Math.floor(Math.random() * prompts.length)] || {};

			renderApp();
		}

		function renderApp() {
			appArea.innerHTML = '';

			// 1. Prompt Display Box
			var promptCard = h('div', {
				class: 'tbat-card',
				style: 'background:#F8FAFC;border:1px solid #CBD5E1;margin-bottom:18px;'
			});

			if (currentTask === 'email') {
				promptCard.appendChild(h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
					h('span', { class: 'tbat-chip', text: 'مهمة البريد الإلكتروني • 7 دقائق' }),
					h('span', { style: 'font-weight:700;color:var(--t-muted);font-size:0.88rem;', text: 'الهدف: 80–120 كلمة' })
				]));
				promptCard.appendChild(h('div', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-family:sans-serif;' }, [
					h('p', { style: 'font-weight:700;color:#1E293B;margin-bottom:6px;', text: 'To: ' + (promptData.to || 'Professor') }),
					h('p', { style: 'font-size:1.02rem;color:#334155;line-height:1.6;', text: promptData.situation }),
					h('p', { style: 'font-weight:700;color:#0F172A;margin:12px 0 6px 0;', text: 'In your email, make sure to:' }),
					h('ul', { style: 'margin:0 0 12px 20px;color:#334155;line-height:1.6;' }, (promptData.points || []).map(function (pt) {
						return h('li', { text: pt });
					}))
				]));
			} else {
				promptCard.appendChild(h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
					h('span', { class: 'tbat-chip', text: 'مهمة النقاش الأكاديمي • 10 دقائق' }),
					h('span', { style: 'font-weight:700;color:var(--t-muted);font-size:0.88rem;', text: 'الهدف: 100+ كلمة' })
				]));
				promptCard.appendChild(h('div', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-family:sans-serif;' }, [
					h('div', { style: 'background:#FFFFFF;border:1px solid #E2E8F0;padding:14px;border-radius:10px;margin-bottom:12px;' }, [
						h('p', { style: 'font-weight:800;color:#172D4B;margin-bottom:4px;', text: promptData.professor + ' (Instructor):' }),
						h('p', { style: 'font-size:1.02rem;line-height:1.6;color:#334155;', text: promptData.prompt })
					]),
					h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px;' }, (promptData.posts || []).map(function (post) {
						return h('div', { style: 'background:#FFFFFF;border:1px solid #E2E8F0;padding:12px;border-radius:10px;' }, [
							h('p', { style: 'font-weight:700;color:#0F766E;margin-bottom:4px;', text: post.student + ':' }),
							h('p', { style: 'font-size:0.92rem;line-height:1.5;color:#475569;', text: post.text })
						]);
					}))
				]));
			}
			appArea.appendChild(promptCard);

			// 2. Timer & Controls Header
			var timerEl = h('span', { class: 'tbat-timer', text: fmtTime(remainingSeconds) });
			var wordBadge = h('span', { class: 'tbat-word-badge', text: '0 كلمة' });

			var startBtn = h('button', {
				class: 'tbat-btn',
				type: 'button',
				text: isRunning ? 'المؤقت يعمل…' : 'ابدأ الكتابة والمؤقت',
				disabled: isRunning,
				onclick: startTimer
			});

			var pauseBtn = h('button', {
				class: 'tbat-btn tbat-btn--ghost',
				type: 'button',
				text: 'إيقاف مؤقت',
				disabled: !isRunning || currentMode === 'exam',
				style: currentMode === 'exam' ? 'display:none;' : '',
				onclick: pauseTimer
			});

			var submitBtn = h('button', {
				class: 'tbat-btn tbat-btn--ghost',
				type: 'button',
				text: 'تسليم المسودة',
				onclick: submitWriting
			});

			var newPromptBtn = h('button', {
				class: 'tbat-btn tbat-btn--ghost',
				type: 'button',
				text: 'سؤال آخر 🔄',
				onclick: resetSimulator
			});

			var timerBox = h('div', { class: 'tbat-timer-box' }, [
				h('div', { style: 'display:flex;align-items:center;gap:14px;' }, [timerEl, wordBadge]),
				h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [startBtn, pauseBtn, submitBtn, newPromptBtn])
			]);
			appArea.appendChild(timerBox);

			// 3. Editor Textarea
			var savedDraft = store('draft_' + currentTask) || '';
			var editor = h('textarea', {
				class: 'tbat-editor-area',
				placeholder: 'ابدأ بكتابة إجابتك باللغة الإنجليزية هنا... (يتم الحفظ التلقائي في المتصفح)',
				oninput: function () {
					var count = countWords(this.value);
					var target = currentTask === 'email' ? 80 : 100;
					wordBadge.textContent = count + ' كلمة';
					if (count >= target) wordBadge.classList.add('is-good');
					else wordBadge.classList.remove('is-good');
					store('draft_' + currentTask, this.value);

					// Auto-start timer on first keypress if not running
					if (!isRunning && remainingSeconds === totalSeconds && this.value.trim().length > 0) {
						startTimer();
					}
				}
			});
			editor.value = savedDraft;
			if (savedDraft) {
				var initCount = countWords(savedDraft);
				wordBadge.textContent = initCount + ' كلمة';
				if (initCount >= (currentTask === 'email' ? 80 : 100)) wordBadge.classList.add('is-good');
			}
			appArea.appendChild(editor);

			// Helper functions for timer
			function startTimer() {
				if (isRunning) return;
				isRunning = true;
				startBtn.disabled = true;
				startBtn.textContent = 'المؤقت يعمل…';
				pauseBtn.disabled = false;
				editor.disabled = false;
				editor.focus();

				targetEndTime = Date.now() + (remainingSeconds * 1000);

				timerInterval = setInterval(function () {
					var now = Date.now();
					remainingSeconds = Math.max(0, Math.round((targetEndTime - now) / 1000));
					timerEl.textContent = fmtTime(remainingSeconds);

					if (remainingSeconds <= 60) {
						timerEl.classList.add('is-urgent');
					} else {
						timerEl.classList.remove('is-urgent');
					}

					if (remainingSeconds <= 0) {
						clearInterval(timerInterval);
						isRunning = false;
						editor.disabled = true;
						submitWriting(true);
					}
				}, 500);
			}

			function pauseTimer() {
				if (!isRunning) return;
				clearInterval(timerInterval);
				isRunning = false;
				startBtn.disabled = false;
				startBtn.textContent = 'استئناف';
				pauseBtn.disabled = true;
			}

			function submitWriting(isTimeUp) {
				clearInterval(timerInterval);
				isRunning = false;
				editor.disabled = true;

				var finalWords = countWords(editor.value);
				var submission = {
					task: currentTask,
					date: new Date().toLocaleDateString('ar-MA', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
					wordCount: finalWords,
					text: editor.value,
					prompt: currentTask === 'email' ? promptData.situation : promptData.prompt
				};

				// Save to history
				var hist = store('writing_history') || [];
				hist.unshift(submission);
				if (hist.length > 20) hist = hist.slice(0, 20);
				store('writing_history', hist);
				store('draft_' + currentTask, ''); // clear draft

				renderSubmissionReport(submission, Boolean(isTimeUp));
				renderHistory();
			}

			function renderSubmissionReport(sub, isAuto) {
				appArea.innerHTML = '';
				var reportCard = h('div', { class: 'tbat-card', style: 'border:2px solid var(--t-teal);' }, [
					h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:14px;' }, [
						h('span', { style: 'font-size:2rem;', text: isAuto ? '⏰' : '✅' }),
						h('h3', { style: 'margin:0;font-size:1.4rem;color:var(--t-navy);', text: isAuto ? 'انتهى الوقت المحدد للمهمة وتم تسليم النص!' : 'تم تسليم النص بنجاح!' })
					]),
					h('div', { class: 'tbat-stats-grid' }, [
						createStatBox(sub.wordCount, 'عدد الكلمات المكتوبة'),
						createStatBox(currentTask === 'email' ? '80–120' : '100+', 'الهدف الموصى به'),
						createStatBox(currentTask === 'email' ? '7 دقائق' : '10 دقائق', 'الوقت المخصص')
					]),
					h('h4', { style: 'margin:18px 0 8px 0;color:var(--t-navy);', text: 'النص المكتوب:' }),
					h('div', {
						style: 'background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:16px;direction:ltr;text-align:left;font-family:sans-serif;white-space:pre-wrap;line-height:1.7;',
						text: sub.text || '(لم تتم كتابة أي نص)'
					}),

					// Rubric self-assessment
					h('div', { style: 'background:#F0FDFA;border:1px solid #99F6E4;border-radius:12px;padding:16px;margin:20px 0;' }, [
						h('h4', { style: 'margin:0 0 10px 0;color:#0F766E;', text: 'قائمة التقييم الذاتي لمعايير تصحيح TOEFL الرسمية (Scoring Rubric):' }),
						h('ul', { style: 'margin:0;padding-right:20px;line-height:1.8;color:#134E4A;' }, [
							h('li', { text: '1. إنجاز المهمة (Task Completion): هل أجبت بدقة على كافة النقاط المطلوبة دون الخروج عن الموضوع؟' }),
							h('li', { text: '2. التنظيم والترابط (Coherence): هل استخدمت أدوات الربط (Furthermore, In addition, Consequently) بسلاسة؟' }),
							h('li', { text: '3. التنوع المعجمي (Vocabulary): هل تجنبت تكرار الكلمات واستخدمت مفردات أكاديمية دقيقة؟' }),
							h('li', { text: '4. السلامة النحوية (Grammar): هل راعيت توافق الفاعل والفعل وتنوع تراكيب الجمل البسيطة والمركبة؟' }),
							h('li', { text: '5. تطور الأفكار (Development): هل قدمت أسباباً وأمثلة واقعية ملموسة لدعم رأيك؟' })
						])
					]),

					h('div', { class: 'tbat-actions tbat-actions--center' }, [
						h('button', {
							class: 'tbat-btn',
							type: 'button',
							text: 'كتابة نص جديد ✍️',
							onclick: resetSimulator
						}),
						promptData.sample_high_score ? h('button', {
							class: 'tbat-btn tbat-btn--ghost',
							type: 'button',
							text: 'عرض نموذج إجابة احترافي (High-Score Sample)',
							onclick: function () {
								alert('نموذج إجابة عالي التقييم:\n\n' + promptData.sample_high_score);
							}
						}) : null
					])
				]);
				appArea.appendChild(reportCard);
			}
		}

		function renderHistory() {
			var hist = store('writing_history') || [];
			historyDrawer.innerHTML = '';
			if (!hist.length) return;

			var head = h('h4', { style: 'margin:0 0 12px 0;color:var(--t-navy);', text: 'سجل محاولات الكتابة السابقة (' + hist.length + ' محاولة محفوظة):' });
			historyDrawer.appendChild(head);

			var list = h('div', { style: 'display:flex;flex-direction:column;gap:10px;' });
			hist.forEach(function (item, idx) {
				var itemCard = h('div', {
					style: 'background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;'
				}, [
					h('div', null, [
						h('strong', { style: 'color:var(--t-navy);', text: (item.task === 'email' ? '✉️ Write an Email' : '💬 Academic Discussion') + ' • ' + item.wordCount + ' كلمة' }),
						h('span', { style: 'display:block;font-size:0.82rem;color:var(--t-muted);margin-top:2px;', text: item.date })
					]),
					h('div', { style: 'display:flex;gap:6px;' }, [
						h('button', {
							class: 'tbat-btn tbat-btn--ghost',
							style: 'font-size:0.85rem;padding:4px 10px;',
							type: 'button',
							text: 'عرض النص',
							onclick: function () {
								alert('نص المحاولة (' + item.wordCount + ' كلمة):\n\n' + item.text);
							}
						}),
						h('button', {
							class: 'tbat-btn tbat-btn--ghost',
							style: 'font-size:0.85rem;padding:4px 10px;',
							type: 'button',
							text: 'نسخ',
							onclick: function () {
								if (navigator.clipboard) {
									navigator.clipboard.writeText(item.text);
									alert('تم نسخ النص إلى الحافظة!');
								}
							}
						})
					])
				]);
				list.appendChild(itemCard);
			});
			historyDrawer.appendChild(list);
		}
	}

	/* ==========================================================================
	   TOOL 3: BUILD A SENTENCE (Drag & Drop + Tap/Click + Grammar Lessons)
	   ========================================================================== */
	function toolSentence(root) {
		var allItems = D.sentence || [];
		var currentLevel = 'all'; // all, beginner, intermediate, advanced
		var items = [];
		var currentIndex = 0;
		var score = 0;
		var streak = 0;
		var selectedChips = [];
		var availablePool = [];
		var isChecked = false;

		// LocalStorage progress
		var progressData = store('sentence_progress') || { solved: {}, bestStreak: 0 };

		root.innerHTML = '';
		var card = h('div', { class: 'tbat-card' });
		root.appendChild(card);

		// Toolbar: Level selector
		var levelTabs = h('div', { class: 'tbat-tabs' }, [
			createLevelTab('all', 'جميع المستويات (30 تمريناً)'),
			createLevelTab('beginner', 'مبتدئ (10)'),
			createLevelTab('intermediate', 'متوسط (10)'),
			createLevelTab('advanced', 'متقدم (10)')
		]);

		function createLevelTab(lvl, lbl) {
			return h('button', {
				class: 'tbat-tab' + (currentLevel === lvl ? ' is-active' : ''),
				type: 'button',
				text: lbl,
				onclick: function () {
					currentLevel = lvl;
					levelTabs.querySelectorAll('.tbat-tab').forEach(function (btn) { btn.classList.remove('is-active'); });
					this.classList.add('is-active');
					initExercises();
				}
			});
		}

		card.appendChild(levelTabs);

		// Stage area
		var stage = h('div');
		card.appendChild(stage);

		initExercises();

		function initExercises() {
			if (currentLevel === 'all') items = allItems.slice();
			else items = allItems.filter(function (x) { return x.level === currentLevel; });

			items = shuffle(items);
			currentIndex = 0;
			score = 0;
			streak = 0;
			renderExercise();
		}

		function renderExercise() {
			stage.innerHTML = '';
			if (!items.length) {
				stage.appendChild(h('p', { class: 'tbat-warn', text: 'لا توجد تمارين في هذا المستوى حالياً.' }));
				return;
			}
			if (currentIndex >= items.length) {
				return renderCompletion();
			}

			var ex = items[currentIndex];
			isChecked = false;
			selectedChips = [];

			// Prepare pool with unique IDs
			availablePool = ex.chunks.map(function (chunk, idx) {
				return { id: idx + '-' + chunk, text: chunk };
			});
			availablePool = shuffle(availablePool);

			// Progress bar & Score
			var progWrap = h('div', { style: 'margin-bottom:16px;' }, [
				h('div', { style: 'display:flex;justify-content:space-between;font-size:0.88rem;color:var(--t-muted);font-weight:700;' }, [
					h('span', { text: 'السؤال ' + (currentIndex + 1) + ' من ' + items.length + ' (' + ex.level_name + ')' }),
					h('span', { text: 'النقاط: ' + score + ' • التتابع الحالي: ' + streak + ' 🔥' })
				]),
				h('div', { class: 'tbat-progress-bar' }, [h('div', { class: 'tbat-progress-bar__fill', style: 'width:' + ((currentIndex / items.length) * 100) + '%' })])
			]);
			stage.appendChild(progWrap);

			// Context Dialog
			var dialogBox = h('div', {
				style: 'background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-bottom:16px;'
			}, [
				h('p', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-size:1.05rem;color:#1E293B;margin:0 0 8px 0;' }, [
					h('b', { style: 'color:var(--t-teal-d);', text: 'Speaker A: ' }), ex.a
				]),
				h('p', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-size:1.05rem;color:#1E293B;margin:0;' }, [
					h('b', { style: 'color:var(--t-navy);', text: 'Speaker B: ' }), (ex.pre ? ex.pre + ' ' : ''),
					h('span', { style: 'font-weight:800;color:var(--t-teal);', text: '[ ... قم بترتيب الكلمات هنا ... ]' }),
					(ex.post ? ' ' + ex.post : '')
				])
			]);
			stage.appendChild(dialogBox);

			// Answer Slots Container (Drag target + Tap target)
			var slotsLabel = h('div', { style: 'font-weight:700;color:var(--t-navy);margin-bottom:4px;', text: 'منطقة بناء الجملة (اسحب الكلمات إلى هنا أو اضغط عليها للترتيب):' });
			var slotsBox = h('div', { class: 'tbat-slots', 'aria-label': 'الكلمات المختارة' });

			// HTML5 Drag and drop handlers for slotsBox
			slotsBox.addEventListener('dragover', function (e) {
				e.preventDefault();
				slotsBox.classList.add('is-dragover');
			});
			slotsBox.addEventListener('dragleave', function () {
				slotsBox.classList.remove('is-dragover');
			});
			slotsBox.addEventListener('drop', function (e) {
				e.preventDefault();
				slotsBox.classList.remove('is-dragover');
				var chunkId = e.dataTransfer.getData('text/plain');
				moveChipToSlots(chunkId);
			});

			stage.appendChild(slotsLabel);
			stage.appendChild(slotsBox);

			// Available Pool Container
			var poolLabel = h('div', { style: 'font-weight:700;color:var(--t-muted);margin:14px 0 4px 0;', text: 'الكلمات المتاحة:' });
			var poolBox = h('div', { class: 'tbat-pool', 'aria-label': 'مستودع الكلمات المتاحة' });
			stage.appendChild(poolLabel);
			stage.appendChild(poolBox);

			// Feedback container
			var feedbackBox = h('div', { 'aria-live': 'polite' });
			stage.appendChild(feedbackBox);

			// Action Buttons
			var checkBtn = h('button', {
				class: 'tbat-btn',
				type: 'button',
				text: 'تحقق من الإجابة ✓',
				onclick: checkAnswer
			});
			var clearBtn = h('button', {
				class: 'tbat-btn tbat-btn--ghost',
				type: 'button',
				text: 'مسح وإعادة المحاولة ↺',
				onclick: function () {
					selectedChips = [];
					availablePool = ex.chunks.map(function (c, i) { return { id: i + '-' + c, text: c }; });
					availablePool = shuffle(availablePool);
					feedbackBox.innerHTML = '';
					updateChipsDOM();
				}
			});
			var skipBtn = h('button', {
				class: 'tbat-btn tbat-btn--ghost',
				type: 'button',
				text: 'تخطي السؤال →',
				onclick: function () {
					streak = 0;
					currentIndex++;
					renderExercise();
				}
			});

			var actionsBox = h('div', { class: 'tbat-actions' }, [checkBtn, clearBtn, skipBtn]);
			stage.appendChild(actionsBox);

			updateChipsDOM();

			function moveChipToSlots(id) {
				if (isChecked) return;
				var idx = availablePool.findIndex(function (c) { return c.id === id; });
				if (idx !== -1) {
					var item = availablePool.splice(idx, 1)[0];
					selectedChips.push(item);
					updateChipsDOM();
				}
			}

			function moveChipToPool(id) {
				if (isChecked) return;
				var idx = selectedChips.findIndex(function (c) { return c.id === id; });
				if (idx !== -1) {
					var item = selectedChips.splice(idx, 1)[0];
					availablePool.push(item);
					updateChipsDOM();
				}
			}

			function updateChipsDOM() {
				slotsBox.innerHTML = '';
				poolBox.innerHTML = '';

				if (!selectedChips.length) {
					slotsBox.appendChild(h('span', { style: 'color:#94A3B8;font-style:italic;', text: 'اضغط على الكلمات بالأسفل أو اسحبها إلى هنا لبناء الجملة...' }));
				} else {
					selectedChips.forEach(function (c) {
						var chip = h('span', {
							class: 'tbat-chip tbat-chip--slotted',
							text: c.text,
							title: 'اضغط لإعادتها للأسفل',
							onclick: function () { moveChipToPool(c.id); }
						});
						slotsBox.appendChild(chip);
					});
				}

				availablePool.forEach(function (c) {
					var chip = h('span', {
						class: 'tbat-chip',
						draggable: true,
						text: c.text,
						title: 'اضغط لإضافتها لمنطقة الإجابة',
						onclick: function () { moveChipToSlots(c.id); },
						ondragstart: function (e) {
							chip.classList.add('is-dragging');
							e.dataTransfer.setData('text/plain', c.id);
						},
						ondragend: function () {
							chip.classList.remove('is-dragging');
						}
					});
					poolBox.appendChild(chip);
				});
			}

			function checkAnswer() {
				if (isChecked) return;
				var userSentence = selectedChips.map(function (c) { return c.text; }).join(' ').trim();
				if (!userSentence) {
					alert('يرجى اختيار الكلمات أولاً لتركيب الجملة.');
					return;
				}

				isChecked = true;
				checkBtn.disabled = true;
				var targetSentence = ex.answer.trim();
				var isCorrect = userSentence.toLowerCase() === targetSentence.toLowerCase();

				feedbackBox.innerHTML = '';

				if (isCorrect) {
					score += 10;
					streak++;
					if (streak > (progressData.bestStreak || 0)) progressData.bestStreak = streak;
					progressData.solved[ex.id] = true;
					store('sentence_progress', progressData);

					feedbackBox.appendChild(h('div', { class: 'tbat-feedback tbat-feedback--correct' }, [
						h('h4', { style: 'margin:0 0 6px 0;color:#15803D;', text: '🎉 إجابة صحيحة وممتازة! (+10 نقاط)' }),
						h('p', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-weight:700;margin:0 0 6px 0;', text: '“' + (ex.pre ? ex.pre + ' ' : '') + targetSentence + (ex.post ? ' ' + ex.post : '') + '”' }),
						h('p', { style: 'margin:0;font-size:0.95rem;', text: 'القاعدة: ' + ex.grammar_note })
					]));
				} else {
					streak = 0;
					feedbackBox.appendChild(h('div', { class: 'tbat-feedback tbat-feedback--incorrect' }, [
						h('h4', { style: 'margin:0 0 6px 0;color:#B91C1C;', text: '❌ ترتيب غير صحيح. إليك الصياغة السليمة وتحليل القاعدة:' }),
						h('p', { dir: 'ltr', lang: 'en', style: 'text-align:left;font-weight:700;margin:0 0 8px 0;color:#0F172A;', text: 'الصحيح: “' + (ex.pre ? ex.pre + ' ' : '') + targetSentence + (ex.post ? ' ' + ex.post : '') + '”' }),
						h('div', { style: 'background:#FFFFFF;border-right:4px solid #DC2626;padding:10px 14px;border-radius:6px;margin-top:6px;' }, [
							h('strong', { style: 'color:#991B1B;', text: 'محور القاعدة النحوية: ' + ex.grammar_topic }),
							h('p', { style: 'margin:4px 0 0 0;font-size:0.95rem;color:#334155;line-height:1.6;', text: ex.grammar_note })
						])
					]));
				}

				// Next button
				actionsBox.innerHTML = '';
				actionsBox.appendChild(h('button', {
					class: 'tbat-btn',
					type: 'button',
					text: 'التمرين التالي ←',
					onclick: function () {
						currentIndex++;
						renderExercise();
					}
				}));
			}

			function renderCompletion() {
				stage.innerHTML = '';
				var compCard = h('div', { class: 'tbat-card', style: 'text-align:center;padding:32px 20px;' }, [
					h('div', { style: 'font-size:3rem;', text: '🏆' }),
					h('h3', { style: 'margin:12px 0 6px 0;color:var(--t-navy);', text: 'أحسنت! أكملت جميع تمارين ' + (currentLevel === 'all' ? 'المستويات' : 'مستوى ' + currentLevel) }),
					h('p', { style: 'color:var(--t-muted);margin:0 0 20px 0;', text: 'مجموع النقاط: ' + score + ' • أعلى تتابع إجابات صحيحة: ' + (progressData.bestStreak || streak) }),
					h('div', { class: 'tbat-actions tbat-actions--center' }, [
						h('button', {
							class: 'tbat-btn',
							type: 'button',
							text: 'إعادة التدريب مجدداً ↺',
							onclick: initExercises
						})
					])
				]);
				stage.appendChild(compCard);
			}
		}
	}

	/* ==========================================================================
	   TOOL 4: TOEFL SCORE CONVERTER (Official ETS Concordance Tables)
	   ========================================================================== */
	function toolScore(root) {
		var S = D.score || {};
		var overallBands = S.overall || [];
		var sectionBands = S.sections || {};

		root.innerHTML = '';
		var card = h('div', { class: 'tbat-card' });
		root.appendChild(card);

		// Mode tabs
		var activeMode = 'overall'; // overall, sections, composite, table
		var tabs = h('div', { class: 'tbat-tabs' }, [
			createModeTab('overall', 'محوّل الدرجة الكلية (1.0–6.0)'),
			createModeTab('sections', 'محوّل الأقسام الأربعة الفردية'),
			createModeTab('composite', 'حاسبة المعدل العام من الأقسام'),
			createModeTab('table', 'جدول المطابقة الرسمي الكامل من ETS')
		]);

		function createModeTab(mode, lbl) {
			return h('button', {
				class: 'tbat-tab' + (activeMode === mode ? ' is-active' : ''),
				type: 'button',
				text: lbl,
				onclick: function () {
					activeMode = mode;
					tabs.querySelectorAll('.tbat-tab').forEach(function (btn) { btn.classList.remove('is-active'); });
					this.classList.add('is-active');
					renderMode();
				}
			});
		}

		card.appendChild(tabs);

		var viewArea = h('div');
		card.appendChild(viewArea);

		// Official ETS Citation Note
		var citeNote = h('div', { class: 'tbat-cite-badge' }, [
			h('span', { text: '📌 المصدر الرسمي: جداول المطابقة المعتمدة صادرة عن مؤسسة ' }),
			h('a', { href: S.source_url || 'https://www.ets.org/toefl/institutions/ibt/score-scale-update.html', target: '_blank', rel: 'noopener', text: 'ETS TOEFL Score Scale Update' }),
			h('span', { text: ' — هذه الدرجات تمثل مطابقة معيارية رسمية وليست ضماناً لشروط القبول في كل جامعة.' })
		]);
		card.appendChild(citeNote);

		renderMode();

		function renderMode() {
			viewArea.innerHTML = '';
			if (activeMode === 'overall') renderOverallMode();
			else if (activeMode === 'sections') renderSectionsMode();
			else if (activeMode === 'composite') renderCompositeMode();
			else if (activeMode === 'table') renderTableMode();
		}

		// 1. Overall Score Mode
		function renderOverallMode() {
			var selectedScore = 5.0;

			var scoreSelect = h('select', {
				class: 'tbat-input',
				style: 'font-weight:800;font-size:1.15rem;',
				onchange: function () { selectedScore = parseFloat(this.value); updateDisplay(); }
			});
			for (var sc = 6.0; sc >= 1.0; sc -= 0.5) {
				scoreSelect.appendChild(h('option', { value: sc, text: sc.toFixed(1), selected: sc === selectedScore }));
			}

			var displayBox = h('div');
			viewArea.appendChild(h('div', { style: 'max-width:320px;margin-bottom:18px;' }, [
				h('label', { class: 'tbat-label' }, ['اختر درجتك في اختبار TOEFL الجديد (1.0 إلى 6.0):', scoreSelect])
			]));
			viewArea.appendChild(displayBox);

			updateDisplay();

			function updateDisplay() {
				displayBox.innerHTML = '';
				var match = overallBands.find(function (b) { return b.new === selectedScore; }) || overallBands[0];

				var res = h('div', { class: 'tbat-result' }, [
					h('div', { class: 'tbat-result__big' }, [
						h('span', { class: 'tbat-result__label', text: 'الدرجة الجديدة الكلية' }),
						h('strong', { text: selectedScore.toFixed(1) })
					]),
					h('dl', { class: 'tbat-result__grid' }, [
						h('dt', { text: 'مستوى CEFR الأوروبي' }), h('dd', null, [en(match.cefr)]),
						h('dt', { text: 'ما يعادلها في سلم 120 القديم' }), h('dd', { text: match.old_range + ' من 120' }),
						h('dt', { text: 'ما يعادلها في اختبار IELTS' }), h('dd', { text: match.ielts }),
						h('dt', { text: 'الوصف الأكاديمي المعتمد' }), h('dd', { style: 'font-weight:600;color:#334155;', text: match.desc })
					])
				]);
				displayBox.appendChild(res);
			}
		}

		// 2. Individual Section Mode
		function renderSectionsMode() {
			var currentSec = 'reading';
			var currentSecScore = 5.0;

			var secSelect = h('select', {
				class: 'tbat-input',
				onchange: function () { currentSec = this.value; updateSecDisplay(); }
			}, [
				h('option', { value: 'reading', text: 'قسم القراءة (Reading)' }),
				h('option', { value: 'listening', text: 'قسم الاستماع (Listening)' }),
				h('option', { value: 'speaking', text: 'قسم التحدث (Speaking)' }),
				h('option', { value: 'writing', text: 'قسم الكتابة (Writing)' })
			]);

			var secScoreSelect = h('select', {
				class: 'tbat-input',
				style: 'font-weight:800;font-size:1.15rem;',
				onchange: function () { currentSecScore = parseFloat(this.value); updateSecDisplay(); }
			});
			for (var sc = 6.0; sc >= 1.0; sc -= 0.5) {
				secScoreSelect.appendChild(h('option', { value: sc, text: sc.toFixed(1), selected: sc === currentSecScore }));
			}

			var displayBox = h('div');
			viewArea.appendChild(h('div', { class: 'tbat-toolbar' }, [
				h('div', { style: 'flex:1;min-width:200px;' }, [h('label', { class: 'tbat-label' }, ['اختر القسم الأكاديمي', secSelect])]),
				h('div', { style: 'flex:1;min-width:200px;' }, [h('label', { class: 'tbat-label' }, ['درجة القسم (1.0 إلى 6.0)', secScoreSelect])])
			]));
			viewArea.appendChild(displayBox);

			updateSecDisplay();

			function updateSecDisplay() {
				displayBox.innerHTML = '';
				var list = sectionBands[currentSec] || [];
				var match = list.find(function (b) { return b.new === currentSecScore; }) || list[0];

				var res = h('div', { class: 'tbat-result' }, [
					h('div', { class: 'tbat-result__big' }, [
						h('span', { class: 'tbat-result__label', text: 'درجة القسم' }),
						h('strong', { text: currentSecScore.toFixed(1) })
					]),
					h('dl', { class: 'tbat-result__grid' }, [
						h('dt', { text: 'مستوى CEFR للقسم' }), h('dd', null, [en(match.cefr)]),
						h('dt', { text: 'ما يعادلها في سلم 30 القديم' }), h('dd', { text: match.old_range + ' من 30' }),
						h('dt', { text: 'ملاحظة الفروق' }), h('dd', { style: 'font-weight:600;color:#334155;', text: 'تختلف جداول مطابقة الأقسام الفردية عن جدول الدرجة الكلية وفق معايير ETS.' })
					])
				]);
				displayBox.appendChild(res);
			}
		}

		// 3. Composite Calculator Mode
		function renderCompositeMode() {
			var scores = { reading: 5.0, listening: 5.0, speaking: 4.5, writing: 4.5 };

			function makeSecInput(secKey, label) {
				var s = h('select', {
					class: 'tbat-input',
					onchange: function () { scores[secKey] = parseFloat(this.value); updateCalc(); }
				});
				for (var sc = 6.0; sc >= 1.0; sc -= 0.5) {
					s.appendChild(h('option', { value: sc, text: sc.toFixed(1), selected: sc === scores[secKey] }));
				}
				return h('div', { style: 'flex:1;min-width:140px;' }, [h('label', { class: 'tbat-label' }, [label, s])]);
			}

			var inputsGrid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:12px;margin-bottom:20px;' }, [
				makeSecInput('reading', 'القراءة (Reading)'),
				makeSecInput('listening', 'الاستماع (Listening)'),
				makeSecInput('speaking', 'التحدث (Speaking)'),
				makeSecInput('writing', 'الكتابة (Writing)')
			]);

			var resultBox = h('div');
			viewArea.appendChild(inputsGrid);
			viewArea.appendChild(resultBox);

			updateCalc();

			function updateCalc() {
				resultBox.innerHTML = '';
				var sum = scores.reading + scores.listening + scores.speaking + scores.writing;
				var rawAvg = sum / 4.0;
				// Round to nearest 0.5 step
				var rounded = Math.round(rawAvg * 2) / 2;

				var match = overallBands.find(function (b) { return b.new === rounded; }) || overallBands[0];

				var res = h('div', { class: 'tbat-result' }, [
					h('div', { class: 'tbat-result__big' }, [
						h('span', { class: 'tbat-result__label', text: 'الدرجة الكلية المحتسبة' }),
						h('strong', { text: rounded.toFixed(1) }),
						h('span', { style: 'font-size:0.8rem;color:var(--t-muted);display:block;margin-top:2px;', text: '(المتوسط الحسابي: ' + rawAvg.toFixed(2) + ')' })
					]),
					h('dl', { class: 'tbat-result__grid' }, [
						h('dt', { text: 'مستوى CEFR المقابل' }), h('dd', null, [en(match.cefr)]),
						h('dt', { text: 'الدرجة التقديرية من 120' }), h('dd', { text: match.old_range + ' من 120' }),
						h('dt', { text: 'ما يعادلها في IELTS' }), h('dd', { text: match.ielts }),
						h('dt', { text: 'التقييم الأكاديمي' }), h('dd', { style: 'font-weight:600;color:#334155;', text: match.desc })
					])
				]);
				resultBox.appendChild(res);
			}
		}

		// 4. Full Table Mode
		function renderTableMode() {
			var tbl = h('table', { class: 'tbat-table' }, [
				h('thead', null, [
					h('tr', null, [
						h('th', { text: 'الدرجة الجديدة (1.0–6.0)' }),
						h('th', { text: 'مستوى CEFR' }),
						h('th', { text: 'الدرجة القديمة (0–120)' }),
						h('th', { text: 'ما يقابلها في IELTS' }),
						h('th', { text: 'الوصف الأكاديمي' })
					])
				]),
				h('tbody', null, overallBands.map(function (row) {
					return h('tr', null, [
						h('td', { style: 'font-weight:800;color:var(--t-teal-d);', text: row.new.toFixed(1) }),
						h('td', null, [en(row.cefr)]),
						h('td', { text: row.old_range }),
						h('td', { text: row.ielts }),
						h('td', { style: 'font-size:0.88rem;', text: row.desc })
					]);
				}))
			]);
			viewArea.appendChild(h('div', { class: 'tbat-table-wrap' }, [tbl]));
		}
	}

	/* ---------- Tool Initializer ---------- */
	var TOOLS = {
		vocab: toolVocab,
		writing: toolWriting,
		sentence: toolSentence,
		score: toolScore
	};

	function init() {
		document.querySelectorAll('[data-tbat-tool]').forEach(function (el) {
			var toolName = el.getAttribute('data-tbat-tool');
			var fn = TOOLS[toolName];
			if (fn) {
				try {
					fn(el);
				} catch (err) {
					el.innerHTML = '<p class="tbat-warn">حدث خطأ أثناء تشغيل الأداة التفاعلية. يرجى تحديث الصفحة.</p>';
					if (window.console) console.error('Error mounting ' + toolName + ':', err);
				}
			}
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
