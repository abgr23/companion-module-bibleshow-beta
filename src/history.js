'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const { combineRgb } = require('@companion-module/base')
const { bookNumToUsfm } = require('./books')
const { formatVerseSnippet } = require('./tsk')

const HISTORY_SLOTS = 14
const MAX_HISTORY_ITEMS = 140 // 10 full Stream Deck XL pages

function getDefaultHistoryFilePath(config) {
	if (config && config.historyFile && config.historyFile.trim()) {
		return config.historyFile.trim()
	}
	return path.join(os.homedir(), '.bibleshow-beta-companion-history.json')
}

function loadHistoryFromFile(filePath, log) {
	try {
		if (!filePath || !fs.existsSync(filePath)) return []
		const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'))
		if (!Array.isArray(raw)) return []
		const cleaned = raw
			.filter((x) => x && Number(x.book) > 0 && Number(x.chapter) > 0 && Number(x.verse) > 0)
			.map((x) => ({
				version: String(x.version || ''),
				book: Number(x.book),
				chapter: Number(x.chapter),
				verse: Number(x.verse),
				timestamp: Number(x.timestamp) || Date.now(),
			}))
			.slice(0, MAX_HISTORY_ITEMS)
		if (log) log('info', `Loaded ${cleaned.length} history verses from ${filePath}`)
		return cleaned
	} catch (err) {
		if (log) log('warn', `Could not load history from ${filePath}: ${err.message}`)
		return []
	}
}

function saveHistoryToFile(filePath, items, log) {
	const dir = path.dirname(filePath)
	if (!fs.existsSync(dir)) {
		fs.mkdirSync(dir, { recursive: true })
	}
	fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8')
	if (log) log('info', `Saved ${items.length} history verses to ${filePath}`)
}

function pushHistoryItem(history, entry) {
	if (!entry || !entry.book || !entry.chapter || !entry.verse) return false
	const version = String(entry.version || '')
	const book = Number(entry.book)
	const chapter = Number(entry.chapter)
	const verse = Number(entry.verse)

	// If already at the very top with same version/book/chapter/verse, skip
	if (
		history.length > 0 &&
		history[0].book === book &&
		history[0].chapter === chapter &&
		history[0].verse === verse &&
		history[0].version === version
	) {
		return false
	}

	// Deduplicate any earlier matching entry
	const existingIdx = history.findIndex(
		(h) => h.book === book && h.chapter === chapter && h.verse === verse && h.version === version
	)
	if (existingIdx >= 0) {
		history.splice(existingIdx, 1)
	}

	history.unshift({
		version,
		book,
		chapter,
		verse,
		timestamp: Date.now(),
	})

	if (history.length > MAX_HISTORY_ITEMS) {
		history.length = MAX_HISTORY_ITEMS
	}
	return true
}

function getHistoryTotalPages(history) {
	return Math.max(1, Math.ceil((history ? history.length : 0) / HISTORY_SLOTS))
}

function getHistorySlotInfo(instance, slotIndex, formatBookLabel, adjustFontSize, opts = {}) {
	const items = instance.history || []
	const idx = (instance.historyPage || 0) * HISTORY_SLOTS + (Number(slotIndex) - 1)
	if (idx < 0 || idx >= items.length) {
		return {
			empty: true,
			item: null,
			text: '',
			size: adjustFontSize(instance, '14'),
			bgcolor: combineRgb(18, 18, 22),
			color: combineRgb(90, 90, 90),
		}
	}

	const item = items[idx]
	const label = formatBookLabel(instance, item.book, item.version)
	const showVerseText = opts.showVerseText !== false
	const snippetChars = Math.max(16, Math.min(120, Number(opts.snippetChars) || 48))

	let snippet = ''
	if (showVerseText && instance.client && typeof instance.client.getCachedVerseText === 'function') {
		const ver =
			item.version ||
			(instance.config && instance.config.defaultVersion && instance.config.defaultVersion.trim()) ||
			(instance.state && (instance.state.primary || instance.state.version)) ||
			''
		const usfm = bookNumToUsfm(item.book)
		const cached = ver && usfm ? instance.client.getCachedVerseText(ver, usfm, item.chapter, item.verse) : null
		if (cached && cached.text) {
			snippet = formatVerseSnippet(cached.text, snippetChars)
		}
	}

	const verTag = item.version ? `\n${item.version}` : ''
	const text = snippet ? `${label} ${item.chapter}:${item.verse}\n${snippet}` : `${label}\n${item.chapter}:${item.verse}${verTag}`

	const isLiveMatch =
		instance.state.book === item.book &&
		instance.state.chapter === item.chapter &&
		instance.state.verse === item.verse

	let bgcolor = combineRgb(52, 46, 78)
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
		item,
		text,
		size: snippet ? 'auto' : adjustFontSize(instance, '14'),
		bgcolor,
		color,
	}
}

module.exports = {
	HISTORY_SLOTS,
	MAX_HISTORY_ITEMS,
	getDefaultHistoryFilePath,
	loadHistoryFromFile,
	saveHistoryToFile,
	pushHistoryItem,
	getHistoryTotalPages,
	getHistorySlotInfo,
}
