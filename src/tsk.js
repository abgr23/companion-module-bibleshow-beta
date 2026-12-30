'use strict'

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { combineRgb } = require('@companion-module/base')

const TSK_SLOTS = 14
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

function getTskTotalPages(refs) {
	return Math.max(1, Math.ceil((refs ? refs.length : 0) / TSK_SLOTS))
}

function getTskSlotInfo(instance, slotIndex, formatBookLabel, adjustFontSize) {
	const refs = instance.currentTskRefs || []
	const idx = (instance.tsk.page || 0) * TSK_SLOTS + (Number(slotIndex) - 1)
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
	const text = `${bookLabel}\n${ref.chapter}:${verseStr}`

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
		size: adjustFontSize(instance, '14'),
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
 * Split verse text into readable word-bounded chunks for Stream Deck buttons.
 * @param {string} text
 * @param {number} [maxChars=55]
 * @returns {string[]}
 */
function splitVerseIntoChunks(text, maxChars = 55) {
	const cleaned = String(text || '').replace(/\s+/g, ' ').trim()
	if (!cleaned) return []
	const limit = Math.max(20, Math.min(200, Number(maxChars) || 55))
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

module.exports = {
	TSK_SLOTS,
	loadTskDatabase,
	parseTskEntry,
	getCrossReferences,
	getTskTotalPages,
	getTskSlotInfo,
	visualLength,
	splitVerseIntoChunks,
	getTskVerseDisplayInfo,
}
