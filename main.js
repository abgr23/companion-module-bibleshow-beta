'use strict'

const { InstanceBase, InstanceStatus, runEntrypoint } = require('@companion-module/base')
const { getConfigFields } = require('./src/config')
const { BibleShowApiClient, normalizeApiState, resolveVersionId } = require('./src/client')
const { getActions, getEffectiveVersion } = require('./src/actions')
const { getFeedbacks } = require('./src/feedbacks')
const { VARIABLE_DEFINITIONS, getVariableValues } = require('./src/variables')
const { getPresets } = require('./src/presets')
const { bookNumToUsfm } = require('./src/books')
const {
	FONT_STEPS,
	clampPickerPage,
	ensurePickerFocusPage,
	getSlotInfo,
	getPickerTotalPages,
	formatBookLabel,
	adjustFontSize,
} = require('./src/picker')
const {
	getDefaultHistoryFilePath,
	loadHistoryFromFile,
	saveHistoryToFile,
	pushHistoryItem,
	getHistoryTotalPages,
	getHistorySlotInfo,
} = require('./src/history')
const {
	TSK_SLOTS,
	TSK_VERSE_CHUNK_SLOTS,
	loadTskDatabase,
	getCrossReferences,
	getTskTotalPages,
	getTskSlotInfo,
	splitVerseIntoChunks,
} = require('./src/tsk')
const UpgradeScripts = require('./src/upgrades')

class BibleShowBetaInstance extends InstanceBase {
	constructor(internal) {
		super(internal)
		this.config = {}
		this.client = new BibleShowApiClient()
		this.pollTimer = null
		this.pollInFlight = false
		this.chapterFetchKey = ''
		this.lastApiStateSig = ''
		this.commandsInFlight = 0
		this.lastCommandAt = 0
		this.prefetchDebounceTimer = null
		this.prefetchQueue = []
		this.prefetchSet = new Set()
		this.prefetchTimer = null
		this.prefetchActive = false
		this.connected = false
		this.sseConnected = false
		this.serverInfo = {}
		this.versionList = []
		this.versionMap = new Map()
		this.booksByVersion = new Map()
		this.fontOffset = 0
		this.history = []
		this.historyPage = 0
		this.historySavedFlash = false
		this.historySavedTimer = null
		this.tsk = {
			page: 0,
			pageSize: TSK_SLOTS,
			lastKey: '',
			pinned: false,
			sourceBook: 0,
			sourceChapter: 0,
			sourceVerse: 0,
			sourceText: '',
			selectedBook: 0,
			selectedChapter: 0,
			selectedVerse: 0,
			selectedVersion: '',
			selectedText: '',
			textChunk: 0,
			stripPage: 0,
		}
		this.currentTskRefs = []
		this.picker = {
			mode: 'books',
			page: 0,
			selectedBook: 43, // John
			selectedChapter: 1,
			tapMode: 'show', // 'show' | 'preview'
			initializedFromLive: false,
		}
		this.state = {
			hasState: false,
			display: 'hidden',
			autoplay: 'stop',
			apiMode: '',
			isPreviewFlag: false,
			linked: false,
			lang: '',
			displays: [],
			primary: '',
			versions: [],
			selected: null,
			live: null,
			can: {
				show: false,
				hide: false,
				freeze: false,
				prevVerse: false,
				nextVerse: false,
				prevChapter: false,
				nextChapter: false,
			},
			state: 'idle',
			isLive: false,
			version: '',
			versionAbbr: '',
			usfm: '',
			book: 0,
			bookName: '',
			bookAbbr: '',
			localAbbr: '',
			chapter: 0,
			verse: 0,
			verseText: '',
			verseCount: 0,
			reference: '',
		}
	}

	async init(config) {
		this.config = config || {}
		this.updateClientConfig()
		this.history = loadHistoryFromFile(getDefaultHistoryFilePath(this.config), (lvl, msg) =>
			this.log(lvl, msg)
		)
		loadTskDatabase((lvl, msg) => this.log(lvl, msg))
		this.setVariableDefinitions(VARIABLE_DEFINITIONS)
		this.initDefinitions()
		this.setVariableValues(getVariableValues(this))

		this.updateStatus(InstanceStatus.Connecting)
		await this.connectAndSync()
		this.prefetchVisibleHistorySlots()
		this.prefetchVisibleTskSlots()
	}

