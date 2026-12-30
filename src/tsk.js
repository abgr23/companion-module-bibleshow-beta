'use strict'

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { combineRgb } = require('@companion-module/base')
const { bookNumToUsfm } = require('./books')

const TSK_SLOTS = 14
const TSK_VERSE_CHUNK_SLOTS = 7
let tskCache = null
let tskLoadError = null

function findTskFile() {
	const candidates = [
		path.join(__dirname, 'data', 'tsk_refs.json.gz'),
		path.join(__dirname, 'tsk_refs.json.gz'),
		path.join(__dirname, '..', 'data', 'tsk_refs.json.gz'),
		path.join(process.cwd(), 'data', 'tsk_refs.json.gz'),
	]
	for (const p of candidates) {
		if (fs.existsSync(p)) return p
	}
	return null
}

function loadTskDatabase(log) {
	if (tskCache) return tskCache
	if (tskLoadError) return null
	const file = findTskFile()
	if (!file) {
		tskLoadError = new Error('TSK cross-reference database (data/tsk_refs.json.gz) not found')
		if (log) log('warn', tskLoadError.message)
		return null
	}
	try {
		const compressed = fs.readFileSync(file)
		const jsonBuf = zlib.gunzipSync(compressed)
		tskCache = JSON.parse(jsonBuf.toString('utf8'))
		if (log) log('info', `Loaded offline TSK cross-references (${Object.keys(tskCache).length} verses)`)
		return tskCache
	} catch (err) {
		tskLoadError = err
		if (log) log('error', `Failed to load TSK database: ${err.message}`)
		return null
	}
}

/**
 * Parse a compact TSK ref entry like "45:5:8" or "62:4:9-10".
 * @param {string} entry
 * @returns {{book:number, chapter:number, verse:number, endVerse:number}|null}
 */
function parseTskEntry(entry) {
	const m = String(entry || '').match(/^(\d+):(\d+):(\d+)(?:-(\d+))?$/)
	if (!m) return null
	return {
		book: Number(m[1]),
		chapter: Number(m[2]),
		verse: Number(m[3]),
		endVerse: m[4] ? Number(m[4]) : 0,
	}
}

function getCrossReferences(book, chapter, verse, log) {
	if (!book || !chapter || !verse) return []
	const db = loadTskDatabase(log)
	if (!db) return []
	const key = `${Number(book)}:${Number(chapter)}:${Number(verse)}`
	const raw = db[key]
	if (!Array.isArray(raw)) return []
	return raw.map(parseTskEntry).filter(Boolean)
}

function getTskTotalPages(refs, pageSize = TSK_SLOTS) {
	const size = Math.max(1, Number(pageSize) || TSK_SLOTS)
	return Math.max(1, Math.ceil((refs ? refs.length : 0) / size))
}

function getTskSlotInfo(instance, slotIndex, formatBookLabel, adjustFontSize, pageSizeOverride, opts = {}) {
	const refs = instance.currentTskRefs || []
	const pageSize = Math.max(1, Number(pageSizeOverride) || (instance.tsk && Number(instance.tsk.pageSize)) || TSK_SLOTS)
	const idx = ((instance.tsk && instance.tsk.page) || 0) * pageSize + (Number(slotIndex) - 1)
	if (idx < 0 || idx >= refs.length) {
		return {
			empty: true,
			ref: null,
			text: '',
			size: adjustFontSize(instance, '14'),
			bgcolor: combineRgb(18, 18, 24),
			color: combineRgb(90, 90, 90),
		}
	}

	const ref = refs[idx]
	const bookLabel = formatBookLabel(instance, ref.book)
	const verseStr = ref.endVerse > ref.verse ? `${ref.verse}-${ref.endVerse}` : `${ref.verse}`
	const header = `${bookLabel} ${ref.chapter}:${verseStr}`

	const showVerseText = opts.showVerseText !== false
	const snippetChars = Math.max(16, Math.min(120, Number(opts.snippetChars) || 48))
	let snippet = ''
	if (showVerseText && instance.client && typeof instance.client.getCachedVerseText === 'function') {
		const ver =
			(instance.config && instance.config.defaultVersion && instance.config.defaultVersion.trim()) ||
			(instance.state && (instance.state.primary || instance.state.version)) ||
			''
		const usfm = bookNumToUsfm(ref.book)
		const cached = ver && usfm ? instance.client.getCachedVerseText(ver, usfm, ref.chapter, ref.verse) : null
		if (cached && cached.text) {
			snippet = formatVerseSnippet(cached.text, snippetChars)
		}
	}

	const text = snippet ? `${header}\n${snippet}` : `${bookLabel}\n${ref.chapter}:${verseStr}`

	const isLiveMatch =
		instance.state.book === ref.book &&
		instance.state.chapter === ref.chapter &&
		instance.state.verse === ref.verse

	let bgcolor = combineRgb(42, 54, 92)
	let color = combineRgb(255, 255, 255)
	if (isLiveMatch && instance.state.state === 'showing') {
		bgcolor = combineRgb(200, 0, 0)
	} else if (isLiveMatch && instance.state.state === 'frozen') {
		bgcolor = combineRgb(0, 145, 185)
	} else if (isLiveMatch && instance.state.state === 'preview') {
		bgcolor = combineRgb(0, 125, 55)
	}

	return {
		empty: false,
		ref,
		text,
		size: snippet ? 'auto' : adjustFontSize(instance, '14'),
		bgcolor,
		color,
	}
}

