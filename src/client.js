'use strict'

const http = require('http')
const { usfmToBookNum, getBookByNum } = require('./books')

class BibleShowApiError extends Error {
	constructor(message, { status = 0, code = '', data = null } = {}) {
		super(message)
		this.name = 'BibleShowApiError'
		this.status = status
		this.code = code
		this.data = data
	}
}

/**
 * Strip inline markup tags such as `<j>...</j>` (words of Christ) for clean Stream Deck text.
 */
function stripVerseMarkup(text) {
	return String(text || '')
		.replace(/<\/?j>/gi, '')
		.replace(/<[^>]+>/g, '')
		.replace(/\s+/g, ' ')
		.trim()
}

/**
 * Normalize BibleShow HTTP API v1 `/state` object into the internal state shape
 * used by Companion variables, feedbacks, picker, history, and TSK.
 */
function normalizeApiState(rawState, versionMap, booksByVersion) {
	const raw = rawState || {}
	const display = String(raw.display || 'hidden').toLowerCase()
	const autoplay = String(raw.autoplay || 'stop').toLowerCase()
	const isPreviewFlag = Boolean(raw.preview)
	const sel = raw.selected && typeof raw.selected === 'object' ? raw.selected : null
	const live = raw.live && typeof raw.live === 'object' ? raw.live : null

	// Prefer `live` reference when on-air or frozen; otherwise `selected`
	const activeRef = (display === 'live' || display === 'frozen') && live ? live : sel || live || {}

	let uiState = 'idle'
	if (autoplay && autoplay !== 'stop') {
		uiState = 'playing'
	} else if (display === 'live') {
		uiState = 'showing'
	} else if (display === 'frozen') {
		uiState = 'frozen'
	} else if (isPreviewFlag || (sel && Number(sel.chapter) > 0 && Number(sel.verse) > 0)) {
		uiState = 'preview'
	}

	const primary = String(raw.primary || activeRef.version || '')
	const version = String(activeRef.version || primary || '')
	const verInfo = versionMap ? versionMap.get(version) : null
	const versionAbbr = verInfo ? verInfo.abbr : version

	const usfm = String(activeRef.book || '').toUpperCase()
	const bookNum = usfmToBookNum(usfm)
	const stdBook = bookNum ? getBookByNum(bookNum) : null
	const versionBooks = booksByVersion && version ? booksByVersion.get(version) : null
	const liveBook = versionBooks && usfm ? versionBooks.find((b) => b.usfm === usfm) : null

	const chapter = Number.isFinite(Number(activeRef.chapter)) && Number(activeRef.chapter) > 0
		? Number(activeRef.chapter)
		: 0
	const verse = Number.isFinite(Number(activeRef.verse)) && Number(activeRef.verse) > 0
		? Number(activeRef.verse)
		: 0

	const bookName = stdBook ? stdBook.name : liveBook ? liveBook.name : ''
	const bookAbbr = stdBook ? stdBook.abbr : liveBook ? liveBook.abbr : usfm
	const localAbbr = liveBook ? liveBook.abbr : ''

	const refLabel = localAbbr && verInfo && verInfo.language && verInfo.language.toLowerCase() !== 'english'
		? localAbbr
		: bookAbbr || usfm

	const reference = refLabel && chapter > 0
		? verse > 0
			? `${refLabel} ${chapter}:${verse}`
			: `${refLabel} ${chapter}`
		: ''

	const can = raw.can && typeof raw.can === 'object' ? raw.can : {}
	const versions = Array.isArray(raw.versions) ? raw.versions.map(String) : primary ? [primary] : []

	return {
		hasState: true,
		display,
		autoplay,
		apiMode: String(raw.mode || ''),
		isPreviewFlag,
		linked: Boolean(raw.linked),
		lang: String(raw.lang || ''),
		displays: Array.isArray(raw.displays) ? raw.displays.map(Number) : [],
		primary,
		versions,
		selected: sel
			? {
					version: String(sel.version || ''),
					book: String(sel.book || '').toUpperCase(),
					chapter: sel.chapter != null ? Number(sel.chapter) : 0,
					verse: sel.verse != null ? Number(sel.verse) : 0,
				}
			: null,
		live: live
			? {
					version: String(live.version || ''),
					book: String(live.book || '').toUpperCase(),
					chapter: live.chapter != null ? Number(live.chapter) : 0,
					verse: live.verse != null ? Number(live.verse) : 0,
				}
			: null,
		can: {
			show: Boolean(can.show),
			hide: Boolean(can.hide),
			freeze: Boolean(can.freeze),
			prevVerse: Boolean(can.prevVerse),
			nextVerse: Boolean(can.nextVerse),
			prevChapter: Boolean(can.prevChapter),
			nextChapter: Boolean(can.nextChapter),
		},
		state: uiState,
		isLive: display === 'live' || display === 'frozen',
		version,
		versionAbbr,
		usfm,
		book: bookNum,
		bookName,
		bookAbbr,
		localAbbr,
		chapter,
		verse,
		reference,
	}
}