	async configUpdated(config) {
		const prevHistoryFile = getDefaultHistoryFilePath(this.config)
		this.config = config || {}
		const nextHistoryFile = getDefaultHistoryFilePath(this.config)
		if (nextHistoryFile !== prevHistoryFile) {
			this.history = loadHistoryFromFile(nextHistoryFile, (lvl, msg) => this.log(lvl, msg))
			this.historyPage = 0
		}
		this.stopPolling()
		this.clearPrefetchQueue()
		this.lastApiStateSig = ''
		this.client.stopSse()
		this.sseConnected = false
		this.booksByVersion.clear()
		this.updateClientConfig()
		this.updateStatus(InstanceStatus.Connecting)
		await this.connectAndSync()
		this.prefetchVisibleHistorySlots()
		this.prefetchVisibleTskSlots()
	}

	async destroy() {
		this.stopPolling()
		this.clearPrefetchQueue()
		this.client.destroy()
		this.sseConnected = false
		if (this.historySavedTimer) {
			clearTimeout(this.historySavedTimer)
			this.historySavedTimer = null
		}
		this.log('debug', 'BibleShow Beta (API v1) module destroyed')
	}

	getConfigFields() {
		return getConfigFields()
	}

	updateClientConfig() {
		this.client.updateConnection({
			host: this.config.host || '127.0.0.1',
			port: Number(this.config.port) || 28283,
			pin: this.config.pin || '',
			timeoutMs: Number(this.config.timeout) || 6000,
		})
	}

	initDefinitions() {
		this.setActionDefinitions(getActions(this))
		this.setFeedbackDefinitions(getFeedbacks(this))
		this.setPresetDefinitions(getPresets(this))
	}

	async connectAndSync() {
		try {
			const info = await this.client.getServerInfo()
			if (info && typeof info === 'object') {
				this.serverInfo = info
			}
			await this.client.ensureAuthIfNeeded()
			await this.refreshCatalog()
			await this.refreshState()
			this.startSse()
			this.startPolling()
		} catch (err) {
			this.handleConnectionError(err)
			this.startPolling()
		}
	}

	startSse() {
		this.client.stopSse()
		this.sseConnected = false
		if (this.config.enableSSE === false) return

		this.client.startSse({
			onOpen: () => {
				this.sseConnected = true
				this.setConnectionState(true)
				this.log('info', `SSE stream connected to ${this.client.getBaseUrl()}/events`)
				this.setVariableValues(getVariableValues(this))
				this.checkFeedbacks('sse_connected')
			},
			onState: (payload) => {
				const rawState = payload && payload.state ? payload.state : payload
				if (rawState && typeof rawState === 'object') {
					this.setConnectionState(true)
					this.applyRawApiState(rawState)
				}
			},
			onClose: () => {
				this.sseConnected = false
				this.setVariableValues(getVariableValues(this))
				this.checkFeedbacks('sse_connected')
			},
			onError: (err) => {
				this.sseConnected = false
				this.log('debug', `SSE error: ${err.message}`)
				this.setVariableValues(getVariableValues(this))
				this.checkFeedbacks('sse_connected')
			},
		})
	}

	startPolling() {
		this.stopPolling()
		if (this.config.enablePolling === false) return
		const interval = Math.max(500, Number(this.config.pollInterval) || 2000)
		this.pollTimer = setInterval(() => {
			// Skip polling when SSE is healthy to keep traffic ultra-light
			if (this.config.enableSSE !== false && this.sseConnected) return
			if (this.pollInFlight) return
			if (!this.connected) {
				this.connectAndSync()
			} else {
				this.refreshState()
			}
		}, interval)
	}

	stopPolling() {
		if (this.pollTimer) {
			clearInterval(this.pollTimer)
			this.pollTimer = null
		}
	}

	clearPrefetchQueue() {
		this.prefetchQueue = []
		this.prefetchSet.clear()
		if (this.prefetchDebounceTimer) {
			clearTimeout(this.prefetchDebounceTimer)
			this.prefetchDebounceTimer = null
		}
		if (this.prefetchTimer) {
			clearTimeout(this.prefetchTimer)
			this.prefetchTimer = null
		}
		this.prefetchActive = false
	}

	scheduleIdlePrefetch(delayMs = 450) {
		if (this.config.fetchVerseText === false) return
		if (this.prefetchDebounceTimer) clearTimeout(this.prefetchDebounceTimer)
		this.prefetchDebounceTimer = setTimeout(() => {
			this.prefetchDebounceTimer = null
			if (this.commandsInFlight > 0) {
				this.scheduleIdlePrefetch(300)
				return
			}
			// Queue active picker chapter first, then visible TSK & History slots
			this.prefetchPickerChapter()
			this.prefetchVisibleTskSlots()
			this.prefetchVisibleHistorySlots()
		}, delayMs)
	}

