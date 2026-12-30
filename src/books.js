'use strict'

/**
 * Standard 66-book Protestant canon mapping (1-indexed) with exact USFM codes
 * verified against BibleShow 5.5.5.0 `/api/v1/books`.
 */
const STANDARD_BOOKS = [
	{ num: 1, usfm: 'GEN', name: 'Genesis', abbr: 'Gen', aliases: ['ge', 'gen', 'gn', 'genesis'] },
	{ num: 2, usfm: 'EXO', name: 'Exodus', abbr: 'Exo', aliases: ['ex', 'exo', 'exod', 'exodus'] },
	{ num: 3, usfm: 'LEV', name: 'Leviticus', abbr: 'Lev', aliases: ['le', 'lv', 'lev', 'leviticus'] },
	{ num: 4, usfm: 'NUM', name: 'Numbers', abbr: 'Num', aliases: ['nu', 'nm', 'num', 'numbers'] },
	{ num: 5, usfm: 'DEU', name: 'Deuteronomy', abbr: 'Deu', aliases: ['de', 'dt', 'deu', 'deut', 'deuteronomy'] },
	{ num: 6, usfm: 'JOS', name: 'Joshua', abbr: 'Jos', aliases: ['jos', 'josh', 'joshua'] },
	{ num: 7, usfm: 'JDG', name: 'Judges', abbr: 'Jdg', aliases: ['jdg', 'judg', 'judges', 'jg'] },
	{ num: 8, usfm: 'RUT', name: 'Ruth', abbr: 'Rut', aliases: ['ru', 'rut', 'rth', 'ruth'] },
	{ num: 9, usfm: '1SA', name: '1 Samuel', abbr: '1Sa', aliases: ['1sa', '1sam', '1samuel', 'i samuel', '1 sm'] },
	{ num: 10, usfm: '2SA', name: '2 Samuel', abbr: '2Sa', aliases: ['2sa', '2sam', '2samuel', 'ii samuel', '2 sm'] },
	{ num: 11, usfm: '1KI', name: '1 Kings', abbr: '1Ki', aliases: ['1ki', '1kgs', '1kin', '1kings', 'i kings'] },
	{ num: 12, usfm: '2KI', name: '2 Kings', abbr: '2Ki', aliases: ['2ki', '2kgs', '2kin', '2kings', 'ii kings'] },
	{ num: 13, usfm: '1CH', name: '1 Chronicles', abbr: '1Ch', aliases: ['1ch', '1chr', '1chron', '1chronicles'] },
	{ num: 14, usfm: '2CH', name: '2 Chronicles', abbr: '2Ch', aliases: ['2ch', '2chr', '2chron', '2chronicles'] },
	{ num: 15, usfm: 'EZR', name: 'Ezra', abbr: 'Ezr', aliases: ['ezr', 'ezra'] },
	{ num: 16, usfm: 'NEH', name: 'Nehemiah', abbr: 'Neh', aliases: ['ne', 'neh', 'nehemiah'] },
	{ num: 17, usfm: 'EST', name: 'Esther', abbr: 'Est', aliases: ['es', 'est', 'esth', 'esther'] },
	{ num: 18, usfm: 'JOB', name: 'Job', abbr: 'Job', aliases: ['jb', 'job'] },
	{ num: 19, usfm: 'PSA', name: 'Psalms', abbr: 'Psa', aliases: ['ps', 'psa', 'psalm', 'psalms', 'pslm'] },
	{ num: 20, usfm: 'PRO', name: 'Proverbs', abbr: 'Pro', aliases: ['pr', 'pro', 'prov', 'proverbs'] },
	{ num: 21, usfm: 'ECC', name: 'Ecclesiastes', abbr: 'Ecc', aliases: ['ec', 'ecc', 'eccl', 'eccles', 'ecclesiastes'] },
	{ num: 22, usfm: 'SNG', name: 'Song of Solomon', abbr: 'Sng', aliases: ['so', 'sos', 'sng', 'song', 'songofsolomon', 'songofsongs', 'cant'] },
	{ num: 23, usfm: 'ISA', name: 'Isaiah', abbr: 'Isa', aliases: ['is', 'isa', 'isaiah'] },
	{ num: 24, usfm: 'JER', name: 'Jeremiah', abbr: 'Jer', aliases: ['je', 'jer', 'jeremiah'] },
	{ num: 25, usfm: 'LAM', name: 'Lamentations', abbr: 'Lam', aliases: ['la', 'lam', 'lamentations'] },
	{ num: 26, usfm: 'EZK', name: 'Ezekiel', abbr: 'Ezk', aliases: ['ez', 'eze', 'ezk', 'ezek', 'ezekiel'] },
	{ num: 27, usfm: 'DAN', name: 'Daniel', abbr: 'Dan', aliases: ['da', 'dn', 'dan', 'daniel'] },
	{ num: 28, usfm: 'HOS', name: 'Hosea', abbr: 'Hos', aliases: ['ho', 'hos', 'hosea'] },
	{ num: 29, usfm: 'JOL', name: 'Joel', abbr: 'Jol', aliases: ['jl', 'jol', 'joe', 'joel'] },
	{ num: 30, usfm: 'AMO', name: 'Amos', abbr: 'Amo', aliases: ['am', 'amo', 'amos'] },
	{ num: 31, usfm: 'OBA', name: 'Obadiah', abbr: 'Oba', aliases: ['ob', 'oba', 'obad', 'obadiah'] },
	{ num: 32, usfm: 'JON', name: 'Jonah', abbr: 'Jon', aliases: ['jon', 'jnh', 'jonah'] },
	{ num: 33, usfm: 'MIC', name: 'Micah', abbr: 'Mic', aliases: ['mi', 'mic', 'micah'] },
	{ num: 34, usfm: 'NAM', name: 'Nahum', abbr: 'Nam', aliases: ['na', 'nah', 'nam', 'nahum'] },
	{ num: 35, usfm: 'HAB', name: 'Habakkuk', abbr: 'Hab', aliases: ['hab', 'hb', 'habakkuk'] },
	{ num: 36, usfm: 'ZEP', name: 'Zephaniah', abbr: 'Zep', aliases: ['zep', 'zeph', 'zp', 'zephaniah'] },
	{ num: 37, usfm: 'HAG', name: 'Haggai', abbr: 'Hag', aliases: ['hag', 'hg', 'haggai'] },
	{ num: 38, usfm: 'ZEC', name: 'Zechariah', abbr: 'Zec', aliases: ['zec', 'zech', 'zc', 'zechariah'] },
	{ num: 39, usfm: 'MAL', name: 'Malachi', abbr: 'Mal', aliases: ['mal', 'ml', 'malachi'] },
	{ num: 40, usfm: 'MAT', name: 'Matthew', abbr: 'Mat', aliases: ['mt', 'mat', 'matt', 'matthew'] },
	{ num: 41, usfm: 'MRK', name: 'Mark', abbr: 'Mrk', aliases: ['mk', 'mr', 'mrk', 'mark'] },
	{ num: 42, usfm: 'LUK', name: 'Luke', abbr: 'Luk', aliases: ['lk', 'lu', 'luk', 'luke'] },
	{ num: 43, usfm: 'JHN', name: 'John', abbr: 'Jhn', aliases: ['jn', 'jhn', 'joh', 'john'] },
	{ num: 44, usfm: 'ACT', name: 'Acts', abbr: 'Act', aliases: ['ac', 'act', 'acts'] },
	{ num: 45, usfm: 'ROM', name: 'Romans', abbr: 'Rom', aliases: ['ro', 'rm', 'rom', 'romans'] },
	{ num: 46, usfm: '1CO', name: '1 Corinthians', abbr: '1Co', aliases: ['1co', '1cor', '1corinthians'] },
	{ num: 47, usfm: '2CO', name: '2 Corinthians', abbr: '2Co', aliases: ['2co', '2cor', '2corinthians'] },
	{ num: 48, usfm: 'GAL', name: 'Galatians', abbr: 'Gal', aliases: ['ga', 'gal', 'galatians'] },
	{ num: 49, usfm: 'EPH', name: 'Ephesians', abbr: 'Eph', aliases: ['ep', 'eph', 'ephesians'] },
	{ num: 50, usfm: 'PHP', name: 'Philippians', abbr: 'Php', aliases: ['ph', 'php', 'phil', 'philippians'] },
	{ num: 51, usfm: 'COL', name: 'Colossians', abbr: 'Col', aliases: ['col', 'cl', 'colossians'] },
	{ num: 52, usfm: '1TH', name: '1 Thessalonians', abbr: '1Th', aliases: ['1th', '1thess', '1thessalonians'] },
	{ num: 53, usfm: '2TH', name: '2 Thessalonians', abbr: '2Th', aliases: ['2th', '2thess', '2thessalonians'] },
	{ num: 54, usfm: '1TI', name: '1 Timothy', abbr: '1Ti', aliases: ['1ti', '1tim', '1timothy'] },
	{ num: 55, usfm: '2TI', name: '2 Timothy', abbr: '2Ti', aliases: ['2ti', '2tim', '2timothy'] },
	{ num: 56, usfm: 'TIT', name: 'Titus', abbr: 'Tit', aliases: ['ti', 'tit', 'titus'] },
	{ num: 57, usfm: 'PHM', name: 'Philemon', abbr: 'Phm', aliases: ['phm', 'phlm', 'philemon'] },
	{ num: 58, usfm: 'HEB', name: 'Hebrews', abbr: 'Heb', aliases: ['he', 'heb', 'hebrews'] },
	{ num: 59, usfm: 'JAS', name: 'James', abbr: 'Jas', aliases: ['ja', 'jas', 'jam', 'james'] },
	{ num: 60, usfm: '1PE', name: '1 Peter', abbr: '1Pe', aliases: ['1pe', '1pet', '1peter'] },
	{ num: 61, usfm: '2PE', name: '2 Peter', abbr: '2Pe', aliases: ['2pe', '2pet', '2peter'] },
	{ num: 62, usfm: '1JN', name: '1 John', abbr: '1Jn', aliases: ['1jn', '1jhn', '1joh', '1john'] },
	{ num: 63, usfm: '2JN', name: '2 John', abbr: '2Jn', aliases: ['2jn', '2jhn', '2joh', '2john'] },
	{ num: 64, usfm: '3JN', name: '3 John', abbr: '3Jn', aliases: ['3jn', '3jhn', '3joh', '3john'] },
	{ num: 65, usfm: 'JUD', name: 'Jude', abbr: 'Jud', aliases: ['jud', 'jde', 'jude'] },
	{ num: 66, usfm: 'REV', name: 'Revelation', abbr: 'Rev', aliases: ['re', 'rev', 'revelation', 'revelations'] },
]