/**
 * Parse incremental SSE text buffer into complete events and leftover tail.
 * @param {string} buffer
 * @returns {{events:Array<{event:string, data:string, id:string}>, rest:string}}
 */
function parseSseChunks(buffer) {
	const normalized = String(buffer || '').replace(/\r\n/g, '\n')
	const blocks = normalized.split('\n\n')
	const rest = blocks.pop() || ''
	const events = []

	for (const block of blocks) {
		if (!block.trim()) continue
		let event = 'message'
		let id = ''
		const dataLines = []
		for (const line of block.split('\n')) {
			if (!line || line.startsWith(':')) continue
			const colon = line.indexOf(':')
			const field = colon === -1 ? line : line.slice(0, colon)
			let value = colon === -1 ? '' : line.slice(colon + 1)
			if (value.startsWith(' ')) value = value.slice(1)
			if (field === 'event') event = value
			else if (field === 'data') dataLines.push(value)
			else if (field === 'id') id = value
		}
		if (dataLines.length > 0) {
			events.push({ event, id, data: dataLines.join('\n') })
		}
	}

	return { events, rest }
}

/**
 * Resolve a user-provided version string (ID like "TAM2017", abbr like "TAM", or name)
 * to a real BibleShow API v1 version ID.
 */
function resolveVersionId(input, versionsList) {
	const raw = String(input || '').trim()
	if (!raw) return ''
	if (!Array.isArray(versionsList) || versionsList.length === 0) return raw
	const lower = raw.toLowerCase()
	const exactId = versionsList.find((v) => String(v.id || '').toLowerCase() === lower)
	if (exactId) return exactId.id
	const exactAbbr = versionsList.find((v) => String(v.abbr || '').toLowerCase() === lower)
	if (exactAbbr) return exactAbbr.id
	const partial = versionsList.find(
		(v) =>
			String(v.id || '').toLowerCase().startsWith(lower) ||
			String(v.name || '').toLowerCase().includes(lower)
	)
	return partial ? partial.id : raw
}

class BibleShowApiClient {
	constructor({ host = '127.0.0.1', port = 28283, pin = '', timeoutMs = 6000 } = {}) {
		this.host = host
		this.port = port
		this.pin = pin
		this.timeoutMs = timeoutMs
		this.token = ''
		this.chapterCache = new Map() // key: "VER:USFM:CH" -> {verses: Map, count: number}
		this.sseReq = null
		this.sseStopped = true
		this.sseRetryTimer = null
		this.sseBackoffMs = 2000
	}

	updateConnection({ host, port, pin, timeoutMs }) {
		const hostChanged = host !== undefined && host !== this.host
		const portChanged = port !== undefined && Number(port) !== this.port
		const pinChanged = pin !== undefined && String(pin) !== this.pin

		if (host !== undefined) this.host = String(host).trim() || '127.0.0.1'
		if (port !== undefined) this.port = Number(port) || 28283
		if (pin !== undefined) this.pin = String(pin).trim()
		if (timeoutMs !== undefined) this.timeoutMs = Math.max(1000, Number(timeoutMs) || 6000)

		if (hostChanged || portChanged || pinChanged) {
			this.token = ''
			this.chapterCache.clear()
		}
	}

	getBaseUrl() {
		return `http://${this.host}:${this.port}/api/v1`
	}

	getAuthHeaders() {
		const headers = { Accept: 'application/json' }
		if (this.token) {
			headers.Authorization = `Bearer ${this.token}`
		} else if (this.pin) {
			headers['X-BibleShow-Pin'] = this.pin
		}
		return headers
	}