	enqueueChapterPrefetch(versionId, usfm, chapter) {
		if (this.config.fetchVerseText === false) return
		const vid = String(versionId || '').trim()
		const code = String(usfm || '').trim().toUpperCase()
		const ch = Number(chapter) || 0
		if (!vid || !code || ch <= 0) return
		const key = `${vid}:${code}:${ch}`
		if (this.client.chapterCache.has(key) || this.prefetchSet.has(key)) return
		this.prefetchSet.add(key)
		this.prefetchQueue.push({ versionId: vid, usfm: code, chapter: ch, key })
		this.schedulePrefetch(80)
	}

	schedulePrefetch(delayMs = 450) {
		if (this.prefetchTimer || this.prefetchActive || this.prefetchQueue.length === 0) return
		this.prefetchTimer = setTimeout(() => {
			this.prefetchTimer = null
			this.runNextPrefetch()
		}, delayMs)
	}

	async runNextPrefetch() {
		if (this.prefetchActive || this.prefetchQueue.length === 0) return
		// Always yield BibleShow's UI thread while the operator is actively navigating!
		if (this.commandsInFlight > 0 || Date.now() - this.lastCommandAt < 400) {
			this.schedulePrefetch(400)
			return
		}
		const job = this.prefetchQueue.shift()
		if (!job) return
		this.prefetchSet.delete(job.key)
		if (this.client.chapterCache.has(job.key)) {
			this.schedulePrefetch(0)
			return
		}
		this.prefetchActive = true
		let nextDelay = 450 // <= 22 req / 10s (strictly below API v1's 30 req / 10s limit)
		try {
			await this.client.getChapter(job.versionId, job.usfm, job.chapter)
			this.setVariableValues(getVariableValues(this))
			this.checkFeedbacks('picker_slot', 'tsk_slot', 'history_slot', 'tsk_verse_display', 'tsk_verse_chunk_slot')
		} catch (err) {
			if (err && (err.code === 'rate_limited' || err.status === 429)) {
				nextDelay = 2500
				if (!this.prefetchSet.has(job.key)) {
					this.prefetchSet.add(job.key)
					this.prefetchQueue.unshift(job)
				}
			} else {
				this.log('debug', `Prefetch skipped (${job.key}): ${err.message}`)
			}
		} finally {
			this.prefetchActive = false
			if (this.prefetchQueue.length > 0) {
				this.schedulePrefetch(nextDelay)
			}
		}
	}

	prefetchVisibleTskSlots() {
		if (this.config.fetchVerseText === false) return
		const refs = this.currentTskRefs || []
		const pageSize = (this.tsk && this.tsk.pageSize) || TSK_SLOTS
		const start = ((this.tsk && this.tsk.page) || 0) * pageSize
		const ver = getEffectiveVersion(this, '')
		if (!ver) return
		for (let i = start; i < Math.min(refs.length, start + pageSize); i++) {
			const r = refs[i]
			const usfm = bookNumToUsfm(r.book)
			if (usfm) this.enqueueChapterPrefetch(ver, usfm, r.chapter)
		}
	}

	prefetchVisibleHistorySlots() {
		if (this.config.fetchVerseText === false) return
		const items = this.history || []
		const start = (this.historyPage || 0) * 14
		for (let i = start; i < Math.min(items.length, start + 14); i++) {
			const item = items[i]
			const ver = item.version ? resolveVersionId(item.version, this.versionList) : getEffectiveVersion(this, '')
			const usfm = bookNumToUsfm(item.book)
			if (ver && usfm) this.enqueueChapterPrefetch(ver, usfm, item.chapter)
		}
	}

	prefetchPickerChapter() {
		if (this.config.fetchVerseText === false) return
		if (!this.picker || this.picker.mode !== 'verses') return
		const ver = getEffectiveVersion(this, '')
		const usfm = bookNumToUsfm(this.picker.selectedBook)
		const ch = Number(this.picker.selectedChapter) || 0
		if (ver && usfm && ch > 0) {
			this.enqueueChapterPrefetch(ver, usfm, ch)
		}
	}

	handleConnectionError(err) {
		const code = err && err.code
		const msg = (err && err.message) || 'Connection failed'
		if (code === 'pin_required' || code === 'bad_pin' || (err && err.status === 401)) {
			this.connected = false
			this.updateStatus(InstanceStatus.AuthenticationFailure, msg)
		} else {
			this.setConnectionState(false, msg)
		}
		this.setVariableValues(getVariableValues(this))
	}