/**
 * Measure approximate visual width of text (ignoring combining marks like Tamil vowel signs).
 */
function visualLength(str) {
	return String(str || '').replace(/\p{M}/gu, '').length
}

/**
 * Truncate verse text cleanly at a word boundary for display inside a Stream Deck button.
 * @param {string} text
 * @param {number} [maxChars=48]
 * @returns {string}
 */
function formatVerseSnippet(text, maxChars = 48) {
	const cleaned = String(text || '').replace(/\s+/g, ' ').trim()
	if (!cleaned) return ''
	const limit = Math.max(16, Math.min(120, Number(maxChars) || 48))
	if (visualLength(cleaned) <= limit) return cleaned
	const words = cleaned.split(' ')
	let out = ''
	for (const word of words) {
		const cand = out ? `${out} ${word}` : word
		if (out && visualLength(cand) > limit - 1) break
		out = cand
	}
	return out ? `${out}…` : `${cleaned.slice(0, limit - 1)}…`
}

let lastSplitKey = ''
let lastSplitResult = []

/**
 * Split verse text into readable word-bounded chunks for Stream Deck buttons.
 * Memoized for the most recent (text, maxChars) to avoid redundant regex passes across strip slots.
 * @param {string} text
 * @param {number} [maxChars=55]
 * @returns {string[]}
 */
function splitVerseIntoChunks(text, maxChars = 55) {
	const cleaned = String(text || '').replace(/\s+/g, ' ').trim()
	if (!cleaned) return []
	const limit = Math.max(20, Math.min(200, Number(maxChars) || 55))
	const memoKey = `${limit}|${cleaned}`
	if (memoKey === lastSplitKey) return lastSplitResult

	const words = cleaned.split(' ')
	const chunks = []
	let current = ''

	for (const word of words) {
		const candidate = current ? `${current} ${word}` : word
		if (current && visualLength(candidate) > limit) {
			chunks.push(current)
			current = word
		} else {
			current = candidate
		}
	}
	if (current) chunks.push(current)
	lastSplitKey = memoKey
	lastSplitResult = chunks
	return chunks
}

/**
 * Build display text, font size, and tally colors for the TSK Verse Display button.
 */
function getTskVerseDisplayInfo(instance, formatBookLabel, { mode = 'chunk', source = 'selected', maxChars = 55 } = {}) {
	const tsk = instance.tsk || {}
	const state = instance.state || {}

	const useSource = source === 'pinned'
	const book = useSource ? tsk.sourceBook || state.book || 0 : tsk.selectedBook || state.book || 0
	const chapter = useSource ? tsk.sourceChapter || state.chapter || 0 : tsk.selectedChapter || state.chapter || 0
	const verse = useSource ? tsk.sourceVerse || state.verse || 0 : tsk.selectedVerse || state.verse || 0
	const text = useSource
		? tsk.sourceText || (book === state.book && chapter === state.chapter && verse === state.verse ? state.verseText || '' : '')
		: tsk.selectedText || (book === state.book && chapter === state.chapter && verse === state.verse ? state.verseText || '' : '')

	const refLabel = book && chapter && verse ? `${formatBookLabel(instance, book)} ${chapter}:${verse}` : ''
	const chunks = splitVerseIntoChunks(text, maxChars)
	const totalChunks = Math.max(1, chunks.length)
	const chunkIdx = Math.max(0, Math.min(totalChunks - 1, Number(tsk.textChunk) || 0))
	const chunkText = chunks[chunkIdx] || ''

	const isMatch = book > 0 && state.book === book && state.chapter === chapter && state.verse === verse
	let bgcolor = combineRgb(30, 44, 72)
	let color = combineRgb(255, 255, 255)
	if (isMatch && state.state === 'showing') {
		bgcolor = combineRgb(190, 0, 0)
	} else if (isMatch && state.state === 'frozen') {
		bgcolor = combineRgb(0, 135, 175)
	} else if (isMatch && state.state === 'preview') {
		bgcolor = combineRgb(0, 118, 52)
	}

	if (!refLabel && !text) {
		return {
			text: 'TSK\nVERSE\nTEXT',
			chunkText: '',
			refLabel: '',
			page: 1,
			totalPages: 1,
			size: '14',
			bgcolor: combineRgb(24, 28, 40),
			color: combineRgb(150, 155, 170),
		}
	}

	if (mode === 'full') {
		return {
			text: text ? `${refLabel}\n${text}` : `${refLabel}\n(loading...)`,
			chunkText: text,
			refLabel,
			page: 1,
			totalPages: 1,
			size: 'auto',
			bgcolor,
			color,
		}
	}

	const header = totalChunks > 1 ? `${refLabel} (${chunkIdx + 1}/${totalChunks})` : refLabel
	return {
		text: chunkText ? `${header}\n${chunkText}` : `${refLabel}\n(loading...)`,
		chunkText,
		refLabel,
		page: chunkIdx + 1,
		totalPages: totalChunks,
		size: 'auto',
		bgcolor,
		color,
	}
}

