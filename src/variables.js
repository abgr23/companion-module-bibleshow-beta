'use strict'

const { PICKER_SLOTS, formatBookLabel, adjustFontSize, getPickerVariables } = require('./picker')
const { HISTORY_SLOTS, getHistoryTotalPages, getHistorySlotInfo } = require('./history')
const {
	TSK_SLOTS,
	TSK_VERSE_CHUNK_SLOTS,
	getTskTotalPages,
	getTskSlotInfo,
	getTskVerseDisplayInfo,
	getTskVerseChunkSlotInfo,
} = require('./tsk')

const VARIABLE_DEFINITIONS = [
	{ variableId: 'connected', name: 'Connected to BibleShow API v1' },
	{ variableId: 'sse_connected', name: 'Real-Time SSE Stream Connected' },
	{ variableId: 'server_version', name: 'BibleShow Version (from /server-info)' },
	{ variableId: 'server_port', name: 'BibleShow HTTP Port' },
	{ variableId: 'server_instance', name: 'BibleShow Instance Number' },
	{ variableId: 'server_profile', name: 'BibleShow Profile Name' },
	{ variableId: 'state', name: 'Display State (showing / preview / frozen / playing / idle)' },
	{ variableId: 'display_raw', name: 'Raw API Display State (live / frozen / hidden)' },
	{ variableId: 'autoplay', name: 'AutoPlay State' },
	{ variableId: 'api_mode', name: 'BibleShow UI Mode' },
	{ variableId: 'linked', name: 'App Link Active (true / false)' },
	{ variableId: 'is_live', name: 'Is Live or Frozen On Screen (true / false)' },
	{ variableId: 'version', name: 'Active Bible Version ID (e.g. TAM2017)' },
	{ variableId: 'version_abbr', name: 'Active Bible Version Abbr (e.g. TAM)' },
	{ variableId: 'primary_version', name: 'Primary Bible Version ID' },
	{ variableId: 'parallel_versions', name: 'Active Parallel Version Set (comma-separated)' },
	{ variableId: 'available_versions', name: 'Installed Bible Versions' },
	{ variableId: 'reference', name: 'Current Reference (Localized)' },
	{ variableId: 'usfm', name: 'Current Book USFM Code (e.g. JHN)' },
	{ variableId: 'book_num', name: 'Current Book Number (1-66)' },
	{ variableId: 'book_name', name: 'Current Book Name (English)' },
	{ variableId: 'book_abbr', name: 'Current Book Abbreviation (English)' },
	{ variableId: 'book_label', name: 'Current Book Label (Localized)' },
	{ variableId: 'chapter', name: 'Current Chapter Number' },
	{ variableId: 'verse', name: 'Current Verse Number' },
	{ variableId: 'verse_text', name: 'Current Verse Text (markup stripped)' },
	{ variableId: 'verse_count', name: 'Total Verses in Current Chapter' },
	{ variableId: 'can_show', name: 'API can.show' },
	{ variableId: 'can_hide', name: 'API can.hide' },
	{ variableId: 'can_freeze', name: 'API can.freeze' },
	{ variableId: 'preview_url', name: 'Live Display 1 Preview JPEG URL' },
	{ variableId: 'font_size', name: 'Stream Deck Button Font Size' },
	{ variableId: 'picker_mode', name: 'Picker Mode (BOOKS / CHAPTER / VERSE)' },
	{ variableId: 'picker_page', name: 'Picker Page (e.g. 1/5)' },
	{ variableId: 'picker_book', name: 'Picker Selected Book Name' },
	{ variableId: 'picker_book_abbr', name: 'Picker Selected Book Label' },
	{ variableId: 'picker_chapter', name: 'Picker Selected Chapter' },
	{ variableId: 'picker_tap_mode', name: 'Picker Tap Mode (LIVE / PRV)' },
	...Array.from({ length: PICKER_SLOTS }, (_, i) => ({
		variableId: `picker_slot_${i + 1}`,
		name: `Picker Slot ${i + 1} Label`,
	})),
	{ variableId: 'history_count', name: 'History Item Count' },
	{ variableId: 'history_page', name: 'History Page (e.g. 1/2)' },
	...Array.from({ length: HISTORY_SLOTS }, (_, i) => ({
		variableId: `history_slot_${i + 1}`,
		name: `History Slot ${i + 1} Label`,
	})),
	{ variableId: 'tsk_count', name: 'TSK Cross-Reference Count for Current Verse' },
	{ variableId: 'tsk_page', name: 'TSK Page (e.g. 1/2)' },
	{ variableId: 'tsk_source_ref', name: 'TSK Source Verse Reference' },
	{ variableId: 'tsk_source_text', name: 'TSK Pinned Source Verse Text' },
	{ variableId: 'tsk_verse_ref', name: 'Selected TSK Verse Reference' },
	{ variableId: 'tsk_verse_text', name: 'Selected TSK Verse Full Text' },
	{ variableId: 'tsk_verse_chunk', name: 'Selected TSK Verse Current Page Text' },
	{ variableId: 'tsk_verse_page', name: 'Selected TSK Verse Page (e.g. 1/3)' },
	{ variableId: 'tsk_strip_page', name: 'TSK Multi-Button Strip Page (e.g. 1/2)' },
	...Array.from({ length: TSK_VERSE_CHUNK_SLOTS }, (_, i) => ({
		variableId: `tsk_verse_chunk_${i + 1}`,
		name: `TSK Verse Strip Slot ${i + 1} Text`,
	})),
	{ variableId: 'tsk_pinned', name: 'TSK Source Pinned State (PIN / AUTO)' },
	...Array.from({ length: TSK_SLOTS }, (_, i) => ({
		variableId: `tsk_slot_${i + 1}`,
		name: `TSK Cross-Reference Slot ${i + 1} Label`,
	})),
]

