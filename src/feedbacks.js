'use strict'

const { combineRgb } = require('@companion-module/base')
const { STANDARD_BOOKS } = require('./books')
const { PICKER_SLOTS, getSlotInfo, formatBookLabel, adjustFontSize } = require('./picker')
const { HISTORY_SLOTS, getHistorySlotInfo } = require('./history')
const { TSK_SLOTS, TSK_VERSE_CHUNK_SLOTS, getTskSlotInfo, getTskVerseDisplayInfo, getTskVerseChunkSlotInfo } = require('./tsk')

function getFeedbacks(instance) {
	const bookChoices = STANDARD_BOOKS.map((b) => ({ id: b.num, label: `${b.num}. ${b.name} (${b.usfm})` }))
	const versionChoices =
		Array.isArray(instance.versionList) && instance.versionList.length > 0
			? instance.versionList.map((v) => ({ id: v.id, label: `${v.abbr} — ${v.id}` }))
			: [
					{ id: 'TAM2017', label: 'TAM — TAM2017' },
					{ id: 'KJV1769', label: 'KJV — KJV1769' },
				]

	const matchVersion = (target, input) => {
		const raw = String(input || '').trim().toLowerCase()
		if (!raw) return false
		const t = String(target || '').toLowerCase()
		if (t === raw) return true
		const meta = instance.versionMap && instance.versionMap.get(target)
		return Boolean(meta && String(meta.abbr || '').toLowerCase() === raw)
	}

	return {
		is_showing: {
			name: 'Display Is Live (Showing)',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(200, 0, 0),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => instance.state.display === 'live',
		},

		is_frozen: {
			name: 'Display Is Frozen',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 140, 180),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => instance.state.display === 'frozen',
		},

		is_preview: {
			name: 'Verse Is Previewing (Hidden)',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 140, 60),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => instance.state.state === 'preview',
		},

		is_hidden: {
			name: 'Display Is Hidden',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(60, 60, 60),
				color: combineRgb(200, 200, 200),
			},
			options: [],
			callback: () => instance.state.display === 'hidden',
		},

		is_playing: {
			name: 'AutoPlay Is Active',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(140, 0, 160),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => Boolean(instance.state.autoplay && instance.state.autoplay !== 'stop'),
		},

		app_linked: {
			name: 'App Link Is Active',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 130, 160),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => Boolean(instance.state.linked),
		},

		sse_connected: {
			name: 'Real-Time SSE Connected',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 150, 70),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => Boolean(instance.sseConnected),
		},

		can_action: {
			name: 'API Capability Available (can.*)',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(40, 120, 60),
				color: combineRgb(255, 255, 255),
			},
			options: [
				{
					type: 'dropdown',
					id: 'capability',
					label: 'Capability',
					default: 'show',
					choices: [
						{ id: 'show', label: 'Can Show' },
						{ id: 'hide', label: 'Can Hide' },
						{ id: 'freeze', label: 'Can Freeze' },
						{ id: 'prevVerse', label: 'Can Previous Verse' },
						{ id: 'nextVerse', label: 'Can Next Verse' },
						{ id: 'prevChapter', label: 'Can Previous Chapter' },
						{ id: 'nextChapter', label: 'Can Next Chapter' },
					],
				},
			],
			callback: (feedback) => Boolean(instance.state.can && instance.state.can[feedback.options.capability]),
		},

		display_state: {
			name: 'Display State Matches',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(200, 140, 0),
				color: combineRgb(0, 0, 0),
			},
			options: [
				{
					type: 'dropdown',
					id: 'state',
					label: 'State',
					default: 'showing',
					choices: [
						{ id: 'showing', label: 'Showing (Live)' },
						{ id: 'preview', label: 'Preview (Hidden)' },
						{ id: 'frozen', label: 'Frozen' },
						{ id: 'playing', label: 'Playing (AutoPlay)' },
						{ id: 'idle', label: 'Idle / Hidden' },
					],
				},
			],
			callback: (feedback) => instance.state.state === feedback.options.state,
		},

		active_version: {
			name: 'Primary Bible Version Matches',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 102, 204),
				color: combineRgb(255, 255, 255),
			},
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Version (ID or Abbr)',
					default: versionChoices[0].id,
					choices: versionChoices,
					allowCustom: true,
				},
			],
			callback: (feedback) =>
				matchVersion(instance.state.primary || instance.state.version, feedback.options.version),
		},

		version_in_set: {
			name: 'Version Is in Parallel Set',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 90, 150),
				color: combineRgb(255, 255, 255),
			},
			options: [
				{
					type: 'dropdown',
					id: 'version',
					label: 'Version (ID or Abbr)',
					default: versionChoices[0].id,
					choices: versionChoices,
					allowCustom: true,
				},
			],
			callback: (feedback) =>
				Array.isArray(instance.state.versions) &&
				instance.state.versions.some((id) => matchVersion(id, feedback.options.version)),
		},

		active_reference: {
			name: 'Active Reference Matches',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(200, 0, 0),
				color: combineRgb(255, 255, 255),
			},
			options: [
				{
					type: 'dropdown',
					id: 'book',
					label: 'Book',
					default: 43,
					choices: bookChoices,
				},
				{
					type: 'number',
					id: 'chapter',
					label: 'Chapter',
					default: 3,
					min: 1,
					max: 150,
				},
				{
					type: 'number',
					id: 'verse',
					label: 'Verse (0 = any)',
					default: 16,
					min: 0,
					max: 200,
				},
				{
					type: 'dropdown',
					id: 'stateFilter',
					label: 'State Filter',
					default: 'any',
					choices: [
						{ id: 'any', label: 'Any State' },
						{ id: 'showing', label: 'Showing (Live) Only' },
						{ id: 'frozen', label: 'Frozen Only' },
						{ id: 'preview', label: 'Preview Only' },
					],
				},
			],
			callback: (feedback) => {
				if (
					instance.state.book !== Number(feedback.options.book) ||
					instance.state.chapter !== Number(feedback.options.chapter)
				) {
					return false
				}
				const optVrs = Number(feedback.options.verse)
				if (optVrs > 0 && instance.state.verse !== optVrs) return false
				if (feedback.options.stateFilter !== 'any' && instance.state.state !== feedback.options.stateFilter) {
					return false
				}
				return true
			},
		},

		// --- Dynamic Book → Chapter → Verse Picker Feedbacks ---
		picker_slot: {
			name: 'Picker: Dynamic Slot Style & Label',
			type: 'advanced',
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
					type: 'checkbox',
					id: 'showVerseText',
					label: 'Show Verse Text Inside Buttons (Verses Mode)',
					default: true,
				},
				{
					type: 'number',
					id: 'snippetChars',
					label: 'Max Verse Characters',
					default: 40,
					min: 16,
					max: 120,
					isVisible: (opts) => opts.showVerseText !== false,
				},
			],
			callback: (feedback) => {
				const info = getSlotInfo(instance, Number(feedback.options.slot) || 1, {
					showVerseText: feedback.options.showVerseText !== false,
					snippetChars: Number(feedback.options.snippetChars) || 40,
				})
				return {
					text: info.text,
					size: info.size,
					color: info.color,
					bgcolor: info.bgcolor,
				}
			},
		},

		picker_mode_active: {
			name: 'Picker: Mode Tab Is Active',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(255, 200, 40),
				color: combineRgb(0, 0, 0),
			},
			options: [
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Mode',
					default: 'books',
					choices: [
						{ id: 'books', label: 'Books' },
						{ id: 'chapters', label: 'Chapters' },
						{ id: 'verses', label: 'Verses' },
					],
				},
			],
			callback: (feedback) => instance.picker.mode === feedback.options.mode,
		},

		picker_tap_mode_live: {
			name: 'Picker: Verse Tap Mode Is LIVE',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(190, 0, 0),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => instance.picker.tapMode === 'show',
		},

		// --- History Feedbacks ---
		history_slot: {
			name: 'History: Dynamic Slot Style & Label',
			type: 'advanced',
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
					type: 'checkbox',
					id: 'showVerseText',
					label: 'Show Verse Text Inside Button',
					default: true,
				},
				{
					type: 'number',
					id: 'snippetChars',
					label: 'Max Verse Characters',
					default: 48,
					min: 16,
					max: 120,
					isVisible: (opts) => opts.showVerseText !== false,
				},
			],
			callback: (feedback) => {
				const info = getHistorySlotInfo(
					instance,
					Number(feedback.options.slot) || 1,
					formatBookLabel,
					adjustFontSize,
					{
						showVerseText: feedback.options.showVerseText !== false,
						snippetChars: Number(feedback.options.snippetChars) || 48,
					}
				)
				return {
					text: info.text,
					size: info.size,
					color: info.color,
					bgcolor: info.bgcolor,
				}
			},
		},

		history_saved: {
			name: 'History: Recently Saved Flash',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(0, 165, 65),
				color: combineRgb(255, 255, 255),
			},
			options: [],
			callback: () => Boolean(instance.historySavedFlash),
		},

		// --- TSK Cross-Reference Feedbacks ---
		tsk_slot: {
			name: 'TSK: Dynamic Slot Style & Label',
			type: 'advanced',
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
					type: 'checkbox',
					id: 'showVerseText',
					label: 'Show Verse Text Inside Button',
					default: true,
				},
				{
					type: 'number',
					id: 'snippetChars',
					label: 'Max Verse Characters',
					default: 48,
					min: 16,
					max: 120,
					isVisible: (opts) => opts.showVerseText !== false,
				},
			],
			callback: (feedback) => {
				const info = getTskSlotInfo(
					instance,
					Number(feedback.options.slot) || 1,
					formatBookLabel,
					adjustFontSize,
					undefined,
					{
						showVerseText: feedback.options.showVerseText !== false,
						snippetChars: Number(feedback.options.snippetChars) || 48,
					}
				)
				return {
					text: info.text,
					size: info.size,
					color: info.color,
					bgcolor: info.bgcolor,
				}
			},
		},

		tsk_pinned: {
			name: 'TSK: Source Verse Is Pinned',
			type: 'boolean',
			defaultStyle: {
				bgcolor: combineRgb(220, 150, 0),
				color: combineRgb(0, 0, 0),
			},
			options: [],
			callback: () => Boolean(instance.tsk && instance.tsk.pinned),
		},

		tsk_verse_display: {
			name: 'TSK: Display Verse Text on Button',
			type: 'advanced',
			options: [
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Text Mode',
					default: 'chunk',
					choices: [
						{ id: 'chunk', label: 'Readable Pages (tap to scroll)' },
						{ id: 'full', label: 'Full Verse Text (auto-fit font)' },
					],
				},
				{
					type: 'dropdown',
					id: 'source',
					label: 'Verse Source',
					default: 'selected',
					choices: [
						{ id: 'selected', label: 'Selected / Previewed TSK Verse' },
						{ id: 'pinned', label: 'Pinned TSK Source Verse' },
					],
				},
				{
					type: 'number',
					id: 'maxChars',
					label: 'Characters per Page (Paged mode)',
					default: 55,
					min: 20,
					max: 200,
					isVisible: (opts) => opts.mode !== 'full',
				},
			],
			callback: (feedback) => {
				const info = getTskVerseDisplayInfo(instance, formatBookLabel, {
					mode: feedback.options.mode || 'chunk',
					source: feedback.options.source || 'selected',
					maxChars: Number(feedback.options.maxChars) || 55,
				})
				return {
					text: info.text,
					size: info.size,
					color: info.color,
					bgcolor: info.bgcolor,
				}
			},
		},

		tsk_verse_chunk_slot: {
			name: 'TSK: Verse Reader Strip Slot (1-14)',
			type: 'advanced',
			options: [
				{
					type: 'number',
					id: 'slot',
					label: 'Strip Slot Number (1-14)',
					default: 1,
					min: 1,
					max: 14,
				},
				{
					type: 'number',
					id: 'slotsPerPage',
					label: 'Total Buttons in Strip',
					default: TSK_VERSE_CHUNK_SLOTS,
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
				{
					type: 'dropdown',
					id: 'source',
					label: 'Verse Source',
					default: 'selected',
					choices: [
						{ id: 'selected', label: 'Selected / Previewed TSK Verse' },
						{ id: 'pinned', label: 'Pinned TSK Source Verse' },
					],
				},
				{
					type: 'checkbox',
					id: 'showRefOnFirst',
					label: 'Show Reference Header on Slot 1',
					default: true,
				},
			],
			callback: (feedback) => {
				const info = getTskVerseChunkSlotInfo(instance, Number(feedback.options.slot) || 1, formatBookLabel, {
					slotsPerPage: Number(feedback.options.slotsPerPage) || TSK_VERSE_CHUNK_SLOTS,
					maxChars: Number(feedback.options.maxChars) || 38,
					source: feedback.options.source || 'selected',
					showRefOnFirst: feedback.options.showRefOnFirst !== false,
				})
				return {
					text: info.text,
					size: info.size,
					color: info.color,
					bgcolor: info.bgcolor,
				}
			},
		},
	}
}

module.exports = { getFeedbacks }
