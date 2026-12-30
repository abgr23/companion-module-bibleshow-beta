'use strict'

const { combineRgb } = require('@companion-module/base')
const { STANDARD_BOOKS, getBookByNum, bookNumToUsfm } = require('./books')
const { TAMIL_BOOK_LABELS } = require('./tam_books')
const { getChapterCount, getVerseCount } = require('./verse_counts')
const { formatVerseSnippet } = require('./tsk')

const PICKER_SLOTS = 14 // 2 rows × 7 columns on Stream Deck XL
const FONT_STEPS = ['14', '16', '18', '24', '30', '44']

function getVersionMeta(instance, versionIdOrAbbr) {
	if (!instance || !instance.versionMap) return null
	const key = String(versionIdOrAbbr || '').trim()
	if (!key) return null
	if (instance.versionMap.has(key)) return instance.versionMap.get(key)
	const lower = key.toLowerCase()
	for (const v of instance.versionMap.values()) {
		if (String(v.id || '').toLowerCase() === lower || String(v.abbr || '').toLowerCase() === lower) {
			return v
		}
	}
	return null
}

function shouldUseTamilLabels(instance, versionOverride) {
	const pref = (instance.config && instance.config.labelLanguage) || 'auto'
	if (pref === 'tamil') return true
	if (pref === 'english') return false
	const verKey = versionOverride !== undefined ? versionOverride : (instance.state && instance.state.version) || ''
	const meta = getVersionMeta(instance, verKey)
	if (meta && meta.language) {
		return meta.language.toLowerCase() === 'tamil'
	}
	return String(verKey).toUpperCase().includes('TAM')
}

function formatBookLabel(instance, bookNum, versionOverride) {
	const num = Number(bookNum)
	const book = getBookByNum(num)
	const pref = (instance.config && instance.config.labelLanguage) || 'auto'
	const verKey =
		versionOverride !== undefined
			? versionOverride
			: (instance.state && (instance.state.version || instance.state.primary)) || ''
	const meta = getVersionMeta(instance, verKey)

	if (pref === 'tamil' && TAMIL_BOOK_LABELS[num]) {
		return TAMIL_BOOK_LABELS[num]
	}

	if (pref === 'auto' && meta && meta.language && meta.language.toLowerCase() !== 'english') {
		// Use live abbreviation straight from BibleShow `/api/v1/books` for any non-English Bible!
		const liveBooks = instance.booksByVersion && instance.booksByVersion.get(meta.id)
		if (liveBooks && book) {
			const match = liveBooks.find((b) => b.usfm === book.usfm)
			if (match && match.abbr) return match.abbr
		}
		if (meta.language.toLowerCase() === 'tamil' && TAMIL_BOOK_LABELS[num]) {
			return TAMIL_BOOK_LABELS[num]
		}
	}

	if (pref === 'auto' && shouldUseTamilLabels(instance, versionOverride) && TAMIL_BOOK_LABELS[num]) {
		return TAMIL_BOOK_LABELS[num]
	}

	return book ? getPickerShortBookLabel(book) : `#${num}`
}

function adjustFontSize(instance, baseSize) {
	const offset = Number(instance.fontOffset) || 0
	const baseIdx = FONT_STEPS.indexOf(String(baseSize))
	const startIdx = baseIdx >= 0 ? baseIdx : 2
	const nextIdx = Math.max(0, Math.min(FONT_STEPS.length - 1, startIdx + offset))
	return FONT_STEPS[nextIdx]
}

function getEffectiveButtonFontLabel(instance) {
	return adjustFontSize(instance, '18')
}

function getBookColor(bookNum) {
	if (bookNum <= 5) return { bgcolor: combineRgb(130, 100, 0), color: combineRgb(255, 255, 255) }
	if (bookNum <= 17) return { bgcolor: combineRgb(150, 72, 10), color: combineRgb(255, 255, 255) }
	if (bookNum <= 22) return { bgcolor: combineRgb(25, 105, 48), color: combineRgb(255, 255, 255) }
	if (bookNum <= 27) return { bgcolor: combineRgb(120, 40, 120), color: combineRgb(255, 255, 255) }
	if (bookNum <= 39) return { bgcolor: combineRgb(14, 108, 120), color: combineRgb(255, 255, 255) }
	if (bookNum <= 44) return { bgcolor: combineRgb(28, 76, 148), color: combineRgb(255, 255, 255) }
	if (bookNum <= 58) return { bgcolor: combineRgb(64, 58, 138), color: combineRgb(255, 255, 255) }
	if (bookNum <= 65) return { bgcolor: combineRgb(140, 44, 44), color: combineRgb(255, 255, 255) }
	return { bgcolor: combineRgb(105, 28, 118), color: combineRgb(255, 255, 255) }
}