function getVariableValues(instance) {
	const s = instance.state || {}
	const info = instance.serverInfo || {}
	const history = instance.history || []
	const tskRefs = instance.currentTskRefs || []
	const can = s.can || {}

	const values = {
		connected: instance.connected ? 'true' : 'false',
		sse_connected: instance.sseConnected ? 'true' : 'false',
		server_version: info.version || '',
		server_port: info.port || instance.client.port || '',
		server_instance: info.instance || '',
		server_profile: info.profile || '',
		state: s.state || 'idle',
		display_raw: s.display || 'hidden',
		autoplay: s.autoplay || 'stop',
		api_mode: s.apiMode || '',
		linked: s.linked ? 'true' : 'false',
		is_live: s.isLive ? 'true' : 'false',
		version: s.version || '',
		version_abbr: s.versionAbbr || '',
		primary_version: s.primary || '',
		parallel_versions: Array.isArray(s.versions) ? s.versions.join(', ') : '',
		available_versions: Array.isArray(instance.versionList)
			? instance.versionList.map((v) => v.id).join(', ')
			: '',
		reference: s.reference || '',
		usfm: s.usfm || '',
		book_num: s.book || '',
		book_name: s.bookName || '',
		book_abbr: s.bookAbbr || '',
		book_label: s.book ? formatBookLabel(instance, s.book) : '',
		chapter: s.chapter || '',
		verse: s.verse || '',
		verse_text: s.verseText || '',
		verse_count: s.verseCount || 0,
		can_show: can.show ? 'true' : 'false',
		can_hide: can.hide ? 'true' : 'false',
		can_freeze: can.freeze ? 'true' : 'false',
		preview_url: `${instance.client.getBaseUrl()}/preview?w=480&d=1`,
		...getPickerVariables(instance),
		history_count: history.length,
		history_page: `${(instance.historyPage || 0) + 1}/${getHistoryTotalPages(history)}`,
		tsk_count: tskRefs.length,
		tsk_page: `${((instance.tsk && instance.tsk.page) || 0) + 1}/${getTskTotalPages(tskRefs, (instance.tsk && instance.tsk.pageSize) || TSK_SLOTS)}`,
		tsk_source_ref:
			instance.tsk && instance.tsk.sourceBook
				? `${formatBookLabel(instance, instance.tsk.sourceBook)} ${instance.tsk.sourceChapter}:${instance.tsk.sourceVerse}`
				: s.book && s.chapter && s.verse
					? `${formatBookLabel(instance, s.book)} ${s.chapter}:${s.verse}`
					: '',
		tsk_source_text: (instance.tsk && instance.tsk.sourceText) || s.verseText || '',
		tsk_verse_ref: '',
		tsk_verse_text: (instance.tsk && instance.tsk.selectedText) || s.verseText || '',
		tsk_verse_chunk: '',
		tsk_verse_page: '1/1',
		tsk_pinned: instance.tsk && instance.tsk.pinned ? 'PIN' : 'AUTO',
	}

	const tskVerseInfo = getTskVerseDisplayInfo(instance, formatBookLabel, {
		mode: 'chunk',
		source: 'selected',
		maxChars: 55,
	})
	values.tsk_verse_ref = tskVerseInfo.refLabel
	values.tsk_verse_chunk = tskVerseInfo.chunkText
	values.tsk_verse_page = `${tskVerseInfo.page}/${tskVerseInfo.totalPages}`

	let stripPageText = '1/1'
	for (let i = 1; i <= TSK_VERSE_CHUNK_SLOTS; i++) {
		const chunkInfo = getTskVerseChunkSlotInfo(instance, i, formatBookLabel, {
			slotsPerPage: TSK_VERSE_CHUNK_SLOTS,
			maxChars: 38,
			source: 'selected',
			showRefOnFirst: true,
		})
		values[`tsk_verse_chunk_${i}`] = chunkInfo.text
		if (i === 1) stripPageText = `${chunkInfo.stripPage}/${chunkInfo.totalStripPages}`
	}
	values.tsk_strip_page = stripPageText

	for (let i = 1; i <= HISTORY_SLOTS; i++) {
		values[`history_slot_${i}`] = getHistorySlotInfo(instance, i, formatBookLabel, adjustFontSize).text
	}
	for (let i = 1; i <= TSK_SLOTS; i++) {
		values[`tsk_slot_${i}`] = getTskSlotInfo(instance, i, formatBookLabel, adjustFontSize).text
	}

	return values
}

module.exports = {
	VARIABLE_DEFINITIONS,
	getVariableValues,
}