	rawRequest(method, apiPath, bodyObj = undefined) {
		return new Promise((resolve, reject) => {
			const hasBody = bodyObj !== undefined
			const payload = hasBody ? JSON.stringify(bodyObj) : null
			const headers = this.getAuthHeaders()
			if (hasBody) {
				headers['Content-Type'] = 'application/json; charset=utf-8'
				headers['Content-Length'] = Buffer.byteLength(payload, 'utf8')
			}

			const req = http.request(
				{
					hostname: this.host,
					port: this.port,
					path: `/api/v1${apiPath}`,
					method,
					headers,
					agent: false,
					timeout: this.timeoutMs,
				},
				(res) => {
					const chunks = []
					res.on('data', (chunk) => chunks.push(chunk))
					res.on('end', () => {
						const status = res.statusCode || 0
						const text = Buffer.concat(chunks).toString('utf8')
						if (status === 204 || !text.trim()) {
							resolve({ status, json: null, text: '' })
							return
						}
						try {
							resolve({ status, json: JSON.parse(text), text })
						} catch {
							resolve({ status, json: null, text })
						}
					})
				}
			)

			req.on('socket', (sock) => {
				if (sock && typeof sock.setNoDelay === 'function') sock.setNoDelay(true)
			})
			req.on('timeout', () => {
				req.destroy(new Error(`Timeout after ${this.timeoutMs} ms`))
			})
			req.on('error', (err) => reject(err))
			if (payload !== null) req.write(payload)
			req.end()
		})
	}

	async request(method, apiPath, bodyObj = undefined, allowAuthRetry = true) {
		const { status, json, text } = await this.rawRequest(method, apiPath, bodyObj)

		// Auto-authenticate if PIN is required and configured
		if (status === 401 && allowAuthRetry && this.pin && apiPath !== '/auth') {
			await this.authenticate()
			return this.request(method, apiPath, bodyObj, false)
		}

		if (status >= 200 && status < 300) {
			if (json && typeof json === 'object' && 'ok' in json) {
				if (json.ok === false) {
					const code = (json.error && json.error.code) || 'api_error'
					const msg = (json.error && json.error.message) || `BibleShow API error (${code})`
					throw new BibleShowApiError(msg, { status, code, data: json })
				}
				return 'data' in json ? json.data : json
			}
			return json !== null ? json : text
		}

		const code = (json && json.error && json.error.code) || ''
		const apiMsg = (json && json.error && json.error.message) || ''
		let message = apiMsg || `HTTP ${status}`
		if (status === 503 && !apiMsg) {
			message = 'BibleShow UI thread timed out (503)'
		} else if (status === 421) {
			message = 'Host header rejected by BibleShow (421 — use IP, localhost, plain name, or *.local)'
		} else if (code === 'remote_disabled') {
			message = 'Remote access is disabled in BibleShow (403)'
		} else if (code === 'pin_required') {
			message = 'BibleShow requires a PIN (enter it in connection settings)'
		} else if (code === 'bad_pin') {
			message = 'Invalid BibleShow PIN'
		} else if (code === 'autoplay_active') {
			message = 'Blocked while BibleShow AutoPlay is active'
		} else if (code === 'rate_limited') {
			message = 'BibleShow chapter rate limit reached (30 req / 10s)'
		}
		throw new BibleShowApiError(message, { status, code, data: json })
	}

	async ping() {
		return this.request('GET', '/ping', undefined, false)
	}

	async getServerInfo() {
		return this.request('GET', '/server-info', undefined, false)
	}

	async getAuthStatus() {
		return this.request('GET', '/auth', undefined, false)
	}

	async authenticate() {
		if (!this.pin) return { authenticated: false }
		const data = await this.request('POST', '/auth', { pin: this.pin }, false)
		if (data && data.token) {
			this.token = String(data.token)
		}
		return data
	}

	async ensureAuthIfNeeded() {
		const status = await this.getAuthStatus()
		if (status && status.pinRequired && !status.authenticated && this.pin) {
			await this.authenticate()
			return true
		}
		if (status && status.pinRequired && !status.authenticated && !this.pin) {
			throw new BibleShowApiError('BibleShow requires a PIN (set it in connection config)', {
				status: 401,
				code: 'pin_required',
			})
		}
		return Boolean(status && status.authenticated)
	}

	async getState() {
		return this.request('GET', '/state')
	}

	async getVersions() {
		return this.request('GET', '/versions')
	}

	async getCommands() {
		return this.request('GET', '/commands')
	}

	async getInstances() {
		return this.request('GET', '/instances')
	}

	async getBooks(versionId) {
		const q = versionId ? `?version=${encodeURIComponent(versionId)}` : ''
		return this.request('GET', `/books${q}`)
	}