function getPickerShortBookLabel(book) {
	const map = {
		1: 'Gen',
		2: 'Exo',
		3: 'Lev',
		4: 'Num',
		5: 'Deut',
		6: 'Josh',
		7: 'Judg',
		8: 'Ruth',
		9: '1 Sam',
		10: '2 Sam',
		11: '1 Kin',
		12: '2 Kin',
		13: '1 Chr',
		14: '2 Chr',
		15: 'Ezra',
		16: 'Neh',
		17: 'Esth',
		18: 'Job',
		19: 'Psa',
		20: 'Prov',
		21: 'Eccl',
		22: 'Song',
		23: 'Isa',
		24: 'Jer',
		25: 'Lam',
		26: 'Ezek',
		27: 'Dan',
		28: 'Hos',
		29: 'Joel',
		30: 'Amos',
		31: 'Obad',
		32: 'Jonah',
		33: 'Mic',
		34: 'Nah',
		35: 'Hab',
		36: 'Zeph',
		37: 'Hag',
		38: 'Zech',
		39: 'Mal',
		40: 'Matt',
		41: 'Mark',
		42: 'Luke',
		43: 'John',
		44: 'Acts',
		45: 'Rom',
		46: '1 Cor',
		47: '2 Cor',
		48: 'Gal',
		49: 'Eph',
		50: 'Phil',
		51: 'Col',
		52: '1 Th',
		53: '2 Th',
		54: '1 Tim',
		55: '2 Tim',
		56: 'Titus',
		57: 'Phlm',
		58: 'Heb',
		59: 'Jas',
		60: '1 Pet',
		61: '2 Pet',
		62: '1 Jn',
		63: '2 Jn',
		64: '3 Jn',
		65: 'Jude',
		66: 'Rev',
	}
	return map[book.num] || book.abbr
}

function getEffectiveChapterCount(instance, bookNum) {
	const usfm = bookNumToUsfm(bookNum)
	const activeVer = (instance.state && (instance.state.version || instance.state.primary)) || ''
	const liveBooks = instance.booksByVersion && activeVer ? instance.booksByVersion.get(activeVer) : null
	if (liveBooks && usfm) {
		const found = liveBooks.find((b) => b.usfm === usfm)
		if (found && Number(found.chapters) > 0) return Number(found.chapters)
	}
	return getChapterCount(bookNum) || 1
}

function getEffectiveVerseCount(instance, book, chapter) {
	if (
		instance.state &&
		instance.state.book === Number(book) &&
		instance.state.chapter === Number(chapter) &&
		instance.state.verseCount > 0
	) {
		return instance.state.verseCount
	}
	return getVerseCount(book, chapter) || 1
}

function getPickerTotalItems(instance) {
	const p = instance.picker
	if (p.mode === 'chapters') return getEffectiveChapterCount(instance, p.selectedBook)
	if (p.mode === 'verses') return getEffectiveVerseCount(instance, p.selectedBook, p.selectedChapter)
	return STANDARD_BOOKS.length
}

function getPickerTotalPages(instance) {
	return Math.max(1, Math.ceil(getPickerTotalItems(instance) / PICKER_SLOTS))
}

function clampPickerPage(instance) {
	const total = getPickerTotalPages(instance)
	if (instance.picker.page < 0) instance.picker.page = 0
	if (instance.picker.page >= total) instance.picker.page = total - 1
}

function ensurePickerFocusPage(instance, itemNumber) {
	const idx = Math.max(0, Number(itemNumber || 1) - 1)
	instance.picker.page = Math.floor(idx / PICKER_SLOTS)
	clampPickerPage(instance)
}

