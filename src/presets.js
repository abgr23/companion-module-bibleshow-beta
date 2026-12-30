'use strict'

const { combineRgb } = require('@companion-module/base')
const { PICKER_SLOTS } = require('./picker')
const { HISTORY_SLOTS } = require('./history')
const { TSK_SLOTS, TSK_VERSE_CHUNK_SLOTS } = require('./tsk')

function getPresets(instance) {
	const prefix = 'bibleshow-beta'
	const presets = {
		prev_verse: {
			type: 'button',
			category: 'Navigation',
			name: 'Previous Verse',
			style: { text: '▲\nPREV\nVERSE', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(0, 102, 102) },
			steps: [{ down: [{ actionId: 'prev_verse', options: {} }], up: [] }],
			feedbacks: [],
		},
		next_verse: {
			type: 'button',
			category: 'Navigation',
			name: 'Next Verse',
			style: { text: '▼\nNEXT\nVERSE', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(0, 102, 102) },
			steps: [{ down: [{ actionId: 'next_verse', options: {} }], up: [] }],
			feedbacks: [],
		},
		prev_chapter: {
			type: 'button',
			category: 'Navigation',
			name: 'Previous Chapter',
			style: { text: '◁\nPREV\nCH', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(85, 0, 102) },
			steps: [{ down: [{ actionId: 'prev_chapter', options: {} }], up: [] }],
			feedbacks: [],
		},
		next_chapter: {
			type: 'button',
			category: 'Navigation',
			name: 'Next Chapter',
			style: { text: '▷\nNEXT\nCH', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(85, 0, 102) },
			steps: [{ down: [{ actionId: 'next_chapter', options: {} }], up: [] }],
			feedbacks: [],
		},

		toggle_live: {
			type: 'button',
			category: 'Live Control',
			name: 'Show / Hide Toggle',
			style: { text: 'SHOW /\nHIDE', size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(40, 40, 40) },
			steps: [{ down: [{ actionId: 'toggle_show_hide', options: {} }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'is_showing',
					options: {},
					style: { text: 'LIVE\n(HIDE)', bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) },
				},
				{
					feedbackId: 'is_frozen',
					options: {},
					style: { text: 'FROZEN\n(HIDE)', bgcolor: combineRgb(0, 140, 180), color: combineRgb(255, 255, 255) },
				},
			],
		},
		show_current: {
			type: 'button',
			category: 'Live Control',
			name: 'Show Current Selection',
			style: { text: '✵\nSHOW\nLIVE', size: '14', color: combineRgb(0, 0, 0), bgcolor: combineRgb(255, 210, 80) },
			steps: [{ down: [{ actionId: 'show_current', options: {} }], up: [] }],
			feedbacks: [
				{ feedbackId: 'is_showing', options: {}, style: { bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) } },
			],
		},
		freeze_current: {
			type: 'button',
			category: 'Live Control',
			name: 'Freeze Live Display',
			style: { text: '❄\nFREEZE', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(0, 90, 120) },
			steps: [{ down: [{ actionId: 'freeze_current', options: {} }], up: [] }],
			feedbacks: [
				{ feedbackId: 'is_frozen', options: {}, style: { bgcolor: combineRgb(0, 180, 220), color: combineRgb(0, 0, 0) } },
			],
		},
		hide_live: {
			type: 'button',
			category: 'Live Control',
			name: 'Hide / Clear Display',
			style: { text: '✕\nHIDE\nLIVE', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(130, 0, 0) },
			steps: [{ down: [{ actionId: 'hide', options: {} }], up: [] }],
			feedbacks: [],
		},
		refresh: {
			type: 'button',
			category: 'Live Control',
			name: 'Refresh & Sync SSE',
			style: { text: '↻\nSYNC', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(50, 50, 50) },
			steps: [{ down: [{ actionId: 'refresh', options: {} }], up: [] }],
			feedbacks: [
				{ feedbackId: 'sse_connected', options: {}, style: { bgcolor: combineRgb(0, 110, 55), color: combineRgb(255, 255, 255) } },
			],
		},

		status_readout: {
			type: 'button',
			category: 'Status',
			name: 'Current Reference Readout',
			style: {
				text: `$(${prefix}:book_label)\n$(${prefix}:chapter):$(${prefix}:verse)\n($(${prefix}:version_abbr))`,
				size: '14',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(35, 35, 35),
			},
			steps: [{ down: [{ actionId: 'toggle_show_hide', options: {} }], up: [] }],
			feedbacks: [
				{ feedbackId: 'is_showing', options: {}, style: { bgcolor: combineRgb(190, 0, 0), color: combineRgb(255, 255, 255) } },
				{ feedbackId: 'is_preview', options: {}, style: { bgcolor: combineRgb(0, 120, 50), color: combineRgb(255, 255, 255) } },
				{ feedbackId: 'is_frozen', options: {}, style: { bgcolor: combineRgb(0, 140, 180), color: combineRgb(255, 255, 255) } },
				{ feedbackId: 'is_playing', options: {}, style: { bgcolor: combineRgb(140, 0, 160), color: combineRgb(255, 255, 255) } },
			],
		},

		cycle_version: {
			type: 'button',
			category: 'Versions & Parallel',
			name: 'Cycle Installed Version',
			style: {
				text: `VER:\n$(${prefix}:version_abbr)`,
				size: '16',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 70, 140),
			},
			steps: [{ down: [{ actionId: 'cycle_version', options: { scope: 'installed' } }], up: [] }],
			feedbacks: [],
		},
		cycle_parallel_primary: {
			type: 'button',
			category: 'Versions & Parallel',
			name: 'Cycle Primary in Parallel Set',
			style: {
				text: `PRI:\n$(${prefix}:version_abbr)`,
				size: '16',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(30, 80, 145),
			},
			steps: [{ down: [{ actionId: 'cycle_version', options: { scope: 'parallel' } }], up: [] }],
			feedbacks: [],
		},

		quick_john_3_16: {
			type: 'button',
			category: 'Quick Verses',
			name: 'Show John 3:16',
			style: { text: 'John\n3:16', size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(30, 50, 90) },
			steps: [{ down: [{ actionId: 'show_verse', options: { version: '', book: 43, chapter: '3', verse: '16' } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'active_reference',
					options: { book: 43, chapter: 3, verse: 16, stateFilter: 'showing' },
					style: { bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) },
				},
			],
		},
		quick_psalm_23_1: {
			type: 'button',
			category: 'Quick Verses',
			name: 'Show Psalm 23:1',
			style: { text: 'Psalm\n23:1', size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(30, 50, 90) },
			steps: [{ down: [{ actionId: 'show_verse', options: { version: '', book: 19, chapter: '23', verse: '1' } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'active_reference',
					options: { book: 19, chapter: 23, verse: 1, stateFilter: 'showing' },
					style: { bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) },
				},
			],
		},
	}

	const versions =
		Array.isArray(instance.versionList) && instance.versionList.length > 0
			? instance.versionList
			: [
					{ id: 'TAM2017', abbr: 'TAM' },
					{ id: 'KJV1769', abbr: 'KJV' },
				]

	for (const ver of versions) {
		const safeId = ver.id.toLowerCase().replace(/[^a-z0-9_]/g, '_')
		presets[`version_${safeId}`] = {
			type: 'button',
			category: 'Versions & Parallel',
			name: `Set Primary: ${ver.abbr} (${ver.id})`,
			style: { text: ver.abbr, size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(45, 45, 70) },
			steps: [{ down: [{ actionId: 'set_version', options: { version: ver.id, mode: 'replace' } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'version_in_set', options: { version: ver.id }, style: { bgcolor: combineRgb(0, 75, 130), color: combineRgb(255, 255, 255) } },
				{ feedbackId: 'active_version', options: { version: ver.id }, style: { bgcolor: combineRgb(0, 120, 230), color: combineRgb(255, 255, 255) } },
			],
		}
		presets[`add_parallel_${safeId}`] = {
			type: 'button',
			category: 'Versions & Parallel',
			name: `Add Parallel: ${ver.abbr} (${ver.id})`,
			style: { text: `+ ${ver.abbr}`, size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(40, 60, 70) },
			steps: [{ down: [{ actionId: 'add_version', options: { version: ver.id } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'version_in_set', options: { version: ver.id }, style: { bgcolor: combineRgb(0, 120, 90), color: combineRgb(255, 255, 255) } },
			],
		}
	}

	// Picker presets
	presets.picker_tab_books = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Tab: Books',
		style: { text: 'BOOK', size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(35, 35, 65) },
		steps: [{ down: [{ actionId: 'picker_set_mode', options: { mode: 'books', syncToLive: false } }], up: [] }],
		feedbacks: [{ feedbackId: 'picker_mode_active', options: { mode: 'books' }, style: { bgcolor: combineRgb(255, 200, 40), color: combineRgb(0, 0, 0) } }],
	}
	presets.picker_tab_chapters = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Tab: Chapters',
		style: { text: `CH\n$(${prefix}:picker_book_abbr)`, size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(65, 25, 85) },
		steps: [{ down: [{ actionId: 'picker_set_mode', options: { mode: 'chapters', syncToLive: false } }], up: [] }],
		feedbacks: [{ feedbackId: 'picker_mode_active', options: { mode: 'chapters' }, style: { bgcolor: combineRgb(255, 200, 40), color: combineRgb(0, 0, 0) } }],
	}
	presets.picker_tab_verses = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Tab: Verses',
		style: {
			text: `VERSE\n$(${prefix}:picker_book_abbr) $(${prefix}:picker_chapter)`,
			size: '14',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(14, 72, 72),
		},
		steps: [{ down: [{ actionId: 'picker_set_mode', options: { mode: 'verses', syncToLive: false } }], up: [] }],
		feedbacks: [{ feedbackId: 'picker_mode_active', options: { mode: 'verses' }, style: { bgcolor: combineRgb(255, 200, 40), color: combineRgb(0, 0, 0) } }],
	}
	presets.picker_prev_page = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Picker Prev Page',
		style: { text: '◀\nPG-', size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(50, 50, 60) },
		steps: [{ down: [{ actionId: 'picker_prev_page', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets.picker_page_info = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Picker Page Info / Sync',
		style: { text: `$(${prefix}:picker_mode)\n$(${prefix}:picker_page)`, size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(30, 30, 38) },
		steps: [{ down: [{ actionId: 'picker_sync_to_live', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets.picker_next_page = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Picker Next Page',
		style: { text: '▶\nPG+', size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(50, 50, 60) },
		steps: [{ down: [{ actionId: 'picker_next_page', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets.picker_tap_mode = {
		type: 'button',
		category: 'Picker (Book/Ch/Verse)',
		name: 'Picker Tap Mode (Live/Preview)',
		style: { text: 'TAP:\nPRV', size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(0, 120, 50) },
		steps: [{ down: [{ actionId: 'picker_toggle_tap_mode', options: {} }], up: [] }],
		feedbacks: [{ feedbackId: 'picker_tap_mode_live', options: {}, style: { text: 'TAP:\nLIVE', bgcolor: combineRgb(190, 0, 0), color: combineRgb(255, 255, 255) } }],
	}
	for (let slot = 1; slot <= PICKER_SLOTS; slot++) {
		presets[`picker_slot_${slot}`] = {
			type: 'button',
			category: 'Picker (Book/Ch/Verse)',
			name: `Picker Slot ${slot}`,
			style: { text: `$(${prefix}:picker_slot_${slot})`, size: '18', color: combineRgb(255, 255, 255), bgcolor: combineRgb(25, 25, 30) },
			steps: [{ down: [{ actionId: 'picker_select_slot', options: { slot, verseAction: 'picker' } }], up: [] }],
			feedbacks: [{ feedbackId: 'picker_slot', options: { slot } }],
		}
	}

	// History presets
	presets.history_save = {
		type: 'button',
		category: 'History',
		name: 'Save History',
		style: { text: 'SAVE\nHIST', size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(20, 95, 50) },
		steps: [{ down: [{ actionId: 'history_save', options: {} }], up: [] }],
		feedbacks: [{ feedbackId: 'history_saved', options: {}, style: { text: 'SAVED!', bgcolor: combineRgb(0, 175, 70), color: combineRgb(255, 255, 255) } }],
	}
	for (let slot = 1; slot <= HISTORY_SLOTS; slot++) {
		presets[`history_slot_${slot}`] = {
			type: 'button',
			category: 'History',
			name: `History Slot ${slot}`,
			style: { text: `$(${prefix}:history_slot_${slot})`, size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(25, 25, 32) },
			steps: [{ down: [{ actionId: 'history_select_slot', options: { slot, verseAction: 'picker' } }], up: [] }],
			feedbacks: [{ feedbackId: 'history_slot', options: { slot } }],
		}
	}

	// TSK presets
	presets.tsk_prev_page = {
		type: 'button',
		category: 'TSK Cross-References',
		name: 'TSK Prev Page',
		style: { text: '◀\nTSK-', size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(50, 50, 62) },
		steps: [{ down: [{ actionId: 'tsk_prev_page', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets.tsk_next_page = {
		type: 'button',
		category: 'TSK Cross-References',
		name: 'TSK Next Page',
		style: { text: '▶\nTSK+', size: '16', color: combineRgb(255, 255, 255), bgcolor: combineRgb(50, 50, 62) },
		steps: [{ down: [{ actionId: 'tsk_next_page', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets.tsk_verse_display = {
		type: 'button',
		category: 'TSK Cross-References',
		name: 'TSK Verse Text (Tap=Next Page, Hold=Show Live)',
		style: { text: 'TSK\nVERSE\nTEXT', size: 'auto', color: combineRgb(255, 255, 255), bgcolor: combineRgb(30, 44, 72) },
		steps: [
			{
				down: [],
				up: [{ actionId: 'tsk_verse_next_chunk', options: { maxChars: 55 } }],
				500: [{ actionId: 'tsk_verse_show', options: {} }],
			},
		],
		feedbacks: [{ feedbackId: 'tsk_verse_display', options: { mode: 'chunk', source: 'selected', maxChars: 55 } }],
	}
	presets.tsk_verse_full = {
		type: 'button',
		category: 'TSK Cross-References',
		name: 'TSK Full Verse Text (Auto-Fit, Tap=Show Live)',
		style: { text: 'TSK\nFULL\nVERSE', size: 'auto', color: combineRgb(255, 255, 255), bgcolor: combineRgb(30, 44, 72) },
		steps: [{ down: [{ actionId: 'tsk_verse_show', options: {} }], up: [] }],
		feedbacks: [{ feedbackId: 'tsk_verse_display', options: { mode: 'full', source: 'selected' } }],
	}
	presets.tsk_strip_next_page = {
		type: 'button',
		category: 'TSK Cross-References',
		name: 'TSK Verse Strip: Next Strip Page',
		style: {
			text: `VERSE\nPG\n$(${prefix}:tsk_strip_page)`,
			size: '14',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(36, 52, 95),
		},
		steps: [{ down: [{ actionId: 'tsk_strip_next_page', options: { slotsPerPage: TSK_VERSE_CHUNK_SLOTS, maxChars: 38 } }], up: [] }],
		feedbacks: [],
	}
	for (let slot = 1; slot <= TSK_VERSE_CHUNK_SLOTS; slot++) {
		presets[`tsk_verse_chunk_${slot}`] = {
			type: 'button',
			category: 'TSK Cross-References',
			name: `TSK Verse Strip Slot ${slot} (Tap=Show Live)`,
			style: {
				text: `$(${prefix}:tsk_verse_chunk_${slot})`,
				size: 'auto',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(24, 30, 48),
			},
			steps: [{ down: [{ actionId: 'tsk_verse_show', options: {} }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'tsk_verse_chunk_slot',
					options: { slot, slotsPerPage: TSK_VERSE_CHUNK_SLOTS, maxChars: 38, source: 'selected', showRefOnFirst: true },
				},
			],
		}
	}
	for (let slot = 1; slot <= TSK_SLOTS; slot++) {
		presets[`tsk_slot_${slot}`] = {
			type: 'button',
			category: 'TSK Cross-References',
			name: `TSK Slot ${slot} (Tap=Preview, Hold=Live)`,
			style: { text: `$(${prefix}:tsk_slot_${slot})`, size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(24, 28, 42) },
			steps: [
				{
					down: [{ actionId: 'tsk_select_slot', options: { slot, verseAction: 'preview', lockSource: true } }],
					up: [],
					500: [{ actionId: 'tsk_select_slot', options: { slot, verseAction: 'show', lockSource: true } }],
				},
			],
			feedbacks: [{ feedbackId: 'tsk_slot', options: { slot } }],
		}
	}

	return presets
}

module.exports = { getPresets }