	setConnectionState(isConnected, errorMsg) {
		if (isConnected) {
			if (!this.connected) {
				const ver = this.serverInfo && this.serverInfo.version ? ` v${this.serverInfo.version}` : ''
				this.log('info', `Connected to BibleShow${ver} API v1 at ${this.client.host}:${this.client.port}`)
			}
			this.connected = true
			this.updateStatus(InstanceStatus.Ok)
		} else {
			if (this.connected) {
				this.log('warn', `Lost connection to BibleShow API v1: ${errorMsg || 'unknown error'}`)
			}
			this.connected = false
			this.updateStatus(InstanceStatus.ConnectionFailure, errorMsg || 'Connection failed')
		}
	}

	async ensureBooksForVersion(versionId) {
		const vid = String(versionId || '').trim()
		if (!vid || this.booksByVersion.has(vid)) return
		try {
			const books = await this.client.getBooks(vid)
			if (Array.isArray(books) && books.length > 0) {
				this.booksByVersion.set(vid, books)
			}
		} catch (err) {
			this.log('debug', `Could not load books for ${vid}: ${err.message}`)
		}
	}

	async refreshCatalog() {
		try {
			const versions = await this.client.getVersions()
			if (Array.isArray(versions)) {
				const changed = JSON.stringify(versions) !== JSON.stringify(this.versionList)
				this.versionList = versions
				this.versionMap = new Map(versions.map((v) => [v.id, v]))

				const primary = versions.find((v) => v.primary) || versions[0]
				if (primary) {
					await this.ensureBooksForVersion(primary.id)
				}
				if (changed) {
					this.initDefinitions()
				}
			}
			this.setConnectionState(true)
			this.setVariableValues(getVariableValues(this))
		} catch (err) {
			this.log('debug', `Catalog refresh failed: ${err.message}`)
			this.handleConnectionError(err)
		}
	}

