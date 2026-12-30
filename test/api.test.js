'use strict'

const assert = require('assert')
const http = require('http')
const {
	STANDARD_BOOKS,
	bookNumToUsfm,
	usfmToBookNum,
	resolveBookNumber,
	parseReference,
} = require('../src/books')
const {
	BibleShowApiClient,
	BibleShowApiError,
	stripVerseMarkup,
	normalizeApiState,
	parseSseChunks,
	resolveVersionId,
} = require('../src/client')
const { getCrossReferences, loadTskDatabase, splitVerseIntoChunks, getTskVerseDisplayInfo, getTskVerseChunkSlotInfo, getTskSlotInfo } = require('../src/tsk')
const { pushHistoryItem, getHistoryTotalPages, getHistorySlotInfo } = require('../src/history')
const { getSlotInfo } = require('../src/picker')

async function run() {
	// 1. USFM round-trip for all 66 books
	assert.strictEqual(STANDARD_BOOKS.length, 66)
	for (const b of STANDARD_BOOKS) {
		assert.strictEqual(bookNumToUsfm(b.num), b.usfm)
		assert.strictEqual(usfmToBookNum(b.usfm), b.num)
	}
	assert.strictEqual(bookNumToUsfm(22), 'SNG')
	assert.strictEqual(bookNumToUsfm(29), 'JOL')
	assert.strictEqual(bookNumToUsfm(34), 'NAM')
	assert.strictEqual(bookNumToUsfm(43), 'JHN')
	assert.strictEqual(bookNumToUsfm(50), 'PHP')
	assert.strictEqual(bookNumToUsfm(66), 'REV')

	// 2. stripVerseMarkup
	assert.strictEqual(
		stripVerseMarkup('<j>For God so loved the world,</j>   amen.'),
		'For God so loved the world, amen.'
	)

	// 3. resolveVersionId
	const versions = [
		{ id: 'KJV1769', abbr: 'KJV', name: 'King James Version (1769)', language: 'English' },
		{ id: 'TAM2017', abbr: 'TAM', name: 'பரிசுத்த வேதாகமம் O.V. (2017)', language: 'Tamil' },
	]
	assert.strictEqual(resolveVersionId('TAM', versions), 'TAM2017')
	assert.strictEqual(resolveVersionId('kjv', versions), 'KJV1769')
	assert.strictEqual(resolveVersionId('TAM2017', versions), 'TAM2017')

	// 4. parseReference (USFM, English, Tamil, colon, version prefix)
	const tamBooks = [{ usfm: 'JHN', abbr: 'யோவா', name: 'யோவான்', chapters: 21 }]
	assert.strictEqual(resolveBookNumber('யோவா', tamBooks), 43)
	assert.deepStrictEqual(parseReference('John 3:16', tamBooks, versions), {
		version: '',
		book: 43,
		usfm: 'JHN',
		chapter: 3,
		verse: 16,
	})
	assert.deepStrictEqual(parseReference('JHN 3:16', tamBooks, versions), {
		version: '',
		book: 43,
		usfm: 'JHN',
		chapter: 3,
		verse: 16,
	})
	assert.deepStrictEqual(parseReference('TAM2017:JHN:3:16', tamBooks, versions), {
		version: 'TAM2017',
		book: 43,
		usfm: 'JHN',
		chapter: 3,
		verse: 16,
	})
	assert.deepStrictEqual(parseReference('KJV Nahum 1:7', tamBooks, versions), {
		version: 'KJV1769',
		book: 34,
		usfm: 'NAM',
		chapter: 1,
		verse: 7,
	})

	// 5. normalizeApiState
	const verMap = new Map(versions.map((v) => [v.id, v]))
	const booksMap = new Map([['TAM2017', tamBooks]])
	const hiddenState = normalizeApiState(
		{
			display: 'hidden',
			autoplay: 'stop',
			mode: 'select',
			preview: false,
			displays: [1],
			linked: false,
			primary: 'TAM2017',
			versions: ['TAM2017'],
			selected: { version: 'TAM2017', book: 'GEN', chapter: null, verse: null },
			live: null,
			can: { show: false, hide: false, freeze: false, prevVerse: true, nextVerse: true, prevChapter: true, nextChapter: true },
		},
		verMap,
		booksMap
	)
	assert.strictEqual(hiddenState.state, 'idle')
	assert.strictEqual(hiddenState.isLive, false)
	assert.strictEqual(hiddenState.versionAbbr, 'TAM')
	assert.strictEqual(hiddenState.chapter, 0)
	assert.strictEqual(hiddenState.verse, 0)
	assert.strictEqual(hiddenState.reference, '')

	// BibleShow 5.5.5.0 real preview state: display='hidden', preview=false, mode='view', complete selected ref
	const previewState = normalizeApiState(
		{
			display: 'hidden',
			autoplay: 'stop',
			mode: 'view',
			preview: false,
			displays: [1],
			linked: false,
			primary: 'TAM2017',
			versions: ['TAM2017'],
			selected: { version: 'TAM2017', book: 'GEN', chapter: 3, verse: 14 },
			live: null,
			can: { show: true, hide: false, freeze: false, prevVerse: true, nextVerse: true, prevChapter: true, nextChapter: true },
		},
		verMap,
		booksMap
	)
	assert.strictEqual(previewState.state, 'preview', 'Complete selected verse while hidden must report state=preview')
	assert.strictEqual(previewState.isLive, false)
	assert.strictEqual(previewState.chapter, 3)
	assert.strictEqual(previewState.verse, 14)

	const liveState = normalizeApiState(
		{
			display: 'live',
			autoplay: 'stop',
			preview: false,
			linked: true,
			primary: 'TAM2017',
			versions: ['TAM2017', 'KJV1769'],
			selected: { version: 'TAM2017', book: 'GEN', chapter: 1, verse: 1 },
			live: { version: 'TAM2017', book: 'JHN', chapter: 3, verse: 16 },
			can: { show: false, hide: true, freeze: true },
		},
		verMap,
		booksMap
	)
	assert.strictEqual(liveState.state, 'showing')
	assert.strictEqual(liveState.isLive, true)
	assert.strictEqual(liveState.usfm, 'JHN')
	assert.strictEqual(liveState.reference, 'யோவா 3:16')
	assert.strictEqual(liveState.versions.length, 2)

	// 6. parseSseChunks
	const sse1 = parseSseChunks('retry: 2000\n\n: ping\n\nevent: state\ndata: {"rev":1')
	assert.strictEqual(sse1.events.length, 0)
	assert.strictEqual(sse1.rest, 'event: state\ndata: {"rev":1')
	const sse2 = parseSseChunks(sse1.rest + ',"state":{"display":"live"}}\n\n')
	assert.strictEqual(sse2.events.length, 1)
	assert.strictEqual(sse2.events[0].event, 'state')
	assert.strictEqual(JSON.parse(sse2.events[0].data).rev, 1)

	// 7. History & TSK offline database
	const hist = []
	pushHistoryItem(hist, { version: 'TAM2017', book: 43, chapter: 3, verse: 16 })
	pushHistoryItem(hist, { version: 'KJV1769', book: 19, chapter: 23, verse: 1 })
	pushHistoryItem(hist, { version: 'TAM2017', book: 43, chapter: 3, verse: 16 })
	assert.strictEqual(hist.length, 2)
	assert.strictEqual(hist[0].book, 43)
	assert.strictEqual(getHistoryTotalPages(hist), 1)

	const tskDb = loadTskDatabase()
	assert.ok(tskDb, 'TSK database should load')
	const refs = getCrossReferences(43, 3, 16)
	assert.ok(refs.length > 0, 'John 3:16 should have TSK cross-references')

	// 7b. TSK Verse Display chunking & button formatting (English & Tamil)
	const enChunks = splitVerseIntoChunks(
		'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.',
		50
	)
	assert.strictEqual(enChunks.length, 2)
	assert.ok(enChunks[0].length <= 50 && enChunks[1].length <= 50)
	const taChunks = splitVerseIntoChunks(
		'தேவன், தம்முடைய ஒரேபேறான குமாரனை விசுவாசிக்கிறவன் எவனோ அவன் கெட்டுப்போகாமல் நித்தியஜீவனை அடையும்படிக்கு, அவரைத் தந்தருளி, இவ்வளவாய் உலகத்தில் அன்பு கூர்ந்தார்.',
		55
	)
	assert.ok(taChunks.length >= 2, 'Long Tamil verse should split cleanly into multiple chunks')
	const disp = getTskVerseDisplayInfo(
		{
			tsk: { selectedBook: 45, selectedChapter: 5, selectedVerse: 8, selectedText: 'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.', textChunk: 0 },
			state: { book: 45, chapter: 5, verse: 8, state: 'preview' },
		},
		() => 'Rom',
		{ mode: 'chunk', source: 'selected', maxChars: 50 }
	)
	assert.strictEqual(disp.page, 1)
	assert.strictEqual(disp.totalPages, 2)
	assert.ok(disp.text.startsWith('Rom 5:8 (1/2)\nBut God'))

	// 7c. Multi-button panoramic TSK verse reader strip
	const stripInst = {
		tsk: {
			selectedBook: 43,
			selectedChapter: 3,
			selectedVerse: 16,
			selectedText: 'தேவன், தம்முடைய ஒரேபேறான குமாரனை விசுவாசிக்கிறவன் எவனோ அவன் கெட்டுப்போகாமல் நித்தியஜீவனை அடையும்படிக்கு, அவரைத் தந்தருளி, இவ்வளவாய் உலகத்தில் அன்பு கூர்ந்தார்.',
			stripPage: 0,
		},
		state: { book: 43, chapter: 3, verse: 16, state: 'showing' },
	}
	const s1 = getTskVerseChunkSlotInfo(stripInst, 1, () => 'யோவா', { slotsPerPage: 7, maxChars: 38 })
	const s2 = getTskVerseChunkSlotInfo(stripInst, 2, () => 'யோவா', { slotsPerPage: 7, maxChars: 38 })
	const s7 = getTskVerseChunkSlotInfo(stripInst, 7, () => 'யோவா', { slotsPerPage: 7, maxChars: 38 })
	assert.strictEqual(s1.empty, false)
	assert.ok(s1.text.startsWith('யோவா 3:16\nதேவன்'))
	assert.strictEqual(s2.empty, false)
	assert.ok(!s2.text.startsWith('யோவா 3:16'), 'Only slot 1 should have the reference header')
	assert.strictEqual(s7.empty, true, 'Unused trailing strip button should be empty')
	assert.strictEqual(s1.bgcolor, s2.bgcolor, 'Active strip buttons should share tally color')

	// 7d. All TSK & History slot buttons auto-show cached verse snippet with reference (without clicking!)
	const cacheClient = {
		getCachedVerseText: (ver, usfm, ch, vs) => {
			if (usfm === 'ROM' && ch === 5 && vs === 8) {
				return { text: 'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.', count: 21 }
			}
			return null
		},
	}
	const slotInst = {
		config: { defaultVersion: '' },
		client: cacheClient,
		state: { primary: 'KJV1769', version: 'KJV1769', book: 43, chapter: 3, verse: 16, state: 'idle' },
		tsk: { page: 0, pageSize: 14 },
		currentTskRefs: [{ book: 45, chapter: 5, verse: 8, endVerse: 0 }],
		history: [{ version: 'KJV1769', book: 45, chapter: 5, verse: 8 }],
		historyPage: 0,
	}
	const tskSlot = getTskSlotInfo(slotInst, 1, () => 'Rom', () => '14', 14, { showVerseText: true, snippetChars: 48 })
	assert.ok(tskSlot.text.startsWith('Rom 5:8\nBut God commendeth'), `Unexpected TSK slot text: ${tskSlot.text}`)
	assert.ok(tskSlot.text.endsWith('…'), 'Long snippet should truncate with ellipsis on word boundary')
	assert.strictEqual(tskSlot.size, 'auto')
	const histSlot = getHistorySlotInfo(slotInst, 1, () => 'Rom', () => '14', { showVerseText: true, snippetChars: 48 })
	assert.ok(histSlot.text.startsWith('Rom 5:8\nBut God commendeth'), `Unexpected History slot text: ${histSlot.text}`)
	assert.strictEqual(histSlot.size, 'auto')

	// 7e. Picker verses mode auto-shows cached verse snippet inside every verse button
	const pickerInst = {
		config: { defaultVersion: '' },
		client: cacheClient,
		state: { primary: 'KJV1769', version: 'KJV1769', book: 45, chapter: 5, verse: 8, state: 'preview', verseCount: 21 },
		picker: { mode: 'verses', page: 0, selectedBook: 45, selectedChapter: 5, tapMode: 'show' },
		fontOffset: 0,
	}
	const pv8 = getSlotInfo(pickerInst, 8, { showVerseText: true, snippetChars: 40 })
	assert.ok(pv8.text.startsWith('Rom 5:8\nBut God commendeth'), `Unexpected picker verse text: ${pv8.text}`)
	assert.strictEqual(pv8.size, 'auto')
	const pv1 = getSlotInfo(pickerInst, 1, { showVerseText: true, snippetChars: 40 })
	assert.strictEqual(pv1.text, '1', 'Uncached verse should cleanly show just its verse number')

	// 7f. Verify verse 14 -> 15 auto-page calculation
	const { ensurePickerFocusPage } = require('../src/picker')
	const pageInst = {
		picker: { mode: 'verses', page: 0, selectedBook: 1, selectedChapter: 3 },
		state: { book: 1, chapter: 3, verse: 15, verseCount: 24 },
		booksByVersion: new Map(),
	}
	ensurePickerFocusPage(pageInst, 14)
	assert.strictEqual(pageInst.picker.page, 0, 'Verse 14 must stay on Picker page 0 (1/2)')
	ensurePickerFocusPage(pageInst, 15)
	assert.strictEqual(pageInst.picker.page, 1, 'Verse 15 must advance to Picker page 1 (2/2)')
	ensurePickerFocusPage(pageInst, 29)
	assert.strictEqual(pageInst.picker.page, 1, 'Clamped to last valid page when chapter has 24 verses')

	// 8. Mock HTTP server testing PIN auth, retry, errors, and chapter LRU cache
	let chapterHits = 0
	let authed = false
	const mock = http.createServer((req, res) => {
		let body = ''
		req.on('data', (c) => (body += c))
		req.on('end', () => {
			if (req.url === '/api/v1/auth' && req.method === 'POST') {
				const parsed = JSON.parse(body || '{}')
				if (parsed.pin === '1234') {
					authed = true
					res.writeHead(200, { 'Content-Type': 'application/json' })
					res.end(JSON.stringify({ ok: true, data: { authenticated: true, pinRequired: true, token: 'tok-abc' } }))
				} else {
					res.writeHead(401, { 'Content-Type': 'application/json' })
					res.end(JSON.stringify({ ok: false, error: { code: 'bad_pin', message: 'Bad PIN' } }))
				}
				return
			}
			if (req.url === '/api/v1/state') {
				if (req.headers.authorization !== 'Bearer tok-abc') {
					res.writeHead(401, { 'Content-Type': 'application/json' })
					res.end(JSON.stringify({ ok: false, error: { code: 'pin_required', message: 'PIN required' } }))
					return
				}
				res.writeHead(200, { 'Content-Type': 'application/json' })
				res.end(JSON.stringify({ ok: true, data: { display: 'hidden', primary: 'TAM2017' } }))
				return
			}
			if (req.url.startsWith('/api/v1/chapter')) {
				chapterHits++
				res.writeHead(200, { 'Content-Type': 'application/json' })
				res.end(
					JSON.stringify({
						ok: true,
						data: {
							version: 'KJV1769',
							book: 'JHN',
							chapter: 3,
							rtl: false,
							verses: [{ n: '16', t: '<j>For God so loved the world.</j>' }],
						},
					})
				)
				return
			}
			if (req.url === '/api/v1/commands/hide') {
				res.writeHead(409, { 'Content-Type': 'application/json' })
				res.end(JSON.stringify({ ok: false, error: { code: 'autoplay_active', message: 'AutoPlay running' } }))
				return
			}
			res.writeHead(404, { 'Content-Type': 'application/json' })
			res.end(JSON.stringify({ ok: false, error: { code: 'not_found', message: 'Not found' } }))
		})
	})

	await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve))
	const mockPort = mock.address().port
	try {
		const client = new BibleShowApiClient({ host: '127.0.0.1', port: mockPort, pin: '1234', timeoutMs: 3000 })
		const st = await client.getState()
		assert.strictEqual(authed, true)
		assert.strictEqual(client.token, 'tok-abc')
		assert.strictEqual(st.primary, 'TAM2017')

		const ch1 = await client.getChapter('KJV1769', 'JHN', 3)
		const ch2 = await client.getChapter('KJV1769', 'JHN', 3)
		assert.strictEqual(chapterHits, 1, 'Second chapter read must come from LRU cache')
		assert.strictEqual(ch1.verses.get(16), 'For God so loved the world.')
		assert.strictEqual(ch2.count, 1)

		await assert.rejects(
			() => client.sendCommand('hide', {}),
			(err) => err instanceof BibleShowApiError && err.code === 'autoplay_active' && err.status === 409
		)
	} finally {
		mock.close()
	}

	// 9. Optional live read-only check against BibleShow 5.5+ on port 28283
	const live = new BibleShowApiClient({ host: '127.0.0.1', port: 28283, timeoutMs: 2500 })
	let liveReachable = false
	try {
		const ping = await live.ping()
		liveReachable = Boolean(ping && ping.ok)
	} catch {
		liveReachable = false
	}

	if (liveReachable) {
		const info = await live.getServerInfo()
		assert.strictEqual(info.app, 'BibleShow')
		assert.strictEqual(info.api, 1)
		const liveVers = await live.getVersions()
		assert.ok(Array.isArray(liveVers) && liveVers.length > 0)
		const liveBooks = await live.getBooks('KJV1769')
		assert.strictEqual(liveBooks.length, 66)
		for (let i = 0; i < 66; i++) {
			assert.strictEqual(
				liveBooks[i].usfm,
				STANDARD_BOOKS[i].usfm,
				`Book ${i + 1} USFM mismatch: live=${liveBooks[i].usfm} vs local=${STANDARD_BOOKS[i].usfm}`
			)
		}
		const liveState = await live.getState()
		assert.ok(liveState && liveState.display)
		const liveCmds = await live.getCommands()
		assert.ok(Array.isArray(liveCmds) && liveCmds.length >= 8)
		const ch = await live.getChapter('KJV1769', 'JHN', 3)
		assert.strictEqual(ch.count, 36)
		assert.ok(ch.verses.get(16).includes('For God so loved the world'))
		console.log(`[LIVE OK] BibleShow ${info.version} on port ${info.port}: ${liveVers.length} versions, 66/66 USFM codes match, ${liveCmds.length} commands, JHN 3:16 verified!`)
	} else {
		console.log('[LIVE SKIP] BibleShow API v1 not reachable on 127.0.0.1:28283')
	}

	console.log('All BibleShow Beta (API v1) tests passed!')
}

run().catch((err) => {
	console.error('TEST FAILED:', err)
	process.exit(1)
})