const BOOK_BY_NUM = new Map(STANDARD_BOOKS.map((b) => [b.num, b]))
const BOOK_BY_USFM = new Map(STANDARD_BOOKS.map((b) => [b.usfm.toUpperCase(), b]))

function normalizeKey(str) {
	return String(str || '')
		.trim()
		.toLowerCase()
		.replace(/[.\s_-]+/g, '')
}

function getBookByNum(num) {
	return BOOK_BY_NUM.get(Number(num)) || null
}

function getBookByUsfm(usfm) {
	if (!usfm) return null
	return BOOK_BY_USFM.get(String(usfm).trim().toUpperCase()) || null
}

function bookNumToUsfm(num) {
	const b = getBookByNum(num)
	return b ? b.usfm : ''
}

function usfmToBookNum(usfm) {
	const b = getBookByUsfm(usfm)
	return b ? b.num : 0
}

/**
 * Look up a book number by USFM code, English name/alias, numeric ID, or live API book labels.
 * @param {string|number} input
 * @param {Array<{usfm?:string, num?:number, abbr?:string, name?:string, label?:string}>} [discoveredBooks]
 * @returns {number|null}
 */
function resolveBookNumber(input, discoveredBooks) {
	const raw = String(input || '').trim()
	if (!raw) return null

	if (/^\d+$/.test(raw)) {
		const n = Number(raw)
		return n >= 1 && n <= 100 ? n : null
	}

	const byUsfm = getBookByUsfm(raw)
	if (byUsfm) return byUsfm.num

	const key = normalizeKey(raw)

	// Check live BibleShow books (supports Tamil, Romanian, Arabic, etc.)
	if (Array.isArray(discoveredBooks)) {
		for (const db of discoveredBooks) {
			const num = db.num || usfmToBookNum(db.usfm)
			if (!num) continue
			if (
				(db.label && normalizeKey(db.label) === key) ||
				(db.abbr && normalizeKey(db.abbr) === key) ||
				(db.name && normalizeKey(db.name) === key)
			) {
				return num
			}
		}
	}

	// Exact alias / name / abbr match
	for (const b of STANDARD_BOOKS) {
		if (normalizeKey(b.name) === key || normalizeKey(b.abbr) === key) return b.num
		if (b.aliases.some((a) => normalizeKey(a) === key)) return b.num
	}

	// Prefix match (>= 3 chars to avoid ambiguity)
	if (key.length >= 3) {
		for (const b of STANDARD_BOOKS) {
			if (normalizeKey(b.name).startsWith(key)) return b.num
		}
	}

	return null
}

