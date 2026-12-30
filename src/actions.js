'use strict'

const { STANDARD_BOOKS, bookNumToUsfm, parseReference } = require('./books')
const { resolveVersionId } = require('./client')
const { PICKER_SLOTS } = require('./picker')
const { HISTORY_SLOTS } = require('./history')
const { TSK_SLOTS } = require('./tsk')

function buildVersionChoices(instance, includeBlank = true) {
	const choices = includeBlank ? [{ id: '', label: 'Primary / Default Version' }] : []
	if (Array.isArray(instance.versionList) && instance.versionList.length > 0) {
		for (const ver of instance.versionList) {
			choices.push({ id: ver.id, label: `${ver.abbr} — ${ver.name} (${ver.id})` })
		}
	} else if (!includeBlank) {
		choices.push({ id: 'TAM2017', label: 'TAM — Tamil (TAM2017)' })
		choices.push({ id: 'KJV1769', label: 'KJV — King James Version (KJV1769)' })
	}
	return choices
}

function buildBookChoices(instance) {
	const primaryVer = (instance.state && (instance.state.primary || instance.state.version)) || ''
	const liveBooks = instance.booksByVersion && primaryVer ? instance.booksByVersion.get(primaryVer) : null
	const liveMap = new Map(Array.isArray(liveBooks) ? liveBooks.map((b) => [b.usfm, b]) : [])

	return STANDARD_BOOKS.map((b) => {
		const live = liveMap.get(b.usfm)
		const label =
			live && live.name && live.name.toLowerCase() !== b.name.toLowerCase()
				? `${b.num}. ${b.name} (${live.abbr} / ${b.usfm})`
				: `${b.num}. ${b.name} (${b.usfm})`
		return { id: b.num, label }
	})
}

function getVerseOptions(instance, includeVersion = true) {
	const opts = []
	if (includeVersion) {
		opts.push({
			type: 'dropdown',
			id: 'version',
			label: 'Bible Version (optional)',
			default: '',
			choices: buildVersionChoices(instance, true),
			allowCustom: true,
			tooltip: 'Leave blank for primary/default, or pick/type a version ID (e.g. TAM2017) or abbr (e.g. TAM, KJV).',
		})
	}
	opts.push(
		{
			type: 'dropdown',
			id: 'book',
			label: 'Book',
			default: 43,
			choices: buildBookChoices(instance),
		},
		{
			type: 'textinput',
			id: 'chapter',
			label: 'Chapter',
			default: '3',
			useVariables: true,
		},
		{
			type: 'textinput',
			id: 'verse',
			label: 'Verse',
			default: '16',
			useVariables: true,
		}
	)
	return opts
}

function parsePositiveInt(str, fallback = 1) {
	const n = parseInt(String(str || '').trim(), 10)
	return Number.isFinite(n) && n >= 1 ? n : fallback
}

function getEffectiveVersion(instance, requested) {
	const raw = String(requested || '').trim()
	if (raw) return resolveVersionId(raw, instance.versionList)
	if (instance.config.defaultVersion && instance.config.defaultVersion.trim()) {
		return resolveVersionId(instance.config.defaultVersion.trim(), instance.versionList)
	}
	if (instance.state && instance.state.primary) return instance.state.primary
	if (instance.state && instance.state.version) return instance.state.version
	if (instance.versionList && instance.versionList.length > 0) return instance.versionList[0].id
	return ''
}