	applyRawApiState(rawState) {
		if (!rawState || typeof rawState !== 'object') return
		const sel = rawState.selected || {}
		const live = rawState.live || {}
		const can = rawState.can || {}
		const stateSig = JSON.stringify([
			rawState.display,
			rawState.autoplay,
			rawState.mode,
			rawState.preview,
			rawState.linked,
			rawState.primary,
			rawState.versions,
			sel.version,
			sel.book,
			sel.chapter,
			sel.verse,
			live.version,
			live.book,
			live.chapter,
			live.verse,
			can.show,
			can.hide,
			can.freeze,
		])
		// Skip duplicate SSE / poll echoes of the exact state we already applied
		if (stateSig === this.lastApiStateSig) return
		this.lastApiStateSig = stateSig

		const prev = this.state || {}
		const prevBook = prev.book || 0
		const prevChapter = prev.chapter || 0
		const prevVerse = prev.verse || 0
		const normalized = normalizeApiState(rawState, this.versionMap, this.booksByVersion)

		// Preserve cached verseText if same version/book/chapter/verse
		const cached = this.client.getCachedVerseText(
			normalized.version,
			normalized.usfm,
			normalized.chapter,
			normalized.verse
		)
		normalized.verseText = cached ? cached.text : ''
		normalized.verseCount = cached ? cached.count : 0

		this.state = normalized

		// Fetch books for newly active version in background (cached)
		if (normalized.version && !this.booksByVersion.has(normalized.version)) {
			this.ensureBooksForVersion(normalized.version).then(() => {
				this.state = normalizeApiState(rawState, this.versionMap, this.booksByVersion)
				const c = this.client.getCachedVerseText(
					this.state.version,
					this.state.usfm,
					this.state.chapter,
					this.state.verse
				)
				this.state.verseText = c ? c.text : ''
				this.state.verseCount = c ? c.count : 0
				this.setVariableValues(getVariableValues(this))
				this.checkFeedbacks()
			})
		}

		// Seed picker on first live read, and follow BibleShow when book/chapter/verse changes
		const bookChanged = normalized.book > 0 && normalized.book !== prevBook
		const chapterChanged = normalized.chapter > 0 && normalized.chapter !== prevChapter
		const verseChanged = normalized.verse > 0 && normalized.verse !== prevVerse
		if (!this.picker.initializedFromLive && normalized.book > 0) {
			this.picker.selectedBook = normalized.book
			this.picker.selectedChapter = normalized.chapter || 1
			this.picker.initializedFromLive = true
			if (this.picker.mode === 'verses') {
				ensurePickerFocusPage(this, normalized.verse || 1)
				this.prefetchPickerChapter()
			} else if (this.picker.mode === 'chapters') {
				ensurePickerFocusPage(this, normalized.chapter || 1)
			} else {
				ensurePickerFocusPage(this, this.picker.selectedBook)
			}
		} else if (this.picker.initializedFromLive && (bookChanged || chapterChanged || verseChanged)) {
			if (bookChanged || chapterChanged) {
				this.picker.selectedBook = normalized.book || this.picker.selectedBook
				this.picker.selectedChapter = normalized.chapter || 1
			}
			if (this.picker.mode === 'verses') {
				ensurePickerFocusPage(this, normalized.verse || 1)
				if (bookChanged || chapterChanged) {
					this.scheduleIdlePrefetch(350)
				}
			} else if (this.picker.mode === 'chapters' && (bookChanged || chapterChanged)) {
				ensurePickerFocusPage(this, this.picker.selectedChapter)
			} else if (this.picker.mode === 'books' && bookChanged) {
				ensurePickerFocusPage(this, this.picker.selectedBook)
			}
		}

		// Auto-record history when showing/previewing/freezing a complete verse
		if (
			this.config.autoHistory !== false &&
			normalized.book > 0 &&
			normalized.chapter > 0 &&
			normalized.verse > 0 &&
			(normalized.state === 'showing' || normalized.state === 'preview' || normalized.state === 'frozen')
		) {
			pushHistoryItem(this.history, {
				version: normalized.version,
				book: normalized.book,
				chapter: normalized.chapter,
				verse: normalized.verse,
			})
		}

		// Refresh TSK cross-references unless pinned
		if (!this.tsk.pinned && normalized.book > 0 && normalized.chapter > 0 && normalized.verse > 0) {
			const tskKey = `${normalized.book}:${normalized.chapter}:${normalized.verse}`
			if (tskKey !== this.tsk.lastKey) {
				this.setTskSource(normalized.book, normalized.chapter, normalized.verse, false)
				// Debounce background chapter prefetches so rapid navigation stays instant
				this.scheduleIdlePrefetch(450)
			}
			// Keep TSK verse display synced to active verse when not pinned
			this.tsk.selectedBook = normalized.book
			this.tsk.selectedChapter = normalized.chapter
			this.tsk.selectedVerse = normalized.verse
			this.tsk.selectedVersion = normalized.version
			this.tsk.selectedText = normalized.verseText || ''
			this.tsk.textChunk = 0
			this.tsk.stripPage = 0
		} else if (
			this.tsk.selectedBook === normalized.book &&
			this.tsk.selectedChapter === normalized.chapter &&
			this.tsk.selectedVerse === normalized.verse &&
			normalized.verseText
		) {
			this.tsk.selectedText = normalized.verseText
		}

		if (
			this.tsk.sourceBook === normalized.book &&
			this.tsk.sourceChapter === normalized.chapter &&
			this.tsk.sourceVerse === normalized.verse &&
			normalized.verseText
		) {
			this.tsk.sourceText = normalized.verseText
		}

		// Fetch active chapter text in background (deferred while rapidly navigating)
		if (
			this.config.fetchVerseText !== false &&
			!cached &&
			normalized.version &&
			normalized.usfm &&
			normalized.chapter > 0
		) {
			const fetchKey = `${normalized.version}:${normalized.usfm}:${normalized.chapter}`
			if (this.commandsInFlight > 0 || Date.now() - this.lastCommandAt < 350) {
				this.scheduleIdlePrefetch(350)
			} else if (this.chapterFetchKey !== fetchKey) {
				this.chapterFetchKey = fetchKey
				this.client
					.getChapter(normalized.version, normalized.usfm, normalized.chapter)
					.then((entry) => {
						const vText = entry.verses.get(this.state.verse) || ''
						if (
							this.state.version === entry.version &&
							this.state.usfm === entry.book &&
							this.state.chapter === entry.chapter
						) {
							this.state.verseText = vText
							this.state.verseCount = entry.count
						}
						if (
							bookNumToUsfm(this.tsk.selectedBook) === entry.book &&
							this.tsk.selectedChapter === entry.chapter
						) {
							this.tsk.selectedText = entry.verses.get(this.tsk.selectedVerse) || ''
						}
						if (
							bookNumToUsfm(this.tsk.sourceBook) === entry.book &&
							this.tsk.sourceChapter === entry.chapter
						) {
							this.tsk.sourceText = entry.verses.get(this.tsk.sourceVerse) || ''
						}
						this.setVariableValues(getVariableValues(this))
						this.checkFeedbacks('picker_slot', 'tsk_slot', 'history_slot', 'tsk_verse_display', 'tsk_verse_chunk_slot')
					})
					.catch((err) => {
						this.log('debug', `Chapter text fetch failed (${fetchKey}): ${err.message}`)
					})
					.finally(() => {
						if (this.chapterFetchKey === fetchKey) this.chapterFetchKey = ''
					})
			}
		}

		this.setVariableValues(getVariableValues(this))
		this.checkFeedbacks()
	}