/**
 * Build display text, font size, and tally colors for one slot (1..N) of a multi-button
 * panoramic TSK verse reader strip (e.g. 7 buttons across a Stream Deck XL row).
 */
function getTskVerseChunkSlotInfo(
	instance,
	slotIndex,
	formatBookLabel,
	{ slotsPerPage = TSK_VERSE_CHUNK_SLOTS, maxChars = 38, source = 'selected', showRefOnFirst = true } = {}
) {
	const tsk = instance.tsk || {}
	const state = instance.state || {}

	const useSource = source === 'pinned'
	const book = useSource ? tsk.sourceBook || state.book || 0 : tsk.selectedBook || state.book || 0
	const chapter = useSource ? tsk.sourceChapter || state.chapter || 0 : tsk.selectedChapter || state.chapter || 0
	const verse = useSource ? tsk.sourceVerse || state.verse || 0 : tsk.selectedVerse || state.verse || 0
	const text = useSource
		? tsk.sourceText || (book === state.book && chapter === state.chapter && verse === state.verse ? state.verseText || '' : '')
		: tsk.selectedText || (book === state.book && chapter === state.chapter && verse === state.verse ? state.verseText || '' : '')

	const refLabel = book && chapter && verse ? `${formatBookLabel(instance, book)} ${chapter}:${verse}` : ''
	const sizePerPage = Math.max(1, Number(slotsPerPage) || TSK_VERSE_CHUNK_SLOTS)
	const chunks = splitVerseIntoChunks(text, maxChars)
	const totalStripPages = Math.max(1, Math.ceil(chunks.length / sizePerPage))
	const stripPage = Math.max(0, Math.min(totalStripPages - 1, Number(tsk.stripPage) || 0))
	const slot = Math.max(1, Number(slotIndex) || 1)
	const chunkIdx = stripPage * sizePerPage + (slot - 1)
	const chunkText = chunks[chunkIdx] || ''

	const isMatch = book > 0 && state.book === book && state.chapter === chapter && state.verse === verse
	let activeBg = combineRgb(30, 44, 72)
	if (isMatch && state.state === 'showing') activeBg = combineRgb(190, 0, 0)
	else if (isMatch && state.state === 'frozen') activeBg = combineRgb(0, 135, 175)
	else if (isMatch && state.state === 'preview') activeBg = combineRgb(0, 118, 52)

	// Empty state (no verse loaded yet)
	if (!text && !refLabel) {
		return {
			empty: true,
			text: '',
			chunkText: '',
			refLabel: '',
			stripPage: 1,
			totalStripPages: 1,
			size: '14',
			bgcolor: combineRgb(18, 20, 28),
			color: combineRgb(90, 95, 110),
		}
	}

	// Still loading chapter text from API
	if (!text && refLabel) {
		return {
			empty: slot !== 1,
			text: slot === 1 ? `${refLabel}\n(loading...)` : '',
			chunkText: '',
			refLabel,
			stripPage: 1,
			totalStripPages: 1,
			size: '14',
			bgcolor: slot === 1 ? activeBg : combineRgb(18, 20, 28),
			color: slot === 1 ? combineRgb(230, 235, 245) : combineRgb(90, 95, 110),
		}
	}

	// Trailing unused button in the strip
	if (!chunkText) {
		return {
			empty: true,
			text: '',
			chunkText: '',
			refLabel,
			stripPage: stripPage + 1,
			totalStripPages,
			size: '14',
			bgcolor: combineRgb(18, 20, 28),
			color: combineRgb(90, 95, 110),
		}
	}

	let label = chunkText
	if (slot === 1 && showRefOnFirst && refLabel) {
		const header = totalStripPages > 1 ? `${refLabel} (${stripPage + 1}/${totalStripPages})` : refLabel
		label = `${header}\n${chunkText}`
	}

	return {
		empty: false,
		text: label,
		chunkText,
		refLabel,
		stripPage: stripPage + 1,
		totalStripPages,
		size: 'auto',
		bgcolor: activeBg,
		color: combineRgb(255, 255, 255),
	}
}

module.exports = {
	TSK_SLOTS,
	TSK_VERSE_CHUNK_SLOTS,
	loadTskDatabase,
	parseTskEntry,
	getCrossReferences,
	getTskTotalPages,
	getTskSlotInfo,
	visualLength,
	formatVerseSnippet,
	splitVerseIntoChunks,
	getTskVerseDisplayInfo,
	getTskVerseChunkSlotInfo,
}