function getActions(instance) {
	const versionChoices = buildVersionChoices(instance, true)
	const requiredVersionChoices = buildVersionChoices(instance, false)

	return {
		show_verse: {
			name: 'Show Verse (Go Live)',
			description: 'POST /commands/show — put the specified verse live on BibleShow displays',
			options: getVerseOptions(instance),
			callback: async (event) => {
				instance.tsk.pinned = false
				const rawVer = await instance.parseVariablesInString(String(event.options.version || ''))
				const version = rawVer.trim() ? resolveVersionId(rawVer, instance.versionList) : ''
				const book = Number(event.options.book) || 1
				const usfm = bookNumToUsfm(book)
				const chapter = parsePositiveInt(await instance.parseVariablesInString(String(event.options.chapter)), 1)
				const verse = parsePositiveInt(await instance.parseVariablesInString(String(event.options.verse)), 1)
				const body = { book: usfm, chapter, verse }
				if (version) body.version = version
				await instance.executeCommand('show', body)
			},
		},

		preview_verse: {
			name: 'Preview Verse',
			description: 'POST /commands/preview — select a reference without showing it (freezes a live display)',
			options: getVerseOptions(instance),
			callback: async (event) => {
				instance.tsk.pinned = false
				const rawVer = await instance.parseVariablesInString(String(event.options.version || ''))
				const version = rawVer.trim() ? resolveVersionId(rawVer, instance.versionList) : ''
				const book = Number(event.options.book) || 1
				const usfm = bookNumToUsfm(book)
				const chapter = parsePositiveInt(await instance.parseVariablesInString(String(event.options.chapter)), 1)
				const verse = parsePositiveInt(await instance.parseVariablesInString(String(event.options.verse)), 1)
				const body = { book: usfm, chapter, verse }
				if (version) body.version = version
				await instance.executeCommand('preview', body)
			},
		},

		show_current: {
			name: 'Show Current Selection (Go Live)',
			description: 'POST /commands/show {} — displays the currently selected verse live',
			options: [],
			callback: async () => {
				await instance.executeCommand('show', {})
			},
		},

		freeze_current: {
			name: 'Freeze Live Display',
			description: 'POST /commands/freeze — freezes the live display (no-op unless currently live)',
			options: [],
			callback: async () => {
				await instance.executeCommand('freeze', {})
			},
		},

		hide: {
			name: 'Hide / Clear Live Display',
			description: 'POST /commands/hide — clears the display and stops AutoPlay',
			options: [],
			callback: async () => {
				await instance.executeCommand('hide', {})
			},
		},

		toggle_show_hide: {
			name: 'Toggle Show / Hide',
			description: 'Hides if live or frozen; otherwise shows the current selection',
			options: [],
			callback: async () => {
				if (instance.state.display === 'live' || instance.state.display === 'frozen') {
					await instance.executeCommand('hide', {})
				} else {
					await instance.executeCommand('show', {})
				}
			},
		},

		next_verse: {
			name: 'Next Verse',
			description: 'POST /commands/next-verse — stays live when live',
			options: [],
			callback: async () => {
				instance.tsk.pinned = false
				await instance.executeCommand('next-verse', {})
			},
		},

		prev_verse: {
			name: 'Previous Verse',
			description: 'POST /commands/prev-verse — stays live when live',
			options: [],
			callback: async () => {
				instance.tsk.pinned = false
				await instance.executeCommand('prev-verse', {})
			},
		},

		next_chapter: {
			name: 'Next Chapter',
			description: 'POST /commands/next-chapter — freezes a live display',
			options: [],
			callback: async () => {
				instance.tsk.pinned = false
				await instance.executeCommand('next-chapter', {})
			},
		},

		prev_chapter: {
			name: 'Previous Chapter',
			description: 'POST /commands/prev-chapter — freezes a live display',
			options: [],
			callback: async () => {
				instance.tsk.pinned = false
				await instance.executeCommand('prev-chapter', {})
			},
		},

		// --- Parallel Bible Version Controls (NEW in API v1!) ---
		set_version: {
			name: 'Switch Primary Version (Single or Set)',
			description: 'Switch BibleShow to a single version OR change primary if already in the parallel set',
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Bible Version',
					default: requiredVersionChoices[0].id,
					choices: requiredVersionChoices,
					allowCustom: true,
				},
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Parallel Set Behavior',
					default: 'replace',
					choices: [
						{ id: 'replace', label: 'Replace with Single Version (set-versions)' },
						{ id: 'primary', label: 'Make Primary in Current Parallel Set (set-primary / add-version)' },
					],
				},
			],
			callback: async (event) => {
				const raw = await instance.parseVariablesInString(String(event.options.version || '').trim())
				if (!raw) return
				const versionId = resolveVersionId(raw, instance.versionList)
				if (event.options.mode === 'primary') {
					const activeSet = instance.state.versions || []
					if (activeSet.includes(versionId)) {
						await instance.executeCommand('set-primary', { version: versionId })
					} else {
						await instance.executeCommand('add-version', { version: versionId })
					}
				} else {
					await instance.executeCommand('set-versions', { versions: [versionId], primary: versionId })
				}
				await instance.refreshCatalog()
			},
		},

		set_versions: {
			name: 'Set Parallel Bible Versions (1–4)',
			description: 'POST /commands/set-versions — replace the parallel version set in display order',
			options: [
				{
					type: 'textinput',
					id: 'versions',
					label: 'Versions (comma-separated IDs or abbrs, 1–4)',
					default: 'TAM2017, KJV1769',
					useVariables: true,
				},
				{
					type: 'textinput',
					id: 'primary',
					label: 'Primary Version (optional)',
					default: '',
					useVariables: true,
				},
			],
			callback: async (event) => {
				const rawList = await instance.parseVariablesInString(String(event.options.versions || ''))
				const rawPrimary = await instance.parseVariablesInString(String(event.options.primary || '').trim())
				const versions = rawList
					.split(',')
					.map((s) => resolveVersionId(s.trim(), instance.versionList))
					.filter(Boolean)
					.slice(0, 4)
				if (versions.length === 0) {
					instance.log('warn', 'set_versions: no valid version IDs provided')
					return
				}
				const body = { versions }
				if (rawPrimary) body.primary = resolveVersionId(rawPrimary, instance.versionList)
				await instance.executeCommand('set-versions', body)
				await instance.refreshCatalog()
			},
		},

		add_version: {
			name: 'Add Parallel Version (Max 4)',
			description: 'POST /commands/add-version — add a version to the parallel set and make it primary',
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Bible Version',
					default: requiredVersionChoices[0].id,
					choices: requiredVersionChoices,
					allowCustom: true,
				},
			],
			callback: async (event) => {
				const raw = await instance.parseVariablesInString(String(event.options.version || '').trim())
				if (!raw) return
				const versionId = resolveVersionId(raw, instance.versionList)
				await instance.executeCommand('add-version', { version: versionId })
				await instance.refreshCatalog()
			},
		},

		remove_version: {
			name: 'Remove Parallel Version',
			description: 'POST /commands/remove-version — remove one version from the parallel set (cannot remove the last)',
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Bible Version',
					default: requiredVersionChoices[0].id,
					choices: requiredVersionChoices,
					allowCustom: true,
				},
			],
			callback: async (event) => {
				const raw = await instance.parseVariablesInString(String(event.options.version || '').trim())
				if (!raw) return
				const versionId = resolveVersionId(raw, instance.versionList)
				await instance.executeCommand('remove-version', { version: versionId })
				await instance.refreshCatalog()
			},
		},

		set_primary: {
			name: 'Set Primary Version (in Parallel Set)',
			description: 'POST /commands/set-primary — switch primary version among currently selected parallel Bibles',
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Bible Version',
					default: requiredVersionChoices[0].id,
					choices: requiredVersionChoices,
					allowCustom: true,
				},
			],
			callback: async (event) => {
				const raw = await instance.parseVariablesInString(String(event.options.version || '').trim())
				if (!raw) return
				const versionId = resolveVersionId(raw, instance.versionList)
				await instance.executeCommand('set-primary', { version: versionId })
				await instance.refreshCatalog()
			},
		},

		cycle_version: {
			name: 'Cycle Next Bible Version',
			description: 'Rotate through installed Bible versions (or just the active parallel set)',
			options: [
				{
					type: 'dropdown',
					id: 'scope',
					label: 'Cycle Scope',
					default: 'installed',
					choices: [
						{ id: 'installed', label: 'All Installed Versions (replaces single display)' },
						{ id: 'parallel', label: 'Only Active Parallel Set (set-primary)' },
					],
				},
			],
			callback: async (event) => {
				if (!instance.versionList || instance.versionList.length === 0) {
					await instance.refreshCatalog()
				}
				const scope = event.options.scope || 'installed'
				if (scope === 'parallel' && instance.state.versions && instance.state.versions.length > 1) {
					const list = instance.state.versions
					const idx = list.indexOf(instance.state.primary)
					const nextVer = list[(idx + 1) % list.length]
					await instance.executeCommand('set-primary', { version: nextVer })
					return
				}

				const ids = instance.versionList.map((v) => v.id)
				if (ids.length === 0) {
					instance.log('warn', 'No Bible versions discovered from BibleShow')
					return
				}
				const currentIdx = ids.findIndex(
					(id) => id.toLowerCase() === String(instance.state.primary || instance.state.version || '').toLowerCase()
				)
				const nextVersion = ids[(currentIdx + 1) % ids.length]
				await instance.executeCommand('set-versions', { versions: [nextVersion], primary: nextVersion })
				await instance.ensureBooksForVersion(nextVersion)
			},
		},

		go_to_reference: {
			name: 'Go to Reference (Text)',
			description: 'Parse "John 3:16", "JHN 3:16", "Ps 23:1", "TAM2017:JHN:3:16", or Tamil book names',
			options: [
				{
					type: 'textinput',
					id: 'reference',
					label: 'Reference',
					default: 'John 3:16',
					useVariables: true,
				},
				{
					type: 'dropdown',
					id: 'version',
					label: 'Override Version (optional)',
					default: '',
					choices: versionChoices,
					allowCustom: true,
				},
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Action',
					default: 'show',
					choices: [
						{ id: 'show', label: 'Show Live' },
						{ id: 'preview', label: 'Preview / Select' },
					],
				},
			],
			callback: async (event) => {
				const rawRef = await instance.parseVariablesInString(String(event.options.reference || ''))
				const primaryVer = (instance.state && (instance.state.primary || instance.state.version)) || ''
				const liveBooks = instance.booksByVersion.get(primaryVer) || []
				const parsed = parseReference(rawRef, liveBooks, instance.versionList)
				if (!parsed || !parsed.usfm) {
					instance.log('warn', `Could not parse Bible reference: "${rawRef}"`)
					return
				}
				const explicitVer = await instance.parseVariablesInString(String(event.options.version || '').trim())
				const version = explicitVer
					? resolveVersionId(explicitVer, instance.versionList)
					: parsed.version
						? resolveVersionId(parsed.version, instance.versionList)
						: ''
				instance.tsk.pinned = false
				const body = { book: parsed.usfm, chapter: parsed.chapter, verse: parsed.verse }
				if (version) body.version = version
				await instance.executeCommand(event.options.mode === 'preview' ? 'preview' : 'show', body)
			},
		},

		refresh: {
			name: 'Refresh State & Versions',
			description: 'Immediately fetch server-info, versions, books, state, and reconnect SSE if needed',
			options: [],
			callback: async () => {
				await instance.refreshCatalog()
				await instance.refreshState()
				if (instance.config.enableSSE !== false && !instance.sseConnected) {
					instance.startSse()
				}
			},
		},

		custom_api_command: {
			name: 'Send Custom API v1 Command',
			description: 'POST /api/v1/commands/<name> with a JSON body (future-proof for newly added BibleShow commands like set-font)',
			options: [
				{
					type: 'textinput',
					id: 'command',
					label: 'Command Name',
					default: 'show',
					useVariables: true,
				},
				{
					type: 'textinput',
					id: 'body',
					label: 'JSON Body',
					default: '{}',
					useVariables: true,
				},
			],
			callback: async (event) => {
				const cmd = (await instance.parseVariablesInString(String(event.options.command || ''))).trim()
				const rawBody = (await instance.parseVariablesInString(String(event.options.body || '{}'))).trim()
				if (!cmd) return
				let parsedBody = {}
				if (rawBody) {
					try {
						parsedBody = JSON.parse(rawBody)
					} catch (err) {
						instance.log('error', `Invalid JSON body for command "${cmd}": ${err.message}`)
						return
					}
				}
				await instance.executeCommand(cmd, parsedBody)
			},
		},

		// --- Dynamic Book → Chapter → Verse Picker Actions ---
		picker_set_mode: {
			name: 'Picker: Switch Mode (Books / Chapters / Verses)',
			description: 'Switch the Stream Deck XL picker grid between Books, Chapters, and Verses',
			options: [
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Picker Mode',
					default: 'books',
					choices: [
						{ id: 'books', label: 'Books' },
						{ id: 'chapters', label: 'Chapters' },
						{ id: 'verses', label: 'Verses' },
					],
				},
				{
					type: 'checkbox',
					id: 'syncToLive',
					label: 'Sync Book/Chapter to Currently Live Verse',
					default: false,
				},
			],
			callback: async (event) => {
				instance.setPickerMode(event.options.mode, Boolean(event.options.syncToLive))
			},
		},

		picker_prev_page: {
			name: 'Picker: Previous Page',
			description: 'Go to the previous page of books, chapters, or verses',
			options: [],
			callback: async () => {
				instance.stepPickerPage(-1)
			},
		},

		picker_next_page: {
			name: 'Picker: Next Page',
			description: 'Go to the next page of books, chapters, or verses',
			options: [],
			callback: async () => {
				instance.stepPickerPage(1)
			},
		},

		picker_select_slot: {
			name: 'Picker: Select Slot (1-14)',
			description: 'Select the book, chapter, or verse shown on dynamic picker slot 1-14',
			options: [
				{
					type: 'number',
					id: 'slot',
					label: 'Slot Number (1-14)',
					default: 1,
					min: 1,
					max: PICKER_SLOTS,
				},
				{
					type: 'dropdown',
					id: 'verseAction',
					label: 'Verse Action Override',
					default: 'picker',
					choices: [
						{ id: 'picker', label: 'Use Picker Tap Mode (Live / Preview)' },
						{ id: 'show', label: 'Always Show Live' },
						{ id: 'preview', label: 'Always Preview' },
					],
				},
			],
			callback: async (event) => {
				const slot = Math.max(1, Math.min(PICKER_SLOTS, Number(event.options.slot) || 1))
				const override = event.options.verseAction === 'picker' ? undefined : event.options.verseAction
				await instance.handlePickerSlot(slot, override)
			},
		},

		picker_toggle_tap_mode: {
			name: 'Picker: Toggle Verse Tap Mode (Live / Preview)',
			description: 'Toggle whether tapping a verse in the picker shows it Live immediately or Previews it first',
			options: [],
			callback: async () => {
				instance.togglePickerTapMode()
			},
		},

		picker_sync_to_live: {
			name: 'Picker: Sync to Current Live Verse',
			description: 'Jump the picker grid directly to the currently active book, chapter, and verse',
			options: [],
			callback: async () => {
				instance.syncPickerToLive()
			},
		},

		// --- History Actions ---
		history_prev_page: {
			name: 'History: Previous Page',
			description: 'Show previous page of verse history',
			options: [],
			callback: async () => {
				instance.stepHistoryPage(-1)
			},
		},

		history_next_page: {
			name: 'History: Next Page',
			description: 'Show next page of verse history',
			options: [],
			callback: async () => {
				instance.stepHistoryPage(1)
			},
		},

		history_select_slot: {
			name: 'History: Select Slot (1-14)',
			description: 'Recall and display/preview the verse stored in history slot 1-14',
			options: [
				{
					type: 'number',
					id: 'slot',
					label: 'Slot Number (1-14)',
					default: 1,
					min: 1,
					max: HISTORY_SLOTS,
				},
				{
					type: 'dropdown',
					id: 'verseAction',
					label: 'Verse Action Override',
					default: 'picker',
					choices: [
						{ id: 'picker', label: 'Use Picker Tap Mode (Live / Preview)' },
						{ id: 'show', label: 'Always Show Live' },
						{ id: 'preview', label: 'Always Preview' },
					],
				},
			],
			callback: async (event) => {
				const slot = Math.max(1, Math.min(HISTORY_SLOTS, Number(event.options.slot) || 1))
				const override = event.options.verseAction === 'picker' ? undefined : event.options.verseAction
				await instance.handleHistorySlot(slot, override)
			},
		},

		history_add_current: {
			name: 'History: Add Current Verse',
			description: 'Add the currently active verse to the top of history',
			options: [],
			callback: async () => {
				instance.addCurrentToHistory()
			},
		},

		history_save: {
			name: 'History: Save History to File',
			description: 'Persist verse history to disk (defaults to ~/.bibleshow-beta-companion-history.json)',
			options: [],
			callback: async () => {
				instance.saveHistory()
			},
		},

		history_clear: {
			name: 'History: Clear History',
			description: 'Clear all recorded verses from the history list',
			options: [],
			callback: async () => {
				instance.clearHistory()
			},
		},

		// --- TSK Cross-Reference Actions ---
		tsk_prev_page: {
			name: 'TSK: Previous Page',
			description: 'Show previous page of TSK cross-references',
			options: [
				{
					type: 'number',
					id: 'pageSize',
					label: 'Refs per Page (0 = keep current / 14)',
					default: 0,
					min: 0,
					max: TSK_SLOTS,
				},
			],
			callback: async (event) => {
				instance.stepTskPage(-1, Number(event.options.pageSize) || 0)
			},
		},

		tsk_next_page: {
			name: 'TSK: Next Page',
			description: 'Show next page of TSK cross-references',
			options: [
				{
					type: 'number',
					id: 'pageSize',
					label: 'Refs per Page (0 = keep current / 14)',
					default: 0,
					min: 0,
					max: TSK_SLOTS,
				},
			],
			callback: async (event) => {
				instance.stepTskPage(1, Number(event.options.pageSize) || 0)
			},
		},

		tsk_select_slot: {
			name: 'TSK: Select Cross-Reference Slot (1-14)',
			description: 'Preview or show the cross-reference in TSK slot 1-14 while keeping the source verse pinned',
			options: [
				{
					type: 'number',
					id: 'slot',
					label: 'Slot Number (1-14)',
					default: 1,
					min: 1,
					max: TSK_SLOTS,
				},
				{
					type: 'dropdown',
					id: 'verseAction',
					label: 'Action',
					default: 'preview',
					choices: [
						{ id: 'preview', label: 'Preview (Short Press Default)' },
						{ id: 'show', label: 'Show Live (Long Press Default)' },
					],
				},
				{
					type: 'checkbox',
					id: 'lockSource',
					label: 'Keep Current TSK Source Verse Pinned',
					default: true,
				},
			],
			callback: async (event) => {
				const slot = Math.max(1, Math.min(TSK_SLOTS, Number(event.options.slot) || 1))
				const action = event.options.verseAction === 'show' ? 'show' : 'preview'
				const lockSource = event.options.lockSource !== false
				await instance.handleTskSlot(slot, action, lockSource)
			},
		},

		tsk_toggle_pin: {
			name: 'TSK: Toggle Pin / Follow Live Verse',
			description: 'Pin TSK to its current source verse or unpin to follow the current live verse',
			options: [],
			callback: async () => {
				instance.toggleTskPin()
			},
		},

		tsk_sync_to_live: {
			name: 'TSK: Update Source to Current Live Verse',
			description: 'Unpin TSK and load cross-references for whichever verse is currently active in BibleShow',
			options: [],
			callback: async () => {
				instance.syncTskToLive()
			},
		},

		tsk_verse_next_chunk: {
			name: 'TSK Verse Display: Next Text Page',
			description: 'Advance to the next readable chunk of the displayed TSK verse text',
			options: [
				{
					type: 'number',
					id: 'maxChars',
					label: 'Characters per Page',
					default: 55,
					min: 20,
					max: 200,
				},
			],
			callback: async (event) => {
				instance.stepTskVerseChunk(1, Number(event.options.maxChars) || 55)
			},
		},

		tsk_verse_show: {
			name: 'TSK Verse Display: Show Selected TSK Verse Live',
			description: 'POST /commands/show for the verse currently shown in the TSK Verse Display button',
			options: [],
			callback: async () => {
				await instance.showSelectedTskVerse()
			},
		},

		tsk_strip_next_page: {
			name: 'TSK Verse Strip: Next Strip Page',
			description: 'When a verse spans more than 7 buttons, advance the multi-button verse strip to the next set of chunks',
			options: [
				{
					type: 'number',
					id: 'slotsPerPage',
					label: 'Strip Buttons per Page',
					default: 7,
					min: 1,
					max: 14,
				},
				{
					type: 'number',
					id: 'maxChars',
					label: 'Characters per Button',
					default: 38,
					min: 15,
					max: 120,
				},
			],
			callback: async (event) => {
				instance.stepTskStripPage(1, Number(event.options.slotsPerPage) || 7, Number(event.options.maxChars) || 38)
			},
		},

		// --- Stream Deck Button Text Size Actions ---
		btn_font_increase: {
			name: 'Button Text: Increase Size',
			description: 'Increase text size on dynamic Picker / History / TSK Stream Deck buttons',
			options: [],
			callback: async () => {
				instance.stepFontSize(1)
			},
		},

		btn_font_decrease: {
			name: 'Button Text: Decrease Size',
			description: 'Decrease text size on dynamic Picker / History / TSK Stream Deck buttons',
			options: [],
			callback: async () => {
				instance.stepFontSize(-1)
			},
		},

		btn_font_reset: {
			name: 'Button Text: Reset Size',
			description: 'Reset text size on dynamic Picker / History / TSK Stream Deck buttons',
			options: [],
			callback: async () => {
				instance.resetFontSize()
			},
		},
	}
}

module.exports = { getActions, getEffectiveVersion }