	async refreshState() {
		if (this.pollInFlight) return
		this.pollInFlight = true
		try {
			const rawState = await this.client.getState()
			this.setConnectionState(true)
			this.applyRawApiState(rawState)
		} catch (err) {
			this.handleConnectionError(err)
		} finally {
			this.pollInFlight = false
		}
	}

	async executeCommand(name, body = {}) {
		this.lastCommandAt = Date.now()
		this.commandsInFlight++
		// Drop stale background chapter prefetches so BibleShow's UI thread serves this press immediately
		this.clearPrefetchQueue()
		const t0 = Date.now()
		try {
			const newState = await this.client.sendCommand(name, body)
			const elapsed = Date.now() - t0
			if (elapsed > 250) {
				this.log('warn', `Slow BibleShow response for "${name}": ${elapsed} ms`)
			} else {
				this.log('debug', `Sent API v1 command: ${name} ${JSON.stringify(body)} (${elapsed} ms)`)
			}
			this.setConnectionState(true)
			if (newState && typeof newState === 'object') {
				this.applyRawApiState(newState)
			}
		} catch (err) {
			this.log('error', `BibleShow command "${name}" failed: ${err.message}`)
			if (err.code === 'remote_disabled' || err.code === 'pin_required' || err.code === 'bad_pin' || !err.status) {
				this.handleConnectionError(err)
			}
		} finally {
			this.commandsInFlight = Math.max(0, this.commandsInFlight - 1)
			this.lastCommandAt = Date.now()
			if (this.commandsInFlight === 0) {
				this.scheduleIdlePrefetch(450)
			}
		}
	}

	updatePickerUI() {
		clampPickerPage(this)
		this.setVariableValues(getVariableValues(this))
		this.checkFeedbacks(
			'picker_slot',
			'picker_mode_active',
			'picker_tap_mode_live',
			'history_slot',
			'tsk_slot',
			'tsk_pinned',
			'tsk_verse_display',
			'tsk_verse_chunk_slot',
			'history_saved'
		)
	}

	// --- Stream Deck Button Font Size ---
	stepFontSize(delta) {
		const maxUp = FONT_STEPS.length - 1
		this.fontOffset = Math.max(-2, Math.min(maxUp - 1, (this.fontOffset || 0) + delta))
		this.updatePickerUI()
	}

	resetFontSize() {
		this.fontOffset = 0
		this.updatePickerUI()
	}

	// --- History Controls ---
	stepHistoryPage(delta) {
		const total = getHistoryTotalPages(this.history)
		let next = (this.historyPage || 0) + delta
		if (next < 0) next = total - 1
		if (next >= total) next = 0
		this.historyPage = next
		this.prefetchVisibleHistorySlots()
		this.updatePickerUI()
	}

	addCurrentToHistory() {
		if (!this.state.book || !this.state.chapter || !this.state.verse) {
			this.log('warn', 'No active verse to add to history')
			return
		}
		pushHistoryItem(this.history, {
			version: this.state.version,
			book: this.state.book,
			chapter: this.state.chapter,
			verse: this.state.verse,
		})
		this.historyPage = 0
		this.updatePickerUI()
	}

	saveHistory() {
		const filePath = getDefaultHistoryFilePath(this.config)
		try {
			saveHistoryToFile(filePath, this.history, (lvl, msg) => this.log(lvl, msg))
			this.historySavedFlash = true
			if (this.historySavedTimer) clearTimeout(this.historySavedTimer)
			this.historySavedTimer = setTimeout(() => {
				this.historySavedFlash = false
				this.checkFeedbacks('history_saved')
			}, 2000)
			this.checkFeedbacks('history_saved')
		} catch (err) {
			this.log('error', `Failed to save history to ${filePath}: ${err.message}`)
		}
	}