	async getChapter(versionId, usfm, chapter) {
		const key = `${versionId}:${String(usfm).toUpperCase()}:${Number(chapter)}`
		if (this.chapterCache.has(key)) {
			const cached = this.chapterCache.get(key)
			// Refresh LRU order
			this.chapterCache.delete(key)
			this.chapterCache.set(key, cached)
			return cached
		}

		const params = new URLSearchParams()
		if (versionId) params.set('version', versionId)
		params.set('book', String(usfm).toUpperCase())
		params.set('chapter', String(Number(chapter)))
		const data = await this.request('GET', `/chapter?${params.toString()}`)

		const versesMap = new Map()
		const list = data && Array.isArray(data.verses) ? data.verses : []
		for (const v of list) {
			const n = Number(v.n)
			if (Number.isFinite(n) && n > 0) {
				versesMap.set(n, stripVerseMarkup(v.t))
			}
		}

		const entry = {
			version: String((data && data.version) || versionId || ''),
			book: String((data && data.book) || usfm).toUpperCase(),
			chapter: Number((data && data.chapter) || chapter),
			rtl: Boolean(data && data.rtl),
			verses: versesMap,
			count: versesMap.size,
		}

		this.chapterCache.set(key, entry)
		if (this.chapterCache.size > 120) {
			const oldestKey = this.chapterCache.keys().next().value
			this.chapterCache.delete(oldestKey)
		}
		return entry
	}

	getCachedVerseText(versionId, usfm, chapter, verse) {
		if (!versionId || !usfm || !chapter || !verse) return null
		const key = `${versionId}:${String(usfm).toUpperCase()}:${Number(chapter)}`
		const cached = this.chapterCache.get(key)
		if (!cached) return null
		return {
			text: cached.verses.get(Number(verse)) || '',
			count: cached.count,
		}
	}

	async sendCommand(name, body = {}) {
		return this.request('POST', `/commands/${encodeURIComponent(name)}`, body || {})
	}

	startSse({ onState, onOpen, onClose, onError }) {
		this.stopSse()
		this.sseStopped = false
		this.sseBackoffMs = 2000

		const connect = () => {
			if (this.sseStopped) return
			let buffer = ''
			let opened = false

			const req = http.request(
				{
					hostname: this.host,
					port: this.port,
					path: '/api/v1/events',
					method: 'GET',
					agent: false,
					headers: {
						...this.getAuthHeaders(),
						Accept: 'text/event-stream',
						'Cache-Control': 'no-cache',
					},
				},
				(res) => {
					if (res.statusCode !== 200) {
						res.resume()
						const err = new BibleShowApiError(`SSE HTTP ${res.statusCode}`, { status: res.statusCode })
						if (onError) onError(err)
						scheduleReconnect()
						return
					}

					opened = true
					this.sseBackoffMs = 2000
					if (onOpen) onOpen()

					res.setEncoding('utf8')
					res.on('data', (chunk) => {
						buffer += chunk
						const { events, rest } = parseSseChunks(buffer)
						buffer = rest
						for (const ev of events) {
							if (ev.event === 'state') {
								try {
									const payload = JSON.parse(ev.data)
									if (onState) onState(payload)
								} catch (e) {
									if (onError) onError(e)
								}
							}
						}
					})

					res.on('end', () => {
						if (opened && onClose) onClose()
						scheduleReconnect()
					})

					res.on('error', (err) => {
						if (onError) onError(err)
						if (opened && onClose) onClose()
						scheduleReconnect()
					})
				}
			)

			req.on('socket', (sock) => {
				if (sock && typeof sock.setNoDelay === 'function') sock.setNoDelay(true)
			})
			req.on('error', (err) => {
				if (this.sseStopped) return
				if (onError) onError(err)
				if (opened && onClose) onClose()
				scheduleReconnect()
			})

			req.end()
			this.sseReq = req
		}

		const scheduleReconnect = () => {
			if (this.sseStopped) return
			if (this.sseRetryTimer) return
			const delay = this.sseBackoffMs
			this.sseBackoffMs = Math.min(10000, Math.round(this.sseBackoffMs * 1.5))
			this.sseRetryTimer = setTimeout(() => {
				this.sseRetryTimer = null
				connect()
			}, delay)
		}

		connect()
	}

	stopSse() {
		this.sseStopped = true
		if (this.sseRetryTimer) {
			clearTimeout(this.sseRetryTimer)
			this.sseRetryTimer = null
		}
		if (this.sseReq) {
			try {
				this.sseReq.destroy()
			} catch {
				// ignore
			}
			this.sseReq = null
		}
	}

	destroy() {
		this.stopSse()
	}
}

module.exports = {
	BibleShowApiClient,
	BibleShowApiError,
	stripVerseMarkup,
	normalizeApiState,
	parseSseChunks,
	resolveVersionId,
}