function getSlotInfo(instance, slotIndex, opts = {}) {
	const p = instance.picker
	const idx = p.page * PICKER_SLOTS + (Number(slotIndex) - 1)
	const total = getPickerTotalItems(instance)

	if (idx < 0 || idx >= total) {
		return {
			empty: true,
			value: 0,
			text: '',
			size: '14',
			bgcolor: combineRgb(18, 18, 22),
			color: combineRgb(90, 90, 90),
		}
	}

	const liveBook = instance.state.book || 0
	const liveChapter = instance.state.chapter || 0
	const liveVerse = instance.state.verse || 0
	const liveState = instance.state.state || 'idle'

	if (p.mode === 'books') {
		const book = STANDARD_BOOKS[idx]
		const baseColor = getBookColor(book.num)
		const isCurrentLiveBook = book.num === liveBook
		const isSelected = book.num === p.selectedBook

		let bgcolor = baseColor.bgcolor
		let color = baseColor.color
		if (isCurrentLiveBook && liveState === 'showing') {
			bgcolor = combineRgb(200, 0, 0)
			color = combineRgb(255, 255, 255)
		} else if (isCurrentLiveBook && liveState === 'frozen') {
			bgcolor = combineRgb(0, 145, 185)
			color = combineRgb(255, 255, 255)
		} else if (isSelected) {
			bgcolor = combineRgb(255, 200, 40)
			color = combineRgb(0, 0, 0)
		}

		return {
			empty: false,
			value: book.num,
			text: formatBookLabel(instance, book.num),
			size: adjustFontSize(instance, '18'),
			bgcolor,
			color,
		}
	}

	if (p.mode === 'chapters') {
		const chapter = idx + 1
		const isLiveCh = p.selectedBook === liveBook && chapter === liveChapter
		const isSelected = chapter === p.selectedChapter

		let bgcolor = combineRgb(88, 28, 108)
		let color = combineRgb(255, 255, 255)
		if (isLiveCh && liveState === 'showing') {
			bgcolor = combineRgb(200, 0, 0)
		} else if (isLiveCh && liveState === 'frozen') {
			bgcolor = combineRgb(0, 145, 185)
		} else if (isLiveCh && liveState === 'preview') {
			bgcolor = combineRgb(0, 125, 55)
		} else if (isSelected) {
			bgcolor = combineRgb(175, 90, 210)
		}

		return {
			empty: false,
			value: chapter,
			text: String(chapter),
			size: adjustFontSize(instance, '24'),
			bgcolor,
			color,
		}
	}

	const verse = idx + 1
	const isThisVerse =
		p.selectedBook === liveBook && p.selectedChapter === liveChapter && verse === liveVerse

	let bgcolor = combineRgb(14, 92, 92)
	let color = combineRgb(255, 255, 255)
	if (isThisVerse && liveState === 'showing') {
		bgcolor = combineRgb(200, 0, 0)
	} else if (isThisVerse && liveState === 'frozen') {
		bgcolor = combineRgb(0, 150, 195)
	} else if (isThisVerse && liveState === 'preview') {
		bgcolor = combineRgb(0, 130, 55)
	} else if (isThisVerse && liveState === 'playing') {
		bgcolor = combineRgb(140, 0, 160)
	}

	const showVerseText = opts.showVerseText !== false
	const snippetChars = Math.max(16, Math.min(120, Number(opts.snippetChars) || 40))
	let snippet = ''
	if (showVerseText && instance.client && typeof instance.client.getCachedVerseText === 'function') {
		const ver =
			(instance.config && instance.config.defaultVersion && instance.config.defaultVersion.trim()) ||
			(instance.state && (instance.state.primary || instance.state.version)) ||
			''
		const usfm = bookNumToUsfm(p.selectedBook)
		const cached = ver && usfm ? instance.client.getCachedVerseText(ver, usfm, p.selectedChapter, verse) : null
		if (cached && cached.text) {
			snippet = formatVerseSnippet(cached.text, snippetChars)
		}
	}

	const bookLabel = formatBookLabel(instance, p.selectedBook)
	const header = `${bookLabel} ${p.selectedChapter}:${verse}`

	return {
		empty: false,
		value: verse,
		text: snippet ? `${header}\n${snippet}` : String(verse),
		size: snippet ? 'auto' : adjustFontSize(instance, '24'),
		bgcolor,
		color,
	}
}

function getPickerVariables(instance) {
	const p = instance.picker
	const book = getBookByNum(p.selectedBook)
	const modeLabel = p.mode === 'books' ? 'BOOKS' : p.mode === 'chapters' ? 'CHAPTER' : 'VERSE'
	const totalPages = getPickerTotalPages(instance)

	const vars = {
		picker_mode: modeLabel,
		picker_page: `${p.page + 1}/${totalPages}`,
		picker_book: book ? book.name : '',
		picker_book_abbr: book ? formatBookLabel(instance, book.num) : '',
		picker_chapter: p.selectedChapter || 1,
		picker_tap_mode: p.tapMode === 'prv' ? 'PRV' : 'LIVE',
		font_size: getEffectiveButtonFontLabel(instance),
	}

	for (let i = 1; i <= PICKER_SLOTS; i++) {
		vars[`picker_slot_${i}`] = getSlotInfo(instance, i).text
	}

	return vars
}

module.exports = {
	PICKER_SLOTS,
	FONT_STEPS,
	getVersionMeta,
	shouldUseTamilLabels,
	formatBookLabel,
	adjustFontSize,
	getEffectiveButtonFontLabel,
	getBookColor,
	getPickerShortBookLabel,
	getEffectiveChapterCount,
	getPickerTotalItems,
	getPickerTotalPages,
	clampPickerPage,
	ensurePickerFocusPage,
	getSlotInfo,
	getPickerVariables,
}