	clearHistory() {
		this.history = []
		this.historyPage = 0
		this.updatePickerUI()
	}

	async handleHistorySlot(slotIndex, overrideAction) {
		const info = getHistorySlotInfo(this, slotIndex, formatBookLabel, adjustFontSize)
		if (info.empty || !info.item) return
		this.tsk.pinned = false
		const usfm = bookNumToUsfm(info.item.book)
		const version = info.item.version
			? resolveVersionId(info.item.version, this.versionList)
			: getEffectiveVersion(this, '')
		const cmd = overrideAction === 'show' || overrideAction === 'preview' ? overrideAction : this.picker.tapMode || 'show'
		const body = { book: usfm, chapter: info.item.chapter, verse: info.item.verse }
		if (version) body.version = version
		await this.executeCommand(cmd, body)
	}

	// --- TSK Cross-Reference Controls ---
	setTskSource(book, chapter, verse, pinned = false) {
		const b = Number(book) || 0
		const c = Number(chapter) || 0
		const v = Number(verse) || 0
		if (!b || !c || !v) return
		const key = `${b}:${c}:${v}`
		this.tsk.sourceBook = b
		this.tsk.sourceChapter = c
		this.tsk.sourceVerse = v
		this.tsk.pinned = Boolean(pinned)
		if (key !== this.tsk.lastKey) {
			this.tsk.lastKey = key
			this.tsk.page = 0
			this.currentTskRefs = getCrossReferences(b, c, v, (lvl, msg) => this.log(lvl, msg))
			const cached = this.client.getCachedVerseText(
				getEffectiveVersion(this, ''),
				bookNumToUsfm(b),
				c,
				v
			)
			this.tsk.sourceText =
				cached && cached.text
					? cached.text
					: this.state.book === b && this.state.chapter === c && this.state.verse === v
						? this.state.verseText || ''
						: ''
		}
	}

	stepTskVerseChunk(delta = 1, maxChars = 55) {
		const text = this.tsk.selectedText || this.state.verseText || ''
		const chunks = splitVerseIntoChunks(text, maxChars)
		if (chunks.length <= 1) return
		let next = (this.tsk.textChunk || 0) + delta
		if (next >= chunks.length) next = 0
		if (next < 0) next = chunks.length - 1
		this.tsk.textChunk = next
		this.updatePickerUI()
	}

	stepTskStripPage(delta = 1, slotsPerPage = TSK_VERSE_CHUNK_SLOTS, maxChars = 38) {
		const text = this.tsk.selectedText || this.state.verseText || ''
		const chunks = splitVerseIntoChunks(text, maxChars)
		const total = Math.max(1, Math.ceil(chunks.length / Math.max(1, Number(slotsPerPage) || TSK_VERSE_CHUNK_SLOTS)))
		if (total <= 1) return
		let next = (this.tsk.stripPage || 0) + delta
		if (next >= total) next = 0
		if (next < 0) next = total - 1
		this.tsk.stripPage = next
		this.updatePickerUI()
	}

	async showSelectedTskVerse() {
		const book = this.tsk.selectedBook || this.state.book
		const chapter = this.tsk.selectedChapter || this.state.chapter
		const verse = this.tsk.selectedVerse || this.state.verse
		if (!book || !chapter || !verse) return
		const body = { book: bookNumToUsfm(book), chapter, verse }
		const version = this.tsk.selectedVersion || getEffectiveVersion(this, '')
		if (version) body.version = version
		await this.executeCommand('show', body)
	}

	syncTskToLive() {
		this.tsk.pinned = false
		if (this.state.book > 0 && this.state.chapter > 0 && this.state.verse > 0) {
			this.setTskSource(this.state.book, this.state.chapter, this.state.verse, false)
			this.tsk.selectedBook = this.state.book
			this.tsk.selectedChapter = this.state.chapter
			this.tsk.selectedVerse = this.state.verse
			this.tsk.selectedVersion = this.state.version
			this.tsk.selectedText = this.state.verseText || ''
			this.tsk.textChunk = 0
			this.tsk.stripPage = 0
			this.prefetchVisibleTskSlots()
		}
		this.updatePickerUI()
	}

	toggleTskPin() {
		if (this.tsk.pinned) {
			this.syncTskToLive()
		} else if (this.state.book > 0 && this.state.chapter > 0 && this.state.verse > 0) {
			this.setTskSource(this.state.book, this.state.chapter, this.state.verse, true)
			this.updatePickerUI()
		}
	}