/**
 * Parse a freeform scripture reference such as:
 *   "John 3:16", "JHN 3:16", "Ps 23", "43:3:16", "TAM2017:JHN:3:16", "TAM:42:17:1", "KJV John 3:16"
 * @param {string} raw
 * @param {Array} [discoveredBooks]
 * @param {Array<string|{id:string, abbr?:string}>} [knownVersions]
 * @returns {{version:string, book:number, usfm:string, chapter:number, verse:number}|null}
 */
function parseReference(raw, discoveredBooks, knownVersions) {
	const str = String(raw || '').trim()
	if (!str) return null

	// Numeric book:chapter[:verse]
	const colonNum = str.match(/^(\d+):(\d+)(?::(\d+))?$/)
	if (colonNum) {
		const book = Number(colonNum[1])
		return {
			version: '',
			book,
			usfm: bookNumToUsfm(book),
			chapter: Number(colonNum[2]),
			verse: colonNum[3] ? Number(colonNum[3]) : 1,
		}
	}

	// Direct colon format: "VER:BOOK_OR_USFM:CHAPTER[:VERSE][:ACTION]"
	const colonFull = str.match(/^([A-Za-z][A-Za-z0-9_-]*):([A-Za-z0-9]+):(\d+)(?::(\d+))?(?::[a-z]*)?$/)
	if (colonFull) {
		const book = resolveBookNumber(colonFull[2], discoveredBooks)
		if (book) {
			return {
				version: colonFull[1],
				book,
				usfm: bookNumToUsfm(book),
				chapter: Number(colonFull[3]),
				verse: colonFull[4] ? Number(colonFull[4]) : 1,
			}
		}
	}

	// Optional leading version ID/abbr separated by space, e.g. "KJV1769 John 3:16" or "TAM JHN 3:16"
	let version = ''
	let rest = str
	const verPrefix = rest.match(/^([A-Za-z0-9_-]{2,20})\s+(.+)$/)
	if (verPrefix && Array.isArray(knownVersions)) {
		const candUpper = verPrefix[1].toUpperCase()
		const matched = knownVersions.find((v) => {
			if (typeof v === 'string') return v.toUpperCase() === candUpper
			return (
				String(v.id || '').toUpperCase() === candUpper ||
				String(v.abbr || '').toUpperCase() === candUpper
			)
		})
		if (matched) {
			version = typeof matched === 'string' ? matched : matched.id
			rest = verPrefix[2].trim()
		}
	}

	// Standard format: "<Book Name / USFM> <Chapter>[:<Verse>]"
	const m = rest.match(/^(.+?)\s+(\d+)(?:\s*[:.,]\s*(\d+))?$/)
	if (!m) return null

	const book = resolveBookNumber(m[1], discoveredBooks)
	if (!book) return null

	return {
		version,
		book,
		usfm: bookNumToUsfm(book),
		chapter: Number(m[2]),
		verse: m[3] ? Number(m[3]) : 1,
	}
}

module.exports = {
	STANDARD_BOOKS,
	getBookByNum,
	getBookByUsfm,
	bookNumToUsfm,
	usfmToBookNum,
	resolveBookNumber,
	parseReference,
}