	stepTskPage(delta, pageSizeOverride) {
		const size = Number(pageSizeOverride) > 0 ? Number(pageSizeOverride) : (this.tsk.pageSize || TSK_SLOTS)
		this.tsk.pageSize = size
		const total = getTskTotalPages(this.currentTskRefs, size)
		let next = (this.tsk.page || 0) + delta
		if (next < 0) next = total - 1
		if (next >= total) next = 0
		this.tsk.page = next
		this.prefetchVisibleTskSlots()
		this.updatePickerUI()
	}

	async handleTskSlot(slotIndex, overrideAction, lockSource = true) {
		const info = getTskSlotInfo(this, slotIndex, formatBookLabel, adjustFontSize)
		if (info.empty || !info.ref) return

		if (lockSource && !this.tsk.pinned && this.state.book > 0 && this.state.chapter > 0 && this.state.verse > 0) {
			this.setTskSource(this.state.book, this.state.chapter, this.state.verse, true)
		}

		const usfm = bookNumToUsfm(info.ref.book)
		const version = getEffectiveVersion(this, '')
		const cached = this.client.getCachedVerseText(version, usfm, info.ref.chapter, info.ref.verse)
		this.tsk.selectedBook = info.ref.book
		this.tsk.selectedChapter = info.ref.chapter
		this.tsk.selectedVerse = info.ref.verse
		this.tsk.selectedVersion = version
		this.tsk.selectedText = cached ? cached.text : ''
		this.tsk.textChunk = 0
		this.tsk.stripPage = 0
		this.updatePickerUI()

		const cmd = overrideAction === 'show' ? 'show' : 'preview'
		const body = { book: usfm, chapter: info.ref.chapter, verse: info.ref.verse }
		if (version) body.version = version
		await this.executeCommand(cmd, body)
	}

	// --- Dynamic Picker Controls ---
	setPickerMode(mode, syncToLive = false) {
		if (mode !== 'books' && mode !== 'chapters' && mode !== 'verses') return
		if (syncToLive && this.state.book > 0) {
			this.picker.selectedBook = this.state.book
			this.picker.selectedChapter = this.state.chapter || 1
		}
		this.picker.mode = mode
		if (mode === 'books') {
			ensurePickerFocusPage(this, this.picker.selectedBook)
		} else if (mode === 'chapters') {
			ensurePickerFocusPage(this, this.picker.selectedChapter)
		} else if (mode === 'verses') {
			const focusVerse =
				this.state.book === this.picker.selectedBook &&
				this.state.chapter === this.picker.selectedChapter &&
				this.state.verse > 0
					? this.state.verse
					: 1
			ensurePickerFocusPage(this, focusVerse)
			this.prefetchPickerChapter()
		}
		this.updatePickerUI()
	}

	stepPickerPage(delta) {
		const total = getPickerTotalPages(this)
		let next = this.picker.page + delta
		if (next < 0) next = total - 1
		if (next >= total) next = 0
		this.picker.page = next
		this.updatePickerUI()
	}

	togglePickerTapMode() {
		this.picker.tapMode = this.picker.tapMode === 'show' ? 'preview' : 'show'
		this.updatePickerUI()
	}

	syncPickerToLive() {
		if (this.state.book > 0) {
			this.picker.selectedBook = this.state.book
			this.picker.selectedChapter = this.state.chapter || 1
			this.setPickerMode('verses', false)
		} else {
			this.updatePickerUI()
		}
	}

	async handlePickerSlot(slotIndex, overrideAction) {
		const info = getSlotInfo(this, slotIndex)
		if (info.empty) return

		if (this.picker.mode === 'books') {
			this.picker.selectedBook = info.value
			this.picker.selectedChapter = 1
			this.picker.mode = 'chapters'
			this.picker.page = 0
			this.updatePickerUI()
			return
		}

		if (this.picker.mode === 'chapters') {
			this.picker.selectedChapter = info.value
			this.picker.mode = 'verses'
			this.picker.page = 0
			this.prefetchPickerChapter()
			this.updatePickerUI()
			return
		}

		this.tsk.pinned = false
		const usfm = bookNumToUsfm(this.picker.selectedBook)
		const version = getEffectiveVersion(this, '')
		const cmd = overrideAction === 'show' || overrideAction === 'preview' ? overrideAction : this.picker.tapMode || 'show'
		const body = { book: usfm, chapter: this.picker.selectedChapter, verse: info.value }
		if (version) body.version = version
		await this.executeCommand(cmd, body)
	}
}

runEntrypoint(BibleShowBetaInstance, UpgradeScripts)
